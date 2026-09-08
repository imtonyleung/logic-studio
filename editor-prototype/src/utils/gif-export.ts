/**
 * 区域动画 GIF 导出 — 与 PNG/SVG 同构的“自选框”能力
 *
 * 流程（与 scene-export 的离屏精确渲染同源）：
 *   1. 离屏 zrender.init(host, {width:outW, height:outH, devicePixelRatio:1, renderer:'canvas'})；
 *   2. 用 fitTransform 把框选 region（逻辑坐标）等比映射到输出画布，装入
 *      buildSceneElements 构建的图元（动画边 polyline 已带 __lsdAnimated 标记）；
 *   3. 逐帧驱动虚线流动（对齐 NetDraw：1.6s 无缝循环 16 帧 × 100ms，
 *      虚线 8,6 → 周期 14px，每帧偏移 -round(14·i/N)）；
 *   4. painter.getRenderedCanvas + 手动合成底色 → getImageData → gifenc 流式编码
 *      （边捕获边写帧，不整段缓存帧数据，输出大图时内存可控）。
 * 画布无动画边时退化为 2 帧静态 GIF（保持旧行为）。
 */
import type { GIFEncoderInstance } from 'gifenc';
import * as zrender from 'zrender';
import { fitTransform, buildSceneElements, type SceneBounds } from '../render/canvas/scene-export';
import type { ViewNode, ViewEdge } from '../bridge/to-view';

/** GIF 单边上限（px）：动画编码体积/耗时敏感，超过则等比降回 */
export const GIF_MAX_DIM = 3840;

export interface RegionGifOptions {
  backgroundColor?: string;
  frameCount?: number;
  delayMs?: number;
  /** 下载文件名（不含扩展名），例如 diagram_选区_640x360 */
  docTitle?: string;
  onProgress?: (done: number, total: number) => void;
}

interface PaintedFrame {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** 从离屏 zrender 实例收集标为 animated 的虚线折线 */
function collectAnimatedPolylines(zr: unknown): any[] {
  const z = zr as any;
  const list = z?.storage?.getDisplayList?.() ?? [];
  return list.filter((el: any) => el.__lsdAnimated === true && el.style?.lineDash?.length);
}

/** 等待一帧，让出主线程（GIF 编码期间保持 UI 可响应/进度可刷新） */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/** 设置元素的 lineDashOffset（zrender 兼容：优先 setStyle，缺失时直接改 style 并 dirty） */
function updateLineDashOffset(el: any, offset: number) {
  if (typeof el.setStyle === 'function') {
    el.setStyle('lineDashOffset', offset);
  } else if (el.style) {
    el.style.lineDashOffset = offset;
  }
  if (typeof el.dirty === 'function') el.dirty();
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * 主入口：把 region（逻辑坐标）渲染成 outW×outH 的区域动画 GIF 并下载。
 * 输出超过 GIF_MAX_DIM 单边时整体等比降回（长宽比不变，裁剪框比例不受影响）。
 */
export async function exportRegionAnimatedGif(
  nodes: ViewNode[],
  edges: ViewEdge[],
  region: SceneBounds,
  outW: number,
  outH: number,
  options: RegionGifOptions = {},
): Promise<void> {
  const {
    backgroundColor = '#F2F4F7',
    frameCount = 16,
    delayMs = 100,
    docTitle = 'diagram',
    onProgress,
  } = options;

  // 输出尺寸 clamp 进 GIF 上限（等比，保持与裁剪框一致的宽高比）
  let w = Math.max(1, Math.round(outW));
  let h = Math.max(1, Math.round(outH));
  if (w > GIF_MAX_DIM || h > GIF_MAX_DIM) {
    const s = GIF_MAX_DIM / Math.max(w, h);
    w = Math.max(1, Math.round(w * s));
    h = Math.max(1, Math.round(h * s));
  }

  // 离屏场景：与 renderRegionToCanvas 同一套 spec 链 + fitTransform 变换
  const host = document.createElement('div');
  host.style.width = `${w}px`;
  host.style.height = `${h}px`;
  const zr = zrender.init(host, { width: w, height: h, devicePixelRatio: 1, renderer: 'canvas' });
  const group = new zrender.Group();
  const { s, offsetX, offsetY } = fitTransform(region, w, h);
  group.x = offsetX;
  group.y = offsetY;
  group.scaleX = s;
  group.scaleY = s;
  for (const el of buildSceneElements(nodes, edges)) group.add(el);
  zr.add(group);
  zr.refresh();

  const animatedEls = collectAnimatedPolylines(zr);
  const effectiveFrames = animatedEls.length > 0 ? frameCount : 2;
  const dashTotal = 14; // 8 + 6，虚线流动一个完整周期

  /** 捕获一帧：getRenderedCanvas（在 zr.painter 上）→ 手动合成底色 → 读像素拷贝 */
  const capture = (): PaintedFrame => {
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
    if (!ctx) throw new Error('无法读取画布上下文');
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    return { width: w, height: h, data: new Uint8ClampedArray(img.data) };
  };

  try {
    const gifenc = await import('gifenc');
    const gif: GIFEncoderInstance = gifenc.GIFEncoder();
    let palette: number[][] | undefined;

    for (let i = 0; i < effectiveFrames; i++) {
      const offset = -Math.round((dashTotal * i) / effectiveFrames);
      for (const el of animatedEls) updateLineDashOffset(el, offset);
      if (zr.refreshImmediately) zr.refreshImmediately();
      const frame = capture();

      if (i === 0) {
        // 全局色表：对第一帧量化（图中配色有限，足以覆盖全片；虚线仅 dash 偏移不引入新色）
        palette = gifenc.quantize(frame.data, 256);
        const idx = gifenc.applyPalette(frame.data, palette);
        gif.writeFrame(idx, frame.width, frame.height, {
          palette,
          delay: delayMs,
          repeat: 0, // 无限循环
          first: true,
        });
      } else {
        const idx = gifenc.applyPalette(frame.data, palette!);
        gif.writeFrame(idx, frame.width, frame.height, { delay: delayMs });
      }

      onProgress?.(i + 1, effectiveFrames);
      if (i < effectiveFrames - 1) await nextFrame();
    }
    gif.finish();

    const bytes = gif.bytes();
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
    const safeName = (docTitle || 'diagram').replace(/\s+/g, '_');
    downloadBlob(blob, `${safeName}.gif`);
  } finally {
    zr.dispose();
    if (host.parentNode) host.parentNode.removeChild(host);
  }
}
