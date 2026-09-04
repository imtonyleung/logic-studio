/**
 * Geometry · 几何工具库
 *
 * 纯函数几何运算，供 routing / specs / render-audit 复用。
 * 不含任何 zrender / React 依赖。
 */

/* ─── 类型 ─────────────────────────────────────────── */

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 带 id 的碰撞检测盒子（收编 layout-engine / render-audit 的节点碰撞逻辑） */
export interface CollisionBox extends Rect {
  id: string;
}

export interface BoxCollision {
  ids: [string, string];
  overlap: { x: number; y: number };
}

/* ─── 矩形基本运算 ───────────────────────────────── */

/** 两矩形是否重叠（含边接触） */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** 两矩形是否相交（边交叉，不含仅重叠） */
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** 点是否在矩形内（含边） */
export function pointInRect(p: Point, r: Rect): boolean {
  return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
}

/** 矩形偏移 */
export function offsetRect(rect: Rect, dx: number, dy: number): Rect {
  return { x: rect.x + dx, y: rect.y + dy, width: rect.width, height: rect.height };
}

/** 矩形最小边 */
export function minSide(rect: Rect): number {
  return Math.min(rect.width, rect.height);
}

/** 重叠面积 */
export function overlapArea(a: Rect, b: Rect): number {
  const { x, y } = rectOverlap(a, b);
  return x * y;
}

/** 两矩形重叠量（x/y 方向的交叠宽度） */
export function rectOverlap(a: Rect, b: Rect): { x: number; y: number } {
  const x = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return { x, y };
}

/**
 * 检测一组矩形的碰撞（收编 layout-engine / render-audit 重复实现）
 *
 * 判定条件（满足任一即判碰撞）：
 * - 两方向重叠量都超过 minOverlap（默认 0 → 只要相交即算）
 * - 或重叠量之和超过 minSum（面积敏感场景）
 */
export function detectCollisions(
  boxes: CollisionBox[],
  options?: { minOverlap?: number; minSum?: number },
): BoxCollision[] {
  const { minOverlap = 0, minSum = 0 } = options ?? {};
  const collisions: BoxCollision[] = [];

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const { x, y } = rectOverlap(a, b);
      if (x > minOverlap && y > minOverlap && x + y > minSum) {
        collisions.push({ ids: [a.id, b.id], overlap: { x, y } });
      }
    }
  }
  return collisions;
}

/* ─── 线段与矩形 ─────────────────────────────────── */

/** 线段是否与矩形相交（含边擦过） */
export function segmentIntersectsRect(p1: Point, p2: Point, r: Rect): boolean {
  // 快速排除：两端都在矩形同侧
  if (p1.x < r.x && p2.x < r.x) return false;
  if (p1.x > r.x + r.width && p2.x > r.x + r.width) return false;
  if (p1.y < r.y && p2.y < r.y) return false;
  if (p1.y > r.y + r.height && p2.y > r.y + r.height) return false;

  // 任一端点在矩形内
  if (pointInRect(p1, r) || pointInRect(p2, r)) return true;

  // 检测四条边
  const edges: [Point, Point][] = [
    [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y }],
    [{ x: r.x + r.width, y: r.y }, { x: r.x + r.width, y: r.y + r.height }],
    [{ x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }],
    [{ x: r.x, y: r.y + r.height }, { x: r.x, y: r.y }],
  ];

  return edges.some(([e1, e2]) => segmentsIntersect(p1, p2, e1, e2));
}

/** 两条线段是否相交（含端点接触） */
export function segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const d1x = a2.x - a1.x;
  const d1y = a2.y - a1.y;
  const d2x = b2.x - b1.x;
  const d2y = b2.y - b1.y;

  const cross = d1x * d2y - d1y * d2x;
  if (Math.abs(cross) < 1e-10) return false; // 平行

  const t = ((b1.x - a1.x) * d2y - (b1.y - a1.y) * d2x) / cross;
  const u = ((b1.x - a1.x) * d1y - (b1.y - a1.y) * d1x) / cross;

  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/** 折线是否穿过矩形（逐段检测，收编 render-audit 的 pointsIntersectRect） */
export function polylineIntersectsRect(points: Point[], r: Rect): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    if (segmentIntersectsRect(points[i], points[i + 1], r)) return true;
  }
  return false;
}

/* ─── 折线 / 贝塞尔 ───────────────────────────────── */

/**
 * 三阶贝塞尔采样为多段折线点（收编 specs.ts 私有实现，供泳道/曲线共用）
 */
export function sampleBezier(
  ctrl: [number, number][],
  segments = 24,
): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    const a = mt * mt * mt;
    const b = 3 * mt * mt * t;
    const c = 3 * mt * t * t;
    const d = t * t * t;
    out.push([
      a * ctrl[0][0] + b * ctrl[1][0] + c * ctrl[2][0] + d * ctrl[3][0],
      a * ctrl[0][1] + b * ctrl[1][1] + c * ctrl[2][1] + d * ctrl[3][1],
    ]);
  }
  return out;
}

/**
 * 折线平行偏移（泳道描边 / 阴影 / 多线并行）
 * 沿每段法线方向偏移 offset，拐点取相邻段法线的归一化平均（miter）。
 */
