import { useState } from 'react';
import { SHAPE_LIBRARY, NodeType } from './types/flowchart';

export function ShapePanel({ onAddNode }: { onAddNode: (type: NodeType) => void }) {
  const [search, setSearch] = useState('');
  const filtered = SHAPE_LIBRARY.filter(s =>
    s.label.includes(search) || s.type.includes(search)
  );

  return (
    <div style={{
      width: 200, flexShrink: 0, background: '#F8FAFC',
      borderRight: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      <div style={{ padding: '12px 14px 8px', borderBottom: '1px solid #E2E8F0' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#1E293B', marginBottom: 8 }}>形状库</div>
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="搜索形状..."
          style={{
            width: '100%', padding: '5px 8px', fontSize: 12,
            border: '1px solid #CBD5E1', borderRadius: 6, outline: 'none',
            boxSizing: 'border-box', background: 'white',
          }}
        />
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 6px' }}>
        {filtered.map(item => (
          <button
            key={item.type}
            onClick={() => onAddNode(item.type)}
            title={`添加 ${item.label}`}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              width: '100%', padding: '7px 8px', marginBottom: 2,
              border: '1px solid transparent', borderRadius: 6,
              background: 'white', cursor: 'pointer', fontSize: 12, color: '#334155',
              textAlign: 'left', transition: 'border-color 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.borderColor = '#3B82F6')}
            onMouseLeave={e => (e.currentTarget.style.borderColor = 'transparent')}
          >
            <span style={{ fontSize: 16, width: 22, textAlign: 'center' }}>{item.preview}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>
      <div style={{ padding: '8px 14px', fontSize: 11, color: '#94A3B8', borderTop: '1px solid #E2E8F0' }}>
        点击添加 · 拖拽移动 · Delete 删除
      </div>
    </div>
  );
}
