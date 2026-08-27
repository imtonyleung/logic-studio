import React, { useState } from 'react';
import { SYMBOL_DEFS } from '../render/symbols';

interface Props {
  onAddShape: (type: string) => void;
  currentType: string | null;
  onSelectType: (type: string) => void;
}

/** 按 4+1 图类型分类形状 */
const CATEGORY_MAP: Record<string, { label: string; types: string[] }> = {
  flowchart: { label: '流程图', types: ['process', 'decision', 'terminator', 'data', 'document', 'cylinder', 'database', 'cloud', 'hexagon', 'circle', 'manualOperation', 'predefinedProcess', 'card', 'tape'] },
  structure: { label: '结构图', types: ['entity', 'relationship', 'boundary', 'selfContainedSystem', 'externalEntity', 'page'] },
  sequence: { label: '时序图', types: ['actor', 'message', 'lifeseline'] },
  stateMachine: { label: '状态机', types: ['state', 'activity', 'useCase'] },
  freeform: { label: '自由', types: ['image', 'rect'] },
};

export function ShapePanel({ onAddShape, currentType, onSelectType }: Props) {
  const [activeCategory, setActiveCategory] = useState('flowchart');
  const [open, setOpen] = useState(true);

  const activeTypes = CATEGORY_MAP[activeCategory]?.types ?? [];
  const defs = activeTypes.map((t) => SYMBOL_DEFS.find((d: any) => d.type === t)).filter(Boolean);

  return (
    <div style={{ ...styles.panel, ...(open ? styles.panelOpen : styles.panelClosed) }}>
      <button style={styles.toggle} onClick={() => setOpen(!open)}>
        {open ? '◀' : '▶'}
      </button>
      {open && (
        <>
          {/* 分类切换 */}
          <div style={styles.categoryRow}>
            {Object.entries(CATEGORY_MAP).map(([key, cat]) => (
              <button
                key={key}
                style={{ ...styles.categoryBtn, ...(activeCategory === key ? styles.categoryBtnActive : {}) }}
                onClick={() => setActiveCategory(key)}
                title={cat.label}
              >
                {cat.label[0]}
              </button>
            ))}
          </div>
          <div style={styles.header}>{CATEGORY_MAP[activeCategory]?.label ?? '形状'}</div>
          {/* 形状网格 */}
          <div style={styles.grid}>
            {defs.map((def) => (
              <div
                key={def!.type}
                style={{
                  ...styles.shape,
                  ...(currentType === def!.type ? styles.shapeActive : {}),
                }}
                draggable
                onDragStart={(e) => {
                  (e.dataTransfer as any).setData('application/lsd-shape', def!.type);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onClick={() => {
                  onSelectType(def!.type);
                  onAddShape(def!.type);
                }}
              >
                <div style={styles.shapePreview}>{renderShapePreview(def!)}</div>
                <span style={styles.label}>{def!.type}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** 预览图标：用 Unicode 字符模拟不同形状 */
function renderShapePreview(def: any): React.ReactNode {
  switch (def.geometry) {
    case 'ellipse':
      return <span style={styles.previewIcon}>○</span>;
    case 'polygon':
      if (def.type === 'decision' || def.type === 'diamond' || def.type === 'relationship') return <span style={styles.previewIcon}>◇</span>;
      if (def.type === 'data') return <span style={styles.previewIcon}>⬡</span>;
      if (def.type === 'hexagon') return <span style={styles.previewIcon}>⬢</span>;
      if (def.type === 'document') return <span style={styles.previewIcon}>⌖</span>;
      return <span style={styles.previewIcon}>◇</span>;
    case 'rect':
    default:
      return <span style={styles.previewIcon}>▭</span>;
  }
}

const styles: Record<string, React.CSSProperties> = {
  panel: {
    width: 48,
    background: 'var(--lsd-panel-solid)',
    borderRight: '1px solid var(--lsd-border)',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    paddingTop: 8,
    position: 'relative' as const,
    zIndex: 10,
    transition: 'width 0.2s',
    overflow: 'hidden',
  },
  panelOpen: {},
  panelClosed: { width: 36 },
  toggle: {
    background: 'none', border: 'none', color: 'var(--lsd-text-muted)', cursor: 'pointer',
    fontSize: 10, padding: 4, lineHeight: 1,
  },
  categoryRow: {
    display: 'flex', gap: 2, padding: '4px 2px', flexWrap: 'wrap' as const, justifyContent: 'center',
  },
  categoryBtn: {
    background: 'none', border: '1px solid var(--lsd-border)', color: 'var(--lsd-text-muted)', cursor: 'pointer',
    fontSize: 10, padding: '2px 4px', borderRadius: 3, minWidth: 20,
  },
  categoryBtnActive: {
    background: 'var(--lsd-accent)', borderColor: 'var(--lsd-accent)', color: '#fff',
  },
  header: {
    color: 'var(--lsd-text-muted)', fontSize: 10, fontWeight: 600, textTransform: 'uppercase' as const,
    letterSpacing: 1, margin: '4px 0', writingMode: 'vertical-rl' as any,
  },
  grid: {
    display: 'flex', flexDirection: 'column' as const, gap: 2, padding: '0 4px',
  },
  shape: {
    display: 'flex', flexDirection: 'column' as const, alignItems: 'center',
    gap: 2, padding: '4px', cursor: 'grab', borderRadius: 4,
    border: '1px solid transparent',
  },
  shapeActive: {
    border: '1px solid var(--lsd-accent)', background: 'var(--lsd-sem-frontend-fill)',
  },
  shapePreview: {
    width: 28, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  previewIcon: { fontSize: 16, lineHeight: 1, color: 'var(--lsd-text)' },
  label: { fontSize: 8, color: 'var(--lsd-text-muted)', wordBreak: 'keep-all' as any },
};
