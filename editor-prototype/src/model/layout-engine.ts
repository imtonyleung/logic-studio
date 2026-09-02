/**
 * Layout Engine · 自动布局引擎
 *
 * 集成 elkjs（层次布局，适合流程图/序列图）和 dagre（DAG 布局，适合中小型图），
 * 支持一键重排、智能间距、跨节点避让。
 */
import ELK from 'elkjs/lib/elk.bundled.js';
import * as dagre from '@dagrejs/dagre';
import type { Page, Node, Edge } from '../model';
import { detectCollisions as detectBoxCollisions } from '../render/geometry';

export type LayoutAlgorithm = 'elk-hierarchical' | 'elk-layered' | 'dagre' | 'manual';

export interface LayoutOptions {
  /** 布局算法 */
  algorithm: LayoutAlgorithm;
  /** 节点最小间距（像素） */
  nodeSpacing?: number;
  /** 层级间距（像素） */
  layerSpacing?: number;
  /** 边路由模式 */
  edgeRouting?: 'orthogonal' | 'polyline' | 'straight';
  /** 是否对齐到网格 */
  snapToGrid?: boolean;
  /** 网格大小 */
  gridSize?: number;
  /** 居中画布 */
  center?: boolean;
  /**
   * 节点层优先级（nodeId → 数值，越大越靠上层）。
   * 用于结构图按架构层次排列（arch-004：用户→网关→服务→存储），
   * 映射为 ELK 的 org.eclipse.elk.layered.priority 属性。
   */
  layerPriority?: Map<string, number>;
}

export interface LayoutResult {
  /** 布局是否成功 */
  success: boolean;
  /** 布局算法 */
  algorithm: LayoutAlgorithm;
  /** 布局后的节点位置映射 */
  nodePositions: Map<string, { x: number; y: number; width: number; height: number }>;
  /** 布局执行时间（毫秒） */
  durationMs: number;
  /** 布局警告信息 */
  warnings: string[];
}

const DEFAULT_OPTIONS: Required<LayoutOptions> = {
  algorithm: 'elk-hierarchical',
  nodeSpacing: 60,
  layerSpacing: 120,
  edgeRouting: 'orthogonal',
  snapToGrid: false,
  gridSize: 20,
  center: true,
  layerPriority: new Map(),
};

/* ── 公共接口 ─────────────────────────────────────────── */

/**
 * 对页面执行自动布局，返回新的节点位置映射
 */
export async function layoutPage(
  page: Page,
  options: Partial<LayoutOptions> = {}
): Promise<LayoutResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const start = performance.now();
  const warnings: string[] = [];

  let result: LayoutResult;

  switch (opts.algorithm) {
    case 'elk-hierarchical':
    case 'elk-layered':
      result = await runElkLayout(page, opts, warnings);
      break;
    case 'dagre':
      result = runDagreLayout(page, opts, warnings);
      break;
    default:
      result = {
        success: false,
        algorithm: opts.algorithm,
        nodePositions: new Map(),
        durationMs: 0,
        warnings: ['不支持的布局算法'],
      };
  }

  result.durationMs = Math.round(performance.now() - start);
  result.warnings = warnings;
  return result;
}

/**
 * 获取默认布局选项（用于 UI 配置面板）
 */
export function getDefaultLayoutOptions(): LayoutOptions {
  return { ...DEFAULT_OPTIONS };
}

/* ── ELK 布局实现 ─────────────────────────────────────── */

