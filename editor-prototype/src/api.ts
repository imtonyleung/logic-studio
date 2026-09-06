/**
 * API client — 统一 fetch 封装，自动携带 JWT
 */

const API_BASE = '/api/v1';

interface AuthTokens {
  access_token: string;
  expires_in: string;
  user: { id: string; email: string; username?: string };
}

// 内部规范化结构（与 localStorage 约定一致）
interface NormalizedAuth {
  token: string;
  user: { id: string; email: string; username: string };
}

function getAuth(): NormalizedAuth | null {
  try {
    const raw = localStorage.getItem('logicstudio_auth');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setAuth(data: AuthTokens): NormalizedAuth {
  const normalized: NormalizedAuth = {
    token: data.access_token,
    user: {
      id: data.user.id,
      email: data.user.email,
      username: data.user.username || data.user.email.split('@')[0],
    },
  };
  localStorage.setItem('logicstudio_auth', JSON.stringify(normalized));
  return normalized;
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
      }).then((data) => setAuth(data));
    },
    register(email: string, username: string, password: string) {
      return fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, password }),
      }).then((r) => {
        if (!r.ok) return r.text().then((t) => Promise.reject(new Error(t)));
        return r.json() as Promise<AuthTokens>;
      }).then((data) => setAuth(data));
    },
    logout() { clearAuth(); },
    me() { return getAuth(); },
  },

  // ── Documents API ───────────────────────────────────────────────────────
  documents: {
    list(page = 1, limit = 20, search?: string) {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (search) params.set('search', search);
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(
        `/documents?${params.toString()}`,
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
    /** GET /api/documents/:id/versions — 版本历史（轻量列表，不含 content_json） */
    versions(id: string, limit = 20) {
      return request<any[]>(
        `/documents/${id}/versions?limit=${limit}`,
      );
    },
    /** GET /api/documents/:id/versions/:version — 单个版本完整内容（Delta 对比用） */
    versionDetail(id: string, version: number) {
      return request<any>(
        `/documents/${id}/versions/${version}`,
      );
    },
    /** PATCH /api/documents/:id/versions/:version/meta — 版本命名与标签（6.2.4） */
    setVersionMeta(id: string, version: number, meta: { label?: string | null; tags?: string[] }) {
      return request<any>(
        `/documents/${id}/versions/${version}/meta`,
        { method: 'PATCH', body: JSON.stringify(meta) },
      );
    },
    /** POST /api/documents/:id/rollback — 回滚到指定版本 */
    rollback(id: string, version: number) {
      return request<any>(
        `/documents/${id}/rollback`,
        { method: 'POST', body: JSON.stringify({ version }) },
      );
    },
    /** GET /api/documents/:id/audit — 操作审计日志（6.2.5） */
    auditLogs(id: string, limit = 100) {
      return request<any[]>(
        `/documents/${id}/audit?limit=${limit}`,
      );
    },
  },

  // ── Upload API（M5.1 MinIO 文件存储）────────────────────────────────────
  upload: {
    /** POST /api/upload/presign — 生成预签名上传 URL */
    presign(filename: string, mimetype?: string) {
      return request<{ url: string; key: string; method?: string }>(
        '/upload/presign',
        { method: 'POST', body: JSON.stringify({ filename, mimetype }) },
      );
    },
    /** GET /api/upload/:key — 获取下载 URL */
    downloadUrl(key: string) {
      return request<{ url: string }>(`/upload/${encodeURIComponent(key)}`);
    },
    /** DELETE /api/upload/:key — 删除文件 */
    remove(key: string) {
      return request<{ deleted: boolean }>(
        `/upload/${encodeURIComponent(key)}`,
        { method: 'DELETE' },
      );
    },
    /** 预签名直传：生成 URL 后 PUT 上传文件内容 */
    async putFile(file: File): Promise<{ key: string; url: string }> {
      const presigned = await this.presign(file.name, file.type);
      const res = await fetch(presigned.url, {
        method: presigned.method || 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!res.ok) throw new Error(`上传失败: ${res.status}`);
      return { key: presigned.key, url: presigned.url };
    },
  },

  // ── Search API（M5.2 全文搜索）──────────────────────────────────────────
  search: {
    documents(params: { q?: string; type?: string; tags?: string[]; page?: number; pageSize?: number }) {
      const sp = new URLSearchParams();
      if (params.q) sp.set('q', params.q);
      if (params.type) sp.set('type', params.type);
      if (params.tags?.length) sp.set('tags', params.tags.join(','));
      if (params.page) sp.set('page', String(params.page));
      if (params.pageSize) sp.set('pageSize', String(params.pageSize));
      const qs = sp.toString();
      return request<{ data: any[]; total: number; page: number; totalPages: number }>(
        `/search/documents${qs ? `?${qs}` : ''}`,
      );
    },
    content(documentId: string, query: string) {
      return request<{ results: any[]; total?: number }>(
        `/search/documents/${documentId}/content`,
        { method: 'POST', body: JSON.stringify({ query }) },
      );
    },
  },

  // ── Teams API（M5.3 权限模型·团队管理）──────────────────────────────────
  teams: {
    list() {
      return request<{ id: string; name: string; owner_id: string; created_at: string }[]>('/teams');
    },
    members(teamId: string) {
      return request<{ team_id: string; user_id: string; role: string; joined_at: string }[]>(
        `/teams/${teamId}/members`,
      );
    },
    addMember(teamId: string, userId: string, role: 'owner' | 'admin' | 'editor' | 'viewer') {
      return request<{ success: boolean }>(
        `/teams/${teamId}/members`,
        { method: 'POST', body: JSON.stringify({ user_id: userId, role }) },
      );
    },
    updateMemberRole(teamId: string, userId: string, role: 'owner' | 'admin' | 'editor' | 'viewer') {
      return request<{ success: boolean }>(
        `/teams/${teamId}/members/${userId}`,
        { method: 'PATCH', body: JSON.stringify({ role }) },
      );
    },
    removeMember(teamId: string, userId: string) {
      return request<{ success: boolean }>(
        `/teams/${teamId}/members/${userId}`,
        { method: 'DELETE' },
      );
    },
  },

  // ── Share API（分享链接）─────────────────────────────────────────────────
  shares: {
    create(payload: { document_id: string; access_level?: 'view' | 'edit'; expires_in_days?: number; password?: string }) {
      return request<{ share_key: string; share_url: string; access_level: string; expires_at?: string }>(
        '/shares',
        { method: 'POST', body: JSON.stringify(payload) },
      );
    },
    list() {
      return request<any[]>('/shares');
    },
    disable(shareKey: string) {
      return request<{ success: boolean }>(`/shares/${shareKey}`, { method: 'DELETE' });
    },
    view(shareKey: string) {
      return request<any>(`/shares/view/${shareKey}`);
    },
  },

  // ── Export API（导出）────────────────────────────────────────────────────
  export: {
    lsd(id: string) {
      return request<{ data: any; fileName?: string }>(`/export/${id}/lsd`);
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
    forceClear(documentId: string) {
      return request<{ cleared: boolean }>(
        `/documents/${documentId}/lock/force-clear`,
        { method: 'POST' },
      );
    },
  },

  // ── AI API ──────────────────────────────────────────────────────────────
  ai: {
    getTokenStatus() {
      return request<{ configured: boolean; providers?: Array<{ provider: string; model: string; baseUrl: string; isActive: boolean; updatedAt?: string; usageCount: number }> }>(
        '/ai/token',
      );
    },
    /**
     * 保存一条 LLM 连接配置（按 name 同名覆盖 / upsert，保存后自动置为「使用中」）。
     * @param name 连接命名（自由文本，如「我的主力模型」），留空后端默认「我的模型」
     * @param apiKey 留空 = 编辑已有配置时保留旧 Key（新配置留空会报错）
     */
    saveToken(apiKey: string, name: string, baseUrl: string, model: string) {
      return request<{ saved: boolean; provider: string; model: string }>(
        '/ai/token',
        { method: 'POST', body: JSON.stringify({ apiKey, name, baseUrl, model }) },
      );
    },
    /** 测试 API Key 连通性（不落库）—— 命名与连通无关，只需 baseUrl+model+key（OpenAI 兼容）。 */
    testToken(apiKey: string, baseUrl: string, model: string) {
      return request<{ ok: boolean; provider: string; model: string; latencyMs: number }>(
        '/ai/token/test',
        { method: 'POST', body: JSON.stringify({ apiKey, baseUrl, model }) },
      );
    },
    /** 拉取 OpenAI 兼容 /models 列表（供表单「拉取模型」按钮） */
    fetchModels(baseUrl: string, apiKey: string) {
      return request<{ models: string[] }>(
        '/ai/token/models',
        { method: 'POST', body: JSON.stringify({ baseUrl, apiKey }) },
      );
    },
    /** 把指定连接设为「使用中」（列表「启用」） */
    activateToken(name: string) {
      return request<{ activated: boolean; provider: string }>(
        `/ai/token/${encodeURIComponent(name)}/activate`,
        { method: 'POST' },
      );
    },
    deleteToken(name: string) {
      return request<{ deleted: boolean }>(
        `/ai/token/${encodeURIComponent(name)}`,
        { method: 'DELETE' },
      );
    },
    /** POST /api/v1/ai/import/upload — Route A: 文件上传 → AI 出图 */
    async importFile(file: File): Promise<{ success: boolean; data?: any; error?: string }> {
      const formData = new FormData();
      formData.append('file', file);
      const auth = getAuth();
      const res = await fetch(`${API_BASE}/ai/import/upload`, {
        method: 'POST',
        headers: auth ? { Authorization: `Bearer ${auth.token}` } : {},
        body: formData,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`AI 导入失败 ${res.status}: ${text}`);
      }
      return res.json() as Promise<{ success: boolean; data?: any; error?: string }>;
    },
    /** POST /api/v1/ai/route-b — Route B: 整图修改 */
    routeB(graphData: any, instruction: string) {
      return request<{ success: boolean; data?: any; error?: string; usage?: { promptTokens: number; completionTokens: number; totalTokens: number } }>(
        '/ai/route-b',
        { method: 'POST', body: JSON.stringify({ graphData, instruction }) },
      );
    },
    /** POST /api/v1/ai/audit — AI 审核 */
    audit(graphData: any) {
      return request<{ success: boolean; data?: { issues: any[]; summary: any; suggestions: string[] }; error?: string; usage?: any }>(
        '/ai/audit',
        { method: 'POST', body: JSON.stringify({ graphData }) },
      );
    },
    /** POST /api/v1/ai/chat — AI 对话 */
    chat(conversationId: string, message: string, graphContext?: any) {
      return request<{ success: boolean; data?: string; conversationId?: string; error?: string; usage?: any }>(
        '/ai/chat',
        { method: 'POST', body: JSON.stringify({ mode: 'chat', conversationId, message, graphContext }) },
      );
    },
    /** POST /api/v1/ai/refine — 携带质检 issues 清单让 AI 有界重生成 */
    refine(graphData: any, issues: Array<{ code: string; severity: string; message: string }>, previousAttempts?: number) {
      return request<{ success: boolean; data?: any; error?: string; usage?: any }>(
        '/ai/refine',
        { method: 'POST', body: JSON.stringify({ graphData, issues, previousAttempts }) },
      );
    },
    /** GET /api/v1/ai/conversations — 对话历史 */
    conversations() {
      return request<any[]>('/ai/conversations');
    },
    /** DELETE /api/v1/ai/conversations/:id */
    deleteConversation(id: string) {
      return request<{ deleted: boolean }>(`/ai/conversations/${id}`, { method: 'DELETE' });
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
