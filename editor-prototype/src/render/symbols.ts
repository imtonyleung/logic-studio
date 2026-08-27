/**
 * lsd-render · SymbolDef 符号定义
 *
 * 数据驱动的符号体系：每种节点类型映射为几何形状（rect / ellipse / polygon）+ 归一化锚点 + 默认样式。
 * SVG 主渲染（React Flow 节点）与 Canvas 大图模式（zrender）共用同一份几何描述，避免视觉漂移。
 * 未知类型回退为矩形，保证任意数据可渲染。
 */
import type { LabelPosition, NodeStyle, NodeType } from '../model/types';

export type SymbolGeometry = 'rect' | 'ellipse' | 'polygon';

export interface AnchorPoint {
  /** 归一化位置 0~1（相对节点宽/高） */
  x: number;
  y: number;
  /** 锚点所在边 */
  side: 'top' | 'right' | 'bottom' | 'left' | 'center';
}

export interface SymbolDef {
  type: NodeType;
  geometry: SymbolGeometry;
  /** polygon 顶点（归一化 0~1） */
  points?: readonly (readonly [number, number])[];
  /** rect 圆角比例 0~1（相对 min(w,h)），1 表示胶囊 */
  radiusRatio?: number;
  /** 默认尺寸 */
  defaultWidth: number;
  defaultHeight: number;
  /** 标签默认位置 */
  labelPosition: LabelPosition;
  /** 默认样式 */
  defaultStyle: NodeStyle;
  /** 锚点（归一化），默认取 4 向中心 */
  anchors?: readonly AnchorPoint[];
}

const RECT_STYLE: NodeStyle = {
  fillColor: '#ffffff',
  strokeColor: '#475569',
  strokeWidth: 1.5,
  fontSize: 13,
  textAlign: 'center',
};

/** 四向中心锚点 */
const FOUR_WAY_ANCHORS: readonly AnchorPoint[] = [
  { x: 0.5, y: 0, side: 'top' },
  { x: 1, y: 0.5, side: 'right' },
  { x: 0.5, y: 1, side: 'bottom' },
  { x: 0, y: 0.5, side: 'left' },
];

function def(
  type: NodeType,
  geometry: SymbolGeometry,
  opts: Partial<Pick<SymbolDef, 'points' | 'radiusRatio' | 'labelPosition' | 'defaultStyle' | 'anchors'>> &
    Pick<SymbolDef, 'defaultWidth' | 'defaultHeight'>,
): SymbolDef {
  return {
    type,
    geometry,
    labelPosition: 'center',
    defaultStyle: { ...RECT_STYLE },
    anchors: FOUR_WAY_ANCHORS,
    ...opts,
  };
}