async function runElkLayout(
  page: Page,
  opts: Required<LayoutOptions>,
  warnings: string[]
): Promise<LayoutResult> {
  const { nodes, edges } = page;
  if (nodes.length === 0) {
    return {
      success: true,
      algorithm: opts.algorithm,
      nodePositions: new Map(),
      durationMs: 0,
      warnings: [],
    };
  }

  try {
    const elk = new ELK();

    // 构建 ELK 图结构
    const elkGraph = buildElkGraph(nodes, edges, opts);

    // 执行布局
    const layout = await elk.layout(elkGraph);

    // 提取节点位置
    const nodePositions = extractElkPositions(layout, nodes);

    // 居中处理
    if (opts.center) {
      centerLayout(nodePositions, opts);
    }

    // 网格对齐
    if (opts.snapToGrid) {
      snapToGrid(nodePositions, opts.gridSize!);
    }

    return {
      success: true,
      algorithm: opts.algorithm,
      nodePositions,
      durationMs: 0,
      warnings,
    };
  } catch (err) {
    warnings.push(`ELK 布局失败: ${err instanceof Error ? err.message : String(err)}`);
    return {
      success: false,
      algorithm: opts.algorithm,
      nodePositions: new Map(),
      durationMs: 0,
      warnings,
    };
  }
}

function buildElkGraph(nodes: Node[], edges: Edge[], opts: Required<LayoutOptions>): any {
  const elkNodeMap = new Map<string, any>();

  // 构建节点
  const elkNodes = nodes.map((node) => {
    const elkNode: any = {
      id: node.id,
      width: node.width || 120,
      height: node.height || 60,
      properties: {
        'org.eclipse.elk.layered.sideLabels': 'true',
        'org.eclipse.elk.edgeSpacingFactor': '0.5',
      },
    };
    // 结构图按架构层次排列（arch-004）：优先级越高越靠上层
    const priority = opts.layerPriority?.get(node.id);
    if (priority !== undefined) {
      elkNode.properties['org.eclipse.elk.layered.priority'] = String(priority);
    }
    elkNodeMap.set(node.id, elkNode);
    return elkNode;
  });

  // 构建边
  const elkEdges = edges.map((edge) => ({
    id: edge.id,
    sources: [edge.from],
    targets: [edge.to],
    properties: {
      'org.eclipse.elk.edgeRouting': opts.edgeRouting === 'orthogonal' ? 'ORTHOGONAL' : 'SPLINES',
    },
  }));

  return {
    id: 'root',
    children: elkNodes,
    edges: elkEdges,
    properties: {
      'elk.direction': 'DOWN',
      'elk.layered.spacing.edgeEdgeBetweenLayers': String(opts.layerSpacing),
      'elk.layered.nodeNodeBetweenLayers': String(opts.nodeSpacing),
      'elk.algorithm': opts.algorithm === 'elk-hierarchical' ? 'layered' : 'layered',
    },
  };
}

function extractElkPositions(layout: any, nodes: Node[]): Map<string, { x: number; y: number; width: number; height: number }> {
  const positions = new Map<string, { x: number; y: number; width: number; height: number }>();

  function processNode(elkNode: any): void {
    if (elkNode.children) {
      for (const child of elkNode.children) {
        processNode(child);
      }
    }
    if (elkNode.x !== undefined && elkNode.y !== undefined) {
      const nodeId = elkNode.id.replace(/^root_/, '');
      positions.set(nodeId, {
        x: Math.round(elkNode.x),
        y: Math.round(elkNode.y),
        width: Math.round(elkNode.width || 120),
        height: Math.round(elkNode.height || 60),
      });
    }
  }

  processNode(layout);
  return positions;
}

/* ── Dagre 布局实现 ───────────────────────────────────── */

