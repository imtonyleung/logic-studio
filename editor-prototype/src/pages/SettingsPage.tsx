/**
 * SettingsPage · BYOK 设置页
 *
 * 用户在此配置 LLM API Key（OpenAI 兼容接口）：
 * - 选择 provider（OpenAI / DeepSeek / 自定义）
 * - 填写 base URL（自定义时需要）
 * - 填写 API Key
 * - 选择模型
 * - 保存 / 删除
 */
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

interface ProviderInfo {
  provider: string;
  model: string;
  baseUrl: string;
  updatedAt?: string;
  usageCount: number;
}

export function SettingsPage() {
  const navigate = useNavigate();
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [loading, setLoading] = useState(true);

  // Form state
  const [provider, setProvider] = useState<'openai' | 'deepseek' | 'custom'>('openai');
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('gpt-4o-mini');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await api.ai.getTokenStatus();
      setProviders(data.providers ?? []);
    } catch (e) {
      setMsg({ type: 'error', text: `加载失败: ${(e as Error).message}` });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const handleSave = async () => {
    if (!apiKey.trim()) {
      setMsg({ type: 'error', text: '请输入 API Key' });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await api.ai.saveToken(apiKey.trim(), provider, baseUrl, model);
      setMsg({ type: 'success', text: '保存成功' });
      setApiKey('');
      loadStatus();
    } catch (e) {
      setMsg({ type: 'error', text: `保存失败: ${(e as Error).message}` });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: string) => {
    try {
      await api.ai.deleteToken(p);
      setMsg({ type: 'success', text: `已删除 ${p}` });
      loadStatus();
    } catch (e) {
      setMsg({ type: 'error', text: `删除失败: ${(e as Error).message}` });
    }
  };

  const presetProviders: Record<string, { baseUrl: string; model: string; suggestions: string[] }> = {
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', suggestions: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'] },
    deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', suggestions: ['deepseek-chat', 'deepseek-coder'] },
    custom: { baseUrl: '', model: '', suggestions: [] },
  };

  const updatePreset = (p: 'openai' | 'deepseek' | 'custom') => {
    setProvider(p);
    const cfg = presetProviders[p];
    setBaseUrl(cfg.baseUrl);
    setModel(cfg.model);
  };

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <button style={styles.backBtn} onClick={() => navigate('/')}>← 返回</button>
          <h1 style={styles.title}>AI 设置</h1>
        </div>

        {/* Existing providers */}
        {providers.length > 0 && (
          <div style={styles.section}>
            <h2 style={styles.sectionTitle}>已配置的 Provider</h2>
            {providers.map((p) => (
              <div key={p.provider} style={styles.providerCard}>
                <div style={styles.providerInfo}>
                  <span style={styles.providerName}>{p.provider}</span>
                  <span style={styles.providerDetail}>{p.model} @ {p.baseUrl}</span>
                  {p.updatedAt && <span style={styles.providerTime}>更新于 {new Date(p.updatedAt).toLocaleString('zh-CN')}</span>}
                </div>
                <button style={styles.deleteBtn} onClick={() => handleDelete(p.provider)}>删除</button>
              </div>
            ))}
          </div>
        )}

        {/* Add new */}
        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>添加 Provider</h2>
          <div style={styles.form}>
            <div style={styles.field}>
              <label style={styles.label}>Provider</label>
              <select style={styles.select} value={provider} onChange={(e) => updatePreset(e.target.value as any)}>
                <option value="openai">OpenAI</option>
                <option value="deepseek">DeepSeek</option>
                <option value="custom">自定义</option>
              </select>
            </div>
            {(provider === 'custom' || provider === 'deepseek') && (
              <div style={styles.field}>
                <label style={styles.label}>Base URL</label>
                <input
                  style={styles.input}
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.example.com/v1"
                />
              </div>
            )}
            <div style={styles.field}>
              <label style={styles.label}>API Key</label>
              <input
                style={styles.input}
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
              />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>模型</label>
              <div style={styles.modelRow}>
                <input
                  style={{ ...styles.input, flex: 1 }}
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="gpt-4o-mini"
                />
                {presetProviders[provider]?.suggestions.length > 0 && (
                  <select
                    style={styles.select}
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                  >
                    {presetProviders[provider]!.suggestions.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <button
              style={{ ...styles.saveBtn, ...(saving ? styles.saveBtnDisabled : {}) }}
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </div>

        {/* Message */}
        {msg && (
          <div style={{ ...styles.msg, background: msg.type === 'success' ? 'var(--lsd-sem-success-fill, #ECFDF5)' : 'var(--lsd-sem-security-fill, #FEF2F2)', color: msg.type === 'success' ? 'var(--lsd-sem-success, #10B981)' : 'var(--lsd-sem-security, #E5484D)' }}>
            {msg.text}
          </div>
        )}

        {/* Help */}
        <div style={styles.help}>
          <h3 style={styles.helpTitle}>使用说明</h3>
          <ul style={styles.helpList}>
            <li><strong>BYOK（Bring Your Own Key）</strong>：你的 API Key 仅存储在服务器数据库中，不会上传到第三方。</li>
            <li><strong>OpenAI 兼容接口</strong>：所有 Provider 需支持 OpenAI Chat Completions API 格式。</li>
            <li><strong>路由</strong>：</li>
            <ul style={styles.helpSubList}>
              <li><strong>Route A</strong>：上传文档（.txt/.md/.docx）→ AI 生成流程图</li>
              <li><strong>Route B</strong>：对现有图进行 AI 辅助修改</li>
              <li><strong>AI 审核</strong>：分析流程图完整性和规范性</li>
            </ul>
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
    maxWidth: 640,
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
    marginBottom: 32,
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
    marginBottom: 16,
    paddingBottom: 8,
    borderBottom: '2px solid var(--lsd-border-strong, #cbd5e1)',
  },
  providerCard: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '12px 16px',
    background: 'var(--lsd-bg, #f8fafc)',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-border, #e2e8f0)',
    marginBottom: 8,
  },
  providerInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  providerName: {
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--lsd-text, #1e293b)',
  },
  providerDetail: {
    fontSize: 12,
    color: 'var(--lsd-text-muted, #64748b)',
  },
  providerTime: {
    fontSize: 11,
    color: 'var(--lsd-text-muted, #94a3b8)',
  },
  deleteBtn: {
    fontSize: 12,
    padding: '4px 12px',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-sem-security, #E5484D)',
    background: 'transparent',
    color: 'var(--lsd-sem-security, #E5484D)',
    cursor: 'pointer',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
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
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-border, #e2e8f0)',
    fontSize: 14,
    color: 'var(--lsd-text, #1e293b)',
    background: 'var(--lsd-bg, #fff)',
    outline: 'none',
  },
  select: {
    padding: '10px 12px',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-border, #e2e8f0)',
    fontSize: 14,
    color: 'var(--lsd-text, #1e293b)',
    background: 'var(--lsd-bg, #fff)',
    outline: 'none',
    cursor: 'pointer',
  },
  modelRow: {
    display: 'flex',
    gap: 8,
  },
  saveBtn: {
    padding: '12px 24px',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: 'none',
    background: 'var(--lsd-accent, #5fb7c4)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    marginTop: 8,
  },
  saveBtnDisabled: {
    opacity: 0.6,
    cursor: 'not-allowed',
  },
  msg: {
    padding: '12px 16px',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    fontSize: 14,
    marginBottom: 16,
  },
  help: {
    padding: '20px',
    background: 'var(--lsd-bg-subtle, #f1f5f9)',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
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
