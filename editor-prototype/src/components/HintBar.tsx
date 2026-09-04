/**
 * HintBar — 底部常驻快捷键提示条
 * 参考 NetDraw 的底部提示条设计
 */
import React from 'react';

interface HintBarProps {
  tool?: 'select' | 'connect' | 'zone' | 'pan' | 'lane';
  /** 是否为查看器模式（少一些编辑快捷键） */
  viewerMode?: boolean;
}

const EDITOR_HINTS = [
  { key: 'V', desc: '选择' },
  { key: 'C', desc: '连线' },
  { key: 'Z', desc: '区域' },
  { key: 'L', desc: '泳道' },
  { key: 'Space+拖拽', desc: '平移' },
  { key: '滚轮', desc: '缩放' },
  { key: '双击', desc: '重命名' },
  { key: 'Del', desc: '删除' },
  { key: 'Ctrl+Z', desc: '撤销' },
];

const VIEWER_HINTS = [
  { key: '滚轮', desc: '缩放' },
  { key: 'Space+拖拽', desc: '平移' },
  { key: '双击', desc: '聚焦节点' },
  { key: 'Ctrl+K', desc: '搜索' },
  { key: '4', desc: '演示模式' },
  { key: 'Esc', desc: '取消选择' },
];

export function HintBar({ tool, viewerMode = false }: HintBarProps) {
  const hints = viewerMode ? VIEWER_HINTS : EDITOR_HINTS;
  const toolHint = tool && !viewerMode
    ? { key: '当前工具', desc: TOOL_NAMES[tool] || '选择' }
    : null;

  return (
    <div style={styles.bar}>
      {toolHint && (
        <span style={styles.toolBadge}>
          {toolHint.desc}
        </span>
      )}
      {hints.map((h, i) => (
        <span key={i} style={styles.item}>
          {i > 0 && <span style={styles.sep} />}
          <kbd style={styles.kbd}>{h.key}</kbd>
          <span style={styles.desc}>{h.desc}</span>
        </span>
      ))}
    </div>
  );
}

const TOOL_NAMES: Record<string, string> = {
  select: '选择',
  connect: '连线',
  zone: '区域',
  pan: '平移',
  lane: '泳道',
};

const styles: Record<string, React.CSSProperties> = {
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    padding: '0 14px',
    height: 30,
    background: 'var(--lsd-panel, #f0f2f5)',
    borderTop: '1px solid var(--lsd-border, #ddd)',
    fontFamily: 'var(--lsd-font-sans, sans-serif)',
    fontSize: 11.5,
    color: 'var(--lsd-text-muted, #888)',
    userSelect: 'none',
    overflow: 'hidden',
    flexShrink: 0,
  },
  item: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 3,
    whiteSpace: 'nowrap',
  },
  sep: {
    display: 'inline-block',
    width: 1,
    height: 12,
    background: 'var(--lsd-border, #ddd)',
    margin: '0 6px',
  },
  kbd: {
    padding: '1px 4px',
    borderRadius: 3,
    border: '1px solid var(--lsd-border, #ccc)',
    background: 'var(--lsd-panel-solid, #fff)',
    fontFamily: 'monospace',
    fontSize: 10.5,
    lineHeight: '1.3',
    color: 'var(--lsd-text, #555)',
  },
  desc: {
    fontSize: 11,
    color: 'var(--lsd-text-muted, #888)',
  },
  toolBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '1px 8px',
    borderRadius: 4,
    background: 'var(--lsd-accent, #5fb7c4)',
    color: '#fff',
    fontSize: 11,
    fontWeight: 600,
    marginRight: 6,
  },
};