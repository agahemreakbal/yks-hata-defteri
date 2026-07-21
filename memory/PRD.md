# PRD - YKS Akıllı Hata Defteri (YKS Smart Error Notebook)

## Overview
A mobile-first React Native / Expo app that helps Turkish university-entrance-exam (YKS) students log failed questions as images, tag them by course/topic/error-reason, and follow a spaced-repetition plan of daily tasks.

## Architecture
- **Backend**: FastAPI + MongoDB (motor). JWT auth via PyJWT + passlib(bcrypt).
- **Frontend**: Expo Router v6, expo-image-picker, react-native-svg (charts), expo-secure-store (token).
- **Theme**: Dark-first, high-contrast utility. Amber #F59E0B primary / Signal Red #EF4444 alarm.

## Screens
1. **Auth** — Login + Register (`/(auth)/login`, `/(auth)/register`)
2. **Panel (Dashboard)** — `/(tabs)/panel` — daily task list, streak counter, critical repeat carousel.
3. **Havuz (Question Pool)** — `/(tabs)/havuz` — grid of uploaded questions with filter chips, add-question bottom sheet (camera+gallery), detail modal (mark solved / delete).
4. **Analiz (Analytics)** — `/(tabs)/analiz` — predicted YKS score, root-cause pie chart, topic alarm list, course breakdown.

## Backend API (all under `/api`)
- `POST /auth/register` `POST /auth/login` `GET /auth/me`
- `GET /constants` — YKS courses+topics+reasons.
- `POST /questions` `GET /questions?status_filter=` `POST /questions/{id}/solve` `POST /questions/{id}/reschedule` `DELETE /questions/{id}`
- `GET /tasks/today` `POST /tasks/{task_id}/action?action=complete|postpone`
- `GET /critical-questions` — pending questions past next_review_date.
- `GET /analytics/summary` — total/solved/pending/root_cause/topic_alarms/predicted_score/course_breakdown.

## Business Logic
- **Spaced repetition intervals**: 1, 3, 7, 14, 30 days. Each postpone/reschedule shifts to next interval.
- **Daily tasks**: on first call of the day, groups pending questions by course+topic (top 8), flags groups with expired items as `is_critical`. Completing a task marks all matching pending questions as solved.
- **Streak**: increments when all today's tasks are actioned and at least one is completed; resets if last completion was not yesterday.
- **Predicted YKS score**: 200 + solved_ratio × 300 (200–500).
- **Topic alarms**: courses+topics with >3 errors in last 14 days.

## Preloaded Data
- 18 YKS courses (TYT+AYT) with 6–18 topics each.
- 4 error reasons: Bilgi Eksikliği, İşlem Hatası, Süre Yetmedi, Dikkatsizlik.

## Not implemented (out of scope)
- Push notifications, image OCR, offline mode, multi-device sync beyond JWT.
