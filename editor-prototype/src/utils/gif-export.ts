/**
 * 导出动画 GIF — 逐帧驱动 zrender 中标记为 __lsdAnimated 的折线（虚线流动），
 * 逐帧捕获 canvas 像素 → gifenc 量化编码 → 下载。
 *
 * 帧策略对齐 NetDraw：无缝循环 1.6s（16 帧 × 100ms）。
 * 虚线 8,6 → dash 周期 14px，每帧偏移 -（周期 × 帧序 / 总帧数）。
 */
import type { GIFEncoderInstance } from 'gifenc';

export interface GifExportOptions {
  pixelRatio: number;
  backgroundColor?: string;
  frameCount?: number;
  delayMs?: number;
  docTitle?: string;
  onProgress?: (done: number, total: number) => void;
}

/** 从 zrender 实例收集标为 animated 的折线元素 */
function collectAnimatedPolylines(zr: unknown): any[] {
  const z = zr as any;
  const list = z?.storage?.getDisplayList?.() ?? [];
  return list.filter(
    (el: any) => el.__lsdAnimated === true && el.style?.lineDash?.length
  );
}

/** 等待一帧，让出主线程（避免长任务卡 UI） */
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

/** 主入口：捕获 + 编码 + 下载。zr 为 zrender 实例 */
export async function exportAnimatedGif(
  zr: unknown,
  options: GifExportOptions
): Promise<void> {
  const {
    pixelRatio,
    backgroundColor = '#F2F4F7',
    frameCount = 16,
    delayMs = 100,
    docTitle = 'diagram',
    onProgress,
  } = options;

  const z = zr as any;
  if (!z) throw new Error('zrender 实例不可用');

  const animatedEls = collectAnimatedPolylines(z);
  const effectiveFrames = animatedEls.length > 0 ? frameCount : 2;

  const dashTotal = 14; // 8 + 6，虚线流动一个完整周期

  // 记录原始 lineDashOffset，捕获完成后还原
  const originals = animatedEls.map((el: any) => ({
    el,
    offset: el.style.lineDashOffset ?? 0,
  }));

  /** 捕获一帧 canvas 像素 + 尺寸 */
  const capture = () => {
    const canvas = z.getRenderedCanvas({ pixelRatio, backgroundColor });
    if (!canvas) throw new Error('无法捕获画布帧');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法读取画布上下文');
    const { width, height } = canvas;
    const img = ctx.getImageData(0, 0, width, height);
    // 拷贝数据（getImageData 返回的 buffer 在后续绘制前是独立的，但稳妥起见拷贝）
    return { width, height, data: new Uint8ClampedArray(img.data) };
  };

  try {
    // 阶段一：逐帧驱动 dash 偏移并捕获像素
    const frames: { width: number; height: number; data: Uint8ClampedArray }[] = [];
    for (let i = 0; i < effectiveFrames; i++) {
      const offset = -Math.round((dashTotal * i) / effectiveFrames);
      for (const el of animatedEls) updateLineDashOffset(el, offset);
      if (z.refreshImmediately) z.refreshImmediately();
      frames.push(capture());
      onProgress?.(i + 1, effectiveFrames);
      if (i < effectiveFrames - 1) await nextFrame();
    }

    // 阶段二：gifenc 编码（动态 import，避免进主包）
    const gifenc = await import('gifenc');
    const { width, height, data: firstData } = frames[0];
    const gif: GIFEncoderInstance = gifenc.GIFEncoder();

    // 全局色表：对第一帧量化（图中配色有限，足以覆盖全片；虚线仅 dash 偏移不引入新色）
    const palette = gifenc.quantize(firstData, 256);

    const index0 = gifenc.applyPalette(firstData, palette);
    gif.writeFrame(index0, width, height, {
      palette,
      delay: delayMs,
      repeat: 0, // 无限循环
      first: true,
    });

    for (let i = 1; i < frames.length; i++) {
      const idx = gifenc.applyPalette(frames[i].data, palette);
      gif.writeFrame(idx, width, height, { delay: delayMs });
    }
    gif.finish();

    const bytes = gif.bytes();
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
    const safeName = (docTitle || 'diagram').replace(/\s+/g, '_');
    downloadBlob(blob, `${safeName}.gif`);
  } finally {
    // 还原画布 dash 偏移
    // 还原画布 dash 偏移（内联版本）
    for (const { el, offset } of originals) {
      if (typeof el.setStyle === 'function') {
        el.setStyle('lineDashOffset', offset);
      } else if (el.style) {
        el.style.lineDashOffset = offset;
      }
      if (typeof el.dirty === 'function') el.dirty();
    }
    if (z.refreshImmediately) z.refreshImmediately();
  }
}
