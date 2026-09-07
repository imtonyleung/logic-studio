/**
 * CropOverlay — 导出裁剪覆盖层（修图软件式）
 *
 * 交互：
 *  · 拖框内部 → 平移；拖四角 → 等比缩放（宽高比 = 输出 W/H）
 *  · 框内双击 / 回车 / HUD「导出此区域」→ 确认
 *  · Esc / HUD「取消」→ 取消
 * 视觉：框外暗色遮罩、等比角柄、三分线、实时选区尺寸角标、HUD 操作条。
 *
 * 坐标约定：本组件只工作在“容器屏幕坐标”上（box 均 clamp 在容器内）。
 * 逻辑坐标换算由父级在确认时完成（见 FlowchartEditor.handleCropConfirm）。
 */
import React, { useEffect, useRef, useState } from 'react';
import type { SceneBounds } from '../render/canvas/scene-export';

export interface CropOverlayProps {
  /** 初始框（容器屏幕坐标，须已 clamp 进视口） */
  initial: SceneBounds;
  /** 输出目标分辨率（决定框宽高比 + 角标展示） */
  outW: number;
  outH: number;
  /** 容器尺寸（交互边界） */
  viewW: number;
  viewH: number;
  onConfirm: (region: SceneBounds) => void;
  onCancel: () => void;
}

const HANDLE_HIT = 12; // 角柄命中半径
const MIN_BOX = 32; // 最小框边
const ACCENT = '#5fb7c4';

type Drag =
  | { mode: 'move'; startX: number; startY: number; orig: SceneBounds }
  | { mode: 'nw' | 'ne' | 'sw' | 'se'; startX: number; startY: number; orig: SceneBounds };

function hitCorner(px: number, py: number, b: SceneBounds): 'nw' | 'ne' | 'sw' | 'se' | null {
  const corners: { k: 'nw' | 'ne' | 'sw' | 'se'; x: number; y: number }[] = [
    { k: 'nw', x: b.x, y: b.y },
    { k: 'ne', x: b.x + b.w, y: b.y },
    { k: 'sw', x: b.x, y: b.y + b.h },
    { k: 'se', x: b.x + b.w, y: b.y + b.h },
  ];
  for (const c of corners) {
    if (Math.abs(px - c.x) <= HANDLE_HIT && Math.abs(py - c.y) <= HANDLE_HIT) return c.k;
  }
  return null;
}

