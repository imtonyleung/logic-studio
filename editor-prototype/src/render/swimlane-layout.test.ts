import { describe, it, expect } from 'vitest';
import { computeSwimlaneLayout, hitTestLane, clampToLane, colDeviation, LANE_HEADER_H, PHASE_H, LANE_GAP } from './swimlane-layout';

const LANES = [
  { id: 'L1', name: '销售', order: 0 },
  { id: 'L2', name: '客服', order: 1 },
];

const NODES = [
  { id: 'a', lane: 'L1', x: 40, y: 60, width: 100, height: 40 },
  { id: 'b', lane: 'L2', x: 40, y: 190, width: 100, height: 40 },
];

describe('swimlane-layout', () => {
  it('无 lanes → 返回 null', () => {
    expect(computeSwimlaneLayout(NODES, [])).toBeNull();
  });

  it('泳道按 order 升序排列，头部 30px', () => {
    const layout = computeSwimlaneLayout(NODES, LANES)!;
    expect(layout.lanes).toHaveLength(2);
    expect(layout.lanes[0].id).toBe('L1');
    expect(layout.lanes[0].header.height).toBe(LANE_HEADER_H);
    // 第二条泳道在其上方泳道之下 + gap
    expect(layout.lanes[1].rect.y).toBe(layout.lanes[0].rect.y + layout.lanes[0].rect.height + LANE_GAP);
  });

  it('宽自适应：节点右界 + pad，且不小于 640', () => {
    const layout = computeSwimlaneLayout(NODES, LANES)!;
    expect(layout.width).toBeGreaterThanOrEqual(640);
    const wide = computeSwimlaneLayout(
      [{ id: 'c', lane: 'L1', x: 900, y: 60, width: 100, height: 40 }],
      LANES,
    )!;
    expect(wide.width).toBeGreaterThanOrEqual(900 + 100 + 16);
  });

  it('phase 顶部带按列比例定位', () => {
    const layout = computeSwimlaneLayout(
      NODES,
      LANES,
      [{ id: 'ph1', name: 'P1', startCol: 0, endCol: 3 }],
    )!;
    expect(layout.phases).toHaveLength(1);
    expect(layout.phases[0].rect.y).toBe(0);
    expect(layout.phases[0].rect.height).toBe(PHASE_H);
    expect(layout.phases[0].rect.width).toBeCloseTo(layout.width / 2);
  });

  it('hitTestLane：节点中心命中泳道内容区', () => {
    const layout = computeSwimlaneLayout(NODES, LANES)!;
    expect(hitTestLane(layout, 40, 60, 100, 40)).toBe('L1');
    expect(hitTestLane(layout, 40, 190, 100, 40)).toBe('L2');
    // 头部区域不命中
    expect(hitTestLane(layout, 40, 40, 100, 10)).toBeNull();
  });

  it('clampToLane：将节点限制在泳道内容区内', () => {
    const layout = computeSwimlaneLayout(NODES, LANES)!;
    const lane = layout.lanes[0];
    // 拖到极右/极下
    const clamped = clampToLane(layout, 'L1', 99999, 99999, 100, 40);
    expect(clamped.x).toBe(lane.content.x + lane.content.width - 100);
    expect(clamped.y).toBe(lane.content.y + lane.content.height - 40);
    // 拖到泳道上方（头部）→ 限制在内容区顶部
    const top = clampToLane(layout, 'L1', 40, -100, 100, 40);
    expect(top.y).toBe(lane.content.y);
  });

  it('colDeviation：节点中心与建议列理想中心偏差', () => {
    const layout = computeSwimlaneLayout(NODES, LANES)!;
    const lane = layout.lanes[0];
    // col0 理想中心 = colWidth/2
    const deviation = colDeviation(
      { id: 'a', lane: 'L1', col: 0, x: 500, y: 60, width: 100, height: 40 } as never,
      lane,
    );
    const ideal = lane.rect.x + lane.rect.width / 6 / 2;
    expect(deviation).toBeCloseTo(Math.abs(500 + 50 - ideal));
  });
});
