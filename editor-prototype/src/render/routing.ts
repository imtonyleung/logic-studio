/**
 * SmartRoute · 智能连线路由
 *
 * 支持正交路由（Orthogonal）和自动路由（Auto），
 * 以及边的吸附、标签位置计算。
 */
import type { ViewEdge, ViewNode } from '../bridge/to-view';

/** 正交路由：计算直角折线路径 */
export function routeOrthogonal(
  source: ViewNode,
  target: ViewNode,
  edge: ViewEdge,
  options?: { padding?: number; step?: number },
): { points: [number, number][]; labelPos?: { x: number; y: number } } {
  const { padding = 20, step = 20 } = options ?? {};

  const srcPort = getPort(source, 'right');
  const tgtPort = getPort(target, 'left');

  const points: [number, number][] = [];
  points.push([srcPort.x, srcPort.y]);

  const midX = (srcPort.x + tgtPort.x) / 2;
  const midY = (srcPort.y + tgtPort.y) / 2;

  if (Math.abs(srcPort.y - tgtPort.y) < step * 2) {
    points.push([tgtPort.x, srcPort.y]);
  } else {
    points.push([midX, srcPort.y]);
    points.push([midX, tgtPort.y]);
  }

  points.push([tgtPort.x, tgtPort.y]);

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

  const dx = Math.abs(srcPort.x - tgtPort.x);
  const dy = Math.abs(srcPort.y - tgtPort.y);
  const offset = Math.max(dx * 0.5, dy * 0.3, 50);

  const cp1x = srcPort.x + offset;
  const cp1y = srcPort.y;
  const cp2x = tgtPort.x - offset;
  const cp2y = tgtPort.y;

  return {
    points: [
      [srcPort.x, srcPort.y],
      [cp1x, cp1y],
      [cp2x, cp2y],
      [tgtPort.x, tgtPort.y],
    ],
    labelPos: {
      x: (srcPort.x + tgtPort.x) / 2,
      y: (srcPort.y + tgtPort.y) / 2,
    },
  };
}

/** 获取节点端口位置 */
function getPort(node: ViewNode, side: 'top' | 'bottom' | 'left' | 'right'): { x: number; y: number } {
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
