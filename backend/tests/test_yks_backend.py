"""Comprehensive backend tests for YKS Akıllı Hata Defteri."""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', 'https://spaced-repeat-app-1.preview.emergentagent.com').rstrip('/')
TS = int(time.time())
EMAIL = f"testuser+{TS}@yks.com"
PASSWORD = "Test1234"

state = {}


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def auth_headers():
    return {"Authorization": f"Bearer {state['token']}", "Content-Type": "application/json"}


# ---------- Auth ----------
def test_register(client):
    r = client.post(f"{BASE_URL}/api/auth/register", json={"email": EMAIL, "password": PASSWORD})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "access_token" in data and data["token_type"] == "bearer"
    state["token"] = data["access_token"]


def test_login(client):
    r = client.post(f"{BASE_URL}/api/auth/login", json={"email": EMAIL, "password": PASSWORD})
    assert r.status_code == 200, r.text
    assert "access_token" in r.json()


def test_me(client):
    r = client.get(f"{BASE_URL}/api/auth/me", headers=auth_headers())
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["email"] == EMAIL
    assert "streak" in data and data["streak"] == 0


# ---------- Constants ----------
def test_constants(client):
    r = client.get(f"{BASE_URL}/api/constants")
    assert r.status_code == 200
    data = r.json()
    assert len(data["courses"]) == 18
    assert data["reasons"] == ['Bilgi Eksikliği', 'İşlem Hatası', 'Süre Yetmedi', 'Dikkatsizlik']


# ---------- Questions ----------
def test_create_question(client):
    payload = {
        "image_base64": "iVBORw0KGgo=",
        "course": "TYT Matematik",
        "topic": "Problemler",
        "reason": "Dikkatsizlik",
    }
    r = client.post(f"{BASE_URL}/api/questions", json=payload, headers=auth_headers())
    assert r.status_code == 200, r.text
    q = r.json()
    assert q["id"] and q["is_expired"] is False
    assert q["next_review_date"]
    state["qid"] = q["id"]


def test_create_question_invalid_course(client):
    r = client.post(f"{BASE_URL}/api/questions", json={
        "image_base64": "x", "course": "FAKE", "topic": "X", "reason": "Dikkatsizlik"
    }, headers=auth_headers())
    assert r.status_code == 400


def test_create_question_invalid_reason(client):
    r = client.post(f"{BASE_URL}/api/questions", json={
        "image_base64": "x", "course": "TYT Matematik", "topic": "Problemler", "reason": "FAKE"
    }, headers=auth_headers())
    assert r.status_code == 400


def test_list_questions_no_id_leak(client):
    r = client.get(f"{BASE_URL}/api/questions", headers=auth_headers())
    assert r.status_code == 200
    qs = r.json()
    assert any(q["id"] == state["qid"] for q in qs)
    for q in qs:
        assert "_id" not in q


def test_solve_question(client):
    # create a second question to solve, keep first for task test
    r = client.post(f"{BASE_URL}/api/questions", json={
        "image_base64": "x", "course": "TYT Fizik", "topic": "Hareket", "reason": "İşlem Hatası"
    }, headers=auth_headers())
    qid2 = r.json()["id"]
    r = client.post(f"{BASE_URL}/api/questions/{qid2}/solve", headers=auth_headers())
    assert r.status_code == 200
    assert r.json()["status"] == "solved"


# ---------- Tasks ----------
def test_tasks_today(client):
    r = client.get(f"{BASE_URL}/api/tasks/today", headers=auth_headers())
    assert r.status_code == 200, r.text
    tasks = r.json()
    assert isinstance(tasks, list)
    assert any(t["course"] == "TYT Matematik" and t["topic"] == "Problemler" for t in tasks)
    state["tasks"] = tasks


def test_task_complete_updates_streak(client):
    # Complete all tasks so streak increments
    for t in state["tasks"]:
        r = client.post(f"{BASE_URL}/api/tasks/{t['id']}/action?action=complete", headers=auth_headers())
        assert r.status_code == 200, r.text
    # Verify streak
    r = client.get(f"{BASE_URL}/api/auth/me", headers=auth_headers())
    assert r.json()["streak"] == 1
    # Verify related questions auto-solved
    r = client.get(f"{BASE_URL}/api/questions?status_filter=pending", headers=auth_headers())
    pending = r.json()
    assert not any(q["course"] == "TYT Matematik" and q["topic"] == "Problemler" and q["status"] == "pending" for q in pending)


# ---------- Critical + Analytics ----------
def test_critical_questions(client):
    r = client.get(f"{BASE_URL}/api/critical-questions", headers=auth_headers())
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_analytics_summary(client):
    r = client.get(f"{BASE_URL}/api/analytics/summary", headers=auth_headers())
    assert r.status_code == 200
    data = r.json()
    assert 200 <= data["predicted_score"] <= 500
    assert len(data["root_cause"]) == 4
    assert isinstance(data["topic_alarms"], list)
    assert isinstance(data["course_breakdown"], list)