export function offsetPolyline(points: Point[], offset: number): Point[] {
  if (points.length === 0) return [];
  if (points.length === 1) return [{ ...points[0] }];
  if (points.length === 2) {
    const n = normal(points[0], points[1]);
    return [
      { x: points[0].x + n.x * offset, y: points[0].y + n.y * offset },
      { x: points[1].x + n.x * offset, y: points[1].y + n.y * offset },
    ];
  }

  const out: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    // 相邻两段的法线向量
    const n1 = normal(prev, points[i]);
    const n2 = normal(points[i], next);
    const sum = { x: n1.x + n2.x, y: n1.y + n2.y };
    const len = Math.hypot(sum.x, sum.y);
    const dir = len > 1e-9 ? { x: sum.x / len, y: sum.y / len } : n1;
    out.push({ x: points[i].x + dir.x * offset, y: points[i].y + dir.y * offset });
  }
  return out;
}

/** 从 a 指向 b 的单位法线 */
function normal(a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return { x: 0, y: 0 };
  // 法线（左侧）
  return { x: -dy / len, y: dx / len };
}

/** 单点沿 b→a 方向偏移 offset */
function offsetPoint(a: Point, b: Point, offset: number): Point {
  const n = normal(a, b);
  return { x: a.x + n.x * offset, y: a.y + n.y * offset };
}

/* ─── 点到线段距离 ───────────────────────────────── */

/** 点到线段最短距离 */
export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);

  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const nx = a.x + t * dx;
  const ny = a.y + t * dy;
  return Math.hypot(p.x - nx, p.y - ny);
}

/** 线段上最近点 */
export function nearestPointOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return { x: a.x, y: a.y };

  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  return { x: a.x + t * dx, y: a.y + t * dy };
}

/* ─── 正交点 ─────────────────────────────────────── */

/** 计算两点间的正交折线路径（L形或阶梯形） */
export function orthogonalPoints(
  from: Point,
  to: Point,
  options?: { padding?: number; step?: number },
): Point[] {
  const { padding = 30, step = 20 } = options ?? {};
  const points: Point[] = [{ x: from.x, y: from.y }];
  const midX = (from.x + to.x) / 2;

  // 水平对齐 → 直连
  if (Math.abs(from.y - to.y) < padding) {
    points.push({ x: to.x, y: from.y });
  }
  // 垂直对齐 → 直连
  else if (Math.abs(from.x - to.x) < padding) {
    points.push({ x: from.x, y: to.y });
  }
  // 需要阶梯
  else {
    // 偏好先水平再垂直
    if (Math.abs(from.x - to.x) > step) {
      points.push({ x: midX, y: from.y });
      points.push({ x: midX, y: to.y });
    } else {
      const midY = (from.y + to.y) / 2;
      points.push({ x: from.x, y: midY });
      points.push({ x: to.x, y: midY });
    }
  }
  points.push({ x: to.x, y: to.y });
  return points;
}

/* ─── 标签安置 ───────────────────────────────────── */

/** 计算边标签位置：取路径中点，避开节点 */
export function labelPlacement(
  pathPoints: Point[],
  obstacles: Rect[],
  options?: { offset?: number },
): Point {
  const { offset = 12 } = options ?? {};

  if (pathPoints.length === 0) return { x: 0, y: 0 };

  // 取路径中点
  const midIdx = Math.floor(pathPoints.length / 2);
  const mid = pathPoints[midIdx];

  // 检查中点是否被障碍物遮挡
  const blocked = obstacles.some((r) => pointInRect(mid, r));
  if (!blocked) return mid;

  // 被遮挡时沿路径偏移
  const prev = pathPoints[Math.max(0, midIdx - 1)];
  const next = pathPoints[Math.min(pathPoints.length - 1, midIdx + 1)];

  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return mid;

  // 垂直方向偏移
  const nx = -dy / len * offset;
  const ny = dx / len * offset;

  return { x: mid.x + nx, y: mid.y + ny };
}

/* ─── 避障路由 ───────────────────────────────────── */

/** 简单避障：正交路由绕开障碍物（L形绕行） */
export function routeWithObstacles(
  from: Point,
  to: Point,
  obstacles: Rect[],
  options?: { padding?: number; step?: number },
): Point[] {
  const { padding = 20, step = 30 } = options ?? {};

  // 尝试直接正交路径
  const direct = orthogonalPoints(from, to, { padding, step });
  if (!pathIntersectsObstacles(direct, obstacles)) {
    return direct;
  }

  // 3 种候选路径：先上/先下/先水平
  const candidates: Point[][] = [];

  // 先水平偏移（上）
  const midY = from.y - step;
  candidates.push([
    { x: from.x, y: from.y },
    { x: from.x, y: midY },
    { x: to.x, y: midY },
    { x: to.x, y: to.y },
  ]);

  // 先水平偏移（下）
  const midY2 = from.y + step;
  candidates.push([
    { x: from.x, y: from.y },
    { x: from.x, y: midY2 },
    { x: to.x, y: midY2 },
    { x: to.x, y: to.y },
  ]);

  // 先垂直偏移（左）
  const midX = from.x - step;
  candidates.push([
    { x: from.x, y: from.y },
    { x: midX, y: from.y },
    { x: midX, y: to.y },
    { x: to.x, y: to.y },
  ]);

  // 选最短且不碰撞的路径
  const valid = candidates
    .filter((p) => !pathIntersectsObstacles(p, obstacles))
    .sort((a, b) => pathLength(a) - pathLength(b));

  return valid.length > 0 ? valid[0] : direct;
}

function pathIntersectsObstacles(path: Point[], obstacles: Rect[]): boolean {
  for (let i = 0; i < path.length - 1; i++) {
    for (const ob of obstacles) {
      if (segmentIntersectsRect(path[i], path[i + 1], ob)) {
        return true;
      }
    }
  }
  return false;
}

function pathLength(path: Point[]): number {
  let len = 0;
  for (let i = 1; i < path.length; i++) {
    len += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  }
  return len;
}