/**
 * lsd-render · Legend 图例自动生成 —— 单元测试
 */
import { describe, it, expect } from 'vitest';
import { buildLegend, NODE_TYPE_NAMES, LINE_TYPE_NAMES } from './legend';
import type { ViewNode, ViewEdge } from '../bridge/to-view';

function node(partial: Partial<ViewNode>): ViewNode {
  const { data, ...rest } = partial;
  return {
    id: 'n1',
    type: 'rect',
    position: { x: 0, y: 0 },
    ...rest,
    data: { label: '节点', style: {}, ...(data ?? {}) },
  } as ViewNode;
}

function edge(partial: Partial<ViewEdge>): ViewEdge {
  return {
    id: 'e1',
    source: 'n1',
    target: 'n2',
    ...partial,
  } as ViewEdge;
}

describe('buildLegend', () => {
  it('节点按类型去重', () => {
    const data = buildLegend(
      [node({ id: 'a', type: 'rect' }), node({ id: 'b', type: 'rect' }), node({ id: 'c', type: 'decision' })],
      [],
    );
    const nodes = data.entries.filter((e) => e.kind === 'node');
    expect(nodes).toHaveLength(2);
  });

  it('节点取实际填充色，缺省为白色', () => {
    const data = buildLegend(
      [node({ id: 'a', type: 'rect', data: { label: 'x', style: { fillColor: '#FEE2E2' } } }), node({ id: 'b', type: 'decision' })],
      [],
    );
    const rect = data.entries.find((e) => e.kind === 'node' && e.type === 'rect');
    const decision = data.entries.find((e) => e.kind === 'node' && e.type === 'decision');
    expect(rect?.color).toBe('#FEE2E2');
    expect(decision?.color).toBe('#ffffff');
  });

  it('节点标签使用中文映射', () => {
    const data = buildLegend([node({ id: 'a', type: 'terminator' })], []);
    const n = data.entries[0];
    expect(n.label).toBe(NODE_TYPE_NAMES['terminator']);
  });

  it('连线按线型去重', () => {
    const data = buildLegend(
      [],
      [
        edge({ id: 'e1', data: { lsdLineType: 'orthogonal' }, style: { stroke: '#ff0000' } }),
        edge({ id: 'e2', data: { lsdLineType: 'orthogonal' }, style: { stroke: '#00ff00' } }),
        edge({ id: 'e3', data: { lsdLineType: 'straight' }, style: { stroke: '#0000ff' } }),
      ],
    );
    const edges = data.entries.filter((e) => e.kind === 'edge');
    expect(edges).toHaveLength(2);
    // 同一线型取第一条的颜色
    const orth = edges.find((e) => e.lineType === 'orthogonal');
    expect(orth?.strokeColor).toBe('#ff0000');
  });

  it('连线线型缺省视为 straight', () => {
    const data = buildLegend([], [edge({ id: 'e1' })]);
    const e = data.entries.find((en) => en.kind === 'edge');
    expect(e?.lineType).toBe('straight');
    expect(e?.label).toBe(LINE_TYPE_NAMES.straight);
  });

  it('节点在前、连线在后排序', () => {
    const data = buildLegend(
      [node({ id: 'a', type: 'rect' })],
      [edge({ id: 'e1', data: { lsdLineType: 'bezier' } })],
    );
    expect(data.entries[0].kind).toBe('node');
    expect(data.entries[1].kind).toBe('edge');
  });

  it('空图返回空条目', () => {
    const data = buildLegend([], []);
    expect(data.entries).toHaveLength(0);
  });
});
