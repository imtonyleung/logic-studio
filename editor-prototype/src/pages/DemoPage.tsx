/**
 * Logic Studio - 编辑器 Demo 页（直接内嵌测试数据，无需本地存储）
 */
import React from 'react';
import FlowchartEditor from '../FlowchartEditor';

const TEST_GRAPH = {
  pages: [
    {
      id: 'page-1',
      name: '流程图',
      nodes: [
        {
          id: 'node-1',
          type: 'process',
          x: 100, y: 80,
          width: 120, height: 60,
          data: { label: '开始', style: { fillColor: '#3B82F6', strokeColor: '#2563EB' } },
        },
        {
          id: 'node-2',
          type: 'process',
          x: 300, y: 80,
          width: 120, height: 60,
          data: { label: '处理', style: { fillColor: '#10B981', strokeColor: '#059669' } },
        },
        {
          id: 'node-3',
          type: 'decision',
          x: 200, y: 220,
          width: 140, height: 80,
          data: { label: '判断', style: { fillColor: '#F59E0B', strokeColor: '#D97706' } },
        },
        {
          id: 'node-4',
          type: 'terminator',
          x: 400, y: 220,
          width: 120, height: 60,
          data: { label: '结束', style: { fillColor: '#EF4444', strokeColor: '#DC2626' } },
        },
      ],
      edges: [
        { id: 'edge-1', source: 'node-1', target: 'node-2' },
        { id: 'edge-2', source: 'node-2', target: 'node-3' },
        { id: 'edge-3', source: 'node-2', target: 'node-4' },
        { id: 'edge-4', source: 'node-3', target: 'node-4' },
      ],
    },
  ],
};

export default function DemoPage() {
  return (
    <div style={{ width: '100%', height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--lsd-bg)' }}>
      <FlowchartEditor
        graph={TEST_GRAPH}
        onChange={() => {}}
        docTitle="Demo - A1A2A3A5 集成测试"
      />
    </div>
  );
}
