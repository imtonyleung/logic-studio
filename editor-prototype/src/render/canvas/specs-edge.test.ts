import { describe, expect, it } from 'vitest';
import type { ViewEdge, ViewNode } from '../../bridge/to-view';
import { edgeToSpecs } from './specs';
import type { ArrowheadType } from '../../model/types';

function makeNode(overrides: Partial<ViewNode>): ViewNode {
  return {
    id: 'n_1',
    type: 'rect',
    position: { x: 0, y: 0 },
    width: 140,
    height: 60,
    data: { label: '节点', style: { fillColor: '#ffffff', strokeColor: '#475569', strokeWidth: 1.5, fontSize: 13 } },
    ...overrides,
  } as ViewNode;
}

function makeEdge(overrides: Partial<ViewEdge>): ViewEdge {
  return {
    id: 'e_1',
    source: 'a',
    target: 'b',
    style: { stroke: '#64748b', strokeWidth: 2 },
    ...overrides,
  } as ViewEdge;
}

function nodeById() {
  return new Map<string, ViewNode>([
    ['a', makeNode({ id: 'a', position: { x: 0, y: 0 }, width: 100, height: 40 })],
    ['b', makeNode({ id: 'b', position: { x: 200, y: 40 }, width: 100, height: 40 })],
  ]);
}

describe('canvas/specs 智能连线 · 布线', () => {
  it('默认 orthogonal：水平对齐节点 → 两点直线', () => {
    // a/b 中心 y 均为 20（完全水平对齐）→ 正交路由退化为直线
    const aligned = new Map<string, ViewNode>([
      ['a', makeNode({ id: 'a', position: { x: 0, y: 0 }, width: 100, height: 40 })],
      ['b', makeNode({ id: 'b', position: { x: 200, y: 0 }, width: 100, height: 40 })],
    ]);
    const draw = edgeToSpecs(makeEdge({}), aligned);
    expect(draw).not.toBeNull();
    const line = draw!.shapes[0];
    expect(line.kind).toBe('polyline');
    if (line.kind === 'polyline') {
      expect(line.points).toHaveLength(2);
    }
  });

  it('默认 orthogonal：错位节点 → 直角折线（≥3 点）', () => {
    // b 中心 y=60 ≠ a 中心 y=20（错位）→ 自动折线
    const draw = edgeToSpecs(makeEdge({}), nodeById());
    expect(draw).not.toBeNull();
    const line = draw!.shapes[0];
    expect(line.kind).toBe('polyline');
    if (line.kind === 'polyline') {
      expect(line.points.length).toBeGreaterThanOrEqual(3);
      // 相邻段要么水平要么垂直
      for (let i = 1; i < line.points.length; i++) {
        const dx = Math.abs(line.points[i][0] - line.points[i - 1][0]);
        const dy = Math.abs(line.points[i][1] - line.points[i - 1][1]);
        expect(dx < 1e-6 || dy < 1e-6).toBe(true);
      }
    }
  });

  it('orthogonal：正交折线路径 ≥3 点且为直角', () => {
    const draw = edgeToSpecs(makeEdge({ data: { lsdLineType: 'orthogonal' } }), nodeById());
    const line = draw!.shapes[0];
    expect(line.kind).toBe('polyline');
    if (line.kind === 'polyline') {
      expect(line.points.length).toBeGreaterThanOrEqual(3);
      // 相邻段要么水平要么垂直
      for (let i = 1; i < line.points.length; i++) {
        const dx = Math.abs(line.points[i][0] - line.points[i - 1][0]);
        const dy = Math.abs(line.points[i][1] - line.points[i - 1][1]);
        expect(dx < 1e-6 || dy < 1e-6).toBe(true);
      }
    }
  });

  it('bezier：贝塞尔采样为 25 个点（24 段）', () => {
    const draw = edgeToSpecs(makeEdge({ data: { lsdLineType: 'bezier' } }), nodeById());
    const line = draw!.shapes[0];
    expect(line.kind).toBe('polyline');
    if (line.kind === 'polyline') {
      expect(line.points).toHaveLength(25);
      const [s, t] = [line.points[0], line.points[24]];
      expect(s).toEqual([50, 20]); // a 中心
      expect(t).toEqual([250, 60]); // b 中心
    }
  });
});

describe('canvas/specs 智能连线 · 6 种箭头', () => {
  const cases: Array<{ arrow: ArrowheadType; kind: string }> = [
    { arrow: 'none', kind: 'only-line' },
    { arrow: 'classic', kind: 'polyline' },
    { arrow: 'triangle', kind: 'polygon' },
    { arrow: 'block', kind: 'polygon' },
    { arrow: 'diamond', kind: 'polygon' },
    { arrow: 'circle', kind: 'ellipse' },
  ];

  it.each(cases)('arrowhead=$arrow → $kind', ({ arrow, kind }) => {
    const draw = edgeToSpecs(makeEdge({ data: { lsdArrowhead: arrow } }), nodeById());
    expect(draw).not.toBeNull();
    if (arrow === 'none') {
      expect(draw!.shapes).toHaveLength(1);
    } else {
      expect(draw!.shapes[1].kind).toBe(kind);
    }
  });

  it('none 不追加任何箭头形状', () => {
    const draw = edgeToSpecs(makeEdge({ data: { lsdArrowhead: 'none' } }), nodeById());
    expect(draw!.shapes).toHaveLength(1);
  });
});

describe('canvas/specs 智能连线 · 端口与动画', () => {
  it('sourceHandle/targetHandle 指定端口端点', () => {
    const draw = edgeToSpecs(
      makeEdge({ sourceHandle: 'source-right', targetHandle: 'left', data: { lsdLineType: 'straight' } }),
      nodeById(),
    );
    const line = draw!.shapes[0];
    if (line.kind === 'polyline') {
      expect(line.points[0]).toEqual([100, 20]); // a 右侧中点
      expect(line.points[line.points.length - 1]).toEqual([200, 60]); // b 左侧中点
    }
  });

  it('animated=true → EdgeDraw.animated 标记 + 虚线', () => {
    const draw = edgeToSpecs(makeEdge({ animated: true, data: { lsdAnimated: true } }), nodeById());
    expect(draw!.animated).toBe(true);
    const line = draw!.shapes[0];
    if (line.kind === 'polyline') {
      expect(line.dashArray).toBe('8,6');
    }
  });

  it('跨页边保留 targetPageId 并虚线', () => {
    const draw = edgeToSpecs(makeEdge({ data: { targetPageId: 'page_2', crossPage: true } }), nodeById());
    expect(draw!.targetPageId).toBe('page_2');
    const line = draw!.shapes[0];
    if (line.kind === 'polyline') {
      expect(line.dashArray).toBe('6,4');
    }
  });
});
