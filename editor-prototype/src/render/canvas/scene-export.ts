/**
 * scene-export — 场景导出（裁剪/整幅）的纯几何与离屏精确渲染
 *
 * 背景：画布内容始终以逻辑坐标 1:1 绘制（CanvasStage 不接收 zoom），叠加层
 * （Ruler/Grid/ReferenceLines）用 zoom/origin 呈现。因此屏幕坐标 == 逻辑坐标
 * （默认 zoom=1、origin=0）。本模块仍提供 zoom/origin 换算函数，未来画布真正
 * 支持平移缩放后可直接复用。
 *
 * 精确像素导出路径（源码级验证）：
 *   1. 用与画布完全相同的 spec 链（nodeToSpecs/edgeToSpecs → createShapeFromSpec）
 *      构建全新图元（不带选中高亮、交互 UI；动画边 polyline 打 __lsdAnimated
 *      标记供 GIF 离屏逐帧驱动）；
 *   2. 离屏 zrender.init(host, {width:outW, height:outH, devicePixelRatio:1})；
 *   3. 全部图元放入 Group，Group 变换 world = logical·s + offset（zrender 源码
 *      getLocalTransform：先 scale 后 translate），s=min(outW/rw, outH/rh)，
 *      offset 令区域居中；
 *   4. getRenderedCanvas({pixelRatio:1, backgroundColor}) 取画布，再手动合成
 *      底色（兼容 singleCanvas 分支不刷底色的情况）。
 *
 * 矢量 SVG 路径（renderRegionToSvg）：同一场景 + 同一等比变换，改用 zrender 的
 * SVG 渲染器（ssr 模式免 DOM），painter.setBackgroundColor 落底色 →
 * painter.renderToString 直接序列化真矢量（与 PNG 像素级同构）。
 */
import * as zrender from 'zrender';
// 副作用：注册 svg painter（specElements 已注册 canvas painter）。
// SVG 导出与 GIF 区域帧共用本模块的 offscreen 场景构建。
import 'zrender/lib/svg/svg';
import type { ViewNode, ViewEdge } from '../../bridge/to-view';
import { nodeToSpecs, edgeToSpecs } from './specs';
import { createShapeFromSpec } from './specElements';

/** 输出单边上限（px）：对应旧 4× 超清 7680 档，留余量避免 canvas 超限 */
export const MAX_OUTPUT_DIM = 8192;

export interface SceneBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 内容为空时节点按此兜底（与 nodeToSpecs 默认近似） */
const FALLBACK_W = 120;
const FALLBACK_H = 60;

