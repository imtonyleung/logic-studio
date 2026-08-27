import React, { useState } from 'react';
import { api } from '../api';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onClone: (docId: string) => void;
}

export function TemplateModal({ isOpen, onClose, onClone }: Props) {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [myTemplates, setMyTemplates] = useState<any[]>([]);

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const [publicTemplates, myTempls] = await Promise.all([
        api.templates.list(),
        api.templates.my(),
      ]);
      setTemplates(publicTemplates);
      setMyTemplates(myTempls);
    } catch (e) {
      console.error('Failed to load templates', e);
    } finally {
      setLoading(false);
    }
  };

  const handleClone = async (templateId: string) => {
    try {
      const doc = await api.templates.clone(templateId);
      onClone(doc.id);
      onClose();
    } catch (e) {
      alert('克隆失败: ' + (e instanceof Error ? e.message : ''));
    }
  };

  if (!isOpen) return null;

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={{ ...styles.modal, flexDirection: 'column' as const }} onClick={(e) => e.stopPropagation()}>
        <div style={{ ...styles.header, flexDirection: 'row' as const }}>
          <h2 style={styles.title}>从模板创建</h2>
          <button style={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        <div style={{ ...styles.content, flexDirection: 'column' as const }}>
          <div style={styles.section}>
            <h3 style={styles.sectionTitle}>公开模板</h3>
            {loading ? (
              <p style={styles.loading}>加载中...</p>
            ) : templates.length === 0 ? (
              <p style={styles.empty}>暂无公开模板</p>
            ) : (
              <div style={styles.grid}>
                {templates.map((t) => (
                  <div key={t.id} style={styles.templateCard}>
                    <div style={styles.templateIcon}>📋</div>
                    <div style={styles.templateInfo}>
                      <div style={styles.templateName}>{t.name}</div>
                      <div style={styles.templateType}>{t.type || '流程图'}</div>
                    </div>
                    <button
                      style={styles.cloneBtn}
                      onClick={() => handleClone(t.id)}
                    >
                      使用
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {myTemplates.length > 0 && (
            <div style={styles.section}>
              <h3 style={styles.sectionTitle}>我的模板</h3>
              <div style={styles.grid}>
                {myTemplates.map((t) => (
                  <div key={t.id} style={styles.templateCard}>
                    <div style={styles.templateIcon}>⭐</div>
                    <div style={styles.templateInfo}>
                      <div style={styles.templateName}>{t.name}</div>
                      <div style={styles.templateType}>{t.type || '流程图'}</div>
                    </div>
                    <button
                      style={styles.cloneBtn}
                      onClick={() => handleClone(t.id)}
                    >
                      使用
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    background: 'rgba(0, 0, 0, 0.7)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 200,
  },
  modal: {
    background: 'var(--lsd-panel-solid)',
    borderRadius: 'var(--lsd-radius-md)',
    width: '90%',
    maxWidth: 800,
    maxHeight: '80vh',
    overflow: 'hidden',
    border: '1px solid var(--lsd-border)',
    display: 'flex',
    flexDirection: 'column' as const,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
    borderBottom: '1px solid var(--lsd-border)',
  },
  title: { margin: 0, color: 'var(--lsd-text)', fontSize: 18 },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: 'var(--lsd-text-muted)',
    fontSize: 20,
    cursor: 'pointer',
    padding: '4px 8px',
  },
  content: { padding: 24, overflowY: 'auto' as const, flex: 1, flexDirection: 'column' as const },
  section: { marginBottom: 32 },
  sectionTitle: { margin: '0 0 16px 0', color: 'var(--lsd-text)', fontSize: 14, fontWeight: 500 },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
    gap: 12,
    flexDirection: 'row' as const,
  },
  templateCard: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    background: 'var(--lsd-bg)',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    transition: 'border-color 0.2s',
  },
  templateIcon: { fontSize: 32 },
  templateInfo: { flex: 1, minWidth: 0 },
  templateName: { color: 'var(--lsd-text)', fontWeight: 500, marginBottom: 4 },
  templateType: { color: 'var(--lsd-text-muted)', fontSize: 12 },
  cloneBtn: {
    padding: '6px 12px',
    background: 'var(--lsd-accent)',
    color: '#fff',
    border: 'none',
    borderRadius: 'var(--lsd-radius-sm)',
    fontSize: 12,
    fontWeight: 500,
    cursor: 'pointer',
    whiteSpace: 'nowrap' as const,
  },
  loading: { color: 'var(--lsd-text-muted)', textAlign: 'center' as const, padding: 20 },
  empty: { color: 'var(--lsd-text-muted)', textAlign: 'center' as const, padding: 20 },
};
