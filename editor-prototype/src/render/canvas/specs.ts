/**
 * lsd-render/canvas · 画布渲染描述层（纯函数，不依赖 zrender）
 *
 * 将 ViewNode/ViewEdge 转为平台无关的 ShapeSpec 描述，
 * 由 CanvasStage 物化为 zrender 元素。可单测。
 */
import type { ViewEdge, ViewNode } from '../../bridge/to-view';
import type { LabelPosition, NodeStyle } from '../../model/types';
import { polygonPoints, symbolDefForType } from '../symbols';

// ── 描述类型 ────────────────────────────────────────────────────────────────

interface StrokeSpec {
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  opacity?: number;
  dashArray?: string;
}

export type ShapeSpec =
  | ({ kind: 'rect'; x: number; y: number; width: number; height: number; r?: number } & StrokeSpec)
  | ({ kind: 'polygon'; points: [number, number][] } & StrokeSpec)
  | ({ kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number } & StrokeSpec)
  | ({ kind: 'polyline'; points: [number, number][] } & StrokeSpec)
  | {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      fontSize: number;
      fill: string;
      fontWeight?: string;
      fontFamily?: string;
      align: 'left' | 'center' | 'right';
      baseline: 'top' | 'middle' | 'bottom';
      maxWidth: number;
    }
  | {
      kind: 'subprocess';
      x: number;
      y: number;
      width: number;
      height: number;
      /** 内部竖线条数，默认 2 */
      innerLines?: number;
    } & StrokeSpec;

export interface NodeDraw {
  nodeId: string;
  /** 几何图形（不含文本） */
  shapes: ShapeSpec[];
  /** 文字（LOD 可隐藏） */
  label: ShapeSpec | null;
}

export interface EdgeDraw {
  edgeId: string;
  shapes: ShapeSpec[];
  /** 跨页边目标 pageId */
  targetPageId?: string;
}

// ── 样式解析 ────────────────────────────────────────────────────────────────

export interface ResolvedNodeStyle {
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  fillOpacity: number;
  opacity: number;
  strokeDashArray?: string;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: string;
  textAlign: 'left' | 'center' | 'right';
}

const DEFAULT_NODE_STYLE: ResolvedNodeStyle = {
  fillColor: '#ffffff',
  strokeColor: '#475569',
  strokeWidth: 1.5,
  fillOpacity: 1,
  opacity: 1,
  fontSize: 13,
  textAlign: 'center',
};

export function resolveNodeStyle(style: NodeStyle | undefined): ResolvedNodeStyle {
  return {
    fillColor: style?.fillColor ?? DEFAULT_NODE_STYLE.fillColor,
    strokeColor: style?.strokeColor ?? DEFAULT_NODE_STYLE.strokeColor,
    strokeWidth: style?.strokeWidth ?? DEFAULT_NODE_STYLE.strokeWidth,
    fillOpacity: style?.fillOpacity ?? DEFAULT_NODE_STYLE.fillOpacity,
    opacity: style?.opacity ?? DEFAULT_NODE_STYLE.opacity,
    strokeDashArray: style?.strokeDashArray,
    fontSize: style?.fontSize ?? DEFAULT_NODE_STYLE.fontSize,
    fontFamily: style?.fontFamily,
    fontWeight: style?.fontWeight,
    textAlign: style?.textAlign ?? DEFAULT_NODE_STYLE.textAlign,
  };
}

