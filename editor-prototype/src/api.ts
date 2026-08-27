/**
 * API client — 统一 fetch 封装，自动携带 JWT
 */

const API_BASE = '/api';

interface AuthTokens {
  token: string;
  user: { id: string; email: string; username: string };
}

function getAuth(): AuthTokens | null {
  try {
    const raw = localStorage.getItem('logicstudio_auth');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setAuth(auth: AuthTokens): void {
  localStorage.setItem('logicstudio_auth', JSON.stringify(auth));
}

function clearAuth(): void {
  localStorage.removeItem('logicstudio_auth');
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const auth = getAuth();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(auth ? { Authorization: `Bearer ${auth.token}` } : {}),
      ...options.headers,
    },
  });

  if (res.status === 401) {
    clearAuth();
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }

  return res.json() as Promise<T>;
}

// ── Auth API ────────────────────────────────────────────────────────────────
export const api = {
  auth: {
    login(email: string, password: string) {
      return fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      }).then((r) => {
        if (!r.ok) return r.text().then((t) => Promise.reject(new Error(t)));
        return r.json() as Promise<AuthTokens>;
      }).then((data) => { setAuth(data); return data; });
    },
    register(email: string, username: string, password: string) {
      return fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, password }),
      }).then((r) => {
        if (!r.ok) return r.text().then((t) => Promise.reject(new Error(t)));
        return r.json() as Promise<AuthTokens>;
      }).then((data) => { setAuth(data); return data; });
    },
    logout() { clearAuth(); },
    me() { return getAuth(); },
  },

  // ── Documents API ───────────────────────────────────────────────────────
  documents: {
    list(page = 1, limit = 20) {
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(
        `/documents?page=${page}&limit=${limit}`,
      );
    },
    get(id: string) {
      return request<{ id: string; title: string; description?: string; type: string; status: string; graphData: any; owner_id: string; createdAt: string; updatedAt: string; lock?: any }>(
        `/documents/${id}`,
      );
    },
    create(payload: { title: string; description?: string; type?: string; graphData?: any }) {
      return request<{ id: string; title: string; description?: string; type: string; status: string; graphData: any; owner_id: string; createdAt: string; updatedAt: string }>(
        '/documents',
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    update(id: string, payload: Record<string, unknown>) {
      return request<{ id: string; title: string; graphData: any; updatedAt: string }>(
        `/documents/${id}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
      );
    },
    remove(id: string) {
      return request<{ id: string }>(`/documents/${id}`, { method: 'DELETE' });
    },
  },

  // ── Lock API ────────────────────────────────────────────────────────────
  lock: {
    getStatus(documentId: string) {
      return request<{ locked: boolean; userId?: string; username?: string; expiresAt?: string; ttlSeconds?: number }>(
        `/documents/${documentId}/lock`,
      );
    },
    acquire(documentId: string) {
      return request<{ acquired: boolean; lock?: any }>(
        `/documents/${documentId}/lock`,
        { method: 'POST' },
      );
    },
    release(documentId: string) {
      return request<{ released: boolean }>(
        `/documents/${documentId}/lock`,
        { method: 'DELETE' },
      );
    },
    heartbeat(documentId: string) {
      return request<{ extended: boolean; ttlSeconds: number; expiresAt: string }>(
        `/documents/${documentId}/lock`,
        { method: 'PATCH' },
      );
    },
  },

  // ── AI API ──────────────────────────────────────────────────────────────
  ai: {
    getTokenStatus() {
      return request<{ configured: boolean; model?: string; provider?: string; updatedAt?: string }>(
        '/ai/token',
      );
    },
    saveToken(apiKey: string, model?: string, provider?: string) {
      return request<{ saved: boolean }>(
        '/ai/token',
        { method: 'POST', body: JSON.stringify({ apiKey, model, provider }) },
      );
    },
    deleteToken() {
      return request<{ deleted: boolean }>(
        '/ai/token',
        { method: 'DELETE' },
      );
    },
    getUsage() {
      return request<{ monthlyTokens: number; month: string }>(
        '/ai/usage',
      );
    },
    analyze(documentId: string, task: string, graphData?: any, input?: string) {
      return request<{ requestId: string; task: string; status: string; data?: any; error?: string }>(
        '/ai/analyze',
        { method: 'POST', body: JSON.stringify({ documentId, task, graphData, input }) },
      );
    },
  },

  // ── Templates API ───────────────────────────────────────────────────────
  templates: {
    list() {
      return request<any[]>('/templates');
    },
    my() {
      return request<any[]>('/templates/my');
    },
    get(id: string) {
      return request<any>(`/templates/${id}`);
    },
    create(payload: { name: string; type: string; graphData: any; description?: string; tags?: string[] }) {
      return request<any>('/templates', { method: 'POST', body: JSON.stringify(payload) });
    },
    update(id: string, payload: Record<string, unknown>) {
      return request<any>(`/templates/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
    },
    remove(id: string) {
      return request<any>(`/templates/${id}`, { method: 'DELETE' });
    },
    clone(id: string) {
      return request<any>(`/templates/${id}/clone`, { method: 'POST' });
    },
  },
};
