import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerSymbolDef,
  symbolDefForType,
  hasSymbolDef,
  scalePathData,
  parseSvgToPath,
  normalizePathToViewBox,
  scaledSvgPath,
} from './symbols';
import { nodeToSpecs } from './canvas/specs';
import { pageToSVG } from './canvas/specsToSVG';
import type { ViewNode } from '../bridge/to-view';
import { validateDocument } from '../model/validate';
import type { LsdDocument } from '../model/types';

function makeNode(over: Partial<ViewNode> = {}): ViewNode {
  return {
    id: 'n1',
    type: 'custom_star',
    position: { x: 10, y: 20 },
    width: 100,
    height: 100,
    zIndex: 0,
    data: { label: '星', style: {} },
    ...over,
  } as ViewNode;
}

function baseDoc(type: string): LsdDocument {
  return {
    schemaVersion: '1.0',
    meta: { id: 'doc_1', name: '图', createdAt: '2026-08-27T00:00:00.000Z', updatedAt: '2026-08-27T00:00:00.000Z' },
    pages: [
      {
        id: 'page1',
        name: '图',
        nodes: [{ id: 'n_1', type: type as never, x: 0, y: 0, width: 120, height: 60, label: 'A', style: {} }],
        edges: [],
      },
    ],
  };
}

const STAR_SVG = '<svg viewBox="0 0 100 100"><path d="M50,0 L61,35 L98,35 L68,57 L79,91 L50,70 L21,91 L32,57 L2,35 L39,35 Z"/></svg>';
const STAR_PATH = 'M50,0 L61,35 L98,35 L68,57 L79,91 L50,70 L21,91 L32,57 L2,35 L39,35 Z';

describe('custom-shapes · 动态符号注册表', () => {
  beforeEach(() => {
    registerSymbolDef({ type: 'custom_star', geometry: 'path', svgPath: STAR_PATH, defaultWidth: 120, defaultHeight: 120 });
  });

  it('registerSymbolDef 后 symbolDefForType/hasSymbolDef 可见', () => {
    expect(hasSymbolDef('custom_star')).toBe(true);
    const def = symbolDefForType('custom_star');
    expect(def.geometry).toBe('path');
    expect(def.svgPath).toBe(STAR_PATH);
  });

  it('未注册类型 hasSymbolDef 为 false，回退 rect', () => {
    expect(hasSymbolDef('custom_ghost')).toBe(false);
    expect(symbolDefForType('custom_ghost').geometry).toBe('rect');
  });

  it('重复注册以最后一次为准', () => {
    registerSymbolDef({ type: 'custom_star', geometry: 'path', svgPath: 'M0,0 L10,10', defaultWidth: 90, defaultHeight: 90 });
    expect(symbolDefForType('custom_star').svgPath).toBe('M0,0 L10,10');
  });

  it('parseSvgToPath 提取 path d 与 viewBox', () => {
    const parsed = parseSvgToPath(STAR_SVG)!;
    expect(parsed.d).toBe(STAR_PATH);
    expect(parsed.width).toBe(100);
    expect(parsed.height).toBe(100);
  });

  it('无 viewBox 时默认 0~100', () => {
    const parsed = parseSvgToPath('<svg><path d="M0,0 L10,10"/></svg>')!;
    expect(parsed.width).toBe(100);
  });

  it('normalizePathToViewBox 将任意 viewBox 缩放到 0~100', () => {
    const d = normalizePathToViewBox('M512,0 L1024,512', 1024, 512);
    expect(d).toContain('M 50 0');
    expect(d).toContain('100 100');
  });

  it('scalePathData 按 sx/sy 缩放坐标对', () => {
    const d = scalePathData('M10,20 L30,40', 0.5, 0.25);
    expect(d).toBe('M 5 5 L 15 10');
  });

  it('scaledSvgPath 将 0~100 path 缩放到节点宽高', () => {
    const def = symbolDefForType('custom_star');
    const d = scaledSvgPath(def, 50, 100)!;
    expect(d).toContain('M 25 0');
  });

  it('nodeToSpecs：path 类型 → ShapeSpec kind=path 且 d 已缩放', () => {
    const draw = nodeToSpecs(makeNode());
    const shape = draw.shapes[0];
    expect(shape.kind).toBe('path');
    if (shape.kind === 'path') {
      expect(shape.x).toBe(10);
      expect(shape.y).toBe(20);
      // 宽 100 → scale 1，保持原始 0~100 坐标
      expect(shape.d).toContain('M 50 0');
      expect(shape.d).toContain('98 35');
    }
  });

  it('pageToSVG：path 分支输出 <path d> 并平移', () => {
    const draw = nodeToSpecs(makeNode());
    const svg = pageToSVG({ nodes: [draw], edges: [], lanes: [], phases: [] });
    expect(svg).toContain('<path d="');
    expect(svg).toContain('transform="translate(10 20)"');
  });

  it('注册后 validateDocument 不再报 node.type.unknown', () => {
    const report = validateDocument(baseDoc('custom_star'));
    expect(report.issues.some((i) => i.code === 'node.type.unknown')).toBe(false);
  });

  it('未注册类型 validateDocument 仍报 unknown warning', () => {
    const report = validateDocument(baseDoc('custom_ghost'));
    expect(report.issues.some((i) => i.code === 'node.type.unknown')).toBe(true);
  });
});
