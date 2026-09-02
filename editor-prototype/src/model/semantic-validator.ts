/**
 * Semantic Validator · 语义校验器
 *
 * 基于图类型（structure/flowchart/sequence/stateMachine/freeform）执行语义级校验：
 * - 流程图的断点/死循环/缺终止节点
 * - 结构图的入口/出口/层次约束
 * - 状态机的初始/终止状态
 * - 序列图的消息配对
 *
 * 校验结果带规则码（ruleCode）和定位路径（path），供 AI 辅助修复。
 */
import type { Page, Node, Edge, NodeType } from '../model';
import { computeSwimlaneLayout, colDeviation, COL_DEVIATION_THRESHOLD } from '../render/swimlane-layout';

export type SemanticSeverity = 'error' | 'warning' | 'info';

export type RuleCode =
  | 'wf-loop'              // 流程图：检测到循环
  | 'wf-dead-end'          // 流程图：存在无出边的非终止节点
  | 'wf-missing-terminator' // 流程图：分支缺少终止节点
  | 'wf-orphan-node'       // 流程图：孤立节点
  | 'wf-gateway-balance'   // 流程图：网关进出数量不平衡
  | 'arch-no-entry'        // 结构图：缺少入口节点
  | 'arch-no-storage'      // 结构图：缺少存储节点
  | 'arch-too-many-services' // 结构图：服务节点过多
  | 'sm-no-initial'        // 状态机：缺少初始状态
  | 'sm-no-final'          // 状态机：缺少终止状态
  | 'sm-no-event'          // 状态机：状态缺少事件触发转换
  | 'seq-orphan-message'   // 序列图：消息未连接有效生命线
  | 'seq-unpaired-message' // 序列图：消息缺少返回
  | 'wf-lane-empty'        // 泳道：泳道中无节点（group 空）
  | 'wf-lane-overflow'     // 泳道：节点越界或引用不存在的泳道
  | 'wf-lane-head-clash'   // 泳道：节点撞泳道头
  | 'wf-lane-gap'          // 泳道：相邻泳道间距 < 8px
  | 'wf-lane-phase-overlap' // 泳道：阶段列区间重叠
  | 'wf-lane-col-offset'   // 泳道：节点偏离建议列 > 30px（warning）
  | 'global-duplicate-id'  // 全局：跨页面节点 ID 重复
  | 'global-orphan-node';  // 全局：存在孤立节点

export interface SemanticIssue {
  /** 规则码，用于 AI 修复路由 */
  ruleCode: RuleCode;
  /** 严重程度 */
  severity: SemanticSeverity;
  /** 问题描述 */
  message: string;
  /** 定位路径，如 nodes[0]、edges[2].from */
  path: string;
  /** 涉及的对象 ID 列表 */
  affectedIds?: string[];
  /** 是否可由 AI 自动修复 */
  fixable?: boolean;
}

export interface SemanticReport {
  /** 是否存在 error 级别问题 */
  hasErrors: boolean;
  issues: SemanticIssue[];
  errors: SemanticIssue[];
  warnings: SemanticIssue[];
  infos: SemanticIssue[];
}

/* ── 节点类型分类 ─────────────────────────────────────── */

const TERMINATOR_TYPES = new Set<NodeType>(['terminator', 'state']);
const DECISION_TYPES = new Set<NodeType>(['decision', 'diamond']);
const STORAGE_TYPES = new Set<NodeType>(['database', 'cylinder']);
const SERVICE_TYPES = new Set<NodeType>(['process']);
const USER_TYPES = new Set<NodeType>(['actor']);

/* ── 主入口 ───────────────────────────────────────────── */

export type DiagramType = 'flowchart' | 'structure' | 'sequence' | 'stateMachine' | 'freeform';