/** 超长文本按 maxWidth 截断（Canvas 无自动换行，LOD 下只显示单行） */
function truncate(text: string, fontSize: number, maxWidth: number): string {
  const approx = (s: string) => s.length * fontSize * 0.6;
  if (approx(text) <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (approx(text.slice(0, mid)) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, Math.max(lo - 1, 1)) + '…';
}

// ── 节点 → 描述 ────────────────────────────────────────────────────────────

export function nodeToSpecs(node: ViewNode): NodeDraw {
  const def = symbolDefForType(node.type);
  const { x, y } = node.position;
  const width = node.width;
  const height = node.height;
  const w = Math.max(width ?? def.defaultWidth, 1);
  const h = Math.max(height ?? def.defaultHeight, 1);
  const style = resolveNodeStyle(node.data?.style);
  const dashArray = style.strokeDashArray;
  const fillOpacity = style.fillOpacity * style.opacity;
  const shapeStyle = {
    fill: style.fillColor,
    stroke: style.strokeColor,
    lineWidth: style.strokeWidth,
    opacity: fillOpacity,
    dashArray,
  };

  let shape: ShapeSpec;
  if (def.geometry === 'ellipse') {
    shape = { kind: 'ellipse', cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2, ...shapeStyle };
  } else if (def.geometry === 'polygon') {
    const pts = polygonPoints(def, w, h).map(([px, py]) => [x + px, y + py] as [number, number]);
    shape = { kind: 'polygon', points: pts, ...shapeStyle };
  } else if (node.type === 'predefinedProcess') {
    // 子流程符号：矩形 + 内部两条竖线
    const lines = 2;
    const lineSpacing = w / (lines + 1);
    shape = { kind: 'subprocess', x, y, width: w, height: h, innerLines: lines, ...shapeStyle };
  } else {
    const ratio = def.radiusRatio ?? 0;
    const r = Math.round(Math.min(w, h) * ratio);
    shape = { kind: 'rect', x, y, width: w, height: h, r, ...shapeStyle };
  }

  const label = buildLabel(node, def.labelPosition, w, h, style);
  return { nodeId: node.id, shapes: [shape], label };
}

function buildLabel(
  node: ViewNode,
  labelPosition: LabelPosition,
  w: number,
  h: number,
  style: ResolvedNodeStyle,
): ShapeSpec | null {
  const text = (node.data?.label ?? '').trim();
  if (!text) return null;
  const { x, y } = node.position;
  const padding = 6;
  const maxWidth = Math.max(w - padding * 2, 20);
  const truncated = truncate(text, style.fontSize, maxWidth);

  let cx = x + w / 2;
  let cy = y + h / 2;
  let baseline: 'top' | 'middle' | 'bottom' = 'middle';
  if (labelPosition === 'top') {
    cy = y + padding;
    baseline = 'top';
  } else if (labelPosition === 'bottom') {
    cy = y + h - padding;
    baseline = 'bottom';
  } else if (labelPosition === 'left') {
    cx = x + padding;
  } else if (labelPosition === 'right') {
    cx = x + w - padding;
  }

  return {
    kind: 'text',
    x: cx,
    y: cy,
    text: truncated,
    fontSize: style.fontSize,
    fill: style.strokeColor,
    fontWeight: style.fontWeight,
    fontFamily: style.fontFamily,
    align: style.textAlign,
    baseline,
    maxWidth,
  };
}

// ── 边 → 描述 ───────────────────────────────────────────────────────────────

export interface Point {
  x: number;
  y: number;
}

function nodeCenter(node: ViewNode): Point {
  return { x: node.position.x + (node.width ?? 0) / 2, y: node.position.y + (node.height ?? 0) / 2 };
}

/** 从 source 中心到 target 中心的直线 + 箭头（正交路由由 M1-6 elkjs 接管） */
export function edgeToSpecs(edge: ViewEdge, nodeById: Map<string, ViewNode>): EdgeDraw | null {
  const source = nodeById.get(edge.source);
  const target = nodeById.get(edge.target);
  if (!source || !target) return null;

  const s = nodeCenter(source);
  const t = nodeCenter(target);
  const stroke = (edge.style?.stroke as string | undefined) ?? '#64748b';
  const lineWidth = Number(edge.style?.strokeWidth ?? 2);
  const dashArray = (edge.style?.strokeDasharray as string | undefined) ?? undefined;

  const angle = Math.atan2(t.y - s.y, t.x - s.x);
  const arrowLen = 9 + lineWidth;
  const arrowHalf = 4 + lineWidth / 2;
  const perp = Math.PI / 2;
  const p1: [number, number] = [
    t.x - arrowLen * Math.cos(angle) + arrowHalf * Math.sin(perp - angle),
    t.y - arrowLen * Math.sin(angle) - arrowHalf * Math.cos(perp - angle),
  ];
  const p2: [number, number] = [
    t.x - arrowLen * Math.cos(angle) - arrowHalf * Math.sin(perp - angle),
    t.y - arrowLen * Math.sin(angle) + arrowHalf * Math.cos(perp - angle),
  ];

  const crossPage = edge.data?.crossPage === true;
  const targetPageId = edge.data?.targetPageId as string | undefined;
  const shapes: ShapeSpec[] = [
    { kind: 'polyline', points: [[s.x, s.y], [t.x, t.y]], stroke, lineWidth, dashArray: crossPage ? '6,4' : dashArray },
    { kind: 'polygon', points: [[t.x, t.y], p1, p2], fill: stroke },
  ];
  return { edgeId: edge.id, shapes, targetPageId };
}

// ── 整页描述 ───────────────────────────────────────────────────────────────

export interface PageDraw {
  nodes: NodeDraw[];
  edges: EdgeDraw[];
}

export function pageToSpecs(nodes: ViewNode[], edges: ViewEdge[]): PageDraw {
  const nodeById = new Map<string, ViewNode>(nodes.map((n) => [n.id, n]));
  return {
    nodes: nodes.map((n) => nodeToSpecs(n)),
    edges: edges.map((e) => edgeToSpecs(e, nodeById)).filter((e): e is EdgeDraw => e !== null),
  };
}
