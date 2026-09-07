import { describe, it, expect } from 'vitest';
import {
  computeSceneBounds,
  logicalFromScreen,
  recommendOutput,
  initialCropBox,
  fitTransform,
  MAX_OUTPUT_DIM,
  type SceneBounds,
} from './scene-export';
import type { ViewNode } from '../../bridge/to-view';

function node(id: string, x: number, y: number, w: number, h: number): ViewNode {
  return {
    id,
    position: { x, y },
    width: w,
    height: h,
    data: { label: id },
    type: 'rect',
  } as ViewNode;
}

const nodes = [node('a', 100, 80, 200, 100), node('b', 400, 300, 120, 60)];

describe('computeSceneBounds', () => {
  it('空画布返回 null', () => {
    expect(computeSceneBounds([])).toBeNull();
  });

  it('覆盖全部节点外接矩形', () => {
    const b = computeSceneBounds(nodes)!;
    expect(b.x).toBe(100);
    expect(b.y).toBe(80);
    expect(b.w).toBe(420); // 400+120-100
    expect(b.h).toBe(280); // 300+60-80
  });

  it('缺宽高节点用兜底值', () => {
    const n = [{ id: 'x', position: { x: 10, y: 10 }, width: undefined, height: undefined, data: { label: '' } }] as ViewNode[];
    const b = computeSceneBounds(n)!;
    expect(b.w).toBe(120);
    expect(b.h).toBe(60);
  });

  it('pad 向四周扩展', () => {
    const b = computeSceneBounds(nodes, 20)!;
    expect(b.x).toBe(80);
    expect(b.y).toBe(60);
    expect(b.w).toBe(460);
    expect(b.h).toBe(320);
  });
});

describe('logicalFromScreen', () => {
  it('zoom=1/origin=0 时屏幕坐标即逻辑坐标', () => {
    expect(logicalFromScreen(120, 60, 1, 0, 0)).toEqual({ x: 120, y: 60 });
  });

  it('与叠加层约定 screen=(logical+origin)·zoom 互逆', () => {
    // logical=100, origin=50, zoom=2 → screen=300；反解回 100
    expect(logicalFromScreen(300, 300, 2, 50, 50)).toEqual({ x: 100, y: 100 });
  });

  it('zoom<=0 时按 1 处理', () => {
    expect(logicalFromScreen(55, 55, 0, 5, 5)).toEqual({ x: 50, y: 50 });
  });
});

describe('recommendOutput', () => {
  const b: SceneBounds = { x: 0, y: 0, w: 1920, h: 1080 };
  it('1× 时保持原尺寸', () => {
    expect(recommendOutput(b, 1)).toEqual({ w: 1920, h: 1080 });
  });
  it('2× / 4× 等比放大', () => {
    expect(recommendOutput(b, 2)).toEqual({ w: 3840, h: 2160 });
    expect(recommendOutput(b, 4)).toEqual({ w: 7680, h: 4320 });
  });
  it('超出单边上限时整体等比降回（保持比例）', () => {
    const wide: SceneBounds = { x: 0, y:0, w: 3000, h: 1000 };
    const r = recommendOutput(wide, 4); // 原始 12000×4000 → 压到 <=8192
    expect(r.w).toBeLessThanOrEqual(MAX_OUTPUT_DIM);
    expect(r.h).toBeLessThanOrEqual(MAX_OUTPUT_DIM);
    expect(Math.abs(r.w / r.h - 3)).toBeLessThan(0.01);
  });
});

describe('initialCropBox', () => {
  it('宽高比 aspect=1 时取大边覆盖整幅并居中（视口充足）', () => {
    // bounds y=600..1000 居中于 800；框 800 高 → y 400..1200 不越界
    const box = initialCropBox({ x: 100, y: 600, w: 800, h: 400 }, 1, 2000, 2000);
    expect(box.w).toBeCloseTo(800, 6);
    expect(box.h).toBeCloseTo(800, 6);
    expect(box.x + box.w / 2).toBeCloseTo(500, 6); // 中心对齐
    expect(box.y + box.h / 2).toBeCloseTo(800, 6);
  });
  it('bounds 靠近视口顶边时框 clamp 到 y=0（不越界）', () => {
    const box = initialCropBox({ x: 100, y: 100, w: 800, h: 400 }, 1, 2000, 2000);
    expect(box.y).toBe(0);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.w).toBeLessThanOrEqual(2000);
  });
  it('clamp 进视口：视口小于框时等比缩小且不越界', () => {
    const box = initialCropBox({ x: 100, y: 100, w: 800, h: 400 }, 1, 600, 500);
    expect(box.w).toBeLessThanOrEqual(600);
    expect(box.h).toBeLessThanOrEqual(500);
    expect(box.w).toBeCloseTo(box.h, 6);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.w).toBeLessThanOrEqual(600);
    expect(box.y + box.h).toBeLessThanOrEqual(500);
  });
  it('aspect=16/9 时覆盖整幅 bounds', () => {
    const box = initialCropBox({ x: 100, y: 100, w: 800, h: 400 }, 16 / 9, 4000, 4000);
    expect(box.w).toBeGreaterThanOrEqual(800);
    expect(box.h).toBeGreaterThanOrEqual(400);
    expect(Math.abs(box.w / box.h - 16 / 9)).toBeLessThan(1e-6);
  });
});

describe('fitTransform', () => {
  it('区域与输出同比例时无留白、缩放到充满', () => {
    const region: SceneBounds = { x: 100, y: 100, w: 200, h: 100 };
    const { s, offsetX, offsetY } = fitTransform(region, 400, 200);
    expect(s).toBe(2);
    expect(offsetX).toBe(-200); // -region.x·s = -200
    expect(offsetY).toBe(-200);
  });
  it('比例不同时等比居中留白（仅一个方向有留白）', () => {
    const region: SceneBounds = { x: 0, y: 0, w: 200, h: 100 };
    const { s, offsetX, offsetY } = fitTransform(region, 200, 200);
    expect(s).toBe(1); // 宽度恰好充满，高度方向留白
    expect(offsetX).toBe(0);
    expect(offsetY).toBe(50); // (200-100)/2 - 0
  });
});
