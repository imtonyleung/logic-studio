import React from 'react';
import * as zrender from 'zrender';

interface Props {
  docTitle?: string;
  onSave: () => void;
  onSaving: boolean;
  onExport: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onBack: () => void;
  /** zrender 实例，用于 PNG 导出 */
  zr?: zrender.ZRenderType;
  /** 当前图数据，用于 SVG 导出 */
  nodes?: any[];
  edges?: any[];
}

export function MenuBar({
  docTitle,
  onSave,
  onSaving,
  onExport,
  onUndo,
  onRedo,
  onBack,
  zr,
  nodes,
  edges,
}: Props) {
  const [exportOpen, setExportOpen] = React.useState(false);

  // 点击外部关闭下拉
  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.export-menu-trigger')) setExportOpen(false);
    };
    if (exportOpen) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [exportOpen]);

  // ── 导出功能 ────────────────────────────────────────────────────────────────

  const handlePNG = () => {
    setExportOpen(false);
    if (!zr) return;
    try {
      const zrWithCanvas = zr as unknown as {
        getRenderedCanvas: (opts: { pixelRatio: number; backgroundColor: string }) => HTMLCanvasElement;
      };
      // 导出画布底色固定浅色，不随 UI 主题漂移（导出口径）
      const canvas = zrWithCanvas.getRenderedCanvas({ pixelRatio: 2, backgroundColor: '#F2F4F7' });
      const link = document.createElement('a');
      link.download = `${(docTitle || 'diagram').replace(/\s+/g, '_')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('PNG 导出失败:', err);
    }
  };

  const handleSVG = () => {
    setExportOpen(false);
    try {
      // 复用现有 specs 工具函数
      const { pageToSpecs } = require('../render/canvas/specs');
      const { pageToSVG } = require('../render/canvas/specsToSVG');
      const draw = pageToSpecs(nodes ?? [], edges ?? []);
      const svgString = pageToSVG(draw);
      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `${(docTitle || 'diagram').replace(/\s+/g, '_')}.svg`;
      link.href = url;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('SVG 导出失败:', err);
    }
  };

  const handlePDF = () => {
    setExportOpen(false);
    window.print();
  };

  const handleLSD = () => {
    setExportOpen(false);
    onExport();
  };

  // ── 渲染 ────────────────────────────────────────────────────────────────────

  return (
    <>
      <div style={styles.bar}>
        <button style={styles.btn} onClick={onBack}>← 返回</button>
        <span style={styles.title}>{docTitle || '未命名文档'}</span>
        <div style={styles.actions}>
          <button style={styles.btn} onClick={onUndo} title="撤销 (Ctrl+Z)">↩ 撤销</button>
          <button style={styles.btn} onClick={onRedo} title="重做 (Ctrl+Shift+Z)">↪ 重做</button>
          <button style={styles.btnPrimary} onClick={onSave} disabled={onSaving}>
            {onSaving ? '保存中...' : '💾 保存'}
          </button>

          {/* 导出下拉按钮 */}
          <div className="export-menu-trigger" style={{ position: 'relative' }}>
            <button
              style={styles.btn}
              onClick={() => setExportOpen(v => !v)}
              onMouseEnter={() => setExportOpen(true)}
            >
              📤 导出 ▾
            </button>
            {exportOpen && (
              <div style={styles.dropdown}>
                <button style={styles.dropItem} onClick={handlePNG} disabled={!zr}>
                  🖼 PNG（当前视口）{!zr && ' · 画布未就绪'}
                </button>
                <button style={styles.dropItem} onClick={handleSVG}>
                  ✦ SVG（矢量全图）
                </button>
                <button style={styles.dropItem} onClick={handlePDF}>
                  📥 PDF
                </button>
                <div style={styles.dropDivider} />
                <button style={styles.dropItem} onClick={handleLSD}>
                  💾 LSD（完整项目）
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CSS：下拉项 hover */}
      <style>{`
        .export-menu-trigger button:hover { color: var(--lsd-text); }
      `}</style>
    </>
  );
}

// ── 样式 ─────────────────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '0 16px',
    height: 48,
    background: 'var(--lsd-panel-solid)',
    borderBottom: '1px solid var(--lsd-border)',
    fontFamily: 'var(--lsd-font-sans)',
    userSelect: 'none',
  },
  title: { flex: 1, color: 'var(--lsd-text)', fontSize: 14, fontWeight: 500, textAlign: 'center' as const },
  actions: { display: 'flex', gap: 8, alignItems: 'center' },
  btn: {
    padding: '6px 14px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'transparent',
    color: 'var(--lsd-text-muted)',
    cursor: 'pointer',
    fontSize: 13,
    transition: 'all 0.15s',
  },
  btnPrimary: {
    padding: '6px 14px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: 'none',
    background: 'var(--lsd-accent)',
    color: '#fff',
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 600,
  },
  dropdown: {
    position: 'absolute',
    top: 'calc(100% + 6px)',
    right: 0,
    background: 'var(--lsd-panel-solid)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    padding: '4px 0',
    minWidth: 200,
    boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
    zIndex: 1000,
  },
  dropItem: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    padding: '8px 16px',
    background: 'transparent',
    border: 'none',
    color: 'var(--lsd-text)',
    fontSize: 13,
    textAlign: 'left' as const,
    cursor: 'pointer',
  },
  dropDivider: { height: 1, background: 'var(--lsd-border)', margin: '4px 0' },
};
