import { describe, expect, it } from 'vitest';
import { CANVAS_MODE_NODE_THRESHOLD, shouldUseCanvasMode } from './performance';

describe('渲染性能策略', () => {
  it('低于阈值保持交互模式', () => {
    expect(shouldUseCanvasMode(CANVAS_MODE_NODE_THRESHOLD - 1)).toBe(false);
  });

  it('达到阈值启用 Canvas 大图模式', () => {
    expect(shouldUseCanvasMode(CANVAS_MODE_NODE_THRESHOLD)).toBe(true);
    expect(shouldUseCanvasMode(5000)).toBe(true);
  });

  it('可自定义阈值', () => {
    expect(shouldUseCanvasMode(100, 200)).toBe(false);
    expect(shouldUseCanvasMode(200, 200)).toBe(true);
  });
});
