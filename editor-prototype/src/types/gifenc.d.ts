/**
 * gifenc 类型声明（库无自带 .d.ts）
 * 仅声明本项目用到的 API 子集
 */
declare module 'gifenc' {
  export interface GIFWriteFrameOptions {
    /** 第一帧必须提供 palette（全局色表），后续帧不传则复用全局色表 */
    palette?: number[][];
    /** 帧延迟（毫秒） */
    delay?: number;
    /** 0 = 无限循环（NETSCAPE2.0） */
    repeat?: number;
    transparent?: boolean;
    transparentIndex?: number;
    colorDepth?: number;
    dispose?: number;
    first?: boolean;
  }

  export interface GIFEncoderInstance {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options?: GIFWriteFrameOptions
    ): void;
    finish(): void;
    bytes(): Uint8Array;
    bytesView(): Uint8Array;
  }

  export function GIFEncoder(options?: {
    initialCapacity?: number;
    auto?: boolean;
  }): GIFEncoderInstance;

  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: {
      format?: 'rgb565' | 'rgb444' | 'rgba4444';
      clearAlpha?: boolean;
      clearAlphaColor?: number;
      oneBitAlpha?: boolean | number;
      useSqrt?: boolean;
    }
  ): number[][];

  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: number[][],
    format?: 'rgb565' | 'rgb444' | 'rgba4444'
  ): Uint8Array;
}
