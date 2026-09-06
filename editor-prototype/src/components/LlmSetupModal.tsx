/**
 * LlmSetupModal · LLM 配置弹窗（1:1 借鉴金鳞池 llm-modal 生产形态，2026-09-06）
 *
 * 结构（金鳞池母版 + 用户两点增强）：
 * - 已存配置列表：使用中/备用 tag + 名称 · BaseURL · 模型，支持 编辑 / 删除 / 启用
 * - 表单：名称（增强：自由命名）+ Base URL + API Key（增强：小眼睛切换）+ 模型（datalist + 拉取模型）
 * - 无 Provider / 模型下拉穷举 —— 协议统一 OpenAI Chat Completions 兼容端点
 * - 必须先「测试连接」通过才能保存；编辑已存配置且不改字段时免重测（Key 留空 = 保留）
 * - 强制语义（required）：无 ✕、遮罩点击不关 —— 保存 / 启用成功后放行进入系统
 *
 * 推荐方向（用户拍板）：画图软件需要识图能力 —— 示例指向视觉模型（gpt-4o / qwen-vl / glm-4v），不推荐纯文本模型。
 */
import React, { useEffect, useState } from 'react';
import { api } from '../api';

interface Props {
  isOpen: boolean;
  /** 配置完成（保存成功 或 启用备用配置）后回调（父组件关闭引导） */
  onComplete: () => void;
}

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

