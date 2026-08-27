/**
 * 临时压测页：验证 CanvasStage 大图模式渲染 1000 节点。
 * 验证完成后删除。
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { ViewEdge, ViewNode } from './bridge/to-view';
import { CanvasStage } from './render/canvas/CanvasStage';

const NODE_COUNT = 1000;
const TYPES = ['decision', 'terminator', 'data', 'diamond', 'rect'];

function buildNodes(): ViewNode[] {
  const nodes: ViewNode[] = [];
  for (let i = 0; i < NODE_COUNT; i++) {
    const col = i % 25;
    const row = Math.floor(i / 25);
    nodes.push({
      id: `n_${i}`,
      type: TYPES[i % 5],
      position: { x: col * 180, y: row * 120 },
      width: 140,
      height: 60,
      data: {
        label: `Node ${i}`,
        style: { fillColor: '#ffffff', strokeColor: '#475569', strokeWidth: 1.5, fontSize: 13 },
      },
    } as ViewNode);
  }
  return nodes;
}

function buildEdges(nodes: ViewNode[]): ViewEdge[] {
  const edges: ViewEdge[] = [];
  for (let i = 1; i < nodes.length; i++) {
    edges.push({
      id: `e_${i}`,
      source: `n_${i - 1}`,
      target: `n_${i}`,
      style: { stroke: '#64748b', strokeWidth: 2 },
    } as ViewEdge);
  }
  return edges;
}

function StressApp() {
  const [count] = useState(NODE_COUNT);
  const [nodes] = useState<ViewNode[]>(() => buildNodes());
  const [edges] = useState<ViewEdge[]>(() => buildEdges(nodes));
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 10, color: 'var(--lsd-text-muted)', fontSize: 13, fontFamily: 'var(--lsd-font-mono)' }}>
        CanvasStage 压测 · {count} 节点 · 滚轮缩放 · 拖拽平移 · 双击空白
      </div>
      <CanvasStage nodes={nodes} edges={edges} selectedId={null} onSelect={() => {}} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StressApp />);
