import { useMemo, useState, useCallback } from 'react';
import type { ViewNode, ViewEdge } from '../bridge/to-view';

interface Props {
  selectedNodes: ViewNode[];
  edges: ViewEdge[];
  graphData: { nodes: ViewNode[]; edges: ViewEdge[] };
  colorPresets: string[];
  onCommand: (c: any) => void;
  onClearSelection: () => void;
  onUpdateNode?: (id: string, updates: Partial<{ label: string; style: any }>) => void;
}

export function PropertyPanel({
  selectedNodes,
  edges,
  graphData,
  colorPresets,
  onCommand,
  onClearSelection,
  onUpdateNode,
}: Props) {
  const [formatBrushActive, setFormatBrushActive] = useState(false);

  const selectedNode = selectedNodes.length > 0 ? selectedNodes[0] : null;

  const handleFormatBrush = useCallback(() => {
    if (!selectedNode) return;
    onCommand({ type: 'FORMAT_BRUSH', sourceId: selectedNode.id });
    setFormatBrushActive(true);
  }, [selectedNode, onCommand]);

  const handleAlign = useCallback((type: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
    if (selectedNodes.length < 2) return;
    onCommand({ type: 'ALIGN', alignType: type, nodeIds: selectedNodes.map(n => n.id) });
  }, [selectedNodes, onCommand]);

  if (selectedNodes.length === 0) {
    return (
      <div style={{
        width: 280, flexShrink: 0, background: 'var(--lsd-panel-solid)',
        borderLeft: '1px solid var(--lsd-border)',
        display: 'flex', flexDirection: 'column',
        fontFamily: 'var(--lsd-font-sans)',
      }}>
        <div style={{ padding: '12px 14px 8px', borderBottom: '1px solid var(--lsd-border)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--lsd-text)' }}>属性面板</div>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--lsd-text-muted)', fontSize: 12 }}>
          点击节点或框选多节点查看属性
        </div>
      </div>
    );
  }

  return (
    <div style={{
      width: 280, flexShrink: 0, background: 'var(--lsd-panel-solid)',
      borderLeft: '1px solid var(--lsd-border)',
      overflowY: 'auto', fontFamily: 'var(--lsd-font-sans)',
    }}>
      <div style={{ padding: '12px 14px 8px', borderBottom: '1px solid var(--lsd-border)' }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--lsd-text)' }}>属性面板</div>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginTop: 2 }}>
          已选 {selectedNodes.length} 个节点
        </div>
      </div>

      {/* 批量操作 */}
      <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--lsd-border)' }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>批量操作</div>
        <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
          <button
            onClick={handleFormatBrush}
            style={{
              flex: 1, padding: '5px 0', fontSize: 11,
              background: formatBrushActive ? 'var(--lsd-sem-security-fill)' : 'var(--lsd-bg)',
              color: formatBrushActive ? 'var(--lsd-sem-security)' : 'var(--lsd-text)',
              border: '1px solid var(--lsd-sem-security)', borderRadius: 4, cursor: 'pointer',
            }}
          >🎨 格式刷</button>
          <button
            onClick={onClearSelection}
            style={{
              flex: 1, padding: '5px 0', fontSize: 11,
              background: 'var(--lsd-bg)', color: 'var(--lsd-text-muted)',
              border: '1px solid var(--lsd-border)', borderRadius: 4, cursor: 'pointer',
            }}
          >取消选择</button>
        </div>
        {selectedNodes.length >= 2 && (
          <>
            <div style={{ fontSize: 10, color: 'var(--lsd-text-muted)', marginBottom: 4 }}>对齐方式</div>
            <div style={{ display: 'flex', gap: 3 }}>
              {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map(a => (
                <button key={a} onClick={() => handleAlign(a)} style={{
                  flex: 1, padding: '4px 2px', fontSize: 10,
                  border: '1px solid var(--lsd-border)', borderRadius: 3,
                  background: 'var(--lsd-bg)', color: 'var(--lsd-text)', cursor: 'pointer',
                }}>{a}</button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* 单个节点属性（仅选中1个时显示详细） */}
      {selectedNodes.length === 1 && selectedNode && (
        <div>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--lsd-border)' }}>
            <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>节点属性</div>
            <div style={{ fontSize: 10, color: 'var(--lsd-text-muted)', marginBottom: 4 }}>ID: {selectedNode.id}</div>
            {onUpdateNode && (
              <div style={{ marginBottom: 6 }}>
                <label style={{ fontSize: 11, color: 'var(--lsd-text-muted)', display: 'block', marginBottom: 2 }}>标签</label>
                <input
                  value={selectedNode.data.label}
                  onChange={e => onUpdateNode?.(selectedNode.id, { label: e.target.value })}
                  style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, boxSizing: 'border-box', background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* 公共样式 - 填充色 */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)' }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>填充色</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {colorPresets.slice(0, 12).map(c => (
            <div key={c}
              onClick={() => selectedNodes.forEach(n => onUpdateNode?.(n.id, { style: { ...n.style, fillColor: c } }))}
              style={{ width: 20, height: 20, borderRadius: 4, background: c, cursor: 'pointer', border: '1px solid var(--lsd-border-strong)' }}
              title={c}
            />
          ))}
          {selectedNodes[0] && (
            <input type="color" value={(selectedNodes[0]?.style as any)?.fillColor || '#FFFFFF'}
              onChange={e => selectedNodes.forEach(n => onUpdateNode?.(n.id, { style: { ...n.style, fillColor: e.target.value } }))}
              style={{ width: 20, height: 20, border: 'none', padding: 0, cursor: 'pointer' }} />
          )}
        </div>
      </div>

      {/* 公共样式 - 边框色 */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)' }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>边框色</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {colorPresets.slice(0, 12).map(c => (
            <div key={c}
              onClick={() => selectedNodes.forEach(n => onUpdateNode?.(n.id, { style: { ...n.style, strokeColor: c } }))}
              style={{ width: 20, height: 20, borderRadius: 4, background: c, cursor: 'pointer', border: '1px solid var(--lsd-border-strong)' }}
              title={c}
            />
          ))}
          {selectedNodes[0] && (
            <input type="color" value={(selectedNodes[0]?.style as any)?.strokeColor || '#3B82F6'}
              onChange={e => selectedNodes.forEach(n => onUpdateNode?.(n.id, { style: { ...n.style, strokeColor: e.target.value } }))}
              style={{ width: 20, height: 20, border: 'none', padding: 0, cursor: 'pointer' }} />
          )}
        </div>
      </div>

      {/* 对齐方式（文字） */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)' }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>文字对齐</div>
        <div style={{ display: 'flex', gap: 4 }}>
          {(['left', 'center', 'right'] as const).map(a => (
            <button key={a}
              onClick={() => selectedNodes.forEach(n => onUpdateNode?.(n.id, { style: { ...n.style, textAlign: a } }))}
              style={{
                flex: 1, padding: '4px 0', fontSize: 11,
                border: '1px solid var(--lsd-border-strong)', borderRadius: 4,
                background: selectedNodes[0]?.style?.textAlign === a ? 'var(--lsd-accent)' : 'var(--lsd-bg)',
                color: selectedNodes[0]?.style?.textAlign === a ? '#fff' : 'var(--lsd-text)',
                cursor: 'pointer',
              }}>{a}</button>
          ))}
        </div>
      </div>

      {/* 字号 */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)' }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>字号</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="range" min={8} max={32} value={(selectedNodes[0]?.style as any)?.fontSize || 14}
            onChange={e => selectedNodes.forEach(n => onUpdateNode?.(n.id, { style: { ...(n.style || {}), fontSize: Number(e.target.value) } }))}
            style={{ flex: 1 }} />
          <span style={{ fontSize: 11, color: 'var(--lsd-text-muted)', minWidth: 24 }}>{(selectedNodes[0]?.style as any)?.fontSize || 14}px</span>
        </div>
      </div>

      {/* 字重 */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)' }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 4, fontWeight: 600 }}>字重</div>
        <select
          value={(selectedNodes[0]?.style as any)?.fontWeight || 'normal'}
          onChange={e => selectedNodes.forEach(n => onUpdateNode?.(n.id, { style: { ...(n.style || {}), fontWeight: e.target.value } }))}
          style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
        >
          <option value="normal">正常</option>
          <option value="bold">粗体</option>
          <option value="300">细体</option>
        </select>
      </div>

      {/* 删除按钮 */}
      <div style={{ padding: '10px 14px', borderTop: '1px solid var(--lsd-border)' }}>
        <button onClick={() => selectedNodes.forEach(n => onCommand({ type: 'DELETE', nodeId: n.id }))} style={{
          width: '100%', padding: '6px 0', fontSize: 12,
          background: 'var(--lsd-sem-security-fill)', color: 'var(--lsd-sem-security)', border: '1px solid var(--lsd-sem-security)',
          borderRadius: 'var(--lsd-radius-sm)', cursor: 'pointer',
        }}>删除选中节点 ({selectedNodes.length})</button>
      </div>
    </div>
  );
}
