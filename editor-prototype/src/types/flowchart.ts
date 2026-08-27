/**
 * Flowchart 类型定义 — 与 schema/lsd-schema-v1.0.ts 保持同步
 * 编辑器原型仅使用核心子集，完整类型见 schema/ 目录
 */

// ── 节点类型 ───────────────────────────────────────────────────────────────
export type NodeType =
  | 'rect' | 'roundRect' | 'diamond' | 'hexagon' | 'circle'
  | 'cylinder' | 'page' | 'cloud' | 'database' | 'image'
  | 'process' | 'decision' | 'terminator' | 'data'
  | 'actor' | 'entity' | 'useCase';

export interface NodeStyle {
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: string;
  textAlign?: 'left' | 'center' | 'right';
  borderRadius?: number;
  shadow?: { blur?: number; offsetX?: number; offsetY?: number; color?: string };
}

export interface EditorNode {
  id: string;
  type: NodeType;
  position: { x: number; y: number };
  data: {
    label: string;
    style: NodeStyle;
    [key: string]: unknown;
  };
  width?: number;
  height?: number;
}

export interface EditorEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  style?: { strokeColor?: string; strokeWidth?: number; arrowhead?: string };
}

// ── 形状库条目 ─────────────────────────────────────────────────────────────
export interface ShapeItem {
  type: NodeType;
  label: string;
  preview: string; // emoji 或简短描述
}

export const SHAPE_LIBRARY: ShapeItem[] = [
  { type: 'rect',       label: '矩形',      preview: '▭' },
  { type: 'roundRect',  label: '圆角矩形',  preview: '▭' },
  { type: 'diamond',    label: '判断框',    preview: '◇' },
  { type: 'hexagon',    label: '六边形',    preview: '⬡' },
  { type: 'circle',     label: '圆形',      preview: '○' },
  { type: 'process',    label: '处理',      preview: '⚙' },
  { type: 'decision',   label: '决策',      preview: '?️' },
  { type: 'terminator', label: '开始/结束', preview: '⏻' },
  { type: 'data',       label: '数据',      preview: '📊' },
  { type: 'cloud',      label: '云/外部',   preview: '☁' },
  { type: 'database',   label: '数据库',    preview: '🗄' },
  { type: 'actor',      label: '参与者',    preview: '👤' },
];

// ── 颜色预设 ──────────────────────────────────────────────────────────────
export const COLOR_PRESETS = [
  '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
  '#EC4899', '#06B6D4', '#6366F1', '#84CC16', '#F97316',
  '#FFFFFF', '#F1F5F9', '#E2E8F0', '#CBD5E1', '#94A3B8',
];

// ── 命令类型（用于撤销/重做）──────────────────────────────────────────────
export type CommandKind =
  | 'add_node'
  | 'remove_node'
  | 'update_node'
  | 'add_edge'
  | 'remove_edge'
  | 'update_edge'
  | 'move_node';

export interface Command {
  kind: CommandKind;
  undo: () => void;
  redo: () => void;
}
