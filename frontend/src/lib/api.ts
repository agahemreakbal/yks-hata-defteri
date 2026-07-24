import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const API_BASE = `${process.env.EXPO_PUBLIC_BACKEND_URL}/api`;
const TOKEN_KEY = 'yks_auth_token';

export async function saveToken(token: string | null) {
  if (Platform.OS === 'web') {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } else {
    if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

export async function loadToken(): Promise<string | null> {
  if (Platform.OS === 'web') return localStorage.getItem(TOKEN_KEY);
  return SecureStore.getItemAsync(TOKEN_KEY);
}

async function request<T>(path: string, opts: RequestInit = {}, auth = true): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers as Record<string, string> || {}),
  };
  if (auth) {
    const token = await loadToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }
  const r = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  if (!r.ok) {
    let msg = 'İstek başarısız';
    try {
      const j = await r.json();
      msg = j.detail || msg;
    } catch {}
    throw new Error(msg);
  }
  return r.json();
}

export const api = {
  register: (email: string, password: string) =>
    request<{ access_token: string }>('/auth/register', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }, false),
  login: (email: string, password: string) =>
    request<{ access_token: string }>('/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }, false),
  me: () => request<{ id: string; email: string; streak: number; last_completed_date: string | null }>('/auth/me'),
  constants: () => request<{ courses: Record<string, string[]>; reasons: string[] }>('/constants', {}, false),
  listQuestions: (statusFilter?: string, dueToday?: boolean) => {
    const p = new URLSearchParams();
    if (statusFilter) p.set('status_filter', statusFilter);
    if (dueToday) p.set('due_today', 'true');
    const qs = p.toString();
    return request<any[]>(`/questions${qs ? `?${qs}` : ''}`);
  },
  createQuestion: (body: { image_base64: string; course: string; topic: string; reason: string; publisher?: string; difficulty?: string }) =>
    request<any>('/questions', { method: 'POST', body: JSON.stringify(body) }),
  solveQuestion: (qid: string, body?: { solution_note?: string; solution_image_base64?: string }) =>
    request<any>(`/questions/${qid}/solve`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),
  answerQuestion: (qid: string, correct: boolean) =>
    request<any>(`/questions/${qid}/answer`, {
      method: 'POST', body: JSON.stringify({ correct }),
    }),
  generateSimilar: (qid: string) =>
    request<{ questions: { question: string; choices: string[]; answer: string; explanation: string }[]; raw?: string | null }>(
      `/questions/${qid}/generate-similar`, { method: 'POST' }
    ),
  rescheduleQuestion: (qid: string) => request<any>(`/questions/${qid}/reschedule`, { method: 'POST' }),
  deleteQuestion: (qid: string) => request<any>(`/questions/${qid}`, { method: 'DELETE' }),
  getTodayTasks: () => request<any[]>('/tasks/today'),
  taskAction: (taskId: string, action: 'complete' | 'postpone') =>
    request<any>(`/tasks/${encodeURIComponent(taskId)}/action?action=${action}`, { method: 'POST' }),
  criticalQuestions: () => request<any[]>('/critical-questions'),
  analyticsSummary: () => request<any>('/analytics/summary'),
  publisherStats: () => request<{
    items: { publisher: string; total: number; solved: number; error_share_pct: number; success_pct: number }[];
    total_questions_with_publisher: number;
  }>('/analytics/publisher-stats'),
  topicHeatmap: () => request<{
    courses: { course: string; total_errors: number; topics: { topic: string; total: number; pending: number; intensity: number; zone: string; priority: string }[] }[];
    max_total: number;
  }>('/analytics/topic-heatmap'),
  listTrials: () => request<any[]>('/trials'),
  createTrial: (body: {
    name?: string; date: string; tyt_net?: number; ayt_net?: number;
    kind?: string; subject?: string;
    exam_type?: 'TYT' | 'AYT';
    correct?: number; wrong?: number; blank?: number;
    duration_min?: number; publisher?: string; note?: string;
  }) =>
    request<any>('/trials', { method: 'POST', body: JSON.stringify(body) }),
  deleteTrial: (tid: string) => request<any>(`/trials/${tid}`, { method: 'DELETE' }),
  branchTrialStats: () => request<{
    total: number; average_net: number; improvement_pct: number;
    best_subject: { subject: string; average_net: number } | null;
    weakest_subject: { subject: string; average_net: number } | null;
    per_subject: { subject: string; count: number; last_net: number; best_net: number; average_net: number; improvement_pct: number; trend: { date: string; net: number }[]; exam_type?: string }[];
    recent: { id: string; subject: string; exam_type?: string; date: string; net: number; correct?: number; wrong?: number; blank?: number; duration_min?: number; publisher?: string }[];
  }>('/trials/branch-stats'),
  dailyMissions: () => request<{ missions: any[]; message: string | null }>('/missions/today'),
  weeklyQuiz: () => request<{ quiz: any[]; total_pending: number }>('/weekly-quiz'),
  chronicRisks: () => request<{ items: any[] }>('/analytics/chronic-risks'),
  aiTutor: (qid: string, revealSolution = false) =>
    request<any>(`/ai-tutor/${qid}`, { method: 'POST', body: JSON.stringify({ reveal_solution: revealSolution }) }),
};
