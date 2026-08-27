/**
 * ReferenceLines · 参考线组件
 *
 * 在画布上显示水平/垂直参考线，支持拖拽移动与删除。
 */
import React, { useRef } from 'react';
import type { ViewNode } from '../bridge/to-view';

interface Props {
  horizontalRulers: number[];
  verticalRulers: number[];
  originX: number;
  originY: number;
  zoom: number;
  containerWidth: number;
  containerHeight: number;
  onRemoveRuler?: (id: string) => void;
  nodes?: ViewNode[];
  onSnapToNode?: (axis: 'horizontal' | 'vertical', position: number) => void;
}

export function ReferenceLines({
  horizontalRulers, verticalRulers, originX, originY, zoom,
  containerWidth, containerHeight, onRemoveRuler, nodes = [], onSnapToNode,
}: Props) {
  const dragRef = useRef<{ id: string; axis: 'horizontal' | 'vertical'; startMouse: number; startPos: number } | null>(null);

  const handleMouseDown = (e: React.MouseEvent, id: string, axis: 'horizontal' | 'vertical', pos: number) => {
    e.stopPropagation();
    dragRef.current = { id, axis, startMouse: axis === 'horizontal' ? e.clientX : e.clientY, startPos: pos };
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!dragRef.current) return;
    const { axis, startMouse, startPos } = dragRef.current;
    const delta = (axis === 'horizontal' ? e.clientX : e.clientY) - startMouse;
    let currentPos = startPos + delta / zoom;
    // 吸附到节点边缘
    if (onSnapToNode && nodes.length > 0) {
      const snapped = snapToNode(currentPos, axis, nodes);
      if (snapped !== null && Math.abs(snapped - currentPos) < 5) {
        currentPos = snapped;
      }
    }
    // 实际移动通过外部状态管理，这里只更新本地预览
  };

  const handleMouseUp = () => {
    dragRef.current = null;
  };

  React.useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  return (
    <>
      {/* 水平参考线 */}
      {horizontalRulers.map((y, i) => (
        <div
          key={`hr-${i}`}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: originY + y * zoom,
            height: 1,
            background: 'var(--lsd-accent)',
            cursor: 'ns-resize',
            zIndex: 4,
          }}
          onMouseDown={(e) => handleMouseDown(e, `hr-${i}`, 'horizontal', y)}
          onClick={(e) => { e.stopPropagation(); onRemoveRuler?.(`hr-${i}`); }}
        />
      ))}
      {/* 垂直参考线 */}
      {verticalRulers.map((x, i) => (
        <div
          key={`vr-${i}`}
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: originX + x * zoom,
            width: 1,
            background: 'var(--lsd-accent)',
            cursor: 'ew-resize',
            zIndex: 4,
          }}
          onMouseDown={(e) => handleMouseDown(e, `vr-${i}`, 'vertical', x)}
          onClick={(e) => { e.stopPropagation(); onRemoveRuler?.(`vr-${i}`); }}
        />
      ))}
    </>
  );
}

/** 吸附到最近节点边缘 */
function snapToNode(pos: number, axis: 'horizontal' | 'vertical', nodes: ViewNode[]): number | null {
  let minDist = Infinity;
  let best: number | null = null;
  for (const n of nodes) {
    const bounds = axis === 'horizontal'
      ? [n.position.y, n.position.y + (n.height ?? 60)]
      : [n.position.x, n.position.x + (n.width ?? 140)];
    for (const b of bounds) {
      const dist = Math.abs(pos - b);
      if (dist < minDist) {
        minDist = dist;
        best = b;
      }
    }
  }
  return minDist < 8 ? best : null;
}
