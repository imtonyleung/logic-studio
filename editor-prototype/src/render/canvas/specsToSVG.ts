/**
 * specsToSVG — 将 PageDraw（ShapeSpec 描述）转换为 SVG 字符串
 *
 * 纯函数，不依赖任何运行时。可与 CanvasStage 解耦测试。
 * 颜色方案与 specs.ts / CanvasStage.tsx 保持一致（深色主题）。
 */
import type { PageDraw, NodeDraw, EdgeDraw, ShapeSpec } from './specs';

// ── 颜色工具 ─────────────────────────────────────────────────────────────────

function resolveColor(
  color: string | undefined,
  fallback: string,
): string {
  return color && color !== 'transparent' ? color : fallback;
}

function resolveStrokeWidth(spec: ShapeSpec): number {
  return (spec as any).strokeWidth || 1.5;
}

// ── 单形状 → SVG ─────────────────────────────────────────────────────────────

function shapeToSVG(s: ShapeSpec, animated?: boolean): string {
  const fill = resolveColor((s as any).fill, 'none');
  const stroke = resolveColor((s as any).stroke, '#94a3b8');
  const sw = resolveStrokeWidth(s as any);
  const animAttr = animated && s.kind === 'polyline' ? ' class="lsd-edge-flowing" stroke-dasharray="8 6"' : '';
  const common = ` fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${animAttr}`;

  switch (s.kind) {
    case 'rect': {
      const r = (s as any).cornerRadius || 4;
      return `<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" rx="${r}"${common}/>`;
    }

    case 'ellipse': {
      const sx = s as any;
      const cx = sx.x + sx.width / 2;
      const cy = sx.y + sx.height / 2;
      const rx = sx.width / 2;
      const ry = sx.height / 2;
      return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${common}/>`;
    }

    case 'polygon': {
      const pts = (s as any).points as [number, number][];
      const pointStr = pts.map(([px, py]) => `${px},${py}`).join(' ');
      return `<polygon points="${pointStr}"${common}/>`;
    }

    case 'polyline': {
      if ((s as any).d) {
        return `<path d="${(s as any).d}"${common} fill="none"/>`;
      }
      const pts = (s as any).points as [number, number][];
      const pointStr = pts.map(([px, py]) => `${px},${py}`).join(' ');
      return `<polyline points="${pointStr}"${common} fill="none"/>`;
    }

    case 'path': {
      const d = (s as any).d as string;
      if (!d) return '';
      return `<path d="${d}" transform="translate(${(s as any).x ?? 0} ${(s as any).y ?? 0})"${common}/>`;
    }

    case 'text': {
      const sx = s as any;
      const text = sx.text || '';
      const fontSize = sx.fontSize || 12;
      const align = sx.align ?? 'center';
      const anchor = align === 'left' ? 'start' : align === 'right' ? 'end' : (sx.anchor || 'middle');
      const baseLine = sx.baseline || 'middle';
      const lines = sx.lines ?? (text.includes('\n') ? text.split('\n') : [text]);
      const lineHeight = fontSize * 1.3;
      let x = sx.x;
      let y = sx.y;
      // 根据 anchor/baseline 微调
      if (anchor === 'start') x += 2;
      else if (anchor === 'end') x -= 2;
      if (baseLine === 'top') y += fontSize * 0.35;
      else if (baseLine === 'bottom') y -= fontSize * 0.35;
      const style = `font-size:${fontSize}px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;fill:${fill};text-anchor:${anchor};dominant-baseline:${baseLine};`;
      const tspans = lines
        .map((line: string, i: number) =>
          i === 0
            ? `<tspan x="${x}" dy="0">${escapeXML(line)}</tspan>`
            : `<tspan x="${x}" dy="${lineHeight}">${escapeXML(line)}</tspan>`,
        )
        .join('');
      return `<text x="${x}" y="${y}" style="${style}">${tspans}</text>`;
    }

    case 'subprocess': {
      // 子流程竖线装饰：在 rect 两侧各画一条
      const sx = s as any;
      const innerX = sx.x + 6;
      return [
        `<rect x="${sx.x}" y="${sx.y}" width="${sx.width}" height="${sx.height}" rx="4"${common}/>`,
        `<line x1="${innerX}" y1="${sx.y}" x2="${innerX}" y2="${sx.y + sx.height}" stroke="${stroke}" stroke-width="${sw}"/>`,
        `<line x1="${innerX + sx.width - 12}" y1="${sx.y}" x2="${innerX + sx.width - 12}" y2="${sx.y + sx.height}" stroke="${stroke}" stroke-width="${sw}"/>`,
      ].join('');
    }

    default:
      return '';
  }
}

// ── 节点 → SVG ───────────────────────────────────────────────────────────────

function nodeToSVG(n: NodeDraw): string {
  return n.shapes.map((s) => shapeToSVG(s)).join('\n');
}

// ── 边 → SVG ─────────────────────────────────────────────────────────────────

function edgeToSVG(e: EdgeDraw): string {
  return e.shapes.map((s) => shapeToSVG(s, e.animated)).join('\n');
}

// ── 整页 → SVG ───────────────────────────────────────────────────────────────

function escapeXML(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function computeViewport(draw: PageDraw): { x: number; y: number; w: number; h: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const visit = (s: ShapeSpec) => {
    const sx = s as any;
    minX = Math.min(minX, sx.x, sx.x + sx.width);
    minY = Math.min(minY, sx.y, sx.y + sx.height);
    maxX = Math.max(maxX, sx.x, sx.x + sx.width);
    maxY = Math.max(maxY, sx.y, sx.y + sx.height);
  };
  for (const n of draw.nodes) for (const s of n.shapes) visit(s);
  for (const e of draw.edges) for (const s of e.shapes) visit(s);
  const pad = 20;
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

export function pageToSVG(draw: PageDraw, width?: number, height?: number): string {
  const vp = computeViewport(draw);
  const svgW = width ?? Math.ceil(vp.w);
  const svgH = height ?? Math.ceil(vp.h);
  // viewBox 以页面左上角为 0,0，让导出尺寸与实际内容匹配
  const viewBox = `0 0 ${svgW} ${svgH}`;
  const hasAnimated = draw.edges.some((e) => e.animated);
  const styleDefs = hasAnimated
    ? `  <defs>\n    <style>\n      @keyframes lsdEdgeFlow {\n        from { stroke-dashoffset: 14; }\n        to { stroke-dashoffset: 0; }\n      }\n      .lsd-edge-flowing {\n        stroke-dasharray: 8 6;\n        animation: lsdEdgeFlow 1s linear infinite;\n      }\n    </style>\n  </defs>\n`
    : '';
  const elements = [
    ...draw.edges.map(edgeToSVG),
    ...draw.nodes.map(nodeToSVG),
  ].join('\n');
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${svgW}" height="${svgH}">`,
    styleDefs +
    `  <rect width="100%" height="100%" fill="#0f172a"/>`,
    `  ${elements}`,
    `</svg>`,
  ].join('\n');
}