/** 4+1 图类型符号注册表（依据 chart-drawing-standards-v2） */
export const SYMBOL_DEFS: readonly SymbolDef[] = [
  // ── flowchart / ISO 5807 ──────────────────────────────────────────────
  def('rect', 'rect', { defaultWidth: 140, defaultHeight: 60 }),
  def('process', 'rect', { radiusRatio: 0.3, defaultWidth: 140, defaultHeight: 60 }),
  def('terminator', 'rect', { radiusRatio: 1, defaultWidth: 150, defaultHeight: 56 }),
  def('diamond', 'polygon', {
    points: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
    defaultWidth: 120,
    defaultHeight: 84,
  }),
  def('decision', 'polygon', {
    points: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
    defaultWidth: 120,
    defaultHeight: 84,
  }),
  def('data', 'polygon', {
    points: [[0.12, 0], [1, 0], [0.88, 1], [0, 1]],
    defaultWidth: 140,
    defaultHeight: 64,
  }),
  def('document', 'polygon', {
    points: [[0, 0], [1, 0], [1, 0.85], [0.5, 1], [0, 0.85]],
    defaultWidth: 140,
    defaultHeight: 80,
  }),
  def('cylinder', 'rect', { radiusRatio: 0.5, defaultWidth: 110, defaultHeight: 120 }),
  def('database', 'ellipse', { defaultWidth: 120, defaultHeight: 80 }),
  def('cloud', 'ellipse', { defaultWidth: 140, defaultHeight: 90 }),
  def('hexagon', 'polygon', {
    points: [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]],
    defaultWidth: 140,
    defaultHeight: 70,
  }),
  def('circle', 'ellipse', { defaultWidth: 100, defaultHeight: 100 }),
  def('manualOperation', 'polygon', {
    points: [[0, 0], [1, 0], [0.85, 1], [0.15, 1]],
    defaultWidth: 140,
    defaultHeight: 64,
  }),
  def('predefinedProcess', 'rect', { defaultWidth: 140, defaultHeight: 60 }),
  def('card', 'rect', { defaultWidth: 140, defaultHeight: 80 }),
  def('tape', 'rect', { defaultWidth: 140, defaultHeight: 80 }),

  // ── structure / C4 + UML + ArchiMate ──────────────────────────────────
  def('entity', 'rect', { radiusRatio: 0.2, defaultWidth: 160, defaultHeight: 64 }),
  def('relationship', 'polygon', {
    points: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
    defaultWidth: 100,
    defaultHeight: 60,
  }),
  def('boundary', 'rect', { radiusRatio: 0.15, defaultWidth: 220, defaultHeight: 160 }),
  def('selfContainedSystem', 'rect', { radiusRatio: 0.3, defaultWidth: 160, defaultHeight: 90 }),
  def('externalEntity', 'rect', { defaultWidth: 160, defaultHeight: 70 }),
  def('page', 'rect', { defaultWidth: 160, defaultHeight: 110 }),

  // ── sequence / UML ────────────────────────────────────────────────────
  // actor 在 Canvas 大图模式用椭圆简化（精确人形由 SVG 节点实现）
  def('actor', 'ellipse', { defaultWidth: 80, defaultHeight: 110 }),
  def('message', 'rect', { radiusRatio: 0.2, defaultWidth: 120, defaultHeight: 44 }),
  def('lifeseline', 'rect', { radiusRatio: 1, defaultWidth: 20, defaultHeight: 400 }),

  // ── stateMachine / UML ────────────────────────────────────────────────
  def('state', 'rect', { radiusRatio: 0.3, defaultWidth: 150, defaultHeight: 60 }),
  def('activity', 'rect', { radiusRatio: 1, defaultWidth: 160, defaultHeight: 52 }),
  def('useCase', 'ellipse', { defaultWidth: 140, defaultHeight: 64 }),

  // ── 其他 ──────────────────────────────────────────────────────────────
  def('image', 'rect', { defaultWidth: 160, defaultHeight: 120 }),
];

const BY_TYPE = new Map<string, SymbolDef>(SYMBOL_DEFS.map((d) => [d.type, d]));
const FALLBACK = SYMBOL_DEFS.find((d) => d.type === 'rect') as SymbolDef;

/** 按类型取符号定义，未知类型回退为矩形 */
export function symbolDefForType(type: string): SymbolDef {
  return BY_TYPE.get(type) ?? FALLBACK;
}

/** 归一化多边形 → 实际像素坐标 */
export function polygonPoints(def: SymbolDef, width: number, height: number): [number, number][] {
  const pts = def.points ?? [];
  return pts.map(([px, py]) => [px * width, py * height] as [number, number]);
}

/** 按归一化锚点取实际像素锚点（供连线路由使用） */
export function anchorPoint(def: SymbolDef, index: number, width: number, height: number): { x: number; y: number; side: string } {
  const a = def.anchors?.[index] ?? def.anchors?.[0] ?? { x: 0.5, y: 0.5, side: 'center' as const };
  return { x: a.x * width, y: a.y * height, side: a.side };
}

/** 判断类型是否在注册表中（供 ShapePanel 过滤未知形状） */
export function hasSymbolDef(type: string): boolean {
  return BY_TYPE.has(type);
}
