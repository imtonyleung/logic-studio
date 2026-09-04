import React from 'react';
import type { Node, Edge } from '../model';

/** 组件片段（个人组件库条目） */
export interface LibraryComponent {
  id: string;
  name: string;
  nodes: Node[];
  edges: Edge[];
}

interface Props {
  components: LibraryComponent[];
  /** 当前选中节点数（用于「存为组件」提示） */
  selectedCount: number;
  onSaveComponent: (name: string) => void;
  onInsertComponent: (comp: LibraryComponent) => void;
  onExportComponent: (comp: LibraryComponent) => void;
  onDeleteComponent: (id: string) => void;
  onImportFile: (file: File) => void;
}

/**
 * 组件库（2.4.4，个人账号下）：
 * 框选片段 → 存为组件（localStorage 个人库）；点击插入回画布（自动重 ID）；
 * 打包导出 .lsd 片段文件 → 发给同事 → 导入（团队共享 = 传文件，零后端）。
 */
export function ComponentLibraryPanel({
  components,
  selectedCount,
  onSaveComponent,
  onInsertComponent,
  onExportComponent,
  onDeleteComponent,
  onImportFile,
}: Props) {
  const [expanded, setExpanded] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState('');
  const fileRef = React.useRef<HTMLInputElement>(null);

  const beginSave = () => {
    if (selectedCount === 0) {
      alert('请先框选/选中要保存为组件的节点');
      return;
    }
    setSaving(true);
    setName(`组件 ${components.length + 1}`);
  };

  const commitSave = () => {
    if (name.trim()) onSaveComponent(name.trim());
    setSaving(false);
    setName('');
  };

  return (
    <div style={styles.wrap}>
      <div style={styles.header}>
        <span style={styles.title} onClick={() => setExpanded(v => !v)} title={expanded ? '收起' : '展开'}>
          {expanded ? '▾' : '▸'} 组件库
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button style={styles.smallBtn} onClick={beginSave} title={selectedCount > 0 ? `保存当前选中（${selectedCount} 节点）为组件` : '先框选节点再保存'}>
            ＋存组件
          </button>
          <button style={styles.smallBtn} onClick={() => fileRef.current?.click()} title="导入 .lsd 组件文件">导入</button>
        </div>
      </div>

      {expanded && (
        <div style={styles.body}>
          {saving && (
            <div style={styles.saveRow}>
              <input
                autoFocus
                value={name}
                onChange={e => setName(e.target.value)}
                onBlur={commitSave}
                onKeyDown={e => { if (e.key === 'Enter') commitSave(); if (e.key === 'Escape') setSaving(false); }}
                placeholder="组件名称"
                style={styles.nameInput}
              />
            </div>
          )}

          {components.length === 0 && !saving && (
            <div style={styles.empty}>框选节点 → 「＋存组件」，或「导入」同事发的组件文件</div>
          )}

          {components.map(comp => (
            <div key={comp.id} style={styles.compRow}>
              <span style={styles.compName} title={`${comp.nodes.length} 节点 · ${comp.edges.length} 连线`}>
                {comp.name}
                <span style={styles.compMeta}>（{comp.nodes.length}N/{comp.edges.length}E）</span>
              </span>
              <button style={styles.actionBtn} onClick={() => onInsertComponent(comp)} title="插入到画布（自动重新生成 ID）">插入</button>
              <button style={styles.actionBtn} onClick={() => onExportComponent(comp)} title="导出为 .lsd 组件文件">导出</button>
              <button style={styles.delBtn} onClick={() => onDeleteComponent(comp.id)} title="删除组件">✕</button>
            </div>
          ))}

          <input
            ref={fileRef}
            type="file"
            accept=".lsd,application/json"
            style={{ display: 'none' }}
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) onImportFile(f);
              e.target.value = '';
            }}
          />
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
  smallBtn: {
    padding: '2px 8px', fontSize: 11,
    border: '1px solid var(--lsd-border)', borderRadius: 4,
    background: 'transparent', color: 'var(--lsd-text-muted)', cursor: 'pointer',
  },
  body: { padding: '0 10px 10px' },
  empty: { fontSize: 11, color: 'var(--lsd-text-muted)', padding: '6px 0', lineHeight: 1.5 },
  saveRow: { margin: '6px 0' },
  nameInput: {
    width: '100%', fontSize: 12, padding: '3px 6px', boxSizing: 'border-box',
    border: '1px solid var(--lsd-border-strong)', borderRadius: 4,
    background: 'var(--lsd-bg)', color: 'var(--lsd-text)',
  },
  compRow: {
    display: 'flex', alignItems: 'center', gap: 4,
    padding: '4px 2px', borderBottom: '1px solid var(--lsd-border)',
  },
  compName: { flex: 1, fontSize: 12, color: 'var(--lsd-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  compMeta: { fontSize: 10, color: 'var(--lsd-text-muted)' },
  actionBtn: {
    padding: '1px 6px', fontSize: 11,
    border: '1px solid var(--lsd-border)', borderRadius: 3,
    background: 'transparent', color: 'var(--lsd-text-muted)', cursor: 'pointer',
  },
  delBtn: {
    padding: '1px 5px', fontSize: 11,
    border: 'none', background: 'transparent', color: 'var(--lsd-text-muted)', cursor: 'pointer',
  },
};