function runDagreLayout(
  page: Page,
  opts: Required<LayoutOptions>,
  warnings: string[]
): LayoutResult {
  const { nodes, edges } = page;
  if (nodes.length === 0) {
    return {
      success: true,
      algorithm: 'dagre',
      nodePositions: new Map(),
      durationMs: 0,
      warnings: [],
    };
  }

  try {
    const g = new dagre.graphlib.Graph({
      compound: true,
      rankdir: 'TB',
    });

    g.setGraph({
      ranksep: opts.layerSpacing,
      nodesep: opts.nodeSpacing,
      marginx: 20,
      marginy: 20,
    });

    g.setDefaultEdgeLabel(() => ({}));

    // 添加节点
    for (const node of nodes) {
      g.setNode(node.id, {
        width: node.width || 120,
        height: node.height || 60,
        label: node.label,
      });
    }

    // 添加边
    for (const edge of edges) {
      g.setEdge(edge.from, edge.to, {
        label: edge.label,
        weight: 1,
      });
    }

    // 执行布局
    dagre.layout(g);

    // 提取位置
    const nodePositions = new Map<string, { x: number; y: number; width: number; height: number }>();
    for (const nodeId of g.nodes().values()) {
      const nodeData = g.node(nodeId);
      nodePositions.set(nodeId, {
        x: Math.round(nodeData.x - (nodeData.width || 120) / 2),
        y: Math.round(nodeData.y - (nodeData.height || 60) / 2),
        width: Math.round(nodeData.width || 120),
        height: Math.round(nodeData.height || 60),
      });
    }

    // 居中
    if (opts.center) {
      centerLayout(nodePositions, opts);
    }

    // 网格对齐
    if (opts.snapToGrid) {
      snapToGrid(nodePositions, opts.gridSize!);
    }

    return {
      success: true,
      algorithm: 'dagre',
      nodePositions,
      durationMs: 0,
      warnings,
    };
  } catch (err) {
    warnings.push(`Dagre 布局失败: ${err instanceof Error ? err.message : String(err)}`);
    return {
      success: false,
      algorithm: 'dagre',
      nodePositions: new Map(),
      durationMs: 0,
      warnings,
    };
  }
}

/* ── 辅助函数 ─────────────────────────────────────────── */

function centerLayout(
  positions: Map<string, { x: number; y: number; width: number; height: number }>,
  opts: Required<LayoutOptions>
): void {
  if (positions.size === 0) return;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const pos of positions.values()) {
    minX = Math.min(minX, pos.x);
    minY = Math.min(minY, pos.y);
    maxX = Math.max(maxX, pos.x + pos.width);
    maxY = Math.max(maxY, pos.y + pos.height);
  }

  const graphWidth = maxX - minX;
  const graphHeight = maxY - minY;
  const centerX = 800 - graphWidth / 2;
  const centerY = 600 - graphHeight / 2;
  const offsetX = centerX - minX;
  const offsetY = centerY - minY;

  for (const [id, pos] of positions) {
    pos.x += offsetX;
    pos.y += offsetY;
  }
}

function snapToGrid(
  positions: Map<string, { x: number; y: number; width: number; height: number }>,
  gridSize: number
): void {
  for (const pos of positions.values()) {
    pos.x = Math.round(pos.x / gridSize) * gridSize;
    pos.y = Math.round(pos.y / gridSize) * gridSize;
  }
}

/* ── 批量布局优化 ─────────────────────────────────────── */

/**
 * 批量更新页面节点位置（用于 React Flow 的 nodes 更新）
 */
export function applyLayoutToPage(
  page: Page,
  result: LayoutResult
): Page {
  if (!result.success) return page;

  const updatedNodes = page.nodes.map((node) => {
    const pos = result.nodePositions.get(node.id);
    if (!pos) return node;
    return {
      ...node,
      x: pos.x,
      y: pos.y,
      width: pos.width,
      height: pos.height,
    };
  });

  return { ...page, nodes: updatedNodes };
}

/**
 * 检测节点碰撞（用于布局后的自检）
 * 收编复用 render/geometry 的统一碰撞原语，消除重复实现。
 */
export function detectCollisions(
  nodes: Node[],
  tolerance: number = 5
): Array<{ nodeIds: [string, string]; overlap: { x: number; y: number } }> {
  const boxes = nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, width: n.width, height: n.height }));
  return detectBoxCollisions(boxes, { minSum: tolerance }).map((c) => ({
    nodeIds: c.ids,
    overlap: c.overlap,
  }));
}
