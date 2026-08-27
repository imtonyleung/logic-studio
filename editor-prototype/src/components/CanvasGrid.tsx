/**
 * CanvasGrid · 网格组件
 *
 * 背景网格，支持开关与间距调节。
 */
import React from 'react';

interface Props {
  zoom: number;
  originX: number;
  originY: number;
  gridSize: number;
  visible: boolean;
  width: number;
  height: number;
}

export function CanvasGrid({ zoom, originX, originY, gridSize, visible, width, height }: Props) {
  if (!visible) return null;

  const scaledGrid = gridSize * zoom;
  if (scaledGrid < 4) return null; // 太小则不显示

  const startX = ((-originX * zoom) % scaledGrid + scaledGrid) % scaledGrid;
  const startY = ((-originY * zoom) % scaledGrid + scaledGrid) % scaledGrid;

  return (
    <svg
      width={width}
      height={height}
      style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none', zIndex: 1 }}
    >
      <defs>
        <pattern id="grid" width={scaledGrid} height={scaledGrid} patternUnits="userSpaceOnUse">
          <path
            d={`M ${scaledGrid} 0 L 0 0 0 ${scaledGrid}`}
            fill="none"
            style={{ stroke: 'var(--lsd-border)', strokeWidth: Math.max(0.5, zoom * 0.5) }}
          />
        </pattern>
      </defs>
      <rect width={width} height={height} fill="url(#grid)" />
    </svg>
  );
}