export function validateSemantics(page: Page, diagramType: DiagramType = 'flowchart'): SemanticReport {
  const issues: SemanticIssue[] = [];

  if (diagramType === 'freeform') {
    return buildReport(issues);
  }

  switch (diagramType) {
    case 'flowchart':
      validateFlowchart(page, issues);
      break;
    case 'structure':
      validateStructure(page, issues);
      break;
    case 'sequence':
      validateSequence(page, issues);
      break;
    case 'stateMachine':
      validateStateMachine(page, issues);
      break;
  }

  // 全局校验（不依赖图类型）
  validateGlobals(page, issues);

  return buildReport(issues);
}

/* ── 流程图校验 ───────────────────────────────────────── */

function validateFlowchart(page: Page, issues: SemanticIssue[]): void {
  const { nodes, edges } = page;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const outEdges = new Map<string, Edge[]>();
  const inEdges = new Map<string, Edge[]>();

  for (const e of edges) {
    outEdges.get(e.from)?.push(e) ?? outEdges.set(e.from, [e]);
    inEdges.get(e.to)?.push(e) ?? inEdges.set(e.to, [e]);
  }

  // 1. 孤立节点检测
  for (const node of nodes) {
    const hasOut = outEdges.has(node.id);
    const hasIn = inEdges.has(node.id);
    if (!hasOut && !hasIn) {
      issues.push({
        ruleCode: 'wf-orphan-node',
        severity: 'warning',
        message: '孤立节点，建议删除或连接至图中',
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
      });
    }
  }

  // 2. 死端检测（非终止节点无出边）
  for (const node of nodes) {
    if (TERMINATOR_TYPES.has(node.type)) continue;
    if (!outEdges.has(node.id) && !DECISION_TYPES.has(node.type)) {
      issues.push({
        ruleCode: 'wf-dead-end',
        severity: 'warning',
        message: `节点 "${node.label}" 无出边且非终止节点，可能存在流程断点`,
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
        fixable: true,
      });
    }
  }

  // 3. 循环检测（简单的 DFS 环检测）
  const cycles = findCycles(nodes, edges);
  for (const cycle of cycles) {
    issues.push({
      ruleCode: 'wf-loop',
      severity: 'warning',
      message: `检测到循环: ${cycle.join(' → ')}`,
      path: `edges`,
      affectedIds: cycle,
      fixable: false,
    });
  }

  // 4. 网关平衡检测
  for (const node of nodes) {
    if (!DECISION_TYPES.has(node.type)) continue;
    const outCount = (outEdges.get(node.id) ?? []).length;
    const inCount = (inEdges.get(node.id) ?? []).length;
    if (outCount === 0) {
      issues.push({
        ruleCode: 'wf-gateway-balance',
        severity: 'warning',
        message: `决策节点 "${node.label}" 无出边`,
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
      });
    } else if (outCount < 2) {
      issues.push({
        ruleCode: 'wf-gateway-balance',
        severity: 'info',
        message: `决策节点 "${node.label}" 出边数 < 2，建议检查分支完整性`,
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
      });
    }
  }

  // 5. 泳道校验（flowchart 泳道图）
  validateSwimlanes(page, issues);
}

/* ── 泳道校验（flowchart 泳道图） ─────────────────────── */

