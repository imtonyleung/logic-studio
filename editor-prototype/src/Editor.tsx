import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import FlowchartEditor from './FlowchartEditor';
import { ReadOnlyOverlay, ConflictModal } from './components/ConflictModal';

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
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [lockInfo, setLockInfo] = useState<any>(null);
  const [showConflict, setShowConflict] = useState(false);
  const [serverVersion, setServerVersion] = useState<number>(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadDoc = async () => {
    try {
      const data = await api.documents.get(documentId);
      setDoc(data);
      setServerVersion(data.updatedAt ? new Date(data.updatedAt).getTime() : 0);
    } catch (e) {
      console.error('Failed to load document', e);
      setSaveError('无法加载文档');
    }
  };

  useEffect(() => {
    loadDoc();
  }, [documentId]);

  // 监听锁状态
  useEffect(() => {
    const checkLock = async () => {
      try {
        const status = await api.lock.getStatus(documentId);
        if (status?.locked && status?.userId !== userId) {
          setIsReadOnly(true);
          setLockInfo(status);
        } else {
          setIsReadOnly(false);
          setLockInfo(null);
        }
      } catch {
        setIsReadOnly(false);
        setLockInfo(null);
      }
    };
    
    checkLock();
    const interval = setInterval(checkLock, 10000); // 每 10 秒检查一次
    return () => clearInterval(interval);
  }, [documentId, userId]);

  const handleSave = async () => {
    if (!doc) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.documents.update(documentId, {
        title: doc.title,
        description: doc.description,
        graphData: doc.graphData,
      });
      setDoc((d) => (d ? { ...d, updatedAt: new Date().toISOString() } : d));
      setServerVersion(new Date().getTime());
    } catch (e) {
      console.error('Save failed', e);
      setSaveError('保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleGraphChange = (graph: any) => {
    if (!doc) return;
    setDoc({ ...doc, graphData: graph });
    clearTimeout(saveTimerRef.current!);
    setBusy(true);
    setSaveError(null);
    saveTimerRef.current = setTimeout(async () => {
      try {
        await api.documents.update(documentId, { graphData: graph });
        setDoc((d) => (d ? { ...d, updatedAt: new Date().toISOString() } : d));
        setServerVersion(new Date().getTime());
      } catch (e) {
        console.error('Auto-save failed', e);
        setSaveError('自动保存失败');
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

  const handleConflictMerge = async () => {
    // 合并策略：使用服务器版本
    setShowConflict(false);
    await loadDoc();
  };

  const handleConflictOverride = async () => {
    // 覆盖策略：使用本地版本
    setShowConflict(false);
    await handleSave();
  };

  const handleConflictCancel = () => {
    setShowConflict(false);
  };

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
      <ReadOnlyOverlay
        isReadOnly={isReadOnly}
        lockedBy={lockInfo?.username || lockInfo?.lockedBy}
        ttlSeconds={lockInfo?.ttl}
      />

      <header style={{ ...styles.header, flexDirection: 'row' as const } as React.CSSProperties}>
        <div style={{ ...styles.left, flexDirection: 'row' as const } as React.CSSProperties}>
          <button style={styles.backBtn} onClick={onBack}>← 返回</button>
          <span style={styles.docTitle}>{doc.title}</span>
          {isReadOnly && <span style={styles.readOnlyBadge}>只读</span>}
        </div>
        <div style={{ ...styles.right, flexDirection: 'row' as const } as React.CSSProperties}>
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

      {saveError && <div style={styles.errorBar}>{saveError}</div>}

      <main className="lsd-editor-main" style={{ ...styles.main, flexDirection: 'row' as const } as React.CSSProperties}>
        {doc.graphData ? (
          <FlowchartEditor
            key={documentId}
            graph={doc.graphData}
            onChange={handleGraphChange}
            readOnly={isReadOnly}
          />
        ) : (
          <div style={{ ...styles.placeholder, flexDirection: 'column' as const } as React.CSSProperties}>
            <div style={styles.placeholderIcon}>⬡</div>
            <h2 style={styles.placeholderTitle}>开始绘制流程图</h2>
            <p style={styles.placeholderDesc}>使用左侧工具栏添加节点和连接</p>
          </div>
        )}
      </main>

      {/* 冲突处理弹窗 */}
      <ConflictModal
        isOpen={showConflict}
        serverVersion={serverVersion}
        localVersion={new Date(doc.updatedAt).getTime()}
        onMerge={handleConflictMerge}
        onOverride={handleConflictOverride}
        onCancel={handleConflictCancel}
      />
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
