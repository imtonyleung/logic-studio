import React from 'react';

interface Props {
  isReadOnly: boolean;
  lockedBy?: string;
  ttlSeconds?: number;
  onMerge?: () => void;
  onForceOverride?: () => void;
}

export function ReadOnlyOverlay({ isReadOnly, lockedBy, ttlSeconds }: Props) {
  if (!isReadOnly) return null;

  return (
    <div style={styles.container}>
      <div style={styles.banner}>
        <span style={styles.icon}>🔒</span>
        <div style={styles.info}>
          <span style={styles.text}>
            此文档正由 <strong>{lockedBy || '其他用户'}</strong> 编辑
          </span>
          {ttlSeconds && (
            <span style={styles.ttl}>锁剩余 {Math.ceil(ttlSeconds)}s</span>
          )}
        </div>
        <span style={styles.badge}>只读模式</span>
      </div>
    </div>
  );
}

interface ConflictModalProps {
  isOpen: boolean;
  serverVersion?: number;
  localVersion?: number;
  onMerge: () => void;
  onOverride: () => void;
  onCancel: () => void;
}

export function ConflictModal({ isOpen, serverVersion, localVersion, onMerge, onOverride, onCancel }: ConflictModalProps) {
  if (!isOpen) return null;

  return (
    <div style={styles.overlay} onClick={onCancel}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={styles.warningIcon}>⚠️</span>
          <h2 style={styles.title}>检测到版本冲突</h2>
        </div>
        <div style={styles.content}>
          <p style={styles.desc}>
            文档已被修改（服务器版本 #{serverVersion || '未知'}），您有 {localVersion || 0} 个未保存的更改。
          </p>
          <div style={styles.options}>
            <button style={styles.mergeBtn} onClick={onMerge}>
              <span style={styles.optIcon}>🔄</span>
              <div>
                <div style={styles.optTitle}>合并版本</div>
                <div style={styles.optDesc}>保留双方更改</div>
              </div>
            </button>
            <button style={styles.overrideBtn} onClick={onOverride}>
              <span style={styles.optIcon}>💥</span>
              <div>
                <div style={styles.optTitle}>覆盖服务器</div>
                <div style={styles.optDesc}>丢弃服务器更改</div>
              </div>
            </button>
          </div>
        </div>
        <div style={styles.footer}>
          <button style={styles.cancelBtn} onClick={onCancel}>取消</button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: { position: 'relative' as const },
  banner: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '10px 16px',
    background: 'var(--lsd-sem-security-fill)',
    border: '1px solid var(--lsd-sem-security)',
    borderBottom: '1px solid var(--lsd-border)',
  },
  icon: { fontSize: 18 },
  info: { flex: 1, display: 'flex', flexDirection: 'column' as const, gap: 2 },
  text: { color: 'var(--lsd-sem-security)', fontSize: 13 },
  ttl: { color: 'var(--lsd-text-muted)', fontSize: 11 },
  badge: {
    padding: '4px 10px',
    background: 'var(--lsd-sem-security-fill)',
    borderRadius: 4,
    fontSize: 11,
    fontWeight: 600,
    color: 'var(--lsd-sem-security)',
  },
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    background: 'rgba(0, 0, 0, 0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 300,
  },
  modal: {
    background: 'var(--lsd-panel-solid)',
    borderRadius: 'var(--lsd-radius-md)',
    width: '90%',
    maxWidth: 480,
    border: '1px solid var(--lsd-border)',
    boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '20px 24px',
    borderBottom: '1px solid var(--lsd-border)',
  },
  warningIcon: { fontSize: 28 },
  title: { margin: 0, color: 'var(--lsd-text)', fontSize: 18 },
  content: { padding: 24 },
  desc: { color: 'var(--lsd-text-muted)', fontSize: 14, margin: '0 0 20px 0', lineHeight: 1.6 },
  options: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  mergeBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    background: 'var(--lsd-bg)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    cursor: 'pointer',
    color: 'var(--lsd-text)',
    transition: 'border-color 0.2s',
  },
  overrideBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    background: 'var(--lsd-bg)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    cursor: 'pointer',
    color: 'var(--lsd-text)',
    transition: 'border-color 0.2s',
  },
  optIcon: { fontSize: 24 },
  optTitle: { fontSize: 14, fontWeight: 500, marginBottom: 2 },
  optDesc: { fontSize: 11, color: 'var(--lsd-text-muted)' },
  footer: {
    padding: '16px 24px',
    borderTop: '1px solid var(--lsd-border)',
    display: 'flex',
    justifyContent: 'flex-end',
  },
  cancelBtn: {
    padding: '8px 16px',
    background: 'transparent',
    border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    color: 'var(--lsd-text-muted)',
    cursor: 'pointer',
  },
};