function validateSwimlanes(page: Page, issues: SemanticIssue[]): void {
  const { nodes, lanes, phases } = page;
  if (!lanes || lanes.length === 0) return;

  const layout = computeSwimlaneLayout(nodes, lanes, phases ?? []);
  if (!layout) return;

  // 1. 空泳道（group 空）→ error
  for (const lane of layout.lanes) {
    const members = nodes.filter((n) => n.lane === lane.id);
    if (members.length === 0) {
      issues.push({
        ruleCode: 'wf-lane-empty',
        severity: 'error',
        message: `泳道 "${lane.name}" 中没有节点（空泳道）`,
        path: `lanes[${page.lanes!.findIndex((l) => l.id === lane.id)}]`,
        affectedIds: [lane.id],
      });
    }
  }

  // 2. 节点越界 / 引用不存在的泳道 → error
  for (const node of nodes) {
    if (!node.lane) continue;
    const lane = layout.lanes.find((l) => l.id === node.lane);
    if (!lane) {
      issues.push({
        ruleCode: 'wf-lane-overflow',
        severity: 'error',
        message: `节点 "${node.label}" 引用了不存在的泳道 "${node.lane}"`,
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
      });
      continue;
    }
    const r = lane.rect;
    const outOfBounds =
      node.x + node.width > r.x + r.width + 1 ||
      node.y + node.height > r.y + r.height + 1 ||
      node.x < r.x - 1;
    if (outOfBounds) {
      issues.push({
        ruleCode: 'wf-lane-overflow',
        severity: 'error',
        message: `节点 "${node.label}" 超出泳道 "${lane.name}" 边界`,
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
      });
    }
  }

  // 3. 节点撞泳道头 → error
  for (const node of nodes) {
    if (!node.lane) continue;
    const lane = layout.lanes.find((l) => l.id === node.lane);
    if (!lane) continue;
    if (node.y < lane.header.y + lane.header.height) {
      issues.push({
        ruleCode: 'wf-lane-head-clash',
        severity: 'error',
        message: `节点 "${node.label}" 落在泳道 "${lane.name}" 头部区域`,
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
      });
    }
  }

  // 4. 相邻泳道间距 < 8px → error
  for (let i = 1; i < layout.lanes.length; i++) {
    const prev = layout.lanes[i - 1];
    const cur = layout.lanes[i];
    const gap = cur.rect.y - (prev.rect.y + prev.rect.height);
    if (gap < 8) {
      issues.push({
        ruleCode: 'wf-lane-gap',
        severity: 'error',
        message: `泳道 "${prev.name}" 与 "${cur.name}" 间距 ${gap.toFixed(0)}px < 8px`,
        path: 'lanes',
        affectedIds: [prev.id, cur.id],
      });
    }
  }

  // 5. phase 列区间重叠 → error
  if (phases && phases.length > 1) {
    for (let i = 0; i < layout.phases.length; i++) {
      for (let j = i + 1; j < layout.phases.length; j++) {
        const a = layout.phases[i];
        const b = layout.phases[j];
        if (a.startCol < b.endCol && b.startCol < a.endCol) {
          issues.push({
            ruleCode: 'wf-lane-phase-overlap',
            severity: 'error',
            message: `阶段 "${a.name}" 与 "${b.name}" 在列区间重叠`,
            path: 'phases',
            affectedIds: [a.id, b.id],
          });
        }
      }
    }
  }

  // 6. 节点偏离建议列 > 30px → warning
  for (const node of nodes) {
    if (!node.lane || node.col === undefined) continue;
    const lane = layout.lanes.find((l) => l.id === node.lane);
    if (!lane) continue;
    const deviation = colDeviation(node, lane);
    if (deviation > COL_DEVIATION_THRESHOLD) {
      issues.push({
        ruleCode: 'wf-lane-col-offset',
        severity: 'warning',
        message: `节点 "${node.label}" 实际位置偏离建议列 col=${node.col}（偏差 ${Math.round(deviation)}px）`,
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
      });
    }
  }
}

/* ── 结构图校验 ───────────────────────────────────────── */

function validateStructure(page: Page, issues: SemanticIssue[]): void {
  const { nodes, edges } = page;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const outEdges = new Map<string, Edge[]>();

  for (const e of edges) {
    outEdges.get(e.from)?.push(e) ?? outEdges.set(e.from, [e]);
  }

  // 1. 入口节点检测
  const hasEntry = nodes.some((n) => USER_TYPES.has(n.type) || n.type === 'boundary');
  if (!hasEntry) {
    issues.push({
      ruleCode: 'arch-no-entry',
      severity: 'error',
      message: '结构图缺少入口节点（用户 actor 或边界 boundary）',
      path: 'nodes',
      fixable: false,
    });
  }

  // 2. 存储节点检测
  const hasStorage = nodes.some((n) => STORAGE_TYPES.has(n.type));
  if (!hasStorage) {
    issues.push({
      ruleCode: 'arch-no-storage',
      severity: 'warning',
      message: '结构图缺少存储节点（database/cylinder）',
      path: 'nodes',
      fixable: true,
    });
  }

  // 3. 服务节点过多警告
  const serviceCount = nodes.filter((n) => SERVICE_TYPES.has(n.type)).length;
  if (serviceCount > 10) {
    issues.push({
      ruleCode: 'arch-too-many-services',
      severity: 'warning',
      message: `服务节点数量 ${serviceCount} 较多，建议考虑子模块拆分`,
      path: 'nodes',
      affectedIds: nodes.filter((n) => SERVICE_TYPES.has(n.type)).map((n) => n.id),
    });
  }

  // 4. 孤立节点
  for (const node of nodes) {
    const hasConn = outEdges.has(node.id) || edges.some((e) => e.to === node.id);
    if (!hasConn) {
      issues.push({
        ruleCode: 'global-orphan-node',
        severity: 'warning',
        message: `节点 "${node.label}" 无任何连线`,
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
      });
    }
  }
}

