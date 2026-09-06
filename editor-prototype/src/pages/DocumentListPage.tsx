import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { EmptyState } from '../components/EmptyState';
import { ImportModal } from '../components/ImportModal';
import { TemplateModal } from '../components/TemplateModal';
import { LlmSetupModal } from '../components/LlmSetupModal';

type Doc = {
  id: string;
  title: string;
  description?: string;
  type: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  lock?: { locked: boolean; lockedBy?: string; lockedByUsername?: string; expiresAt?: string };
};

function formatDate(s: string) {
  if (!s) return '-';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function DocumentListPage() {
  const navigate = useNavigate();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [searchTimer, setSearchTimer] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showTemplate, setShowTemplate] = useState(false);
  const [showActions, setShowActions] = useState<string | null>(null);
  const [showLlmSetup, setShowLlmSetup] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const newTitleRef = useRef<HTMLInputElement>(null);
  const newDescRef = useRef<HTMLTextAreaElement>(null);

  const load = async (p = 1, q = search) => {
    setLoading(true);
    try {
      const result = await api.documents.list(p, 12, q || undefined);
      setDocs(result.data);
      setTotalPages(result.totalPages);
    } catch (e) {
      console.error('Failed to load docs', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(page, search);
  }, []);

  // 首登 LLM 引导：未配置任何 AI Provider 时强制弹出引导向导
  useEffect(() => {
    (async () => {
      try {
        const status = await api.ai.getTokenStatus();
        if (!status.configured) setShowLlmSetup(true);
      } catch {
        // 网络/服务异常时静默跳过引导，避免锁死列表页
      }
    })();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      load(1, search);
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    load(page);
  }, [page]);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) {
        setShowActions(null);
      }
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const doc = await api.documents.create({
        title: newTitleRef.current?.value || '未命名文档',
        description: newDescRef.current?.value || '',
      });
      setShowActions(null);
      navigate('/editor/' + doc.id);
    } catch (e) {
      alert('创建失败: ' + (e instanceof Error ? e.message : ''));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除该文档吗？此操作不可恢复。')) return;
    try {
      // 使用 update 将状态改为 archived
      await api.documents.update(id, { status: 'archived' });
      await load(page, search);
      setShowActions(null);
    } catch (e) {
      alert('删除失败: ' + (e instanceof Error ? e.message : ''));
    }
  };

  const handleImport = async (graph: any, title: string) => {
    await api.documents.create({ title, graphData: graph });
    await load(page, search);
  };

  const toggleActions = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setShowActions(showActions === id ? null : id);
  };

  const handleRename = async (id: string, title: string) => {
    try {
      await api.documents.update(id, { title });
      setShowActions(null);
      await load(page, search);
    } catch (e) {
      alert('重命名失败: ' + (e instanceof Error ? e.message : ''));
    }
  };

  const handleMoveToTrash = async (id: string) => {
    await handleDelete(id);
  };

  const handleRestore = async (id: string) => {
    try {
      await api.documents.update(id, { status: 'draft' });
      setShowActions(null);
      await load(page, search);
    } catch (e) {
      alert('恢复失败: ' + (e instanceof Error ? e.message : ''));
    }
  };

  if (docs.length === 0 && !loading) {
    // 空态页：三个动作必须真正可用（此前仅置 state，但 ImportModal/TemplateModal
    // 与标题输入框都渲染在下方"非空"分支，空态下未挂载 → 点击无反应）
    return (
      <>
        <EmptyState
          onOpen={(id) => navigate('/editor/' + id)}
          onCreate={async () => {
            try {
              const doc = await api.documents.create({ title: '未命名文档', description: '' });
              navigate('/editor/' + doc.id);
            } catch (e) {
              alert('创建失败: ' + (e instanceof Error ? e.message : ''));
            }
          }}
          onImport={() => setShowImport(true)}
          onFromTemplate={() => setShowTemplate(true)}
        />
        <ImportModal
          isOpen={showImport}
          onClose={() => setShowImport(false)}
          onImport={handleImport}
        />
        <TemplateModal
          isOpen={showTemplate}
          onClose={() => setShowTemplate(false)}
          onClone={(id) => navigate('/editor/' + id)}
        />
      </>
    );
  }

  return (
    <div style={styles.wrapper}>
      <div style={styles.inner}>
        <header style={styles.header}>
          <div>
            <h1 style={styles.h1}>我的文档</h1>
            <p style={styles.subtitle}>管理你的流程图与文档</p>
          </div>
          <button style={styles.settingsBtn} onClick={() => navigate('/settings')} title="AI 设置">
            ⚙ 设置
          </button>
        </header>

        <div style={styles.searchBar}>
          <span style={styles.searchIcon}>🔍</span>
          <input
            style={styles.searchInput}
            placeholder="搜索文档名称..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <section style={styles.section}>
          <div style={styles.sectionHeader}>
            <h2 style={styles.sectionTitle}>快速创建</h2>
          </div>
          <div style={styles.cardGrid}>
            <div style={{ ...styles.emptyCard, flexDirection: 'column' as const, alignItems: 'center' as const }}>
              <div style={styles.emptyIcon}>+</div>
              <div style={styles.emptyLabel}>新建空白文档</div>
              <button
                style={styles.btnPrimary}
                onClick={() => newTitleRef.current?.focus()}
              >
                立即创建
              </button>
              <div style={{ ...styles.newDocForm, flexDirection: 'column' as const }}>
                <input
                  ref={newTitleRef}
                  placeholder="文档名称"
                  style={styles.input}
                  onClick={(e) => e.stopPropagation()}
                />
                <textarea
                  ref={newDescRef}
                  placeholder="文档描述（可选）"
                  style={styles.textarea}
                  onClick={(e) => e.stopPropagation()}
                />
                <div style={{ ...styles.btnGroup, flexDirection: 'row' as const }}>
                  <button
                    style={styles.btnGhost}
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowActions(null);
                    }}
                  >
                    取消
                  </button>
                  <button
                    style={styles.btnPrimary}
                    onClick={handleCreate}
                    disabled={creating}
                  >
                    {creating ? '创建中...' : '创建'}
                  </button>
                </div>
              </div>
            </div>

            <div style={{ ...styles.emptyCard, flexDirection: 'column' as const, alignItems: 'center' as const }}>
              <div style={styles.emptyIcon}>📁</div>
              <div style={styles.emptyLabel}>从文件导入</div>
              <button style={styles.btnSecondary} onClick={() => setShowImport(true)}>
                选择文件
              </button>
            </div>

            <div style={{ ...styles.emptyCard, flexDirection: 'column' as const, alignItems: 'center' as const }}>
              <div style={styles.emptyIcon}>📋</div>
              <div style={styles.emptyLabel}>从模板创建</div>
              <button style={styles.btnSecondary} onClick={() => setShowTemplate(true)}>
                浏览模板
              </button>
            </div>
          </div>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionHeader}>
            <h2 style={styles.sectionTitle}>最近文档</h2>
            {docs.length > 0 && (
              <span style={styles.count}>共 {docs.length} 个文档</span>
            )}
          </div>

          {loading ? (
            <div style={styles.loading}>加载中...</div>
          ) : docs.length === 0 ? (
            <div style={styles.empty}>没有找到匹配的文档</div>
          ) : (
            <div style={styles.grid}>
              {docs.map((doc) => (
                <div
                  key={doc.id}
                  style={{ ...styles.card, ...(doc.lock?.locked ? styles.cardLocked : {}) }}
                  onClick={() => navigate('/editor/' + doc.id)}
                >
                  <div style={styles.cardTop}>
                    <span style={styles.typeBadge}>{doc.type}</span>
                    <span style={styles.statusBadge}>{doc.status}</span>
                    {doc.lock?.locked && (
                      <span style={styles.lockBadge}>
                        🔒 {doc.lock.lockedByUsername || doc.lock.lockedBy}
                      </span>
                    )}
                    <div style={styles.menuWrap} ref={doc.id === showActions ? actionsRef : undefined}>
                      <button
                        style={styles.ellipsisBtn}
                        onClick={(e) => toggleActions(e, doc.id)}
                      >
                        ⋯
                      </button>
                      {showActions === doc.id && (
                        <div style={styles.dropdown}>
                          <button
                            style={styles.dropdownItem}
                            onClick={async (e) => {
                              e.stopPropagation();
                              const title = prompt('新名称:', doc.title);
                              if (title) await handleRename(doc.id, title);
                            }}
                          >
                            重命名
                          </button>
                          <button
                            style={styles.dropdownItem}
                            onClick={async (e) => {
                              e.stopPropagation();
                              await handleMoveToTrash(doc.id);
                            }}
                          >
                            移动到回收站
                          </button>
                          {doc.status === 'archived' && (
                            <button
                              style={styles.dropdownItem}
                              onClick={async (e) => {
                                e.stopPropagation();
                                await handleRestore(doc.id);
                              }}
                            >
                              还原
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={styles.cardTitle}>{doc.title}</div>
                  <div style={styles.cardMeta}>
                    {doc.description && <span>{doc.description}</span>}
                    <span>更新 {formatDate(doc.updatedAt)}</span>
                  </div>
                  <div style={styles.cardActions}>
                    <button
                      style={styles.actionBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate('/editor/' + doc.id);
                      }}
                    >
                      打开
                    </button>
                    <button
                      style={styles.actionBtnDanger}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(doc.id);
                      }}
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <nav style={styles.pagination}>
              <button
                style={{ ...styles.pageBtn, ...(page <= 1 ? styles.pageBtnDisabled : {}) }}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                上一页
              </button>
              <span style={styles.pageInfo}>
                {page} / {totalPages}
              </span>
              <button
                style={{ ...styles.pageBtn, ...(page >= totalPages ? styles.pageBtnDisabled : {}) }}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                下一页
              </button>
            </nav>
          )}
        </section>
      </div>

      <ImportModal
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onImport={handleImport}
      />
      <TemplateModal
        isOpen={showTemplate}
        onClose={() => setShowTemplate(false)}
        onClone={(id) => navigate('/editor/' + id)}
      />
      <LlmSetupModal
        isOpen={showLlmSetup}
        onComplete={() => setShowLlmSetup(false)}
      />
    </div>
  );
}

const styles = {
  wrapper: { display: 'flex', flexDirection: 'column' as const, height: '100%', background: 'var(--lsd-bg)', color: 'var(--lsd-text)' },
  inner: { flex: 1, overflowY: 'auto' as const, padding: '32px 24px' },
  header: { marginBottom: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
  settingsBtn: {
    padding: '8px 16px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-panel-solid)',
    color: 'var(--lsd-text-muted)',
    fontSize: 13,
    cursor: 'pointer',
    whiteSpace: 'nowrap' as const,
  },
  h1: { margin: '0 0 4px', fontSize: 26, fontWeight: 700, color: 'var(--lsd-text)' },
  subtitle: { margin: 0, fontSize: 14, color: 'var(--lsd-text-muted)' },
  searchBar: { position: 'relative' as const, marginBottom: 24 },
  searchIcon: { position: 'absolute' as const, left: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 16 },
  searchInput: {
    width: '100%',
    boxSizing: 'border-box' as const,
    padding: '10px 14px 10px 38px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-panel-solid)',
    color: 'var(--lsd-text)',
    fontSize: 14,
    outline: 'none',
  },
  section: { marginBottom: 32 },
  sectionHeader: { display: 'flex', justifyContent: 'space-between' as const, alignItems: 'center' as const, marginBottom: 16 },
  sectionTitle: { margin: 0, fontSize: 16, fontWeight: 600, color: 'var(--lsd-text)' },
  count: { fontSize: 13, color: 'var(--lsd-text-muted)' },
  cardGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 14 },
  emptyCard: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
    padding: '24px 16px', borderRadius: 'var(--lsd-radius-sm)',
    border: '2px dashed var(--lsd-border-strong)', background: 'var(--lsd-panel-solid)', cursor: 'pointer', transition: 'border-color .2s',
  },
  emptyIcon: { fontSize: 28, color: 'var(--lsd-text-muted)' },
  emptyLabel: { fontSize: 13, color: 'var(--lsd-text-muted)', textAlign: 'center' as const },
  newDocForm: {
    display: 'flex', flexDirection: 'column' as const, gap: 10, width: '100%', marginTop: 12,
  },
  input: {
    padding: '8px 12px', borderRadius: 'var(--lsd-radius-sm)', border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-bg)', color: 'var(--lsd-text)', fontSize: 13, outline: 'none',
  },
  textarea: {
    padding: '8px 12px', borderRadius: 'var(--lsd-radius-sm)', border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-bg)', color: 'var(--lsd-text)', fontSize: 13, outline: 'none', resize: 'vertical' as const, minHeight: 60,
  },
  btnGroup: { display: 'flex', gap: 8, justifyContent: 'flex-end' },
  btnGhost: {
    padding: '8px 14px', borderRadius: 'var(--lsd-radius-sm)', border: '1px solid var(--lsd-border)',
    background: 'transparent', color: 'var(--lsd-text-muted)', fontSize: 13, cursor: 'pointer',
  },
  btnPrimary: {
    padding: '10px 18px', borderRadius: 'var(--lsd-radius-sm)', border: 'none',
    background: 'var(--lsd-accent)', color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer',
  },
  btnSecondary: {
    padding: '10px 18px', borderRadius: 'var(--lsd-radius-sm)', border: '1px solid var(--lsd-border)',
    background: 'transparent', color: 'var(--lsd-text)', fontSize: 14, cursor: 'pointer',
  },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 },
  card: {
    display: 'flex', flexDirection: 'column' as const, gap: 10,
    padding: 16, borderRadius: 'var(--lsd-radius-sm)', background: 'var(--lsd-panel-solid)',
    border: '1px solid var(--lsd-border)', cursor: 'pointer', transition: 'border-color .2s',
  },
  cardLocked: { borderColor: 'var(--lsd-sem-security)' },
  cardTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  typeBadge: { padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 500, color: 'var(--lsd-accent)', background: 'var(--lsd-accent-fill)', border: '1px solid var(--lsd-accent)' },
  statusBadge: { padding: '2px 8px', borderRadius: 4, fontSize: 11, color: 'var(--lsd-sem-success)', background: 'var(--lsd-sem-success-fill)', border: '1px solid var(--lsd-sem-success)' },
  lockBadge: {
    padding: '2px 8px', borderRadius: 4, fontSize: 11, color: 'var(--lsd-sem-security)',
    background: 'var(--lsd-sem-security-fill)', border: '1px solid var(--lsd-sem-security)',
  },
  menuWrap: { position: 'relative' as const },
  ellipsisBtn: {
    background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--lsd-text-muted)', padding: '2px 6px', lineHeight: 1,
  },
  dropdown: {
    position: 'absolute' as const, right: 0, top: '100%', zIndex: 10, minWidth: 140,
    background: 'var(--lsd-panel-solid)', border: '1px solid var(--lsd-border)', borderRadius: 'var(--lsd-radius-sm)', overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
  },
  dropdownItem: {
    display: 'block', width: '100%', textAlign: 'left' as const, padding: '10px 14px',
    background: 'none', border: 'none', color: 'var(--lsd-text)', fontSize: 13, cursor: 'pointer',
  },
  cardTitle: { fontSize: 15, fontWeight: 600, color: 'var(--lsd-text)', wordBreak: 'break-word' as const },
  cardMeta: { display: 'flex', flexDirection: 'column' as const, gap: 4, fontSize: 12, color: 'var(--lsd-text-muted)' },
  cardActions: { display: 'flex', gap: 8, marginTop: 4, flexDirection: 'row' as const },
  actionBtn: {
    flex: 1, padding: '7px 0', borderRadius: 'var(--lsd-radius-sm)', border: '1px solid var(--lsd-border)', background: 'transparent',
    color: 'var(--lsd-text-muted)', fontSize: 12, cursor: 'pointer',
  },
  actionBtnDanger: {
    flex: 1, padding: '7px 0', borderRadius: 'var(--lsd-radius-sm)', border: '1px solid var(--lsd-sem-security)', background: 'var(--lsd-sem-security-fill)',
    color: 'var(--lsd-sem-security)', fontSize: 12, cursor: 'pointer',
  },
  loading: { padding: 40, textAlign: 'center' as const, color: 'var(--lsd-text-muted)' },
  empty: { padding: 40, textAlign: 'center' as const, color: 'var(--lsd-text-muted)' },
  pagination: { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 20 },
  pageBtn: {
    padding: '8px 16px', borderRadius: 'var(--lsd-radius-sm)', border: '1px solid var(--lsd-border)', background: 'transparent',
    color: 'var(--lsd-text-muted)', fontSize: 13, cursor: 'pointer',
  },
  pageBtnDisabled: { opacity: 0.4, cursor: 'default' },
  pageInfo: { fontSize: 13, color: 'var(--lsd-text-muted)' },
};
