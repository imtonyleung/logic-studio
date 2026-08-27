/**
 * lsd-render · 渲染性能策略
 *
 * 节点数超过阈值时自动启用 Canvas 大图模式（只读加速浏览），
 * 交互式编辑仍在 React Flow 中进行。目标基线：5000 节点 ≥30fps。
 */

/** 超过该节点数自动切换 Canvas 大图模式 */
export const CANVAS_MODE_NODE_THRESHOLD = 800;

/** Canvas 大图模式设计目标 */
export const CANVAS_MODE_TARGET_NODES = 5000;
export const CANVAS_MODE_TARGET_FPS = 30;

/** 大图模式标签 LOD 阈值（缩放低于此值隐藏文字） */
export const LABEL_LOD_THRESHOLD = 0.45;

export type RenderMode = 'interactive' | 'canvas';

export function shouldUseCanvasMode(nodeCount: number, threshold: number = CANVAS_MODE_NODE_THRESHOLD): boolean {
  return nodeCount >= threshold;
}
