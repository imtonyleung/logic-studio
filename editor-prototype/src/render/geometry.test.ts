import { describe, it, expect } from 'vitest';
import {
  detectCollisions,
  polylineIntersectsRect,
  sampleBezier,
  offsetPolyline,
  rectOverlap,
  overlapArea,
  segmentIntersectsRect,
  routeWithObstacles,
} from './geometry';

describe('rectOverlap', () => {
  it('计算两矩形重叠量', () => {
    expect(rectOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toEqual({
      x: 5,
      y: 5,
    });
  });

  it('不相交时重叠量为 0', () => {
    expect(rectOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 20, width: 10, height: 10 })).toEqual({
      x: 0,
      y: 0,
    });
  });
});

describe('detectCollisions（收编 layout-engine / render-audit）', () => {
  const boxes = [
    { id: 'a', x: 0, y: 0, width: 50, height: 50 },
    { id: 'b', x: 40, y: 40, width: 50, height: 50 },
    { id: 'c', x: 200, y: 200, width: 50, height: 50 },
  ];

  it('默认检出相交对', () => {
    const result = detectCollisions(boxes);
    expect(result).toHaveLength(1);
    expect(result[0].ids).toEqual(['a', 'b']);
    expect(result[0].overlap).toEqual({ x: 10, y: 10 });
  });

  it('minOverlap 阈值（render-audit 语义：两方向都超过 5 才算）', () => {
    const result = detectCollisions(boxes, { minOverlap: 5 });
    expect(result).toHaveLength(1);
  });

  it('minSum 面积和阈值（layout-engine 语义）', () => {
    const result = detectCollisions(boxes, { minSum: 5 });
    expect(result).toHaveLength(1);
    // 深重叠
    const deep = [
      { id: 'a', x: 0, y: 0, width: 50, height: 50 },
      { id: 'b', x: 10, y: 10, width: 50, height: 50 },
    ];
    expect(detectCollisions(deep, { minSum: 40 })).toHaveLength(1);
  });

  it('大容差下忽略浅重叠', () => {
    const result = detectCollisions(boxes, { minOverlap: 20 });
    expect(result).toHaveLength(0);
  });
});

describe('overlapArea 保持兼容', () => {
  it('面积正确', () => {
    expect(overlapArea({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toBe(25);
  });
});

describe('segmentIntersectsRect / polylineIntersectsRect（收编 render-audit 穿线检测）', () => {
  const rect = { x: 0, y: 0, width: 100, height: 100 };

  it('线段穿过矩形', () => {
    expect(segmentIntersectsRect({ x: -20, y: 50 }, { x: 120, y: 50 }, rect)).toBe(true);
  });

  it('折线穿过矩形', () => {
    expect(
      polylineIntersectsRect(
        [
          { x: -20, y: 50 },
          { x: 120, y: 50 },
        ],
        rect,
      ),
    ).toBe(true);
  });

  it('折线绕开矩形时不判相交', () => {
    expect(
      polylineIntersectsRect(
        [
          { x: -20, y: 150 },
          { x: 120, y: 150 },
        ],
        rect,
      ),
    ).toBe(false);
  });

  it('折线仅贴边不穿线（端点在外）', () => {
    expect(
      polylineIntersectsRect(
        [
          { x: -20, y: -20 },
          { x: -20, y: 120 },
        ],
        rect,
      ),
    ).toBe(false);
  });
});

describe('sampleBezier（收编 specs.ts）', () => {
  it('默认 24 段 → 25 点，首尾与端点重合', () => {
    const points = sampleBezier([
      [0, 0],
      [0, 100],
      [100, 100],
      [100, 0],
    ]);
    expect(points).toHaveLength(25);
    expect(points[0]).toEqual([0, 0]);
    expect(points[24]).toEqual([100, 0]);
  });

  it('支持自定义段数', () => {
    const points = sampleBezier(
      [
        [0, 0],
        [0, 100],
        [100, 100],
        [100, 0],
      ],
      10,
    );
    expect(points).toHaveLength(11);
  });

  it('中点坐标在两端点之间的范围内', () => {
    const points = sampleBezier([
      [0, 0],
      [0, 100],
      [100, 100],
      [100, 0],
    ]);
    const mid = points[12];
    // 贝塞尔曲线在 t=0.5 时受控制点影响，保证在 0~100 范围内即可
    expect(mid[0]).toBeGreaterThan(0);
    expect(mid[0]).toBeLessThan(100);
    expect(mid[1]).toBeGreaterThan(0);
    expect(mid[1]).toBeLessThan(100);
  });
});

describe('offsetPolyline（泳道描边 / 阴影 / 多线并行）', () => {
  it('水平线向下偏移 offset', () => {
    const pts = offsetPolyline(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      10,
    );
    expect(pts[0].y).toBeCloseTo(10);
    expect(pts[1].y).toBeCloseTo(10);
  });

  it('单点原样返回', () => {
    expect(offsetPolyline([{ x: 5, y: 5 }], 10)).toEqual([{ x: 5, y: 5 }]);
  });

  it('直角折线偏移保持形状（L 形）', () => {
    const pts = offsetPolyline(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
      10,
    );
    expect(pts).toHaveLength(3);
    // 起点与终点都在原路径同一侧偏移
    expect(pts[0].y).toBeCloseTo(10);
    expect(pts[2].x).toBeCloseTo(90);
  });
});

describe('routeWithObstacles（避障绕行）', () => {
  it('无障碍时走直接正交路径', () => {
    const path = routeWithObstacles({ x: 0, y: 0 }, { x: 100, y: 0 }, [], { step: 20 });
    expect(path[path.length - 1]).toEqual({ x: 100, y: 0 });
  });

  it('中间有障碍物时绕行', () => {
    // 障碍物横在 from/to 之间
    const obstacle = { x: 30, y: -10, width: 40, height: 20 };
    const path = routeWithObstacles({ x: 0, y: 0 }, { x: 100, y: 0 }, [obstacle], { step: 30 });
    expect(path.length).toBeGreaterThanOrEqual(2);
    expect(path[path.length - 1]).toEqual({ x: 100, y: 0 });
    // 路径不穿过障碍
    for (let i = 0; i < path.length - 1; i++) {
      expect(segmentIntersectsRect(path[i], path[i + 1], obstacle)).toBe(false);
    }
  });

  it('直接路径不撞障碍时保持正交路径', () => {
    const obstacle = { x: 30, y: 50, width: 40, height: 20 }; // 远离路径
    const path = routeWithObstacles({ x: 0, y: 0 }, { x: 100, y: 0 }, [obstacle], { step: 20 });
    // 正交路径为 3 个点（起点、拐点、终点）
    expect(path).toHaveLength(3);
    expect(path[path.length - 1]).toEqual({ x: 100, y: 0 });
  });
});