/** 整幅内容外接矩形；画布无节点返回 null */
export function computeSceneBounds(nodes: ViewNode[], pad = 0): SceneBounds | null {
  if (!nodes || nodes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    const w = n.width && n.width > 0 ? n.width : FALLBACK_W;
    const h = n.height && n.height > 0 ? n.height : FALLBACK_H;
    minX = Math.min(minX, n.position.x);
    minY = Math.min(minY, n.position.y);
    maxX = Math.max(maxX, n.position.x + w);
    maxY = Math.max(maxY, n.position.y + h);
  }
  if (!isFinite(minX) || !isFinite(minY)) return null;
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

/**
 * 屏幕坐标 → 逻辑坐标。
 * 叠加层约定：screen = zoom·(logical + origin) ⇔ logical = screen/zoom − origin
 * （与 Ruler/ReferenceLines/CanvasGrid 同源）。
 */
export function logicalFromScreen(
  sx: number,
  sy: number,
  zoom: number,
  originX: number,
  originY: number,
): { x: number; y: number } {
  const z = zoom && zoom > 0 ? zoom : 1;
  return { x: sx / z - originX, y: sy / z - originY };
}

/**
 * 由内容 bbox 与倍率生成“保持比例”的推荐输出尺寸。
 * 单边超 maxDim（默认 8192）时整体等比降回上限内。
 */
export function recommendOutput(bounds: SceneBounds, factor: number, maxDim = MAX_OUTPUT_DIM): { w: number; h: number } {
  let s = Math.max(0.01, factor || 1);
  const mw = maxDim / Math.max(1, bounds.w);
  const mh = maxDim / Math.max(1, bounds.h);
  if (s > mw || s > mh) s = Math.min(mw, mh);
  return { w: Math.max(1, Math.round(bounds.w * s)), h: Math.max(1, Math.round(bounds.h * s)) };
}

/**
 * 初始裁剪框：覆盖整幅 bounds、锁定 aspect（w/h），clamp 进 view 并居中。
 * 返回矩形始终完整落在 [0, viewW]×[0, viewH] 内。
 */
export function initialCropBox(
  bounds: SceneBounds,
  aspect: number,
  viewW: number,
  viewH: number,
): SceneBounds {
  const a = aspect && aspect > 0 ? aspect : 1;
  const bw = Math.max(1, bounds.w);
  const bh = Math.max(1, bounds.h);
  let w = Math.max(bw, bh * a);
  let h = w / a;
  // 视口装不下则等比缩小
  if (viewW > 0 && viewH > 0) {
    const s = Math.min(1, viewW / w, viewH / h);
    w *= s;
    h *= s;
  }
  const cx = bounds.x + bw / 2;
  const cy = bounds.y + bh / 2;
  let x = cx - w / 2;
  let y = cy - h / 2;
  if (viewW > 0) x = Math.min(Math.max(x, 0), Math.max(0, viewW - w));
  if (viewH > 0) y = Math.min(Math.max(y, 0), Math.max(0, viewH - h));
  return { x, y, w, h };
}

/**
 * 区域 → 输出画布的等比缩放与居中偏移：
 * 图元世界坐标 = logical·s + offset（对齐 zrender getLocalTransform 的 scale→translate 顺序）。
 */
export function fitTransform(
  region: SceneBounds,
  outW: number,
  outH: number,
): { s: number; offsetX: number; offsetY: number } {
  const rw = Math.max(1, region.w);
  const rh = Math.max(1, region.h);
  const s = Math.min(outW / rw, outH / rh);
  const offsetX = (outW - rw * s) / 2 - region.x * s;
  const offsetY = (outH - rh * s) / 2 - region.y * s;
  return { s, offsetX, offsetY };
}

/** 当前页面边（含跨页边：仅画本页可画的段）与节点按逻辑坐标构建为 zrender 图元列表（不带选中高亮/交互 UI） */
export function buildSceneElements(nodes: ViewNode[], edges: ViewEdge[]): zrender.Element[] {
  const els: zrender.Element[] = [];
  const nodeById = new Map<string, ViewNode>(nodes.map((n) => [n.id, n]));

  // 边
  for (const edge of edges) {
    const draw = edgeToSpecs(edge, nodeById);
    if (!draw) continue;
    for (const spec of draw.shapes) {
      const el = createShapeFromSpec(spec);
      if (el) {
        // 动画边（虚线流动）：标记 polyline，供离屏 GIF 导出逐帧驱动 dash 偏移
        if (draw.animated && spec.kind === 'polyline') (el as { __lsdAnimated?: boolean }).__lsdAnimated = true;
        els.push(el);
      }
    }
  }

  // 节点：zone 容器垫底先绘制，避免盖住其内部节点（与 CanvasStage.renderAll 同序）
  const zoneNodes = nodes.filter((n) => n.type === 'zone');
  const regularNodes = nodes.filter((n) => n.type !== 'zone');
  for (const node of [...zoneNodes, ...regularNodes]) {
    const draw = nodeToSpecs(node);
    for (const spec of draw.shapes) {
      const el = createShapeFromSpec(spec);
      if (el) els.push(el);
    }
    if (draw.label) {
      const el = createShapeFromSpec(draw.label);
      if (el) els.push(el);
    }
  }
  return els;
}

/**
 * 离屏精确渲染：把 region（逻辑坐标）渲染成 outW×outH 画布。
 * 区域比例与输出一致时无留白；不一致时内容等比居中留白。
 */
export function renderRegionToCanvas(
  nodes: ViewNode[],
  edges: ViewEdge[],
  region: SceneBounds,
  outW: number,
  outH: number,
  backgroundColor = '#F2F4F7',
): HTMLCanvasElement {
  const w = Math.max(1, Math.round(outW));
  const h = Math.max(1, Math.round(outH));
  const host = document.createElement('div');
  host.style.width = `${w}px`;
  host.style.height = `${h}px`;

  const zr = zrender.init(host, { width: w, height: h, devicePixelRatio: 1, renderer: 'canvas' });
  try {
    const group = new zrender.Group();
    const { s, offsetX, offsetY } = fitTransform(region, w, h);
    group.x = offsetX;
    group.y = offsetY;
    group.scaleX = s;
    group.scaleY = s;

    for (const el of buildSceneElements(nodes, edges)) group.add(el);
    zr.add(group);
    zr.refresh();

    // getRenderedCanvas 只定义在 zrender 的 Painter 上，ZRender 实例未转发该方法，
    // 需经 zr.painter 访问（zrender 6.1.0 源码级确认：src/canvas/Painter.ts 定义，
    // src/zrender.ts 的 ZRender 无转发）。singleCanvas 分支会直接返回活图层画布
    // （不刷底色），故统一手动合成一次背景，保证输出始终为实底。
    const painter = (zr as unknown as { painter?: unknown }).painter as
      | { getRenderedCanvas: (opts: { pixelRatio?: number; backgroundColor?: string }) => HTMLCanvasElement }
      | undefined;
    if (!painter || typeof painter.getRenderedCanvas !== 'function') {
      throw new Error('zrender painter 不可用（getRenderedCanvas 缺失）');
    }
    const src = painter.getRenderedCanvas({ pixelRatio: 1, backgroundColor });
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(src, 0, 0, w, h);
    }
    return out;
  } finally {
    zr.dispose();
    if (host.parentNode) host.parentNode.removeChild(host);
  }
}