/* ── 状态机校验 ───────────────────────────────────────── */

function validateStateMachine(page: Page, issues: SemanticIssue[]): void {
  const { nodes, edges } = page;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const outEdges = new Map<string, Edge[]>();

  for (const e of edges) {
    outEdges.get(e.from)?.push(e) ?? outEdges.set(e.from, [e]);
  }

  // 1. 初始状态检测（通过标签或 state 类型识别）
  const hasInitial = nodes.some((n) => n.type === 'state' && (n.label.toLowerCase().includes('start') || n.label.toLowerCase().includes('init')));
  if (!hasInitial) {
    issues.push({
      ruleCode: 'sm-no-initial',
      severity: 'error',
      message: '状态机缺少初始状态',
      path: 'nodes',
      fixable: true,
    });
  }

  // 2. 终止状态检测
  const hasFinal = nodes.some((n) => n.label.toLowerCase().includes('end') || n.label.toLowerCase().includes('finish'));
  if (!hasFinal) {
    issues.push({
      ruleCode: 'sm-no-final',
      severity: 'error',
      message: '状态机缺少终止状态',
      path: 'nodes',
      fixable: true,
    });
  }

  // 3. 状态转换事件检测
  for (const node of nodes) {
    if (node.type !== 'state') continue;
    const outs = outEdges.get(node.id) ?? [];
    if (outs.length === 0) {
      issues.push({
        ruleCode: 'sm-no-event',
        severity: 'warning',
        message: `状态 "${node.label}" 无出边，可能缺少事件触发转换`,
        path: `nodes[${nodes.indexOf(node)}]`,
        affectedIds: [node.id],
      });
    }
  }
}

/* ── 序列图校验 ───────────────────────────────────────── */

function validateSequence(page: Page, issues: SemanticIssue[]): void {
  const { nodes, edges } = page;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const lifelineIds = new Set(nodes.filter((n) => n.type === 'lifeseline').map((n) => n.id));

  // 1. 消息连接检测
  for (const edge of edges) {
    if (edge.type === 'sequence') {
      if (!lifelineIds.has(edge.from) || !lifelineIds.has(edge.to)) {
        issues.push({
          ruleCode: 'seq-orphan-message',
          severity: 'warning',
          message: '消息连线未连接有效生命线',
          path: `edges[${edges.indexOf(edge)}]`,
          affectedIds: [edge.id],
        });
      }
    }
  }

  // 2. 无返回消息检测
  const syncMessages = edges.filter((e) => !e.type || e.type === 'default');
  for (const msg of syncMessages) {
    const hasReturn = edges.some(
      (e) => e.from === msg.to && e.to === msg.from && e.type === 'sequence' && (e.label?.toLowerCase().includes('return') ?? false)
    );
    if (!hasReturn) {
      issues.push({
        ruleCode: 'seq-unpaired-message',
        severity: 'info',
        message: `消息 "${msg.label ?? msg.id}" 可能缺少返回消息`,
        path: `edges[${edges.indexOf(msg)}]`,
        affectedIds: [msg.id],
      });
    }
  }
}

/* ── 全局校验 ─────────────────────────────────────────── */

