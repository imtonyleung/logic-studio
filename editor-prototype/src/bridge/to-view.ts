/**
 * lsd-bridge · 文档模型 → React Flow 视图模型
 *
 * 将正式 .lsd 页面（Page）单向映射为 React Flow 的 nodes/edges 视图数据。
 * 反向变更（命令）走 from-view.ts。
 */
import {
  MarkerType,
  type Node as FlowNode,
  type Edge as FlowEdge,
  type EdgeMarker,
} from '@xyflow/react';
import type { Page, Edge, NodeStyle, EdgeStyle } from '../model/types';

export type ViewNode = FlowNode<{ label: string; style?: NodeStyle; sourceData?: unknown; collapsed?: boolean; children?: string[] }, string>;
export type ViewEdge = FlowEdge;

export interface ViewModel {
  nodes: ViewNode[];
  edges: ViewEdge[];
}

/** 箭头样式映射：.lsd 箭头枚举 → React Flow marker */
function toMarker(arrowhead: EdgeStyle['arrowhead'], color: string): EdgeMarker | undefined {
  switch (arrowhead) {
    case 'none':
      return undefined;
    case 'block':
    case 'triangle':
      return { type: MarkerType.Arrow, width: 18, height: 18, color };
    case 'circle':
      return { type: MarkerType.ArrowClosed, width: 16, height: 16, color };
    case 'diamond':
      return { type: MarkerType.ArrowClosed, width: 18, height: 18, color };
    case 'classic':
    default:
      return { type: MarkerType.ArrowClosed, width: 16, height: 16, color };
  }
}

function edgeFlowStyle(style: EdgeStyle): Record<string, unknown> {
  const color = style.strokeColor ?? '#64748b';
  return {
    stroke: color,
    strokeWidth: style.strokeWidth ?? 2,
    ...(style.dashArray ? { strokeDasharray: style.dashArray } : {}),
  };
}

/** 页面 → 视图模型 */
export function pageToView(page: Page): ViewModel {
  const nodes: ViewNode[] = page.nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: { x: n.x, y: n.y },
    width: n.width,
    height: n.height,
    zIndex: n.zIndex ?? 0,
    data: {
      label: n.label,
      style: n.style,
      sourceData: n.data,
      collapsed: n.collapsed,
      children: n.children ?? [],
    },
  }));

  const edges: ViewEdge[] = page.edges.map((e: Edge) => {
    const color = e.style.strokeColor ?? '#64748b';
    const marker = toMarker(e.style.arrowhead ?? 'classic', color);
    return {
      id: e.id,
      source: e.from,
      target: e.to,
      ...(e.sourceHandle ? { sourceHandle: e.sourceHandle } : {}),
      ...(e.targetHandle ? { targetHandle: e.targetHandle } : {}),
      ...(e.label !== undefined ? { label: e.label } : {}),
      ...(marker ? { markerEnd: marker } : {}),
      style: edgeFlowStyle(e.style),
      zIndex: e.order ?? 0,
      ...(e.animated ? { animated: true } : {}),
      ...(e.type ? { data: { lsdEdgeType: e.type } } : {}),
      ...(e.targetPageId ? { data: { targetPageId: e.targetPageId, crossPage: true } } : {}),
    };
  });

  return { nodes, edges };
}