/** 触发 PNG 下载 */
export function downloadPng(canvas: HTMLCanvasElement, filename: string) {
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  a.click();
}

/**
 * 离屏矢量 SVG 渲染：与 renderRegionToCanvas 完全相同的场景 + 等比变换，
 * 但用 zrender 的 SVG 渲染器（ssr 模式免真实 DOM）序列化真矢量。
 * 返回独立可用的 <svg> 字符串（已含 xmlns/viewBox/底色 rect）。
 */
export function renderRegionToSvg(
  nodes: ViewNode[],
  edges: ViewEdge[],
  region: SceneBounds,
  outW: number,
  outH: number,
  backgroundColor = '#F2F4F7',
): string {
  const w = Math.max(1, Math.round(outW));
  const h = Math.max(1, Math.round(outH));
  // ssr:true → SVGPainter 不建 DOM、动画循环不启动；renderToString 直接读 storage 序列化
  const zr = zrender.init(null as unknown as HTMLElement, {
    width: w,
    height: h,
    renderer: 'svg',
    ssr: true,
  });
  try {
    const group = new zrender.Group();
    const { s, offsetX, offsetY } = fitTransform(region, w, h);
    group.x = offsetX;
    group.y = offsetY;
    group.scaleX = s;
    group.scaleY = s;
    for (const el of buildSceneElements(nodes, edges)) group.add(el);
    zr.add(group);

    const painter = (zr as unknown as { painter?: unknown }).painter as
      | { renderToString: (opts?: { cssAnimation?: boolean; cssEmphasis?: boolean }) => string; setBackgroundColor?: (c: string) => void }
      | undefined;
    if (!painter || typeof painter.renderToString !== 'function') {
      throw new Error('SVG painter 不可用（renderToString 缺失）');
    }
    painter.setBackgroundColor?.(backgroundColor);
    // cssAnimation/cssEmphasis 关闭：导出静态 SVG（不内嵌 CSS 动画/强调样式）
    return painter.renderToString({ cssAnimation: false, cssEmphasis: false });
  } finally {
    zr.dispose();
  }
}

/** 触发 SVG 下载（Blob 文本，UTF-8） */
export function downloadSvg(svg: string, filename: string) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
