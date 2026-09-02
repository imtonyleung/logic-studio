import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import FlowchartEditor from './FlowchartEditor';
import { useLockManager, LockBanner } from './components/LockManager';
import { ConflictModal } from './components/ConflictModal';
import { VersionHistoryPanel } from './components/VersionHistoryPanel';
import { useRealtimeLock } from './utils/useRealtimeLock';

type Doc = {
  id: string;
  title: string;
  description?: string;
  type: string;
  status: string;
  graphData: any;
  owner_id: string;
  createdAt: string;
  updatedAt: string;
  lock?: {
    locked: boolean;
    lockedBy?: string;
    lockedByUsername?: string;
    expiresAt?: string;
  };
};

const STORAGE_KEY = 'logicstudio-editor-state';

interface Props {
  documentId: string;
  onBack: () => void;
  userId: string;
  username: string;
}

export default function Editor({ documentId, onBack, userId, username }: Props) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [showConflict, setShowConflict] = useState(false);
  const [conflictInfo, setConflictInfo] = useState<{ serverVersion?: number; localVersion?: number } | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 排他锁完整生命周期（refreshSignal：WS 实时事件触发重新检查）
  const [lockRefreshTick, setLockRefreshTick] = useState(0);
  const { isReadOnly, lockInfo, lockError, hasLock } = useLockManager(documentId, userId, username, lockRefreshTick);

  // 冲突弹窗：当获取锁失败且存在冲突时显示
  useEffect(() => {
    if (lockError && lockError.includes('CONFLICT')) {
      setConflictInfo({
        serverVersion: lockInfo?.version || 0,
        localVersion: doc?.updatedAt ? 1 : 0, // 简化处理，使用 updatedAt 作为版本号
      });
      setShowConflict(true);
    }
  }, [lockError, lockInfo, doc]);

  // 实时锁推送（M6.3.1：WebSocket 实时广播，连接失败自动降级为轮询）
  const auth = api.auth.me();
  const token = auth?.token ?? '';
  useRealtimeLock({
    documentId,
    token,
    onLockChanged: () => {
      // 任何锁状态变更（acquired/released/expired）→ 立即触发 LockManager 重新检查
      setLockRefreshTick((t) => t + 1);
    },
  });

  // 回滚完成：重新加载文档内容（graphData 变为回滚后版本）
  const handleRollbackComplete = async () => {
    await loadDoc();
    setShowVersionHistory(false);
    setSaveMsg('已回滚');
    setTimeout(() => setSaveMsg((m) => (m === '已回滚' ? null : m)), 2000);
  };

  // 冲突处理：合并 / 覆盖 / 取消
  const handleConflictMerge = async () => {
    setShowConflict(false);
    // 重新加载文档（获取服务器最新版本）
    await loadDoc();
    setSaveMsg('已合并服务器版本');
    setTimeout(() => setSaveMsg(null), 2000);
  };

  const handleConflictOverride = async () => {
    setShowConflict(false);
    // 强制覆盖：尝试重新获取锁并保存当前本地版本
    try {
      setBusy(true);
      await api.lock.forceClear(documentId);
      await api.documents.update(documentId, { graphData: doc?.graphData });
      await loadDoc();
      setSaveMsg('已覆盖服务器版本');
      setTimeout(() => setSaveMsg(null), 2000);
    } catch (e) {
      console.error('Override failed', e);
      setSaveMsg('覆盖失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  const handleConflictCancel = () => {
    setShowConflict(false);
  };

  const loadDoc = async () => {
    try {
      const data = await api.documents.get(documentId);
      setDoc(data);
    } catch (e) {
      console.error('Failed to load document', e);
      setSaveMsg('无法加载文档');
    }
  };

  useEffect(() => {
    loadDoc();
  }, [documentId]);

  const handleSave = async () => {
    if (!doc) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      await api.documents.update(documentId, {
        title: doc.title,
        description: doc.description,
        graphData: doc.graphData,
      });
      setDoc((d) => (d ? { ...d, updatedAt: new Date().toISOString() } : d));
      setSaveMsg('已保存');
      setTimeout(() => setSaveMsg((m) => (m === '已保存' ? null : m)), 2000);
    } catch (e) {
      console.error('Save failed', e);
      setSaveMsg('保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleGraphChange = (graph: any) => {
    if (!doc) return;
    setDoc({ ...doc, graphData: graph });
    clearTimeout(saveTimerRef.current!);
    setBusy(true);
    setSaveMsg(null);
    saveTimerRef.current = setTimeout(async () => {
      try {
        await api.documents.update(documentId, { graphData: graph });
        setDoc((d) => (d ? { ...d, updatedAt: new Date().toISOString() } : d));
      } catch (e) {
        console.error('Auto-save failed', e);
        setSaveMsg('自动保存失败');
      } finally {
        setBusy(false);
      }
    }, 1000);
  };

  const handleExport = async () => {
    if (!doc || !doc.graphData) return;
    const blob = new Blob([JSON.stringify(doc.graphData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.title}.lsd`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // beforeunload 保护：防止自动保存未完成时关闭页面
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (busy || saving) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [busy, saving]);

  if (!doc) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column' as const, height: '100%', background: 'var(--lsd-bg)', color: 'var(--lsd-text)' } as React.CSSProperties}>
        <div style={{ ...styles.loading, flexDirection: 'column' as const } as React.CSSProperties}>加载中...</div>
      </div>
    );
  }

  return (
    <div style={{ ...styles.wrapper, flexDirection: 'column' as const } as React.CSSProperties}>
      {/* 锁状态提示条 */}
      <LockBanner
        isReadOnly={isReadOnly}
        lockedBy={lockInfo?.username || lockInfo?.lockedBy}
        ttlSeconds={lockInfo?.ttlSeconds}
      />

      <header style={{ ...styles.header, flexDirection: 'row' as const } as React.CSSProperties}>
        <div style={{ ...styles.left, flexDirection: 'row' as const } as React.CSSProperties}>
          <button style={styles.backBtn} onClick={onBack}>← 返回</button>
          <span style={styles.docTitle}>{doc.title}</span>
          {isReadOnly && <span style={styles.readOnlyBadge}>只读</span>}
        </div>
        <div style={{ ...styles.right, flexDirection: 'row' as const } as React.CSSProperties}>
          <button style={styles.exportBtn} onClick={() => setShowVersionHistory(true)} disabled={isReadOnly} title="版本历史 / 回滚 / 对比 / 审计（M6.2）">
            历史
          </button>
          <button
            style={{
              ...styles.saveBtn,
              ...(busy ? styles.busyBtn : {}),
              ...(saving ? styles.savingBtn : {}),
            }}
            onClick={handleSave}
            disabled={busy || saving || isReadOnly}
          >
            {saving ? '保存中...' : busy ? '处理中...' : '保存'}
          </button>
          <button style={styles.exportBtn} onClick={handleExport} disabled={isReadOnly}>
            导出
          </button>
        </div>
      </header>

      {saveMsg && saveMsg.includes('失败') && <div style={styles.errorBar}>{saveMsg}</div>}

      <main className="lsd-editor-main" style={{ ...styles.main, flexDirection: 'row' as const } as React.CSSProperties}>
        {doc.graphData ? (
        <FlowchartEditor
          key={documentId}
          graph={doc.graphData}
          onChange={handleGraphChange}
          readOnly={isReadOnly}
          lockInfo={lockInfo}
          onSave={handleSave}
          saving={saving}
          saveMsg={saveMsg}
        />
        ) : (
          <div style={{ ...styles.placeholder, flexDirection: 'column' as const } as React.CSSProperties}>
            <div style={styles.placeholderIcon}>⬡</div>
            <h2 style={styles.placeholderTitle}>开始绘制流程图</h2>
            <p style={styles.placeholderDesc}>使用左侧工具栏添加节点和连接</p>
          </div>
        )}
      </main>

      {/* 版本历史面板（M6.2：列表/回滚/命名标签/Delta 对比/审计） */}
      {showVersionHistory && (
        <VersionHistoryPanel
          documentId={documentId}
          onRollback={handleRollbackComplete}
          onClose={() => setShowVersionHistory(false)}
        />
      )}

      {/* 冲突弹窗（M6.2：合并/覆盖/取消） */}
      {showConflict && conflictInfo && (
        <ConflictModal
          isOpen={showConflict}
          serverVersion={conflictInfo.serverVersion}
          localVersion={conflictInfo.localVersion}
          onMerge={handleConflictMerge}
          onOverride={handleConflictOverride}
          onCancel={handleConflictCancel}
        />
      )}
    </div>
  );
}

const styles = {
  wrapper: { display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--lsd-bg)', color: 'var(--lsd-text)' },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '10px 16px', borderBottom: '1px solid var(--lsd-border)', background: 'var(--lsd-panel-solid)',
  },
  left: { display: 'flex', alignItems: 'center', gap: 12 },
  right: { display: 'flex', alignItems: 'center', gap: 10 },
  backBtn: {
    padding: '6px 12px', borderRadius: 'var(--lsd-radius-sm)', border: '1px solid var(--lsd-border)',
    background: 'transparent', color: 'var(--lsd-text)', fontSize: 13, cursor: 'pointer',
  },
  docTitle: { fontSize: 16, fontWeight: 600, color: 'var(--lsd-text)' },
  readOnlyBadge: {
    padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600,
    background: 'var(--lsd-sem-security-fill)', color: 'var(--lsd-sem-security)', border: '1px solid var(--lsd-sem-security)',
  },
  saveBtn: {
    padding: '8px 16px', borderRadius: 'var(--lsd-radius-sm)', border: 'none',
    background: 'var(--lsd-accent)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
  busyBtn: { opacity: 0.6, cursor: 'not-allowed' },
  savingBtn: { opacity: 0.8, cursor: 'wait' },
  exportBtn: {
    padding: '8px 16px', borderRadius: 'var(--lsd-radius-sm)', border: '1px solid var(--lsd-border)',
    background: 'transparent', color: 'var(--lsd-text)', fontSize: 13, cursor: 'pointer',
  },
  errorBar: {
    padding: '8px 16px', background: 'var(--lsd-sem-security-fill)', color: 'var(--lsd-sem-security)',
    fontSize: 13, borderBottom: '1px solid var(--lsd-sem-security)',
  },
  loading: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--lsd-text-muted)' },
  main: { flex: 1, position: 'relative', overflow: 'hidden' },
  placeholder: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    height: '100%', gap: 12, color: 'var(--lsd-text-muted)',
  },
  placeholderIcon: { fontSize: 48, color: 'var(--lsd-border-strong)' },
  placeholderTitle: { fontSize: 18, fontWeight: 600, color: 'var(--lsd-text-muted)', margin: 0 },
  placeholderDesc: { fontSize: 14, margin: 0 },
};
