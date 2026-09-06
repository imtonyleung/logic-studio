/**
 * SettingsPage · LLM 设置页（1:1 借鉴金鳞池 llm-modal 生产形态的页面版，2026-09-06）
 *
 * - 已存连接列表：使用中/备用 tag + 名称 · BaseURL · 模型，支持 编辑 / 启用 / 删除
 * - 表单：名称（自由命名）+ Base URL + API Key（小眼睛切换）+ 模型（datalist + 拉取模型）
 * - 无 Provider / 模型下拉穷举 —— 协议统一 OpenAI Chat Completions 兼容端点
 * - 必须先「测试连接」通过才能保存；编辑已存配置且不改字段时免重测（Key 留空 = 保留）
 * - 推荐方向（用户拍板）：画图软件需要识图能力 —— 示例指向视觉模型（gpt-4o / qwen-vl / glm-4v）
 */
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

interface LlmConnection {
  provider: string; // 连接命名
  model: string;
  baseUrl: string;
  isActive: boolean;
  updatedAt?: string;
  usageCount: number;
}

type Msg = { type: 'success' | 'error' | 'info'; text: string } | null;

/** 小眼睛 SVG */
function EyeIcon({ off }: { off?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {off ? (
        <>
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 8 10 8a13.16 13.16 0 0 1-1.67 2.68" />
          <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 8 10 8a9.74 9.74 0 0 0 5.39-1.61" />
          <line x1="2" y1="2" x2="22" y2="22" />
          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
        </>
      ) : (
        <>
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

export function SettingsPage() {
  const navigate = useNavigate();
  const [list, setList] = useState<LlmConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<LlmConnection | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState('');
  const [modelOptions, setModelOptions] = useState<string[]>([]);
  const [modelHint, setModelHint] = useState('');

  const [fetching, setFetching] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tested, setTested] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await api.ai.getTokenStatus();
      setList(data.providers ?? []);
    } catch (e) {
      setMsg({ type: 'error', text: `加载失败: ${(e as Error).message}` });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const resetForm = () => {
    setEditing(null);
    setName('');
    setBaseUrl('');
    setApiKey('');
    setShowKey(false);
    setModel('');
    setModelOptions([]);
    setModelHint('');
    setTested(false);
    setMsg(null);
  };

  /** 任一字段变更 → 测试结果作废 + 清提示（编辑已存配置也同规则：动了就必须重测） */
  const onFieldChange = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setTested(false);
    setMsg(null);
    setModelHint('');
  };

  // ── 列表操作 ─────────────────────────────────────────────────────

  /** 编辑：回填名称/BaseURL/模型；Key 留空 = 保留；不改动字段可免重测直接保存（金鳞池行为） */
  const beginEdit = (conn: LlmConnection) => {
    setEditing(conn);
    setName(conn.provider);
    setBaseUrl(conn.baseUrl || '');
    setModel(conn.model || '');
    setApiKey('');
    setShowKey(false);
    setModelOptions([]);
    setModelHint('');
    setTested(true);
    setMsg({ type: 'info', text: `正在编辑「${conn.provider}」：API Key 留空则保持不变，字段未改动可直接保存` });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activate = async (conn: LlmConnection) => {
    try {
      await api.ai.activateToken(conn.provider);
      setMsg({ type: 'success', text: `✅ 已切换使用「${conn.provider}」` });
      loadStatus();
    } catch (e) {
      setMsg({ type: 'error', text: `启用失败: ${(e as Error).message}` });
    }
  };

  const remove = async (conn: LlmConnection) => {
    if (!confirm(`删除配置「${conn.provider}」？`)) return;
    try {
      await api.ai.deleteToken(conn.provider);
      if (editing?.provider === conn.provider) resetForm();
      else setMsg({ type: 'success', text: `已删除「${conn.provider}」` });
      loadStatus();
    } catch (e) {
      setMsg({ type: 'error', text: `删除失败: ${(e as Error).message}` });
    }
  };

  // ── 表单操作 ─────────────────────────────────────────────────────

  const fetchModels = async () => {
    const url = baseUrl.trim().replace(/\/+$/, '');
    const key = apiKey.trim();
    if (!url || !key) { setMsg({ type: 'error', text: '请先填写 Base URL 和 API Key 再拉取模型' }); return; }
    setFetching(true);
    setMsg({ type: 'info', text: '⏳ 拉取模型列表中...' });
    try {
      const d = await api.ai.fetchModels(url, key);
      const models = d.models || [];
      if (models.length) {
        setModelOptions(models);
        if (models.length === 1) { setModel(models[0]); setTested(false); setMsg(null); }
        setModelHint(`获取到 ${models.length} 个模型，可从下拉选择或手动输入`);
        setMsg({ type: 'success', text: '✅ 获取模型成功' });
      } else {
        setModelOptions([]);
        setModelHint('');
        setMsg({ type: 'error', text: '未获取到模型，请检查地址 / Key 是否正确' });
      }
    } catch (e) {
      setModelOptions([]);
      setModelHint('');
      setMsg({ type: 'error', text: `拉取失败: ${(e as Error).message}` });
    } finally {
      setFetching(false);
    }
  };

  const handleTest = async () => {
    const key = apiKey.trim();
    const url = baseUrl.trim().replace(/\/+$/, '');
    const m = model.trim();
    if (!key) { setMsg({ type: 'error', text: '请先填入 API Key（编辑保留旧 Key 时无需重测，可直接保存）' }); return; }
    if (!url) { setMsg({ type: 'error', text: '请先填入 Base URL' }); return; }
    if (!m) { setMsg({ type: 'error', text: '请先填入模型名' }); return; }
    setTesting(true);
    setMsg(null);
    try {
      const r = await api.ai.testToken(key, url, m);
      setTested(true);
      setMsg({ type: 'success', text: `✅ 连接成功（${r.latencyMs}ms）—— 测试已通过，可以保存了` });
    } catch (e) {
      setTested(false);
      setMsg({ type: 'error', text: `❌ 测试失败: ${(e as Error).message || '无法连接'}` });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (!tested) {
      setMsg({ type: 'error', text: '请先点击「测试连接」，测试通过后才能保存' });
      return;
    }
    if (!baseUrl.trim() || !model.trim()) {
      setMsg({ type: 'error', text: '请填写 Base URL 和模型名' });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await api.ai.saveToken(apiKey.trim(), name.trim(), baseUrl.trim().replace(/\/+$/, ''), model.trim());
      setMsg({ type: 'success', text: '✅ 已保存并启用' });
      resetForm();
      loadStatus();
    } catch (e) {
      setMsg({ type: 'error', text: `保存失败: ${(e as Error).message}` });
    } finally {
      setSaving(false);
    }
  };

  const msgBg =
    msg?.type === 'success' ? 'var(--lsd-sem-success-fill, #ECFDF5)'
    : msg?.type === 'error' ? 'var(--lsd-sem-security-fill, #FEF2F2)'
    : 'var(--lsd-bg-subtle, #f1f5f9)';
  const msgColor =
    msg?.type === 'success' ? 'var(--lsd-sem-success, #10B981)'
    : msg?.type === 'error' ? 'var(--lsd-sem-security, #E5484D)'
    : 'var(--lsd-text-muted, #64748b)';

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <button style={styles.backBtn} onClick={() => navigate('/')}>← 返回</button>
          <h1 style={styles.title}>AI 设置</h1>
        </div>

        {loading ? (
          <div style={styles.loading}>加载中...</div>
        ) : (
          <>
            {/* 已存配置列表 */}
            <div style={styles.section}>
              <h2 style={styles.sectionTitle}>已配置的连接</h2>
              {list.length === 0 ? (
                <div style={styles.listEmpty}>尚未配置 LLM</div>
              ) : (
                list.map((s) => (
                  <div key={s.provider} style={styles.providerCard}>
                    <div style={styles.providerInfo}>
                      <div style={styles.providerTop}>
                        <span style={{
                          ...styles.tag,
                          background: s.isActive ? 'var(--lsd-sem-success-fill, #eaf3de)' : 'var(--lsd-bg-subtle, #eef1f5)',
                          color: s.isActive ? 'var(--lsd-sem-success, #3b6d11)' : 'var(--lsd-text-muted, #64748b)',
                        }}>
                          {s.isActive ? '使用中' : '备用'}
                        </span>
                        <span style={styles.providerName}>{s.provider}</span>
                      </div>
                      <div style={styles.providerDetail}>{s.model} @ {s.baseUrl}</div>
                      {s.updatedAt && <div style={styles.providerTime}>更新于 {new Date(s.updatedAt).toLocaleString('zh-CN')}</div>}
                    </div>
                    <div style={styles.providerActions}>
                      {!s.isActive && (
                        <button style={styles.linkBtn} onClick={() => activate(s)}>启用</button>
                      )}
                      <button style={{ ...styles.linkBtn, color: 'var(--lsd-accent, #5fb7c4)' }} onClick={() => beginEdit(s)}>编辑</button>
                      <button style={{ ...styles.linkBtn, color: 'var(--lsd-sem-security, #E5484D)' }} onClick={() => remove(s)}>删除</button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* 新增 / 编辑表单 */}
            <div style={styles.section}>
              <h2 style={styles.sectionTitle}>{editing ? `编辑「${editing.provider}」` : (list.length ? '添加连接' : '添加第一个连接')}</h2>
              <div style={styles.form}>
                <div style={styles.field}>
                  <label style={styles.label}>名称</label>
                  <input
                    style={styles.input}
                    value={name}
                    onChange={(e) => onFieldChange(setName)(e.target.value)}
                    placeholder="例如：我的主力视觉模型（留空默认「我的模型」）"
                    maxLength={50}
                  />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Base URL</label>
                  <input
                    style={styles.input}
                    value={baseUrl}
                    onChange={(e) => onFieldChange(setBaseUrl)(e.target.value)}
                    placeholder="https://api.openai.com/v1"
                  />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>API Key</label>
                  <div style={styles.keyRow}>
                    <input
                      style={{ ...styles.input, flex: 1, paddingRight: 44 }}
                      type={showKey ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(e) => onFieldChange(setApiKey)(e.target.value)}
                      placeholder={editing ? 'sk-...（留空保持不变）' : 'sk-...'}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      style={styles.eyeBtn}
                      title={showKey ? '隐藏 API Key' : '显示 API Key'}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                    >
                      <EyeIcon off={showKey} />
                    </button>
                  </div>
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>模型</label>
                  <div style={styles.modelRow}>
                    <input
                      style={{ ...styles.input, flex: 1 }}
                      list="settings-llm-model-options"
                      value={model}
                      onChange={(e) => onFieldChange(setModel)(e.target.value)}
                      placeholder="gpt-4o / qwen-vl-max / glm-4v（建议视觉模型）"
                      autoComplete="off"
                    />
                    <datalist id="settings-llm-model-options">
                      {modelOptions.map((m) => <option key={m} value={m} />)}
                    </datalist>
                    <button
                      type="button"
                      style={{ ...styles.ghostBtn, ...(fetching ? styles.saveBtnDisabled : {}) }}
                      onClick={fetchModels}
                      disabled={fetching}
                    >
                      {fetching ? '拉取中...' : '拉取模型'}
                    </button>
                  </div>
                  {modelHint && <div style={styles.modelHint}>{modelHint}</div>}
                </div>

                {/* Message */}
                {msg && (
                  <div style={{ ...styles.msg, background: msgBg, color: msgColor }}>
                    {msg.text}
                  </div>
                )}

                <div style={styles.btnRow}>
                  <button
                    style={{ ...styles.testBtn, ...(testing ? styles.saveBtnDisabled : {}) }}
                    onClick={handleTest}
                    disabled={testing}
                  >
                    {testing ? '⏳ 测试连接中...' : '测试连接'}
                  </button>
                  <button
                    style={{ ...styles.saveBtn, ...(saving ? styles.saveBtnDisabled : {}) }}
                    onClick={handleSave}
                    disabled={saving}
                  >
                    {saving ? '保存中...' : editing ? '保存修改' : '保存'}
                  </button>
                </div>
                <div style={styles.formHint}>
                  测试通过才能保存；修改任何字段后需重新测试。{editing ? 'API Key 留空则保持不变。' : ''}
                </div>
                {editing && (
                  <div style={{ textAlign: 'center' as const }}>
                    <button style={styles.cancelBtn} onClick={resetForm}>取消编辑</button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Help */}
        <div style={styles.help}>
          <h3 style={styles.helpTitle}>使用说明</h3>
          <ul style={styles.helpList}>
            <li><strong>OpenAI 兼容接口</strong>：Base URL 指向任意支持 OpenAI 的服务（OpenAI / 通义 / 智谱 / 硅基流动 / 自建网关…），名字随便起，测试通过即可用。</li>
            <li><strong>画图软件建议视觉模型</strong>：AI 审核 / 改图 / 未来的手绘识图需要看懂图，请优先选择具备识图能力的多模态模型（如 gpt-4o / qwen-vl / glm-4v 系列）。</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    background: 'var(--lsd-bg, #f8fafc)',
    padding: '40px 20px',
  },
  container: {
    maxWidth: 680,
    margin: '0 auto',
    background: 'var(--lsd-panel-solid, #fff)',
    borderRadius: 'var(--lsd-radius-md, 12px)',
    boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
    border: '1px solid var(--lsd-border, #e2e8f0)',
    padding: '32px',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    marginBottom: 24,
  },
  backBtn: {
    background: 'none',
    border: 'none',
    fontSize: 14,
    color: 'var(--lsd-text-muted, #64748b)',
    cursor: 'pointer',
    padding: 0,
  },
  title: {
    fontSize: 24,
    fontWeight: 700,
    color: 'var(--lsd-text, #1e293b)',
    margin: 0,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 600,
    color: 'var(--lsd-text, #1e293b)',
    marginBottom: 14,
    paddingBottom: 8,
    borderBottom: '2px solid var(--lsd-border-strong, #cbd5e1)',
  },
  loading: {
    padding: '40px 0',
    textAlign: 'center' as const,
    color: 'var(--lsd-text-muted, #64748b)',
  },
  listEmpty: {
    fontSize: 12,
    color: 'var(--lsd-text-muted, #94a3b8)',
  },
  providerCard: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: '12px 16px',
    background: 'var(--lsd-bg, #f8fafc)',
    borderRadius: 8,
    border: '1px solid var(--lsd-border, #e2e8f0)',
    marginBottom: 8,
  },
  providerInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    minWidth: 0,
  },
  providerTop: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  tag: {
    fontSize: 11,
    padding: '1px 8px',
    borderRadius: 999,
    flexShrink: 0,
  },
  providerName: {
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--lsd-text, #1e293b)',
    wordBreak: 'break-all' as const,
  },
  providerDetail: {
    fontSize: 12,
    color: 'var(--lsd-text-muted, #64748b)',
    wordBreak: 'break-all' as const,
  },
  providerTime: {
    fontSize: 11,
    color: 'var(--lsd-text-muted, #94a3b8)',
  },
  providerActions: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 4,
    flexShrink: 0,
  },
  linkBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontSize: 12,
    color: 'var(--lsd-text-muted, #64748b)',
    padding: '2px 4px',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: 500,
    color: 'var(--lsd-text-muted, #64748b)',
  },
  input: {
    padding: '10px 12px',
    borderRadius: 8,
    border: '1px solid var(--lsd-border, #d1d9e6)',
    fontSize: 14,
    color: 'var(--lsd-text, #1e293b)',
    background: 'var(--lsd-bg, #fff)',
    outline: 'none',
    boxSizing: 'border-box' as const,
  },
  keyRow: {
    position: 'relative' as const,
    display: 'flex',
    alignItems: 'center',
  },
  eyeBtn: {
    position: 'absolute' as const,
    right: 6,
    top: '50%',
    transform: 'translateY(-50%)',
    width: 32,
    height: 32,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    background: 'transparent',
    color: 'var(--lsd-text-muted, #94a3b8)',
    cursor: 'pointer',
    borderRadius: 6,
  },
  modelRow: {
    display: 'flex',
    gap: 6,
    alignItems: 'center',
  },
  ghostBtn: {
    padding: '10px 12px',
    border: '1px solid var(--lsd-border, #d1d9e6)',
    background: 'var(--lsd-bg, #fff)',
    color: 'var(--lsd-text, #1e293b)',
    borderRadius: 8,
    cursor: 'pointer',
    fontSize: 13,
    whiteSpace: 'nowrap' as const,
  },
  modelHint: {
    fontSize: 12,
    color: 'var(--lsd-text-muted, #94a3b8)',
  },
  msg: {
    padding: '12px 14px',
    borderRadius: 8,
    fontSize: 13,
    wordBreak: 'break-all' as const,
  },
  btnRow: {
    display: 'flex',
    gap: 10,
  },
  testBtn: {
    flex: 1,
    padding: '11px 12px',
    borderRadius: 8,
    border: '1px solid var(--lsd-accent, #5fb7c4)',
    background: 'transparent',
    color: 'var(--lsd-accent, #5fb7c4)',
    fontSize: 14,
    cursor: 'pointer',
  },
  saveBtn: {
    flex: 1,
    padding: '11px 12px',
    borderRadius: 8,
    border: 'none',
    background: 'var(--lsd-accent, #5fb7c4)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  saveBtnDisabled: {
    opacity: 0.6,
    cursor: 'not-allowed',
  },
  cancelBtn: {
    marginTop: 4,
    background: 'none',
    border: 'none',
    fontSize: 13,
    color: 'var(--lsd-text-muted, #64748b)',
    cursor: 'pointer',
    padding: '6px 12px',
  },
  formHint: {
    fontSize: 12,
    color: 'var(--lsd-text-muted, #94a3b8)',
    textAlign: 'center' as const,
    lineHeight: 1.6,
  },
  help: {
    padding: '20px',
    background: 'var(--lsd-bg-subtle, #f1f5f9)',
    borderRadius: 8,
    border: '1px solid var(--lsd-border, #e2e8f0)',
  },
  helpTitle: {
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--lsd-text, #1e293b)',
    marginBottom: 12,
  },
  helpList: {
    margin: 0,
    paddingLeft: 20,
    fontSize: 13,
    color: 'var(--lsd-text-muted, #64748b)',
    lineHeight: 1.8,
  },
  helpSubList: {
    margin: '8px 0 0 0',
    paddingLeft: 16,
  },
};

export default SettingsPage;
