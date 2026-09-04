/**
 * Logic Studio - Viewer 查看器工具函数
 * 
 * 整合 viewer PoC 的已有能力：
 * - 语义角色判定
 * - 可达集分析
 * - 最短路径计算
 * - 所有简单路径
 * - 拓扑排序
 */

import type { ViewNode, ViewEdge } from '../bridge/to-view';
import type { StoryChapter } from '../model/types';

/** StoryChapter 类型统一来自 schema（lsd-schema-v1.0.ts），此处 re-export 保持旧导入链 */
export type { StoryChapter } from '../model/types';

// ─────────────────────────────────────────────
// 图算法
// ─────────────────────────────────────────────

export interface AdjMap {
  [nodeId: string]: {
    out: ViewEdge[];
    in: ViewEdge[];
  };
}

/** 构建邻接表 */
export function buildAdjMap(nodes: ViewNode[], edges: ViewEdge[]): AdjMap {
  const adj: AdjMap = {};
  for (const node of nodes) {
    adj[node.id] = { out: [], in: [] };
  }
  for (const edge of edges) {
    if (adj[edge.source]) {
      adj[edge.source].out.push(edge);
    }
    if (adj[edge.target]) {
      adj[edge.target].in.push(edge);
    }
  }
  return adj;
}

/** 可达集（含自身） */
export function reachSet(
  startId: string,
  dir: 'up' | 'down',
  adj: AdjMap
): Set<string> {
  const seen = new Set<string>();
  if (!adj[startId]) return seen;
  
  const q: string[] = [startId];
  seen.add(startId);
  
  while (q.length > 0) {
    const cur = q.shift()!;
    const list = dir === 'up' ? adj[cur].in : adj[cur].out;
    
    for (const edge of list) {
      const nb = dir === 'up' ? edge.source : edge.target;
      if (!seen.has(nb)) {
        seen.add(nb);
        q.push(nb);
      }
    }
  }
  
  return seen;
}

/** 最短路径（BFS） */
export function shortestPath(
  fromId: string,
  toId: string,
  adj: AdjMap
): { nodes: string[]; edges: ViewEdge[] } | null {
  if (fromId === toId) return { nodes: [fromId], edges: [] };
  if (!adj[fromId]) return null;
  
  const prev: Record<string, { node: string; edge: ViewEdge }> = {};
  const seen = new Set<string>([fromId]);
  const q: string[] = [fromId];
  
  while (q.length > 0) {
    const cur = q.shift()!;
    
    for (const edge of adj[cur].out) {
      if (!seen.has(edge.target)) {
        seen.add(edge.target);
        prev[edge.target] = { node: cur, edge };
        if (edge.target === toId) {
          return buildPath(prev, fromId, toId);
        }
        q.push(edge.target);
      }
    }
  }
  
  return null;
}

function buildPath(
  prev: Record<string, { node: string; edge: ViewEdge }>,
  fromId: string,
  toId: string
): { nodes: string[]; edges: ViewEdge[] } | null {
  const nodes: string[] = [toId];
  const edges: ViewEdge[] = [];
  let cur = toId;
  
  while (cur !== fromId) {
    const p = prev[cur];
    if (!p) return null;
    nodes.unshift(p.node);
    edges.unshift(p.edge);
    cur = p.node;
  }
  
  return { nodes, edges };
}

/** 所有简单路径（限长） */
export function allSimplePaths(
  fromId: string,
  toId: string,
  maxLen: number,
  adj: AdjMap
): { nodes: string[]; edges: ViewEdge[] }[] {
  if (!adj[fromId]) return [];
  
  const results: { nodes: string[]; edges: ViewEdge[] }[] = [];
  
  const dfs = (
    cur: string,
    path: string[],
    pathEdges: ViewEdge[],
    visited: Set<string>
  ) => {
    if (path.length > maxLen) return;
    if (cur === toId) {
      results.push({ nodes: path.slice(), edges: pathEdges.slice() });
      return;
    }
    
    for (const edge of adj[cur].out) {
      if (!visited.has(edge.target)) {
        visited.add(edge.target);
        path.push(edge.target);
        pathEdges.push(edge);
        dfs(edge.target, path, pathEdges, visited);
        visited.delete(edge.target);
        path.pop();
        pathEdges.pop();
      }
    }
  };
  
  const visited = new Set<string>([fromId]);
  dfs(fromId, [fromId], [], visited);
  
  // 按长度排序
  results.sort((a, b) => a.nodes.length - b.nodes.length);
  return results;
}

/** 拓扑排序（跳过泳道） */
export function topoOrder(nodes: ViewNode[], edges: ViewEdge[]): string[] {
  const adj = buildAdjMap(nodes, edges);
  const inDeg: Record<string, number> = {};
  
  nodes.filter(n => n.type !== 'lane').forEach(n => {
    inDeg[n.id] = 0;
  });
  
  nodes.forEach(n => {
    if (n.type === 'lane') return;
    adj[n.id].out.forEach(e => {
      if (inDeg[e.target] != null) {
        inDeg[e.target] = (inDeg[e.target] || 0) + 1;
      }
    });
  });
  
  const q = Object.keys(inDeg).filter(id => inDeg[id] === 0);
  const order: string[] = [];
  
  while (q.length > 0) {
    const cur = q.shift()!;
    order.push(cur);
    for (const edge of adj[cur].out) {
      if (inDeg[edge.target] != null && --inDeg[edge.target] === 0) {
        q.push(edge.target);
      }
    }
  }
  
  // 处理环
  Object.keys(inDeg).forEach(id => {
    if (!order.includes(id)) order.push(id);
  });
  
  return order;
}