export function CropOverlay({ initial, outW, outH, viewW, viewH, onConfirm, onCancel }: CropOverlayProps) {
  const [box, setBox] = useState<SceneBounds>(() => ({
    x: initial.x,
    y: initial.y,
    w: initial.w,
    h: initial.h,
  }));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<string>('default');
  const rootRef = useRef<HTMLDivElement>(null);
  const aspect = outW > 0 && outH > 0 ? outW / outH : 1;

  // ── 键盘：Esc 取消 / Enter 确认 ──────────────────────────────────────
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
      if (e.key === 'Enter') onConfirm(box);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box, onCancel, onConfirm]);

  // ── 指针 ─────────────────────────────────────────────────────────────
  const localPos = (e: React.PointerEvent): { px: number; py: number } => {
    const rect = rootRef.current!.getBoundingClientRect();
    return { px: e.clientX - rect.left, py: e.clientY - rect.top };
  };

  const clampBox = (next: SceneBounds): SceneBounds => {
    let { x, y, w, h } = next;
    if (viewW > 0 && w > viewW) {
      const s = viewW / w;
      w *= s;
      h *= s;
    }
    if (viewH > 0 && h > viewH) {
      const s = viewH / h;
      w *= s;
      h *= s;
    }
    w = Math.max(MIN_BOX, w);
    h = Math.max(MIN_BOX, h);
    x = Math.min(Math.max(x, 0), Math.max(0, viewW - w));
    y = Math.min(Math.max(y, 0), Math.max(0, viewH - h));
    return { x, y, w, h };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const { px, py } = localPos(e);
    const corner = hitCorner(px, py, box);
    if (corner) {
      setDrag({ mode: corner, startX: px, startY: py, orig: box });
    } else if (px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h) {
      setDrag({ mode: 'move', startX: px, startY: py, orig: box });
    } else {
      return; // 遮罩区点击不做任何事
    }
    e.preventDefault();
    e.stopPropagation();
    rootRef.current?.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const { px, py } = localPos(e);
    if (!drag) {
      const c = hitCorner(px, py, box);
      setHover(c ? (c === 'nw' || c === 'se' ? 'nwse-resize' : 'nesw-resize') : px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h ? 'move' : 'default');
      return;
    }
    e.preventDefault();
    const dx = px - drag.startX;
    const dy = py - drag.startY;
    const o = drag.orig;

    if (drag.mode === 'move') {
      setBox(clampBox({ x: o.x + dx, y: o.y + dy, w: o.w, h: o.h }));
      return;
    }

    // 等比缩放：角 → 对角为锚点。scale 取两方向中较大者，随后按比例回推。
    const dirX = drag.mode.includes('e') ? 1 : -1;
    const dirY = drag.mode.includes('s') ? 1 : -1;
    const scale = Math.max((o.w + dirX * dx) / o.w, (o.h + dirY * dy) / o.h);
    let w = o.w * scale;
    let h = w / aspect;
    // 对角锚点固定
    const anchorX = drag.mode.includes('w') ? o.x + o.w : o.x;
    const anchorY = drag.mode.includes('n') ? o.y + o.h : o.y;
    let x = drag.mode.includes('e') ? o.x : anchorX - w;
    let y = drag.mode.includes('s') ? o.y : anchorY - h;
    setBox(clampBox({ x, y, w, h }));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag) return;
    setDrag(null);
    try {
      rootRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const { px, py } = localPos(e as unknown as React.PointerEvent);
    if (px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h) {
      e.preventDefault();
      e.stopPropagation();
      onConfirm(box);
    }
  };

  const badgeTop = box.y - 30 >= 6 ? box.y - 30 : box.y + 8;
  const cornerPos = (k: 'nw' | 'ne' | 'sw' | 'se') => {
    const cx = k.includes('e') ? box.x + box.w : box.x;
    const cy = k.includes('s') ? box.y + box.h : box.y;
    return { left: cx - 5, top: cy - 5 };
  };
  const cursors: Record<string, string> = {
    nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize',
  };

  return (
    <div
      ref={rootRef}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 10,
        cursor: drag ? (drag.mode === 'move' ? 'move' : cursors[drag.mode]) : hover,
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
    >
      {/* 四边暗色遮罩 */}
      <div style={{ ...maskStyle, left: 0, top: 0, width: '100%', height: box.y }} />
      <div style={{ ...maskStyle, left: 0, top: box.y + box.h, width: '100%', height: viewH - box.y - box.h }} />
      <div style={{ ...maskStyle, left: 0, top: box.y, width: box.x, height: box.h }} />
      <div style={{ ...maskStyle, left: box.x + box.w, top: box.y, width: viewW - box.x - box.w, height: box.h }} />

      {/* 选中框：边框 + 白描边提高对比 */}
      <div
        style={{
          position: 'absolute',
          left: box.x,
          top: box.y,
          width: box.w,
          height: box.h,
          border: `1.5px solid ${ACCENT}`,
          boxShadow: '0 0 0 1px rgba(255,255,255,0.9), 0 0 0 2px rgba(15,23,42,0.25)',
          pointerEvents: 'none',
        }}
      >
        {/* 三分线 */}
        <div style={{ position: 'absolute', left: 0, top: box.h / 3, width: '100%', height: 1, background: 'rgba(255,255,255,0.55)' }} />
        <div style={{ position: 'absolute', left: 0, top: (box.h * 2) / 3, width: '100%', height: 1, background: 'rgba(255,255,255,0.55)' }} />
        <div style={{ position: 'absolute', top: 0, left: box.w / 3, height: '100%', width: 1, background: 'rgba(255,255,255,0.55)' }} />
        <div style={{ position: 'absolute', top: 0, left: (box.w * 2) / 3, height: '100%', width: 1, background: 'rgba(255,255,255,0.55)' }} />
      </div>

      {/* 角柄 */}
      {(['nw', 'ne', 'sw', 'se'] as const).map((k) => (
        <div
          key={k}
          style={{
            position: 'absolute',
            ...cornerPos(k),
            width: 10,
            height: 10,
            background: '#fff',
            border: `2px solid ${ACCENT}`,
            borderRadius: 2,
            boxShadow: '0 0 0 1px rgba(15,23,42,0.3)',
            pointerEvents: 'none',
          }}
        />
      ))}

      {/* 实时尺寸角标（选区逻辑尺寸） */}
      <div
        style={{
          position: 'absolute',
          left: box.x + box.w / 2,
          top: badgeTop,
          transform: 'translateX(-50%)',
          background: 'rgba(15,23,42,0.75)',
          color: '#fff',
          fontSize: 11,
          fontFamily: 'var(--lsd-font-sans, sans-serif)',
          padding: '2px 8px',
          borderRadius: 10,
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          zIndex: 2,
        }}
      >
        {Math.round(box.w)} × {Math.round(box.h)} px
      </div>

      {/* HUD 操作条 */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: 18,
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: 'rgba(15,23,42,0.85)',
          borderRadius: 12,
          padding: '8px 12px',
          boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
          color: '#fff',
          fontSize: 12.5,
          fontFamily: 'var(--lsd-font-sans, sans-serif)',
          pointerEvents: 'auto',
          zIndex: 3,
          whiteSpace: 'nowrap',
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <span style={{ opacity: 0.9 }}>
          输出 <b style={{ color: '#7dd3fc' }}>{outW}×{outH}</b>
        </span>
        <span style={{ opacity: 0.5 }}>|</span>
        <span style={{ opacity: 0.85 }}>拖动框/角柄调整 · 双击或回车确认</span>
        <button
          style={{ ...hudBtn, background: ACCENT, color: '#fff', border: 'none' }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onConfirm(box)}
        >
          导出此区域
        </button>
        <button style={hudBtn} onClick={onCancel}>
          取消
        </button>
      </div>
    </div>
  );
}

const maskStyle: React.CSSProperties = {
  position: 'absolute',
  background: 'rgba(15,23,42,0.45)',
  pointerEvents: 'none',
};

const hudBtn: React.CSSProperties = {
  padding: '5px 14px',
  borderRadius: 8,
  border: '1px solid rgba(255,255,255,0.35)',
  background: 'transparent',
  color: '#fff',
  fontSize: 12.5,
  cursor: 'pointer',
  fontFamily: 'var(--lsd-font-sans, sans-serif)',
};

export default CropOverlay;
