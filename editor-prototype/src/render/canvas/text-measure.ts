/**
 * Text Measure · 文本精确测量
 *
 * 文本适配方案C（2026-08-28 定稿）：
 * - 单一拆行算法，measure 可注入
 * - 默认 canvasMeasurer（惰性共享离屏 canvas 2d ctx 的 measureText）
 * - 无 DOM / 测试环境回退估算表保证确定性
 */

export type MeasureFn = (text: string, fontSize: number) => number;

let sharedCtx: CanvasRenderingContext2D | null = null;

function getSharedCtx(): CanvasRenderingContext2D | null {
  if (sharedCtx) return sharedCtx;
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    // jsdom 中 getContext 抛出 Not implemented 错误，静默处理
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    sharedCtx = ctx;
    return sharedCtx;
  } catch {
    return null;
  }
}

/**
 * 创建基于 Canvas 2D 的文本测量器
 * 惰性共享离屏 canvas，首次调用时创建
 */
export function createCanvasMeasurer(): MeasureFn {
  return (text: string, fontSize: number): number => {
    const ctx = getSharedCtx();
    if (!ctx) return estimateTextWidth(text, fontSize);
    ctx.font = `${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    return ctx.measureText(text).width;
  };
}

/**
 * 估算表回退（无 DOM / 纯测试环境）
 * 保证确定性，适合测试注入 fake measurer
 */
export function estimateTextWidth(text: string, fontSize: number): number {
  return text.length * fontSize * 0.6;
}

/** 默认测量器：有 Canvas 用 Canvas，无则回退估算 */
export const defaultMeasure: MeasureFn = (() => {
  const canvasMeasure = createCanvasMeasurer();
  return (text, fontSize) => canvasMeasure(text, fontSize);
})();