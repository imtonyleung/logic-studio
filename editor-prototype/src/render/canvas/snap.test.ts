import { describe, it, expect } from 'vitest';
import { snapPosition, DEFAULT_SNAP_THRESHOLD } from './snap';
import type { Box } from './snap';

function box(x: number, y: number, width = 100, height = 50): Box {
  return { x, y, width, height };
}

describe('snapPosition 网格吸附', () => {
  it('位置取整到 gridSize 倍数', () => {
    const r = snapPosition(33, 17, 100, 50, [], { gridSize: 20 });
    expect(r.dx).toBe(7); // 40 - 33
    expect(r.dy).toBe(3); // 20 - 17
  });

  it('恰好对齐时修正量为 0', () => {
    const r = snapPosition(40, 20, 100, 50, [], { gridSize: 20 });
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
  });

  it('gridSize <= 0 时不启用网格', () => {
    const r = snapPosition(33, 17, 100, 50, [], { gridSize: 0 });
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
  });
});

describe('snapPosition 智能吸附', () => {
  it('边缘对齐：拖拽节点 start 与其它节点 end 对齐', () => {
    // other 右边缘 x=200；拖拽节点左边缘期望 197 → dx=3，垂直提示线 x=200
    const r = snapPosition(197, 10, 100, 50, [box(100, 45)], { gridSize: 0 });
    expect(r.dx).toBe(3);
    expect(r.guides).toContainEqual({ axis: 'vertical', position: 200 });
  });

  it('中心对齐：水平中心线对齐', () => {
    // other 中心 y=35；拖拽节点中心期望 38 → dy=-3（水平提示线）
    const r = snapPosition(0, 13, 100, 50, [box(300, 10)], { gridSize: 0 });
    expect(r.dy).toBe(-3);
    expect(r.guides.some(g => g.axis === 'horizontal')).toBe(true);
  });

  it('多节点取最接近的对齐目标', () => {
    // other1 右边缘 200（delta 3），other2 左边缘 195（delta 2）→ 取 other2
    const r = snapPosition(197, 10, 100, 50, [box(100, 30), box(195, 30)], { gridSize: 0 });
    expect(r.dx).toBe(-2);
    expect(r.guides).toContainEqual({ axis: 'vertical', position: 195 });
  });
});

describe('snapPosition 阈值边界', () => {
  it('delta = 阈值时吸附', () => {
    // other 左边缘 x=100，拖拽节点左边缘期望 106，delta=6 == threshold
    const r = snapPosition(106, 0, 100, 50, [box(100, 15)], { gridSize: 0, threshold: DEFAULT_SNAP_THRESHOLD });
    expect(r.dx).toBe(-6);
    expect(r.guides).toContainEqual({ axis: 'vertical', position: 100 });
  });

  it('delta 超过阈值时不吸附', () => {
    const r = snapPosition(107, 0, 100, 50, [box(100, 15)], { gridSize: 0 });
    expect(r.dx).toBe(0);
    expect(r.guides).toEqual([]);
  });

  it('自定义阈值', () => {
    const r = snapPosition(105, 0, 100, 50, [box(100, 15)], { gridSize: 0, threshold: 8 });
    expect(r.dx).toBe(-5);
  });
});

describe('snapPosition 智能吸附与网格协同', () => {
  it('智能吸附未命中时回落到网格', () => {
    // other 左边缘 x=200 与拖拽节点无可对齐锚点（最小差值 67 > 阈值）→ 采用网格 dx=7
    const r = snapPosition(33, 10, 100, 50, [box(200, 25)], { gridSize: 20 });
    expect(r.dx).toBe(7);
    expect(r.guides).toEqual([]);
  });

  it('网格与智能都命中时取更小修正', () => {
    // other 左边缘 x=36，拖拽节点左边缘 33 → dx=3；网格 dx=7 → 取 3
    const r = snapPosition(33, 10, 100, 50, [box(36, 25)], { gridSize: 20 });
    expect(r.dx).toBe(3);
    expect(r.guides).toContainEqual({ axis: 'vertical', position: 36 });
  });
});
