import React, { useEffect, useLayoutEffect, useRef } from 'react';

interface ContextMenuProps {
  /** 屏幕坐标（fixed 定位） */
  x: number;
  y: number;
  /** 右键命中的节点 ID（空白处为空数组） */
  nodeIds: string[];
  /** 选中节点数量（框选场景：菜单基于选中集操作） */
  selectedCount: number;
  onCreateSubflow: (name?: string) => void;
  onClose: () => void;
}

/**
 * 画布右键菜单（2.4.1）
 * - 命中节点（或已有选中集）→ 「创建子流程」入口
 * - 点击外部 / Esc / 执行操作 → 关闭
 * - 视口边界钳制：菜单贴近右/下边缘时自动翻转
 */
export function ContextMenu({ x, y, nodeIds, selectedCount, onCreateSubflow, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState({ x, y });

  // 视口边界钳制
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { innerWidth, innerHeight } = window;
    const rect = el.getBoundingClientRect();
    let px = x;
    let py = y;
    if (px + rect.width > innerWidth - 8) px = Math.max(8, innerWidth - rect.width - 8);
    if (py + rect.height > innerHeight - 8) py = Math.max(8, innerHeight - rect.height - 8);
    setPos({ x: px, y: py });
  }, [x, y]);

  // 点击外部 / Esc 关闭
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const canSubflow = nodeIds.length > 0 || selectedCount > 0;

  const handleCreateSubflow = () => {
    const name = window.prompt('子流程名称', '子流程');
    onCreateSubflow(name ?? undefined);
    onClose();
  };

  return (
    <div
      ref={ref}
      style={{
        position: 'fixed',
        left: pos.x,
        top: pos.y,
        minWidth: 180,
        background: 'var(--lsd-panel-solid)',
        border: '1px solid var(--lsd-border)',
        borderRadius: 8,
        boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
        padding: '4px 0',
        zIndex: 2000,
        fontFamily: 'var(--lsd-font-sans)',
        userSelect: 'none',
      }}
    >
      <button
        style={{
          display: 'block',
          width: '100%',
          boxSizing: 'border-box',
          padding: '8px 14px',
          background: 'transparent',
          border: 'none',
          color: canSubflow ? 'var(--lsd-text)' : 'var(--lsd-text-muted)',
          fontSize: 13,
          textAlign: 'left',
          cursor: canSubflow ? 'pointer' : 'not-allowed',
        }}
        disabled={!canSubflow}
        onClick={handleCreateSubflow}
        title="框选/选中多个节点后，将其提炼为子流程（自动生成子页面并原位留下子流程节点）"
      >
        ⇩ 创建子流程
        {canSubflow && <span style={{ color: 'var(--lsd-text-muted)', fontSize: 11, marginLeft: 6 }}>
          ({Math.max(nodeIds.length, selectedCount)} 节点)
        </span>}
      </button>
      <div style={{ height: 1, background: 'var(--lsd-border)', margin: '4px 0' }} />
      <div style={{ padding: '4px 14px', color: 'var(--lsd-text-muted)', fontSize: 11, lineHeight: 1.5 }}>
        双击子流程节点可进入子页面
      </div>
    </div>
  );
}

export default ContextMenu;
