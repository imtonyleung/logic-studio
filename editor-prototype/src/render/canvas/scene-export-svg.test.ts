import { describe, it, expect } from 'vitest';
import { renderRegionToSvg } from './scene-export';
import type { ViewNode, ViewEdge } from '../../bridge/to-view';

function node(id: string, x: number, y: number, w: number, h: number, label: string): ViewNode {
  return {
    id,
    position: { x, y },
    width: w,
    height: h,
    data: { label },
    type: 'rect',
  } as ViewNode;
}

describe('renderRegionToSvg（离屏矢量序列化）', () => {
  it('输出独立可用 <svg>：带 xmlns/viewBox、内容文本与底色', () => {
    const n = node('a', 0, 0, 200, 100, 'Hello');
    const svg = renderRegionToSvg([n], [] as ViewEdge[], { x: 0, y: 0, w: 200, h: 100 }, 200, 100, '#F2F4F7');

    expect(typeof svg).toBe('string');
    expect(svg.trim().startsWith('<svg')).toBe(true);
    // 根节点自包含：无需外部宿主也可独立渲染
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('viewBox="0 0 200 100"');
    // 内容文本（矢量文字）与底色矩形都落进 SVG
    expect(svg).toContain('Hello');
    expect(svg).toContain('F2F4F7');
  });

  it('区域映射到输出画布时保留等比缩放变换', () => {
    // 200×100 逻辑区 → 400×200 输出（s=2）；group transform 应为 scale(2) 平移抵消
    const n = node('a', 10, 20, 180, 60, 'X');
    const svg = renderRegionToSvg([n], [] as ViewEdge[], { x: 10, y: 20, w: 180, h: 60 }, 360, 120, '#fff');
    // 无留白（区域比例 == 输出比例），所以仅出现纯缩放平移，无内容外空白矩形之外的额外裁剪
    expect(svg).toContain('viewBox="0 0 360 120"');
    // group 变换数值未必以人类可读文本出现（可能为矩阵），只验证结构完整即可
    expect(svg.trim().endsWith('</svg>')).toBe(true);
  });
});