export function LlmSetupModal({ isOpen, onComplete }: Props) {
  const [list, setList] = useState<LlmConnection[]>([]);
  const [editing, setEditing] = useState<LlmConnection | null>(null);

  // Form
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

  useEffect(() => {
    if (!isOpen) return;
    resetForm();
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const loadList = async () => {
    try {
      const r = await api.ai.getTokenStatus();
      setList(r.providers ?? []);
    } catch {
      setList([]);
    }
  };

  const setMsgSafe = (m: Msg) => setMsg(m);

  /** 任一字段变更 → 测试结果作废 + 清提示（编辑已存配置也同规则：动了就必须重测） */
  const onFieldChange = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setTested(false);
    setMsg(null);
    setModelHint('');
  };

  // ── 已存配置列表操作 ──────────────────────────────────────────────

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
    setMsgSafe({ type: 'info', text: `正在编辑「${conn.provider}」：API Key 留空则保持不变，字段未改动可直接保存` });
  };

  /** 启用备用配置 → 立即放行（已配置可用） */
  const activate = async (conn: LlmConnection) => {
    try {
      await api.ai.activateToken(conn.provider);
      setMsgSafe({ type: 'success', text: `✅ 已切换使用「${conn.provider}」` });
      setTimeout(() => { onComplete(); }, 400);
    } catch (e) {
      setMsgSafe({ type: 'error', text: `启用失败: ${(e as Error).message}` });
    }
  };

  const remove = async (conn: LlmConnection) => {
    if (!confirm(`删除配置「${conn.provider}」？`)) return;
    try {
      await api.ai.deleteToken(conn.provider);
      if (editing?.provider === conn.provider) resetForm();
      else setMsgSafe({ type: 'info', text: `已删除「${conn.provider}」` });
      loadList();
    } catch (e) {
      setMsgSafe({ type: 'error', text: `删除失败: ${(e as Error).message}` });
    }
  };

  // ── 表单操作 ──────────────────────────────────────────────────────

  const fetchModels = async () => {
    const url = baseUrl.trim().replace(/\/+$/, '');
    const key = apiKey.trim();
    if (!url || !key) { setMsgSafe({ type: 'error', text: '请先填写 Base URL 和 API Key 再拉取模型' }); return; }
    setFetching(true);
    setMsgSafe({ type: 'info', text: '⏳ 拉取模型列表中...' });
    try {
      const d = await api.ai.fetchModels(url, key);
      const models = d.models || [];
      if (models.length) {
        setModelOptions(models);
        if (models.length === 1) { setModel(models[0]); setTested(false); setMsg(null); }
        setModelHint(`获取到 ${models.length} 个模型，可从下拉选择或手动输入`);
        setMsgSafe({ type: 'success', text: '✅ 获取模型成功' });
      } else {
        setModelOptions([]);
        setModelHint('');
        setMsgSafe({ type: 'error', text: '未获取到模型，请检查地址 / Key 是否正确' });
      }
    } catch (e) {
      setModelOptions([]);
      setModelHint('');
      setMsgSafe({ type: 'error', text: `拉取失败: ${(e as Error).message}` });
    } finally {
      setFetching(false);
    }
  };

  const handleTest = async () => {
    const key = apiKey.trim();
    const url = baseUrl.trim().replace(/\/+$/, '');
    const m = model.trim();
    if (!key) { setMsgSafe({ type: 'error', text: '请先填入 API Key（编辑保留旧 Key 时无需重测，可直接保存）' }); return; }
    if (!url) { setMsgSafe({ type: 'error', text: '请先填入 Base URL' }); return; }
    if (!m) { setMsgSafe({ type: 'error', text: '请先填入模型名' }); return; }
    setTesting(true);
    setMsg(null);
    try {
      const r = await api.ai.testToken(key, url, m);
      setTested(true);
      setMsgSafe({ type: 'success', text: `✅ 连接成功（${r.latencyMs}ms）—— 测试已通过，可以保存了` });
    } catch (e) {
      setTested(false);
      setMsgSafe({ type: 'error', text: `❌ 测试失败: ${(e as Error).message || '无法连接'}` });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (!tested) {
      setMsgSafe({ type: 'error', text: '请先点击「测试连接」，测试通过后才能保存' });
      return;
    }
    if (!baseUrl.trim() || !model.trim()) {
      setMsgSafe({ type: 'error', text: '请填写 Base URL 和模型名' });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await api.ai.saveToken(apiKey.trim(), name.trim(), baseUrl.trim().replace(/\/+$/, ''), model.trim());
      setMsgSafe({ type: 'success', text: '✅ 已保存并启用' });
      setTimeout(() => { onComplete(); }, 600);
    } catch (e) {
      setMsgSafe({ type: 'error', text: `保存失败: ${(e as Error).message}` });
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const msgBg =
    msg?.type === 'success' ? 'var(--lsd-sem-success-fill, #ECFDF5)'
    : msg?.type === 'error' ? 'var(--lsd-sem-security-fill, #FEF2F2)'
    : 'var(--lsd-bg-subtle, #f1f5f9)';
  const msgColor =
    msg?.type === 'success' ? 'var(--lsd-sem-success, #10B981)'
    : msg?.type === 'error' ? 'var(--lsd-sem-security, #E5484D)'
    : 'var(--lsd-text-muted, #64748b)';

  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>
        {/* Header（强制模式：无 ✕、遮罩点击不关） */}
        <h3 style={styles.title}>配置 LLM 连接</h3>
        <div style={{ ...styles.sub, color: '#a32d2d' }}>
          系统要求：必须完成 LLM 配置并通过测试，才能使用系统（AI 出图 / 指令改图 / AI 审核 都依赖它）
        </div>

        {/* 已存配置列表 */}
        <div style={styles.listBox}>
          {list.length === 0 ? (
            <div style={styles.listEmpty}>尚未配置 LLM</div>
          ) : (
            list.map((s) => (
              <div key={s.provider} style={styles.listRow}>
                <span style={{
                  ...styles.tag,
                  background: s.isActive ? 'var(--lsd-sem-success-fill, #eaf3de)' : 'var(--lsd-bg-subtle, #eef1f5)',
                  color: s.isActive ? 'var(--lsd-sem-success, #3b6d11)' : 'var(--lsd-text-muted, #64748b)',
                }}>
                  {s.isActive ? '使用中' : '备用'}
                </span>
                <span style={styles.rowMain}><b>{s.provider}</b> · {s.baseUrl || ''} · {s.model || ''}</span>
                <span style={{ flex: 1 }} />
                {!s.isActive && (
                  <button style={styles.linkBtn} onClick={() => activate(s)}>启用</button>
                )}
                <button style={{ ...styles.linkBtn, color: 'var(--lsd-accent, #5fb7c4)' }} onClick={() => beginEdit(s)}>编辑</button>
                <button style={{ ...styles.linkBtn, color: 'var(--lsd-sem-security, #E5484D)' }} onClick={() => remove(s)}>删除</button>
              </div>
            ))
          )}
        </div>

        {/* 表单 */}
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
                autoFocus={!editing}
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
                list="llm-model-options"
                value={model}
                onChange={(e) => onFieldChange(setModel)(e.target.value)}
                placeholder="gpt-4o / qwen-vl-max / glm-4v（建议视觉模型）"
                autoComplete="off"
              />
              <datalist id="llm-model-options">
                {modelOptions.map((m) => <option key={m} value={m} />)}
              </datalist>
              <button
                type="button"
                style={{ ...styles.ghostBtn, ...(fetching ? styles.btnDisabled : {}) }}
                onClick={fetchModels}
                disabled={fetching}
              >
                {fetching ? '拉取中...' : '拉取模型'}
              </button>
            </div>
            {modelHint && <div style={styles.modelHint}>{modelHint}</div>}
          </div>
        </div>

        {/* Message */}
        {msg && (
          <div style={{ ...styles.msg, background: msgBg, color: msgColor }}>
            {msg.text}
          </div>
        )}

        {/* Actions */}
        <div style={styles.actions}>
          <button style={{ ...styles.testBtn, ...(testing ? styles.btnDisabled : {}) }} onClick={handleTest} disabled={testing}>
            {testing ? '⏳ 测试连接中...' : '测试连接'}
          </button>
          <button style={{ ...styles.saveBtn, ...(saving ? styles.btnDisabled : {}) }} onClick={handleSave} disabled={saving}>
            {saving ? '保存中...' : '保存'}
          </button>
        </div>
        <div style={styles.hint}>测试通过才能保存；修改任何字段后需重新测试。</div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 9999,
    background: 'rgba(15, 23, 42, 0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backdropFilter: 'blur(2px)',
  },
  modal: {
    width: 560,
    maxWidth: 'calc(100vw - 40px)',
    maxHeight: 'calc(100vh - 80px)',
    overflowY: 'auto',
    background: 'var(--lsd-panel-solid, #fff)',
    borderRadius: 'var(--lsd-radius-md, 14px)',
    boxShadow: '0 24px 64px rgba(0,0,0,0.2)',
    border: '1px solid var(--lsd-border, #e2e8f0)',
    padding: '22px 26px',
  },
  title: {
    margin: '0 0 6px',
    fontSize: 17,
    fontWeight: 700,
    color: 'var(--lsd-text, #1e293b)',
  },
  sub: {
    fontSize: 13,
    marginBottom: 14,
    lineHeight: 1.6,
  },
  listBox: {
    marginBottom: 14,
  },
  listEmpty: {
    fontSize: 12,
    color: 'var(--lsd-text-muted, #94a3b8)',
  },
  listRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '6px 0',
    borderBottom: '1px dashed var(--lsd-border, #e2e8f0)',
    fontSize: 13,
  },
  tag: {
    fontSize: 11,
    padding: '1px 8px',
    borderRadius: 999,
    flexShrink: 0,
  },
  rowMain: {
    color: 'var(--lsd-text, #1e293b)',
    wordBreak: 'break-all' as const,
    minWidth: 0,
  },
  linkBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontSize: 12,
    color: 'var(--lsd-text-muted, #64748b)',
    padding: '2px 4px',
    flexShrink: 0,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  label: {
    fontSize: 13,
    color: 'var(--lsd-text-muted, #475569)',
  },
  input: {
    padding: '8px 10px',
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
    padding: '8px 12px',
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
    marginTop: 2,
  },
  msg: {
    padding: '10px 12px',
    borderRadius: 8,
    fontSize: 13,
    margin: '8px 0',
    wordBreak: 'break-all' as const,
    minHeight: 18,
  },
  actions: {
    display: 'flex',
    gap: 8,
  },
  testBtn: {
    flex: 1,
    padding: '9px 12px',
    borderRadius: 8,
    border: '1px solid var(--lsd-accent, #5fb7c4)',
    background: 'transparent',
    color: 'var(--lsd-accent, #5fb7c4)',
    fontSize: 14,
    cursor: 'pointer',
  },
  saveBtn: {
    flex: 1,
    padding: '9px 12px',
    borderRadius: 8,
    border: 'none',
    background: 'var(--lsd-accent, #5fb7c4)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  btnDisabled: {
    opacity: 0.55,
    cursor: 'not-allowed',
  },
  hint: {
    marginTop: 10,
    fontSize: 12,
    color: 'var(--lsd-text-muted, #94a3b8)',
    textAlign: 'center' as const,
  },
};

export default LlmSetupModal;
