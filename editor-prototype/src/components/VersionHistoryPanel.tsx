/**
 * VersionHistoryPanel · 版本历史面板（M6.2）
 *
 * 功能：
 * - 版本列表（时间/版本号/大小/标签/操作人）
 * - 选中版本回滚（确认弹窗）
 * - 版本命名与标签（6.2.4）
 * - Delta 对比三视图（6.2.2）
 * - 操作审计日志（6.2.5）
 */
import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import { computeDelta, type DeltaResult } from '../utils/delta';

interface Props {
  documentId: string;
  onRollback?: (version: number) => void;
  onClose: () => void;
}

type Tab = 'versions' | 'audit' | 'delta' | 'detail';

export function VersionHistoryPanel({ documentId, onRollback, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('versions');
  const [versions, setVersions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [versionDetail, setVersionDetail] = useState<any | null>(null);
  const [deltaResult, setDeltaResult] = useState<DeltaResult | null>(null);
  const [compareVersion, setCompareVersion] = useState<number | null>(null);
  const [confirmRollback, setConfirmRollback] = useState<number | null>(null);
  const [editingLabel, setEditingLabel] = useState<{ version: number; label: string } | null>(null);
  const [editingTags, setEditingTags] = useState<{ version: number; tags: string[] } | null>(null);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.documents.versions(documentId);
      setVersions(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('加载版本历史失败', e);
      setVersions([]);
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  const loadAuditLogs = useCallback(async () => {
    try {
      const data = await api.documents.auditLogs(documentId);
      setAuditLogs(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('加载审计日志失败', e);
      setAuditLogs([]);
    }
  }, [documentId]);

  useEffect(() => {
    loadVersions();
    loadAuditLogs();
  }, [loadVersions, loadAuditLogs]);

  /** 加载版本详情用于 Delta 对比 */
  const loadVersionDetail = async (version: number) => {
    try {
      const detail = await api.documents.versionDetail(documentId, version);
      setVersionDetail(detail);
      if (compareVersion) {
        const otherDetail = await api.documents.versionDetail(documentId, compareVersion);
        if (detail?.content && otherDetail?.content) {
          setDeltaResult(computeDelta(otherDetail.content, detail.content));
        }
      }
      setTab('detail');
    } catch (e) {
      console.error('加载版本详情失败', e);
    }
  };

  /** 对比两个版本 */
  const handleCompare = async (v1: number, v2: number) => {
    setCompareVersion(v1);
    setSelectedVersion(v2);
    try {
      const [detail1, detail2] = await Promise.all([
        api.documents.versionDetail(documentId, v1),
        api.documents.versionDetail(documentId, v2),
      ]);
      if (detail1?.content && detail2?.content) {
        setDeltaResult(computeDelta(detail1.content, detail2.content));
        setTab('delta');
      }
    } catch (e) {
      console.error('版本对比失败', e);
    }
  };

  /** 回滚确认 */
  const handleRollback = async (version: number) => {
    setConfirmRollback(version);
  };

  const confirmRollbackAction = async () => {
    if (!confirmRollback) return;
    onRollback?.(confirmRollback);
    try {
      await api.documents.rollback(documentId, confirmRollback);
      await loadVersions();
      await loadAuditLogs();
    } catch (e) {
      console.error('回滚失败', e);
    }
    setConfirmRollback(null);
  };

  /** 版本命名 */
  const handleSaveLabel = async (version: number, label: string) => {
    try {
      await api.documents.setVersionMeta(documentId, version, { label });
      await loadVersions();
    } catch (e) {
      console.error('保存标签失败', e);
    }
    setEditingLabel(null);
  };

  /** 版本标签 */
  const handleSaveTags = async (version: number, tags: string[]) => {
    try {
      await api.documents.setVersionMeta(documentId, version, { tags });
      await loadVersions();
    } catch (e) {
      console.error('保存标签失败', e);
    }
    setEditingTags(null);
  };

  return (
    <div style={styles.panel}>
      {/* 头部 */}
      <div style={styles.header}>
        <span style={styles.title}>版本历史</span>
        <button style={styles.closeBtn} onClick={onClose}>✕</button>
      </div>

      {/* Tab 导航 */}
      <div style={styles.tabs}>
        <button style={{ ...styles.tab, ...(tab === 'versions' ? styles.tabActive : {}) }} onClick={() => setTab('versions')}>版本</button>
        <button style={{ ...styles.tab, ...(tab === 'audit' ? styles.tabActive : {}) }} onClick={() => { setTab('audit'); loadAuditLogs(); }}>审计</button>
        <button style={{ ...styles.tab, ...(tab === 'delta' ? styles.tabActive : {}) }} onClick={() => setTab('delta')}>对比</button>
        <button style={{ ...styles.tab, ...(tab === 'detail' ? styles.tabActive : {}) }} onClick={() => setTab('detail')}>详情</button>
      </div>

      {/* 内容 */}
      <div style={styles.body}>
        {tab === 'versions' && (
          <>
            <div style={styles.sectionHeader}>
              <span>版本列表（共 {versions.length} 版）</span>
              <button style={styles.refreshBtn} onClick={loadVersions}>刷新</button>
            </div>
            {loading ? (
              <div style={styles.empty}>加载中...</div>
            ) : versions.length === 0 ? (
              <div style={styles.empty}>暂无版本记录</div>
            ) : (
              <div style={styles.versionList}>
                {versions.map((v) => (
                  <div key={v.version} style={styles.versionItem}>
                    <div style={styles.versionMeta}>
                      <span style={styles.versionBadge}>v{v.version}</span>
                      <span style={styles.versionDate}>
                        {new Date(v.created_at).toLocaleString('zh-CN')}
                      </span>
                      {v.changed_by_username && (
                        <span style={styles.versionUser}>· {v.changed_by_username}</span>
                      )}
                      <span style={styles.versionSize}>· {fmtSize(v.content_size)}</span>
                    </div>
                    {v.label && <div style={styles.versionLabel}>🏷 {v.label}</div>}
                    {v.tags?.length > 0 && (
                      <div style={styles.tagRow}>
                        {v.tags.map((t: string, i: number) => (
                          <span key={i} style={styles.tag}>{t}</span>
                        ))}
                      </div>
                    )}
                    <div style={styles.versionActions}>
                      <button style={styles.actionBtn} onClick={() => loadVersionDetail(v.version)}>查看</button>
                      <button style={styles.actionBtn} onClick={() => handleRollback(v.version)}>回滚至此</button>
                      <button style={styles.actionBtn} onClick={() => setEditingLabel({ version: v.version, label: v.label ?? '' })}>命名</button>
                      <button style={styles.actionBtn} onClick={() => setEditingTags({ version: v.version, tags: v.tags ?? [] })}>标签</button>
                      {versions.length > 1 && v.version > 1 && (
                        <button style={styles.actionBtn} onClick={() => handleCompare(v.version - 1, v.version)}>
                          对比上一版
                        </button>
                      )}
                    </div>
                    {/* 命名编辑行内 */}
                    {editingLabel && editingLabel.version === v.version && (() => {
                      const editing = editingLabel;
                      return (
                        <div style={styles.inlineForm}>
                          <input
                            style={styles.inlineInput}
                            value={editing.label}
                            onChange={(e) => setEditingLabel({ ...editing, label: e.target.value })}
                            placeholder="输入版本名称"
                            autoFocus
                          />
                          <button style={styles.actionBtn} onClick={() => handleSaveLabel(v.version, editing.label)}>保存</button>
                          <button style={styles.actionBtn} onClick={() => setEditingLabel(null)}>取消</button>
                        </div>
                      );
                    })()}
                    {/* 标签编辑行内 */}
                    {editingTags && editingTags.version === v.version && (() => {
                      const editing = editingTags;
                      return (
                        <div style={styles.inlineForm}>
                          <input
                            style={styles.inlineInput}
                            value={editing.tags.join(', ')}
                            onChange={(e) => setEditingTags({ ...editing, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })}
                            placeholder="逗号分隔标签"
                            autoFocus
                          />
                          <button style={styles.actionBtn} onClick={() => handleSaveTags(v.version, editing.tags)}>保存</button>
                          <button style={styles.actionBtn} onClick={() => setEditingTags(null)}>取消</button>
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'audit' && (
          <>
            <div style={styles.sectionHeader}>
              <span>操作审计日志</span>
              <button style={styles.refreshBtn} onClick={loadAuditLogs}>刷新</button>
            </div>
            {auditLogs.length === 0 ? (
              <div style={styles.empty}>暂无审计记录</div>
            ) : (
              <div style={styles.versionList}>
                {auditLogs.map((log, i) => (
                  <div key={log.id || i} style={styles.versionItem}>
                    <div style={styles.versionMeta}>
                      <span style={styles.auditAction}>{log.action}</span>
                      <span style={styles.versionDate}>
                        {new Date(log.created_at).toLocaleString('zh-CN')}
                      </span>
                      {log.username && <span style={styles.versionUser}>· {log.username}</span>}
                    </div>
                    {log.detail && Object.keys(log.detail).length > 0 && (
                      <div style={styles.versionLabel}>
                        {Object.entries(log.detail).map(([k, v]) => `${k}: ${v}`).join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'delta' && deltaResult && (
          <div style={styles.deltaContainer}>
            <div style={styles.sectionHeader}>
              <span>版本对比</span>
              {compareVersion && selectedVersion && (
                <span style={{ fontSize: 12, color: 'var(--lsd-text-muted)' }}>
                  v{compareVersion} → v{selectedVersion}
                </span>
              )}
            </div>
            <div style={styles.deltaSummary}>
              <span style={styles.deltaBadgeAdd}>+{deltaResult.addedNodes.length + deltaResult.addedEdges.length}</span>
              <span style={styles.deltaBadgeRemove}>-{deltaResult.removedNodes.length + deltaResult.removedEdges.length}</span>
              <span style={styles.deltaBadgeModify}>~{deltaResult.modifiedNodes.length + deltaResult.modifiedEdges.length}</span>
              <span style={{ color: 'var(--lsd-text-muted)', fontSize: 11 }}>共 {deltaResult.totalChanges} 项变更</span>
            </div>
            <div style={styles.deltaDetail}>
              {deltaResult.addedNodes.length > 0 && (
                <div>
                  <div style={styles.deltaSectionTitle}>新增节点</div>
                  {deltaResult.addedNodes.map((n) => (
                    <div key={n.id} style={styles.deltaItem}>
                      <span style={styles.deltaIconAdd}>+</span>
                      <span>{n.label || n.id}</span>
                      <span style={{ color: 'var(--lsd-text-muted)', fontSize: 11, marginLeft: 8 }}>{n.type}</span>
                    </div>
                  ))}
                </div>
              )}
              {deltaResult.removedNodes.length > 0 && (
                <div>
                  <div style={styles.deltaSectionTitle}>删除节点</div>
                  {deltaResult.removedNodes.map((n) => (
                    <div key={n.id} style={styles.deltaItem}>
                      <span style={styles.deltaIconRemove}>-</span>
                      <span style={{ textDecoration: 'line-through' }}>{n.label || n.id}</span>
                    </div>
                  ))}
                </div>
              )}
              {deltaResult.modifiedNodes.length > 0 && (
                <div>
                  <div style={styles.deltaSectionTitle}>修改节点</div>
                  {deltaResult.modifiedNodes.map((n) => (
                    <div key={n.id} style={styles.deltaItem}>
                      <span style={styles.deltaIconModify}>~</span>
                      <span>{n.label}</span>
                      <span style={{ fontSize: 11, color: 'var(--lsd-text-muted)', display: 'block', marginLeft: 16 }}>
                        {n.changes.map((c) => `${c.field}: ${c.from} → ${c.to}`).join(', ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {deltaResult.addedEdges.length > 0 && (
                <div>
                  <div style={styles.deltaSectionTitle}>新增连线</div>
                  {deltaResult.addedEdges.map((e) => (
                    <div key={e.id} style={styles.deltaItem}>
                      <span style={styles.deltaIconAdd}>+</span>
                      <span>{e.source} → {e.target}</span>
                    </div>
                  ))}
                </div>
              )}
              {deltaResult.removedEdges.length > 0 && (
                <div>
                  <div style={styles.deltaSectionTitle}>删除连线</div>
                  {deltaResult.removedEdges.map((e) => (
                    <div key={e.id} style={styles.deltaItem}>
                      <span style={styles.deltaIconRemove}>-</span>
                      <span style={{ textDecoration: 'line-through' }}>{e.source} → {e.target}</span>
                    </div>
                  ))}
                </div>
              )}
              {deltaResult.totalChanges === 0 && (
                <div style={styles.empty}>无变更</div>
              )}
            </div>
          </div>
        )}

        {tab === 'detail' && !versionDetail && (
          <div style={styles.empty}>选择一个版本查看详情</div>
        )}
        {tab === 'detail' && versionDetail && (
          <div style={styles.deltaContainer}>
            <div style={styles.sectionHeader}>
              <span>v{versionDetail.version} 详情</span>
            </div>
            <div style={{ padding: 8, fontSize: 12, color: 'var(--lsd-text-muted)' }}>
              <div>版本: {versionDetail.version}</div>
              <div>大小: {fmtSize(versionDetail.contentSize)}</div>
              <div>创建: {new Date(versionDetail.createdAt).toLocaleString('zh-CN')}</div>
              {versionDetail.changedByUsername && <div>操作人: {versionDetail.changedByUsername}</div>}
              {versionDetail.label && <div>标签: {versionDetail.label}</div>}
              {versionDetail.tags?.length > 0 && <div>标签: {versionDetail.tags.join(', ')}</div>}
            </div>
          </div>
        )}
      </div>

      {/* 回滚确认弹窗 */}
      {confirmRollback !== null && (
        <div style={styles.overlay}>
          <div style={styles.modal}>
            <div style={styles.modalTitle}>确认回滚到 v{confirmRollback}？</div>
            <div style={styles.modalDesc}>
              将创建一个以 v{confirmRollback} 内容为基准的新版本（不会删除历史版本）。
            </div>
            <div style={styles.modalActions}>
              <button style={styles.confirmBtn} onClick={confirmRollbackAction}>确认回滚</button>
              <button style={styles.cancelBtn} onClick={() => setConfirmRollback(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function fmtSize(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

const styles: Record<string, React.CSSProperties> = {
  panel: {
    position: 'fixed',
    top: 0,
    right: 0,
    width: 420,
    height: '100vh',
    background: 'var(--lsd-panel-solid)',
    borderLeft: '1px solid var(--lsd-border)',
    display: 'flex',
    flexDirection: 'column',
    zIndex: 1000,
    boxShadow: '-4px 0 24px rgba(0,0,0,0.12)',
    fontSize: 13,
    color: 'var(--lsd-text)',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 16px',
    borderBottom: '1px solid var(--lsd-border)',
  },
  title: { fontSize: 14, fontWeight: 600 },
  closeBtn: {
    border: 'none', background: 'transparent', color: 'var(--lsd-text-muted)',
    cursor: 'pointer', fontSize: 16, padding: 4,
  },
  tabs: { display: 'flex', borderBottom: '1px solid var(--lsd-border)' },
  tab: {
    flex: 1, padding: '8px 4px', border: 'none', background: 'transparent',
    color: 'var(--lsd-text-muted)', fontSize: 12, cursor: 'pointer',
    borderBottom: '2px solid transparent',
  },
  tabActive: { color: 'var(--lsd-accent)', borderBottomColor: 'var(--lsd-accent)', fontWeight: 600 },
  body: { flex: 1, overflow: 'auto', padding: 8 },
  sectionHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '4px 8px', fontSize: 12, color: 'var(--lsd-text-muted)',
  },
  refreshBtn: {
    border: '1px solid var(--lsd-border)', background: 'transparent',
    color: 'var(--lsd-text-muted)', fontSize: 11, padding: '2px 8px', borderRadius: 4, cursor: 'pointer',
  },
  empty: {
    padding: 24, textAlign: 'center', color: 'var(--lsd-text-muted)', fontSize: 12,
  },
  versionList: { display: 'flex', flexDirection: 'column', gap: 6 },
  versionItem: {
    padding: '8px 10px', borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)', background: 'var(--lsd-bg)',
  },
  versionMeta: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  versionBadge: {
    padding: '1px 6px', borderRadius: 4, fontSize: 11, fontWeight: 600,
    background: 'var(--lsd-accent-fill)', color: 'var(--lsd-accent)',
    border: '1px solid var(--lsd-accent)',
  },
  versionDate: { fontSize: 11, color: 'var(--lsd-text-muted)' },
  versionUser: { fontSize: 11, color: 'var(--lsd-text-muted)' },
  versionSize: { fontSize: 11, color: 'var(--lsd-text-muted)' },
  versionLabel: {
    fontSize: 12, color: 'var(--lsd-accent)', marginTop: 4,
    padding: '2px 6px', background: 'var(--lsd-accent-fill)', borderRadius: 4, display: 'inline-block',
  },
  tagRow: { display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' },
  tag: {
    padding: '1px 6px', borderRadius: 4, fontSize: 10,
    background: 'var(--lsd-bg-subtle)', border: '1px solid var(--lsd-border)',
    color: 'var(--lsd-text-muted)',
  },
  versionActions: { display: 'flex', gap: 4, marginTop: 6 },
  actionBtn: {
    border: '1px solid var(--lsd-border)', background: 'transparent',
    color: 'var(--lsd-text-muted)', fontSize: 11, padding: '2px 6px', borderRadius: 4, cursor: 'pointer',
  },
  inlineForm: { display: 'flex', gap: 4, marginTop: 6, alignItems: 'center' },
  inlineInput: {
    flex: 1, padding: '4px 8px', border: '1px solid var(--lsd-border)',
    borderRadius: 4, background: 'var(--lsd-bg)', color: 'var(--lsd-text)',
    fontSize: 12, outline: 'none',
  },
  auditAction: {
    padding: '1px 6px', borderRadius: 4, fontSize: 11, fontWeight: 600,
    background: 'var(--lsd-bg-subtle)', border: '1px solid var(--lsd-border)',
  },
  deltaContainer: { padding: 4 },
  deltaSummary: { display: 'flex', gap: 8, alignItems: 'center', padding: '8px 0' },
  deltaBadgeAdd: {
    padding: '2px 8px', borderRadius: 4, fontSize: 12, fontWeight: 600,
    background: '#ECFDF5', color: '#10B981', border: '1px solid #10B981',
  },
  deltaBadgeRemove: {
    padding: '2px 8px', borderRadius: 4, fontSize: 12, fontWeight: 600,
    background: '#FEF2F2', color: '#EF4444', border: '1px solid #EF4444',
  },
  deltaBadgeModify: {
    padding: '2px 8px', borderRadius: 4, fontSize: 12, fontWeight: 600,
    background: '#FFFBEB', color: '#F59E0B', border: '1px solid #F59E0B',
  },
  deltaDetail: { display: 'flex', flexDirection: 'column', gap: 8 },
  deltaSectionTitle: { fontSize: 12, fontWeight: 600, margin: '6px 0 4px', color: 'var(--lsd-text-muted)' },
  deltaItem: { fontSize: 12, padding: '2px 0', display: 'flex', alignItems: 'center', gap: 4 },
  deltaIconAdd: { color: '#10B981', fontWeight: 700, width: 14 },
  deltaIconRemove: { color: '#EF4444', fontWeight: 700, width: 14 },
  deltaIconModify: { color: '#F59E0B', fontWeight: 700, width: 14 },
  overlay: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000,
  },
  modal: {
    background: 'var(--lsd-panel-solid)', borderRadius: 8, padding: 24,
    minWidth: 360, boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
  },
  modalTitle: { fontSize: 16, fontWeight: 600, marginBottom: 8 },
  modalDesc: { fontSize: 13, color: 'var(--lsd-text-muted)', marginBottom: 16 },
  modalActions: { display: 'flex', gap: 8, justifyContent: 'flex-end' },
  confirmBtn: {
    padding: '8px 16px', borderRadius: 4, border: 'none',
    background: 'var(--lsd-accent)', color: '#fff', fontSize: 13, cursor: 'pointer',
  },
  cancelBtn: {
    padding: '8px 16px', borderRadius: 4, border: '1px solid var(--lsd-border)',
    background: 'transparent', color: 'var(--lsd-text)', fontSize: 13, cursor: 'pointer',
  },
};