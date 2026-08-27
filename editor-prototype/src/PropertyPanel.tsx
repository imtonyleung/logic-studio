import { NodeStyle } from './types/flowchart';

interface Props {
  node: { id: string; data: { label: string; style: NodeStyle } } | null;
  onUpdateLabel: (label: string) => void;
  onUpdateStyle: (updates: Partial<NodeStyle>) => void;
  colorPresets: string[];
  onDelete: () => void;
}

export function PropertyPanel({ node, onUpdateLabel, onUpdateStyle, colorPresets, onDelete }: Props) {
  if (!node) {
    return (
      <div style={{
        width: 240, flexShrink: 0, background: '#F8FAFC',
        borderLeft: '1px solid #E2E8F0',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, color: '#94A3B8', fontFamily: 'Inter, system-ui, sans-serif',
      }}>
        点击节点查看属性
      </div>
    );
  }

  const s = node.data.style;

  return (
    <div style={{
      width: 240, flexShrink: 0, background: '#F8FAFC',
      borderLeft: '1px solid #E2E8F0',
      overflowY: 'auto', fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <div style={{ padding: '12px 14px 8px', borderBottom: '1px solid #E2E8F0' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#1E293B' }}>属性面板</div>
        <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>ID: {node.id}</div>
      </div>

      {/* 标签 */}
      <div style={{ padding: '10px 14px' }}>
        <label style={{ fontSize: 11, color: '#64748B', display: 'block', marginBottom: 4 }}>标签</label>
        <input
          value={node.data.label}
          onChange={e => onUpdateLabel(e.target.value)}
          style={{
            width: '100%', padding: '5px 8px', fontSize: 12,
            border: '1px solid #CBD5E1', borderRadius: 6, outline: 'none', boxSizing: 'border-box',
          }}
        />
      </div>

      {/* 填充色 */}
      <div style={{ padding: '4px 14px' }}>
        <label style={{ fontSize: 11, color: '#64748B', display: 'block', marginBottom: 4 }}>填充色</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {colorPresets.slice(0, 10).map(c => (
            <div key={c} onClick={() => onUpdateStyle({ fillColor: c })} style={{
              width: 22, height: 22, borderRadius: 4, background: c,
              border: s.fillColor === c ? '2px solid #1E293B' : '1px solid #CBD5E1',
              cursor: 'pointer',
            }} />
          ))}
          <input type="color" value={s.fillColor || '#FFFFFF'}
            onChange={e => onUpdateStyle({ fillColor: e.target.value })}
            style={{ width: 22, height: 22, border: 'none', padding: 0, cursor: 'pointer' }} />
        </div>
      </div>

      {/* 边框色 */}
      <div style={{ padding: '4px 14px' }}>
        <label style={{ fontSize: 11, color: '#64748B', display: 'block', marginBottom: 4 }}>边框色</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {colorPresets.slice(0, 10).map(c => (
            <div key={c} onClick={() => onUpdateStyle({ strokeColor: c })} style={{
              width: 22, height: 22, borderRadius: 4, background: c,
              border: s.strokeColor === c ? '2px solid #1E293B' : '1px solid #CBD5E1',
              cursor: 'pointer',
            }} />
          ))}
          <input type="color" value={s.strokeColor || '#3B82F6'}
            onChange={e => onUpdateStyle({ strokeColor: e.target.value })}
            style={{ width: 22, height: 22, border: 'none', padding: 0, cursor: 'pointer' }} />
        </div>
      </div>

      {/* 字号 */}
      <div style={{ padding: '4px 14px' }}>
        <label style={{ fontSize: 11, color: '#64748B', display: 'block', marginBottom: 4 }}>字号: {s.fontSize ?? 14}px</label>
        <input type="range" min={8} max={32} value={s.fontSize || 14}
          onChange={e => onUpdateStyle({ fontSize: Number(e.target.value) })}
          style={{ width: '100%' }} />
      </div>

      {/* 字重 */}
      <div style={{ padding: '4px 14px' }}>
        <label style={{ fontSize: 11, color: '#64748B', display: 'block', marginBottom: 4 }}>字重</label>
        <select value={s.fontWeight || 'normal'} onChange={e => onUpdateStyle({ fontWeight: e.target.value })}
          style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid #CBD5E1', borderRadius: 6, background: 'white' }}>
          <option value="normal">正常</option>
          <option value="bold">粗体</option>
          <option value="300">细体</option>
        </select>
      </div>

      {/* 对齐 */}
      <div style={{ padding: '4px 14px' }}>
        <label style={{ fontSize: 11, color: '#64748B', display: 'block', marginBottom: 4 }}>对齐</label>
        <div style={{ display: 'flex', gap: 4 }}>
          {(['left', 'center', 'right'] as const).map(a => (
            <button key={a} onClick={() => onUpdateStyle({ textAlign: a })} style={{
              flex: 1, padding: '4px 0', fontSize: 11, border: '1px solid #CBD5E1',
              borderRadius: 4, background: s.textAlign === a ? '#3B82F6' : 'white',
              color: s.textAlign === a ? 'white' : '#334155', cursor: 'pointer',
            }}>{a}</button>
          ))}
        </div>
      </div>

      {/* 圆角（仅 roundRect） */}
      {node.data.style.borderRadius !== undefined && (
        <div style={{ padding: '4px 14px' }}>
          <label style={{ fontSize: 11, color: '#64748B', display: 'block', marginBottom: 4 }}>圆角: {s.borderRadius ?? 0}px</label>
          <input type="range" min={0} max={40} value={s.borderRadius ?? 0}
            onChange={e => onUpdateStyle({ borderRadius: Number(e.target.value) })}
            style={{ width: '100%' }} />
        </div>
      )}

      {/* 删除按钮 */}
      <div style={{ padding: '10px 14px', borderTop: '1px solid #E2E8F0' }}>
        <button onClick={onDelete} style={{
          width: '100%', padding: '6px 0', fontSize: 12,
          background: '#FEF2F2', color: '#EF4444', border: '1px solid #FECACA',
          borderRadius: 6, cursor: 'pointer',
        }}>删除节点</button>
      </div>
    </div>
  );
}
