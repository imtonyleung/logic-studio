/**
 * lsd-render · 节点拖拽吸附纯函数
 *
 * 提供两类吸附：
 * - 网格吸附：目标位置取整到 gridSize 倍数
 * - 智能吸附：拖拽节点边缘/中心与其它节点边缘/中心对齐（阈值 threshold px）
 *
 * 智能吸附优先于网格吸附（命中智能吸附的方向使用对齐结果），
 * 并返回提示线数据供画布绘制对齐辅助线。
 * 该模块不依赖任何渲染框架，可独立单测。
 */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SnapGuide {
  axis: 'horizontal' | 'vertical';
  /** 提示线在画布逻辑坐标中的位置（水平线为 y，垂直线为 x） */
  position: number;
}

export interface SnapOptions {
  /** 网格大小；<= 0 表示不启用网格吸附 */
  gridSize?: number;
  /** 智能吸附阈值（像素），默认 6 */
  threshold?: number;
}

export interface SnapResult {
  /** 应用到期望位置的修正量 */
  dx: number;
  dy: number;
  /** 命中的智能吸附提示线（仅智能吸附命中时产生） */
  guides: SnapGuide[];
}

export const DEFAULT_SNAP_THRESHOLD = 6;

/** 节点边缘/中心锚点 */
export type SnapAnchor = 'start' | 'center' | 'end';

/** 计算锚点在给定轴上的坐标值（start=min 边，end=max 边） */
function anchorValue(box: Box, anchor: SnapAnchor, horizontal: boolean): number {
  const min = horizontal ? box.x : box.y;
  const max = horizontal ? box.x + box.width : box.y + box.height;
  switch (anchor) {
    case 'start':
      return min;
    case 'center':
      return (min + max) / 2;
    case 'end':
      return max;
  }
}

/**
 * 计算拖拽节点吸附后的修正量。
 *
 * @param x    期望位置 x（未吸附）
 * @param y    期望位置 y（未吸附）
 * @param width  拖拽节点宽
 * @param height 拖拽节点高
 * @param others 其它节点（不含拖拽节点本身）
 * @param options 网格/阈值配置
 */
export function snapPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  others: Box[],
  options: SnapOptions = {}
): SnapResult {
  const gridSize = options.gridSize && options.gridSize > 0 ? options.gridSize : 0;
  const threshold = options.threshold ?? DEFAULT_SNAP_THRESHOLD;

  // 先求网格吸附基准
  const gridDx = gridSize > 0 ? Math.round(x / gridSize) * gridSize - x : 0;
  const gridDy = gridSize > 0 ? Math.round(y / gridSize) * gridSize - y : 0;

  let dx = gridDx;
  let dy = gridDy;
  const guides: SnapGuide[] = [];

  if (others.length === 0) {
    return { dx, dy, guides };
  }

  const dragged: Box = { x, y, width, height };
  const anchors: SnapAnchor[] = ['start', 'center', 'end'];

  // 垂直方向（水平对齐线）：y 修正
  let bestDyDelta: number | null = null;
  let bestGuideY: SnapGuide | null = null;
  for (const anchor of anchors) {
    const draggedValue = anchorValue(dragged, anchor, false);
    for (const other of others) {
      for (const oAnchor of anchors) {
        const otherValue = anchorValue(other, oAnchor, false);
        const delta = otherValue - draggedValue;
        if (Math.abs(delta) <= threshold && (bestDyDelta === null || Math.abs(delta) < Math.abs(bestDyDelta))) {
          bestDyDelta = delta;
          bestGuideY = { axis: 'horizontal', position: otherValue };
        }
      }
    }
  }
  if (bestDyDelta !== null) {
    dy = bestDyDelta;
    guides.push(bestGuideY!);
  }

  // 水平方向（垂直对齐线）：x 修正
  let bestDxDelta: number | null = null;
  let bestGuideX: SnapGuide | null = null;
  for (const anchor of anchors) {
    const draggedValue = anchorValue(dragged, anchor, true);
    for (const other of others) {
      for (const oAnchor of anchors) {
        const otherValue = anchorValue(other, oAnchor, true);
        const delta = otherValue - draggedValue;
        if (Math.abs(delta) <= threshold && (bestDxDelta === null || Math.abs(delta) < Math.abs(bestDxDelta))) {
          bestDxDelta = delta;
          bestGuideX = { axis: 'vertical', position: otherValue };
        }
      }
    }
  }
  if (bestDxDelta !== null) {
    dx = bestDxDelta;
    guides.push(bestGuideX!);
  }

  return { dx, dy, guides };
}