function validateGlobals(page: Page, issues: SemanticIssue[]): void {
  const { nodes, edges } = page;
  const nodeIds = new Set(nodes.map((n) => n.id));

  // 1. 跨页 ID 重复已由顶层 validateDocument 处理，此处检查页面内孤立节点
  const connectedNodes = new Set<string>();
  for (const e of edges) {
    connectedNodes.add(e.from);
    connectedNodes.add(e.to);
  }
  for (const node of nodes) {
    if (!connectedNodes.has(node.id)) {
      // 已在各类型校验中处理，此处不重复
    }
  }

  // 2. 节点 ID 唯一性（页面内）
  const seenIds = new Map<string, number>();
  for (let i = 0; i < nodes.length; i++) {
    const id = nodes[i].id;
    if (seenIds.has(id)) {
      issues.push({
        ruleCode: 'global-duplicate-id',
        severity: 'error',
        message: `节点 ID "${id}" 重复`,
        path: `nodes[${i}]`,
        affectedIds: [id],
      });
    }
    seenIds.set(id, i);
  }
}

/* ── 辅助工具 ─────────────────────────────────────────── */

/**
 * 检测图中的环（DFS）
 * 返回所有环的节点 ID 列表
 */
function findCycles(nodes: Node[], edges: Edge[]): string[][] {
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    adj.get(e.from)?.push(e.to) ?? adj.set(e.from, [e.to]);
  }

  const visited = new Set<string>();
  const recStack = new Set<string>();
  const cycles: string[][] = [];

  function dfs(nodeId: string, path: string[]): void {
    visited.add(nodeId);
    recStack.add(nodeId);
    path.push(nodeId);

    for (const next of adj.get(nodeId) ?? []) {
      if (recStack.has(next)) {
        // 找到环
        const cycleStart = path.indexOf(next);
        const cycle = path.slice(cycleStart).concat(next);
        cycles.push(cycle);
      } else if (!visited.has(next)) {
        dfs(next, path);
      }
    }

    path.pop();
    recStack.delete(nodeId);
  }

  for (const node of nodes) {
    if (!visited.has(node.id)) {
      dfs(node.id, []);
    }
  }

  return cycles;
}

function buildReport(issues: SemanticIssue[]): SemanticReport {
  return {
    hasErrors: issues.some((i) => i.severity === 'error'),
    issues,
    errors: issues.filter((i) => i.severity === 'error'),
    warnings: issues.filter((i) => i.severity === 'warning'),
    infos: issues.filter((i) => i.severity === 'info'),
  };
}

/* ── AI 修复建议 ──────────────────────────────────────── */

export interface FixSuggestion {
  ruleCode: RuleCode;
  action: 'add-node' | 'add-edge' | 'relabel' | 'remove-node' | 'rearrange';
  description: string;
  targetId?: string;
  payload?: Record<string, unknown>;
}

export function suggestFix(issue: SemanticIssue): FixSuggestion | null {
  switch (issue.ruleCode) {
    case 'wf-dead-end':
      return {
        ruleCode: 'wf-dead-end',
        action: 'add-edge',
        description: `为节点 "${issue.affectedIds?.[0]}" 添加出边指向终止节点`,
        targetId: issue.affectedIds?.[0],
      };
    case 'wf-orphan-node':
      return {
        ruleCode: 'wf-orphan-node',
        action: 'remove-node',
        description: `删除孤立节点 "${issue.affectedIds?.[0]}" 或将其连接到图中`,
        targetId: issue.affectedIds?.[0],
      };
    case 'arch-no-storage':
      return {
        ruleCode: 'arch-no-storage',
        action: 'add-node',
        description: '添加一个 database 或 cylinder 类型的存储节点',
      };
    case 'sm-no-initial':
      return {
        ruleCode: 'sm-no-initial',
        action: 'add-node',
        description: '添加一个 initial 类型的初始状态节点',
      };
    case 'sm-no-final':
      return {
        ruleCode: 'sm-no-final',
        action: 'add-node',
        description: '添加一个 final 类型的终止状态节点',
      };
    default:
      return null;
  }
}
