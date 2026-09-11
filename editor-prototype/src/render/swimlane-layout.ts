/**
 * lsd-render · 泳道布局（纯函数）
 *
 * 将泳道/阶段/节点的数据描述计算为像素几何：
 * - 泳道自上而下排列，头部 30px（laneTitleH），节点只能放内容区
 * - 泳道宽高自适应：宽 = max(节点右界 + pad, 640)；高 = max(头 30 + 内容区高 + pad, 104)
 * - phase 顶部时段带：按 col 0..5 比例横向覆盖
 *
 * 同时提供命中测试（拖入自动归属）与限界（拖拽 clamp），供 CanvasStage 交互复用。
 */
import type { Lane, Phase, Node } from '../model';

export const LANE_HEADER_W = 150;
export const LANE_HEADER_H = 30;
export const LANE_PAD = 16;
export const LANE_GAP = 0; // 统一为无隙标准泳道分割线
export const MIN_LANE_WIDTH = 1200;
export const MIN_LANE_HEIGHT = 160;
export const LANE_HEIGHT = 160; // 统一标准泳道行高
export const PHASE_H = 36;
export const COL_COUNT = 9;
/** 泳道内列偏差告警阈值（px） */
export const COL_DEVIATION_THRESHOLD = 30;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LaneRect {
  id: string;
  name: string;
  order: number;
  exception: boolean;
  colStart?: number;
  colEnd?: number;
  rect: Rect;
  header: Rect;
  content: Rect;
}

export interface PhaseRect {
  id: string;
  name: string;
  startCol: number;
  endCol: number;
  rect: Rect;
}

export interface SwimlaneLayout {
  lanes: LaneRect[];
  phases: PhaseRect[];
  width: number;
  height: number;
  colWidth: number;
}

interface LayoutNode {
  id: string;
  lane?: string;
  position?: { x: number; y: number };
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  data?: { lane?: string; col?: number; [k: string]: unknown };
}

function laneOf(n: LayoutNode): string | undefined {
  return n.lane ?? n.data?.lane;
}
function pxOf(n: LayoutNode): number {
  return n.position?.x ?? n.x ?? 0;
}
function pyOf(n: LayoutNode): number {
  return n.position?.y ?? n.y ?? 0;
}
function wOf(n: LayoutNode): number {
  return n.width ?? 120;
}
function hOf(n: LayoutNode): number {
  return n.height ?? 60;
}

/** 计算泳道几何。无 lanes 时返回 null（非泳道图）。 */
export function computeSwimlaneLayout(
  nodes: LayoutNode[],
  lanes: Lane[],
  phases: Phase[] = [],
): SwimlaneLayout | null {
  if (!Array.isArray(lanes) || lanes.length === 0) return null;

  const ordered = lanes
    .map((l, i) => ({ ...l, order: l.order ?? i }))
    .sort((a, b) => a.order - b.order);

  // 全图宽度 = max(所有节点最右坐标 + 200, 1200)
  const maxNodeRight = nodes.reduce((acc, n) => {
    const r = pxOf(n) + wOf(n);
    return Number.isFinite(r) ? Math.max(acc, r) : acc;
  }, 0);
  const totalWidth = Math.max(MIN_LANE_WIDTH, maxNodeRight + 160);
  const contentWidth = totalWidth - LANE_HEADER_W;

  const phaseCount = Math.max(1, phases.length);
  const colWidth = contentWidth / phaseCount;

  let y = phases.length > 0 ? PHASE_H : 0;
  const laneRects: LaneRect[] = [];

  for (const lane of ordered) {
    const laneH = LANE_HEIGHT;

    laneRects.push({
      id: lane.id,
      name: lane.name,
      order: lane.order,
      exception: lane.exception === true,
      colStart: lane.colStart,
      colEnd: lane.colEnd,
      rect: { x: 0, y, width: totalWidth, height: laneH },
      header: { x: 0, y, width: LANE_HEADER_W, height: laneH },
      content: { x: LANE_HEADER_W, y, width: contentWidth, height: laneH },
    });
    y += laneH + LANE_GAP;
  }

  // 顶部业务阶段表头：从 x: LANE_HEADER_W 开始向右均匀排开
  const phaseRects: PhaseRect[] = phases.map((p, i) => ({
    id: p.id || `phase_${i}`,
    name: p.name,
    startCol: i,
    endCol: i + 1,
    rect: {
      x: LANE_HEADER_W + i * colWidth,
      y: 0,
      width: colWidth,
      height: PHASE_H,
    },
  }));

  return { lanes: laneRects, phases: phaseRects, width: totalWidth, height: y + 40, colWidth };
}

/** 节点中心落在哪个泳道的内容区（不含头部），命中返回 lane.id。 */
export function hitTestLane(layout: SwimlaneLayout, x: number, y: number, width: number, height: number): string | null {
  const cx = x + width / 2;
  const cy = y + height / 2;
  for (const lane of layout.lanes) {
    const c = lane.content;
    if (cx >= c.x && cx <= c.x + c.width && cy >= c.y && cy <= c.y + c.height) {
      return lane.id;
    }
  }
  return null;
}

/** 将节点坐标限制在所属泳道内容区内（拖拽限界）。 */
export function clampToLane(
  layout: SwimlaneLayout,
  laneId: string,
  x: number,
  y: number,
  width: number,
  height: number,
): { x: number; y: number } {
  const lane = layout.lanes.find((l) => l.id === laneId);
  if (!lane) return { x, y };
  const c = lane.content;
  return {
    x: Math.min(Math.max(x, c.x), Math.max(c.x, c.x + c.width - width)),
    y: Math.min(Math.max(y, c.y), Math.max(c.y, c.y + c.height - height)),
  };
}

/** 节点中心 x 与其建议列(col)的理想位置偏差（用于 wf-lane-col-offset 校验）。 */
export function colDeviation(node: Node, lane: LaneRect): number {
  const col = node.col ?? 0;
  const idealCenter = lane.rect.x + col * lane.rect.width / COL_COUNT + lane.rect.width / COL_COUNT / 2;
  const actualCenter = node.x + node.width / 2;
  return Math.abs(actualCenter - idealCenter);
}
