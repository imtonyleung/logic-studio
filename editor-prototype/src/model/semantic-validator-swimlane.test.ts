import { describe, it, expect } from 'vitest';
import { validateSemantics } from './semantic-validator';
import type { Page } from './types';

interface SwimNode {
  id: string;
  label?: string;
  lane?: string;
  col?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

function makePage(nodes: SwimNode[], lanes: unknown[], phases?: unknown[]): Page {
  return {
    id: 'p1',
    name: 'swim',
    nodes: nodes.map((n, i) => ({
      id: n.id,
      type: 'rect',
      x: n.x ?? 40,
      y: n.y ?? 60,
      width: n.width ?? 100,
      height: n.height ?? 40,
      label: n.label ?? `Node ${i}`,
      style: {},
      ...(n.lane !== undefined ? { lane: n.lane } : {}),
      ...(n.col !== undefined ? { col: n.col } : {}),
    })) as never,
    edges: [],
    lanes: lanes as never,
    ...(phases ? { phases: phases as never } : {}),
  } as Page;
}

const LANES = [
  { id: 'L1', name: '销售', order: 0 },
  { id: 'L2', name: '客服', order: 1 },
];

function find(issues: { ruleCode: string }[], code: string) {
  return issues.filter((i) => i.ruleCode === code);
}

describe('semantic-validator · 泳道校验', () => {
  it('合法泳道图 → 无 wf-lane-* 错误', () => {
    const page = makePage(
      [
        { id: 'a', lane: 'L1', x: 40, y: 60 },
        { id: 'b', lane: 'L2', x: 40, y: 190 },
      ],
      LANES,
    );
    const report = validateSemantics(page);
    expect(find(report.errors, 'wf-lane-empty')).toHaveLength(0);
    expect(find(report.errors, 'wf-lane-overflow')).toHaveLength(0);
    expect(find(report.errors, 'wf-lane-head-clash')).toHaveLength(0);
  });

  it('空泳道 → wf-lane-empty (error)', () => {
    const page = makePage(
      [{ id: 'a', lane: 'L1', x: 40, y: 60 }],
      LANES,
    );
    const report = validateSemantics(page);
    expect(find(report.errors, 'wf-lane-empty')).toHaveLength(1);
  });

  it('节点越界（左侧）→ wf-lane-overflow (error)', () => {
    const page = makePage(
      [
        { id: 'a', lane: 'L1', x: 40, y: 60 },
        { id: 'b', lane: 'L1', x: -60, y: 60, width: 100 },
      ],
      LANES,
    );
    const report = validateSemantics(page);
    expect(find(report.errors, 'wf-lane-overflow').length).toBeGreaterThanOrEqual(1);
  });

  it('节点落在泳道头部 → wf-lane-head-clash (error)', () => {
    const page = makePage(
      [{ id: 'a', lane: 'L1', x: 40, y: 30 }],
      LANES,
    );
    const report = validateSemantics(page);
    expect(find(report.errors, 'wf-lane-head-clash')).toHaveLength(1);
  });

  it('阶段列区间重叠 → wf-lane-phase-overlap (error)', () => {
    const page = makePage(
      [
        { id: 'a', lane: 'L1', x: 40, y: 60 },
        { id: 'b', lane: 'L2', x: 40, y: 190 },
      ],
      LANES,
      [
        { id: 'ph1', name: 'P1', startCol: 0, endCol: 3 },
        { id: 'ph2', name: 'P2', startCol: 2, endCol: 5 },
      ],
    );
    const report = validateSemantics(page);
    expect(find(report.errors, 'wf-lane-phase-overlap')).toHaveLength(1);
  });

  it('节点偏离建议列 > 30px → wf-lane-col-offset (warning)', () => {
    const page = makePage(
      [
        { id: 'a', lane: 'L1', col: 0, x: 500, y: 60 },
        { id: 'b', lane: 'L2', x: 40, y: 190 },
      ],
      LANES,
    );
    const report = validateSemantics(page);
    expect(find(report.warnings, 'wf-lane-col-offset').length).toBeGreaterThanOrEqual(1);
  });

  it('布局恒保证泳道间距 >= 8 → 不产生 wf-lane-gap', () => {
    const page = makePage(
      [
        { id: 'a', lane: 'L1', x: 40, y: 60 },
        { id: 'b', lane: 'L2', x: 40, y: 190 },
      ],
      LANES,
    );
    const report = validateSemantics(page);
    expect(find(report.errors, 'wf-lane-gap')).toHaveLength(0);
  });

  it('引用不存在的泳道 → wf-lane-overflow (error)', () => {
    const page = makePage(
      [{ id: 'a', lane: 'GHOST', x: 40, y: 60 }],
      LANES,
    );
    const report = validateSemantics(page);
    expect(find(report.errors, 'wf-lane-overflow')).toHaveLength(1);
  });
});
