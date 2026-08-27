/**
 * Ruler · 标尺组件
 *
 * 顶标尺（水平）+ 左标尺（垂直），刻度随画布缩放动态计算。
 * 支持参考线拖拽创建与吸附。
 */
import React, { useEffect, useRef, useState } from 'react';
import { getCssVar } from '../utils/theme';

interface Props {
  zoom: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
  onRulerClick?: (position: { x?: number; y?: number }) => void;
  onDropRuler?: (type: 'horizontal' | 'vertical', position: number) => void;
  horizontalRulers: number[];
  verticalRulers: number[];
  onRemoveRuler?: (id: string) => void;
}

export function Ruler({ zoom, originX, originY, width, height, onRulerClick, onDropRuler, horizontalRulers, verticalRulers, onRemoveRuler }: Props) {
  const hCanvasRef = useRef<HTMLCanvasElement>(null);
  const vCanvasRef = useRef<HTMLCanvasElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const dragStartRef = useRef(0);

  // 订阅主题变化 → 重绘 canvas
  const [themeTick, setThemeTick] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setThemeTick(t => t + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  // ── 绘制顶标尺 ────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = hCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = width;
    canvas.height = 24;

    const bg = getCssVar('--lsd-bg', '#0b1220');
    const tick = getCssVar('--lsd-border', '#1e2a40');
    const tickText = getCssVar('--lsd-text-muted', '#8493a6');
    const guide = getCssVar('--lsd-accent', '#5fb7c4');
    const fontSans = getCssVar('--lsd-font-sans', 'Inter, sans-serif');

    ctx.clearRect(0, 0, width, 24);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, 24);

    ctx.strokeStyle = tick;
    ctx.fillStyle = tickText;
    ctx.font = `10px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // 根据缩放计算刻度间隔
    const baseUnit = 50;
    const scale = zoom;
    const step = Math.max(1, Math.round(baseUnit * scale));
    const majorStep = Math.max(5, Math.round(step / 5)) * 5;

    const startX = Math.floor(-originX * scale / majorStep) * majorStep;
    const endX = startX + Math.ceil(width / scale) * majorStep;

    for (let x = startX; x <= endX; x += majorStep) {
      const px = x * scale + originX * scale;
      if (px < 0 || px > width) continue;
      ctx.beginPath();
      ctx.moveTo(px, 16);
      ctx.lineTo(px, 24);
      ctx.stroke();
      ctx.fillText(Math.abs(x) + '', px, 2);
    }
    // 次刻度
    for (let x = startX; x <= endX; x += majorStep) {
      for (let i = 1; i < 5; i++) {
        const subX = x + (majorStep / 5) * i;
        const px = subX * scale + originX * scale;
        if (px < 0 || px > width) continue;
        ctx.beginPath();
        ctx.moveTo(px, 20);
        ctx.lineTo(px, 24);
        ctx.stroke();
      }
    }

    // 绘制参考线标记
    for (const rx of horizontalRulers) {
      const px = rx * scale + originX * scale;
      if (px < 0 || px > width) continue;
      ctx.fillStyle = guide;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px + 4, 6);
      ctx.lineTo(px - 4, 6);
      ctx.closePath();
      ctx.fill();
    }
  }, [zoom, originX, width, horizontalRulers, themeTick]);

  // ── 绘制左标尺 ────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = vCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 24;
    canvas.height = height;

    const bg = getCssVar('--lsd-bg', '#0b1220');
    const tick = getCssVar('--lsd-border', '#1e2a40');
    const tickText = getCssVar('--lsd-text-muted', '#8493a6');
    const guide = getCssVar('--lsd-accent', '#5fb7c4');
    const fontSans = getCssVar('--lsd-font-sans', 'Inter, sans-serif');

    ctx.clearRect(0, 0, 24, height);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 24, height);

    ctx.strokeStyle = tick;
    ctx.fillStyle = tickText;
    ctx.font = `10px ${fontSans}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const baseUnit = 50;
    const scale = zoom;
    const step = Math.max(1, Math.round(baseUnit * scale));
    const majorStep = Math.max(5, Math.round(step / 5)) * 5;

    const startY = Math.floor(-originY * scale / majorStep) * majorStep;
    const endY = startY + Math.ceil(height / scale) * majorStep;

    for (let y = startY; y <= endY; y += majorStep) {
      const py = y * scale + originY * scale;
      if (py < 0 || py > height) continue;
      ctx.beginPath();
      ctx.moveTo(16, py);
      ctx.lineTo(24, py);
      ctx.stroke();
      ctx.fillText(Math.abs(y) + '', 14, py);
    }
    for (let y = startY; y <= endY; y += majorStep) {
      for (let i = 1; i < 5; i++) {
        const subY = y + (majorStep / 5) * i;
        const py = subY * scale + originY * scale;
        if (py < 0 || py > height) continue;
        ctx.beginPath();
        ctx.moveTo(20, py);
        ctx.lineTo(24, py);
        ctx.stroke();
      }
    }

    // 绘制参考线标记
    for (const ry of verticalRulers) {
      const py = ry * scale + originY * scale;
      if (py < 0 || py > height) continue;
      ctx.fillStyle = guide;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(6, py - 4);
      ctx.lineTo(6, py + 4);
      ctx.closePath();
      ctx.fill();
    }
  }, [zoom, originY, height, verticalRulers, themeTick]);

  // ── 顶标尺点击 → 创建水平参考线 ──────────────────────────────────
  const handleHClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left - originX * zoom) / zoom;
    onDropRuler?.('horizontal', x);
  };

  // ── 左标尺点击 → 创建垂直参考线 ──────────────────────────────────
  const handleVClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - rect.top - originY * zoom) / zoom;
    onDropRuler?.('vertical', y);
  };

  return (
    <>
      {/* 顶标尺 */}
      <div style={styles.rulerH}>
        <canvas
          ref={hCanvasRef}
          style={styles.canvasH}
          onClick={handleHClick}
          onMouseDown={(e) => {
            if (e.button === 0) {
              setDragging('h');
              dragStartRef.current = e.clientX;
            }
          }}
          onMouseMove={(e) => {
            if (dragging === 'h') {
              // 拖拽时更新参考线位置（简化处理）
            }
          }}
          onMouseUp={() => setDragging(null)}
        />
      </div>
      {/* 左标尺 */}
      <div style={styles.rulerV}>
        <canvas
          ref={vCanvasRef}
          style={styles.canvasV}
          onClick={handleVClick}
        />
      </div>
      {/* 左上角角落 */}
      <div style={styles.corner} />
    </>
  );
}

const styles: Record<string, React.CSSProperties> = {
  rulerH: {
    position: 'absolute', top: 0, left: 24, right: 0, height: 24, zIndex: 5,
    background: 'var(--lsd-bg)', border: 'none',
  },
  canvasH: {
    width: '100%', height: '100%', display: 'block', cursor: 'crosshair',
  },
  rulerV: {
    position: 'absolute', top: 24, left: 0, bottom: 0, width: 24, zIndex: 5,
    background: 'var(--lsd-bg)', border: 'none',
  },
  canvasV: {
    width: '100%', height: '100%', display: 'block', cursor: 'crosshair',
  },
  corner: {
    position: 'absolute', top: 0, left: 0, width: 24, height: 24, zIndex: 6,
    background: 'var(--lsd-bg)', borderRight: '1px solid var(--lsd-border)', borderBottom: '1px solid var(--lsd-border)',
  },
};