// ─────────────────────────────────────────────
// 语义角色
// ─────────────────────────────────────────────

/** 判定节点语义角色 */
export function semanticRole(node: ViewNode): string {
  const roles: string[] = [];
  
  if (node.type === 'decision') roles.push('判断');
  if (node.type === 'terminator') roles.push('起止');
  if (node.type === 'data') roles.push('数据');
  if (
    node.type === 'predefinedProcess' ||
    node.type === 'process' ||
    node.type === 'rect'
  ) {
    roles.push('处理');
  }
  if (node.type === 'note') roles.push('注释');
  
  return roles.join(' · ') || '未知';
}

/** 获取节点的"身份证"信息 */
export function getSemanticPassport(
  node: ViewNode,
  edges: ViewEdge[]
): {
  id: string;
  label: string;
  role: string;
  inboundCount: number;
  outboundCount: number;
  type: string;
  collapsed?: boolean;
} {
  return {
    id: node.id,
    label: node.data?.label || node.id,
    role: semanticRole(node),
    inboundCount: edges.filter(e => e.target === node.id).length,
    outboundCount: edges.filter(e => e.source === node.id).length,
    type: node.type,
    collapsed: node.data?.collapsed,
  };
}

// ─────────────────────────────────────────────
// 深链解析
// ─────────────────────────────────────────────

export interface DeepLinkParams {
  focus?: string;      // 聚焦节点
  route?: [string, string]; // 路由路径
  reach?: {            // 可达集
    nodeId: string;
    dir: 'up' | 'down';
  };
  view?: {           // 视口位置
    x: number;
    y: number;
    zoom: number;
  };
}

/** 从 URL hash 解析深链参数 */
export function parseDeepLink(hash: string): DeepLinkParams {
  const params: DeepLinkParams = {};
  
  // #focus=nodeId
  const focusMatch = hash.match(/#focus=(\w+)/);
  if (focusMatch) {
    params.focus = focusMatch[1];
  }
  
  // #route=nodeFrom,nodeTo
  const routeMatch = hash.match(/#route=(\w+),(\w+)/);
  if (routeMatch) {
    params.route = [routeMatch[1], routeMatch[2]];
  }
  
  // #reach=nodeId&dir=up|down
  const reachMatch = hash.match(/#reach=(\w+)(?:&dir=(up|down))?/);
  if (reachMatch) {
    params.reach = {
      nodeId: reachMatch[1],
      dir: (reachMatch[2] || 'down') as 'up' | 'down',
    };
  }
  
  // #view=x,y,zoom
  const viewMatch = hash.match(/#view=(-?\d+),(-?\d+),([0-9.]+)/);
  if (viewMatch) {
    params.view = {
      x: parseInt(viewMatch[1], 10),
      y: parseInt(viewMatch[2], 10),
      zoom: parseFloat(viewMatch[3]),
    };
  }
  
  return params;
}

/** 生成深链 URL */
export function buildDeepLink(
  docId: string,
  params: DeepLinkParams
): string {
  const parts: string[] = [];
  
  if (params.focus) parts.push(`focus=${params.focus}`);
  if (params.route) parts.push(`route=${params.route[0]},${params.route[1]}`);
  if (params.reach) parts.push(`reach=${params.reach.nodeId}&dir=${params.reach.dir}`);
  if (params.view) {
    parts.push(`view=${params.view.x},${params.view.y},${params.view.zoom}`);
  }
  
  const hash = parts.join('&');
  return hash ? `#${hash}` : '';
}

// ─────────────────────────────────────────────
// 故事播放
// ─────────────────────────────────────────────

export interface StoryState {
  currentChapter: number;
  currentNodeIndex: number;
  isPlaying: boolean;
  speed: number;
}

/** 基于拓扑排序生成默认故事章节 */
export function generateDefaultStory(
  nodes: ViewNode[],
  edges: ViewEdge[]
): StoryChapter[] {
  const order = topoOrder(nodes, edges);
  const chapters: StoryChapter[] = [];
  
  // 按类型分组
  const starts = order.filter(id => {
    const node = nodes.find(n => n.id === id);
    return node?.type === 'terminator';
  });
  
  const middles = order.filter(id => {
    const node = nodes.find(n => n.id === id);
    return node?.type !== 'terminator' && node?.type !== 'lane';
  });
  
  const ends = order.filter(id => {
    const node = nodes.find(n => n.id === id);
    return node?.type === 'terminator';
  });
  
  if (starts.length > 0) {
    chapters.push({
      id: 'start',
      title: '起点',
      nodes: starts,
      description: '流程的起始节点',
    });
  }
  
  if (middles.length > 0) {
    chapters.push({
      id: 'process',
      title: '处理过程',
      nodes: middles.slice(0, 10), // 限制每章节点数
      description: '核心处理逻辑',
    });
  }
  
  if (ends.length > 0) {
    chapters.push({
      id: 'end',
      title: '终点',
      nodes: ends,
      description: '流程的结束节点',
    });
  }
  
  return chapters;
}

/** 获取故事播放状态 */
export function getStoryState(chapters: StoryChapter[]): StoryState {
  return {
    currentChapter: 0,
    currentNodeIndex: 0,
    isPlaying: false,
    speed: 1000,
  };
}
