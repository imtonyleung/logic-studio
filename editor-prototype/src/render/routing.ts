/**
 * SmartRoute · 智能连线路由
 *
 * 支持正交路由（Orthogonal）和自动路由（Auto），
 * 以及边的吸附、标签位置计算。
 */
import type { ViewEdge, ViewNode } from '../bridge/to-view';
import { routeWithObstacles } from './geometry';
import type { Rect } from './geometry';

export type PortSide = 'top' | 'bottom' | 'left' | 'right';

export interface PortPosition {
  side: PortSide;
  x: number;
 y: number;
}

/** 获取节点指定侧端口位置 */
export function getPort(node: ViewNode, side: PortSide): { x: number; y: number } {
  const { position: { x, y }, width, height } = node;
  switch (side) {
    case 'top':
      return { x: x + (width ?? 140) / 2, y };
    case 'bottom':
      return { x: x + (width ?? 140) / 2, y: y + (height ?? 60) };
    case 'left':
      return { x, y: y + (height ?? 60) / 2 };
    case 'right':
      return { x: x + (width ?? 140), y: y + (height ?? 60) / 2 };
  }
}

/** 获取节点 4 个方向端口（供锚点渲染） */
export function getPorts(node: ViewNode): PortPosition[] {
  return (['top', 'bottom', 'left', 'right'] as const).map((side) => ({
    side,
    ...getPort(node, side),
  }));
}

/** 去除相邻重复点（完全对齐时末段可能零长度，需合并为直线） */
function dedupePoints(points: [number, number][]): [number, number][] {
  return points.filter(
    (p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1],
  );
}

/** 正交路由（坐标级）：返回直角折线路径点。传入 obstacles 时自动避障绕行 */
export function routeOrthogonalPoints(
  from: [number, number],
  to: [number, number],
  options?: { step?: number; obstacles?: Rect[] },
): [number, number][] {
  const { step = 20, obstacles } = options ?? {};

  // 避障模式：直接路径穿过中间节点时绕行（根治 edge-node-intersect）
  if (obstacles && obstacles.length > 0) {
    const path = routeWithObstacles(
      { x: from[0], y: from[1] },
      { x: to[0], y: to[1] },
      obstacles,
      { step },
    );
    return dedupePoints(path.map((p) => [p.x, p.y]));
  }

  const points: [number, number][] = [[from[0], from[1]]];
  const midX = (from[0] + to[0]) / 2;

  if (Math.abs(from[1] - to[1]) < step * 2) {
    points.push([to[0], from[1]]);
  } else {
    points.push([midX, from[1]]);
    points.push([midX, to[1]]);
  }
  points.push([to[0], to[1]]);
  return dedupePoints(points);
}

/** 贝塞尔路由（坐标级）：返回 [起, 控1, 控2, 止] 四控制点 */
export function routeBezierPoints(
  from: [number, number],
  to: [number, number],
  options?: { offset?: number },
): [number, number][] {
  const dx = Math.abs(from[0] - to[0]);
  const dy = Math.abs(from[1] - to[1]);
  const offset = options?.offset ?? Math.max(dx * 0.5, dy * 0.3, 50);
  return [
    [from[0], from[1]],
    [from[0] + offset, from[1]],
    [to[0] - offset, to[1]],
    [to[0], to[1]],
  ];
}

/** 正交路由（节点级）：计算直角折线路径。obstacles 为需绕行的中间节点矩形 */
export function routeOrthogonal(
  source: ViewNode,
  target: ViewNode,
  edge: ViewEdge,
  options?: { padding?: number; step?: number; obstacles?: Rect[] },
): { points: [number, number][]; labelPos?: { x: number; y: number } } {
  const { padding = 20, step = 20, obstacles } = options ?? {};

  const srcPort = getPort(source, 'right');
  const tgtPort = getPort(target, 'left');

  const points = routeOrthogonalPoints([srcPort.x, srcPort.y], [tgtPort.x, tgtPort.y], { step, obstacles });

  const midX = (srcPort.x + tgtPort.x) / 2;
  const midY = (srcPort.y + tgtPort.y) / 2;

  const labelPos = {
    x: points[1]?.[0] ?? midX,
    y: points[1]?.[1] ?? midY,
  };

  return { points, labelPos };
}

/** 自动路由：贝塞尔曲线 */
export function routeAuto(
  source: ViewNode,
  target: ViewNode,
  edge: ViewEdge,
): { points: [number, number][]; labelPos?: { x: number; y: number } } {
  const srcPort = getPort(source, 'right');
  const tgtPort = getPort(target, 'left');
  const points = routeBezierPoints([srcPort.x, srcPort.y], [tgtPort.x, tgtPort.y]);
  return {
    points,
    labelPos: {
      x: (srcPort.x + tgtPort.x) / 2,
      y: (srcPort.y + tgtPort.y) / 2,
    },
  };
}

/** 边吸附：检测端口是否已指定 */
export function resolveEdgePorts(
  edge: ViewEdge,
  nodes: Map<string, ViewNode>,
): { source: ViewNode; target: ViewNode; sourceSide: string; targetSide: string } | null {
  const srcNode = nodes.get(edge.source);
  const tgtNode = nodes.get(edge.target);
  if (!srcNode || !tgtNode) return null;

  let sourceSide: string = 'right';
  let targetSide: string = 'left';

  const dx = tgtNode.position.x - srcNode.position.x;
  const dy = tgtNode.position.y - srcNode.position.y;

  if (Math.abs(dx) > Math.abs(dy)) {
    if (dx < 0) { sourceSide = 'left'; targetSide = 'right'; }
  } else {
    if (dy < 0) { sourceSide = 'top'; targetSide = 'bottom'; }
  }

  return { source: srcNode, target: tgtNode, sourceSide, targetSide };
}

/** 计算边的 SVG 路径字符串 */
export function edgePathToSvg(points: [number, number][], curved?: boolean): string {
  if (points.length < 2) return '';
  if (!curved) {
    return `M ${points[0][0]} ${points[0][1]} ` +
      points.slice(1).map((p) => `L ${p[0]} ${p[1]}`).join(' ');
  }
  if (points.length === 4) {
    const [s, c1, c2, t] = points;
    return `M ${s[0]} ${s[1]} C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${t[0]} ${t[1]}`;
  }
  return `M ${points[0][0]} ${points[0][1]} L ${points[points.length - 1][0]} ${points[points.length - 1][1]}`;
}
