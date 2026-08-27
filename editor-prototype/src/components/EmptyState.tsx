import React from 'react';
import { api } from '../api';

interface Props {
  onOpen: (id: string) => void;
  onCreate: () => void;
  onImport: () => void;
  onFromTemplate: () => void;
}

export function EmptyState({ onOpen, onCreate, onImport, onFromTemplate }: Props) {
  const [myTemplates, setMyTemplates] = React.useState<any[]>([]);

  React.useEffect(() => {
    api.templates.my().then(setMyTemplates).catch(console.error);
  }, []);

  const handleUseTemplate = async (templateId: string) => {
    try {
      const doc = await api.templates.clone(templateId);
      onOpen(doc.id);
    } catch (e) {
      alert('克隆失败');
    }
  };

  return (
    <div style={styles.wrapper}>
      <div style={styles.content}>
        <div style={styles.logo}>
          <span style={styles.logoIcon}>⬡</span>
          <span style={styles.logoText}>Logic Studio</span>
        </div>
        <h1 style={styles.title}>开始创建您的第一个文档</h1>
        <p style={styles.subtitle}>从空白开始，或从模板起步</p>

        <div style={styles.actions}>
          <button style={styles.primaryBtn} onClick={onCreate}>
            <span style={styles.btnIcon}>+</span>
            新建空白文档
          </button>
          <button style={styles.secondaryBtn} onClick={onImport}>
            <span style={styles.btnIcon}>📁</span>
            导入文档
          </button>
          <button style={styles.secondaryBtn} onClick={onFromTemplate}>
            <span style={styles.btnIcon}>📋</span>
            从模板创建
          </button>
        </div>

        {myTemplates.length > 0 && (
          <>
            <div style={styles.divider}>
              <span style={styles.dividerText}>或从我的模板选择</span>
            </div>
            <div style={styles.templateRow}>
              {myTemplates.slice(0, 4).map((t) => (
                <button
                  key={t.id}
                  style={styles.templateChip}
                  onClick={() => handleUseTemplate(t.id)}
                >
                  <span style={styles.templateIcon}>⭐</span>
                  <span style={styles.templateName}>{t.name}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  wrapper: {
    minHeight: 'calc(100vh - 73px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'var(--lsd-bg)',
  },
  content: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 32,
    maxWidth: 600,
    width: '100%',
    padding: '40px 20px',
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  logoIcon: { fontSize: 32, color: 'var(--lsd-accent)' },
  logoText: { fontSize: 24, fontWeight: 700, color: 'var(--lsd-text)' },
  title: { margin: 0, color: 'var(--lsd-text)', fontSize: 28, fontWeight: 700, textAlign: 'center' as const },
  subtitle: { margin: 0, color: 'var(--lsd-text-muted)', fontSize: 16, textAlign: 'center' as const },
  actions: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 12,
    width: '100%',
  },
  primaryBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: '14px 24px',
    background: 'var(--lsd-accent)',
    color: '#fff',
    border: 'none',
    borderRadius: 'var(--lsd-radius-sm)',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background 0.2s',
  },
  secondaryBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: '14px 24px',
    background: 'transparent',
    color: 'var(--lsd-text)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    fontSize: 15,
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'border-color 0.2s',
  },
  btnIcon: { fontSize: 18 },
  divider: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    width: '100%',
  },
  dividerText: { color: 'var(--lsd-text-muted)', fontSize: 13, whiteSpace: 'nowrap' as const },
  templateRow: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: 10,
    justifyContent: 'center',
  },
  templateChip: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 14px',
    background: 'var(--lsd-panel-solid)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    color: 'var(--lsd-text)',
    fontSize: 13,
    cursor: 'pointer',
    transition: 'border-color 0.2s',
  },
  templateIcon: { fontSize: 14 },
  templateName: { maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const },
};
