import React from 'react';
import type { Layer } from '../model';

interface Props {
  layers: Layer[];
  /** 当前选中的节点 ID（用于「加入图层」） */
  selectedNodeIds: string[];
  onAddLayer: () => void;
  onRemoveLayer: (id: string) => void;
  onRenameLayer: (id: string, name: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLocked: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onAddSelectedToLayer: (layerId: string) => void;
  onRemoveNodeFromLayer: (layerId: string, nodeId: string) => void;
}

/**
 * 图层面板（2.4.5，PPT 式）：
 * 每层支持显隐（眼睛）/锁定（锁）/重命名/上下移排序/删除；
 * 选中节点可一键加入指定图层。图层是独立于泳道/分组的组织维度。
 */
export function LayerPanel({
  layers,
  selectedNodeIds,
  onAddLayer,
  onRemoveLayer,
  onRenameLayer,
  onToggleVisible,
  onToggleLocked,
  onMoveLayer,
  onAddSelectedToLayer,
  onRemoveNodeFromLayer,
}: Props) {
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingName, setEditingName] = React.useState('');
  const [expanded, setExpanded] = React.useState(true);

  const startEdit = (layer: Layer) => {
    setEditingId(layer.id);
    setEditingName(layer.name);
  };

  const commitEdit = () => {
    if (editingId && editingName.trim()) onRenameLayer(editingId, editingName.trim());
    setEditingId(null);
  };

  return (
    <div style={styles.wrap}>
      <div style={styles.header}>
        <span
          style={styles.title}
          onClick={() => setExpanded(v => !v)}
          title={expanded ? '收起' : '展开'}
        >{expanded ? '▾' : '▸'} 图层</span>
        <button style={styles.addBtn} onClick={onAddLayer} title="新建图层">＋</button>
      </div>

      {expanded && (
        <div style={styles.body}>
          {layers.length === 0 && (
            <div style={styles.empty}>暂无图层，点 ＋ 新建</div>
          )}

          {layers.map((layer, idx) => (
            <div key={layer.id} style={styles.layerRow}>
              {/* 显隐 */}
              <button
                style={styles.iconBtn}
                onClick={() => onToggleVisible(layer.id)}
                title={layer.visible ? '点击隐藏' : '点击显示'}
              >{layer.visible ? '👁' : '—'}</button>
              {/* 锁定 */}
              <button
                style={styles.iconBtn}
                onClick={() => onToggleLocked(layer.id)}
                title={layer.locked ? '点击解锁' : '点击锁定'}
              >{layer.locked ? '🔒' : '🔓'}</button>
              {/* 名称（双击重命名） */}
              {editingId === layer.id ? (
                <input
                  autoFocus
                  value={editingName}
                  onChange={e => setEditingName(e.target.value)}
                  onBlur={commitEdit}
                  onKeyDown={e => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditingId(null); }}
                  style={styles.nameInput}
                />
              ) : (
                <span
                  style={{ ...styles.name, ...(layer.visible ? {} : { textDecoration: 'line-through', opacity: 0.5 }) }}
                  onDoubleClick={() => startEdit(layer)}
                  title="双击重命名"
                >{layer.name} ({layer.nodes.length})</span>
              )}
              {/* 上移/下移 */}
              <button style={styles.iconBtn} onClick={() => onMoveLayer(layer.id, 'up')} disabled={idx === 0} title="上移（更上层）">↑</button>
              <button style={styles.iconBtn} onClick={() => onMoveLayer(layer.id, 'down')} disabled={idx === layers.length - 1} title="下移（更下层）">↓</button>
              {/* 删除 */}
              <button style={styles.iconBtn} onClick={() => onRemoveLayer(layer.id)} title="删除图层">✕</button>
            </div>
          ))}

          {/* 选中节点 → 加入图层 */}
          {selectedNodeIds.length > 0 && layers.length > 0 && (
            <div style={styles.addSel}>
              <span style={styles.addSelLabel}>选中 {selectedNodeIds.length} 节点 →</span>
              {layers.map(layer => (
                <button
                  key={layer.id}
                  style={styles.addSelBtn}
                  onClick={() => onAddSelectedToLayer(layer.id)}
                >{layer.name}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrap: {
    width: 280, flexShrink: 0,
    background: 'var(--lsd-panel-solid)',
    borderLeft: '1px solid var(--lsd-border)',
    borderBottom: '1px solid var(--lsd-border)',
    fontFamily: 'var(--lsd-font-sans)',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '8px 14px',
  },
  title: { fontSize: 12, fontWeight: 600, color: 'var(--lsd-text)', cursor: 'pointer', userSelect: 'none' },
  addBtn: {
    padding: '0 8px', fontSize: 14, lineHeight: '18px',
    border: '1px solid var(--lsd-border)', borderRadius: 4,
    background: 'transparent', color: 'var(--lsd-text)', cursor: 'pointer',
  },
  body: { padding: '0 10px 10px' },
  empty: { fontSize: 11, color: 'var(--lsd-text-muted)', padding: '6px 0' },
  layerRow: {
    display: 'flex', alignItems: 'center', gap: 4,
    padding: '4px 2px', borderBottom: '1px solid var(--lsd-border)',
  },
  iconBtn: {
    padding: '1px 5px', fontSize: 12, lineHeight: '16px',
    border: 'none', background: 'transparent', color: 'var(--lsd-text-muted)',
    cursor: 'pointer',
  },
  name: { flex: 1, fontSize: 12, color: 'var(--lsd-text)', cursor: 'default', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  nameInput: {
    flex: 1, fontSize: 12, padding: '2px 4px',
    border: '1px solid var(--lsd-border-strong)', borderRadius: 3,
    background: 'var(--lsd-bg)', color: 'var(--lsd-text)',
  },
  addSel: { marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' },
  addSelLabel: { fontSize: 11, color: 'var(--lsd-text-muted)' },
  addSelBtn: {
    padding: '2px 8px', fontSize: 11,
    border: '1px dashed var(--lsd-border-strong)', borderRadius: 4,
    background: 'transparent', color: 'var(--lsd-text-muted)', cursor: 'pointer',
  },
};
