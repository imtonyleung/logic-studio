import { Logger } from '@nestjs/common';

/**
 * Mermaid → LSD 转换器
 *
 * 解析 Mermaid 流程图/时序图/状态图语法，映射到 LS-IR Node/Edge 模型。
 */

export interface MermaidParseOptions {
  /** mermaid 版本，默认 'latest' */
  version?: string;
}

export interface MermaidNode {
  id: string;
  type: string;
  label: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  style?: Record<string, unknown>;
}

export interface MermaidEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  type?: 'default' | 'bpmn' | 'sequence';
}

export interface MermaidParseResult {
  nodes: MermaidNode[];
  edges: MermaidEdge[];
  diagramType: 'flowchart' | 'sequence' | 'state' | 'unknown';
}

const logger = new Logger('MermaidConverter');

/**
 * 解析 Mermaid 流程图文本
 */
export function parseMermaidFlowchart(code: string): MermaidParseResult {
  logger.log('Parsing Mermaid flowchart');

  const nodes: MermaidNode[] = [];
  const edges: MermaidEdge[] = [];
  let nodeIdCounter = 0;
  let diagramType: MermaidNode['type'][] = ['process', 'decision', 'terminator'];

  // 匹配节点定义: id[样式](label)
  // 例如: A[开始], B{判断}, C(结束)
  const nodeRegex = /([A-Za-z_]\w*)\s*\[([^\]]*)\]/g;
  const decisionRegex = /([A-Za-z_]\w*)\s*\{([^}]*)\}/g;
  const circleRegex = /([A-Za-z_]\w*)\s*\(([^)]*)\)/g;

  // 收集所有节点
  const nodeMap = new Map<string, MermaidNode>();

  let match;
  while ((match = decisionRegex.exec(code)) !== null) {
    const [, id, label] = match;
    nodeMap.set(id, {
      id,
      type: 'decision',
      label: label.trim(),
    });
  }
  while ((match = circleRegex.exec(code)) !== null) {
    const [, id, label] = match;
    nodeMap.set(id, {
      id,
      type: 'terminator',
      label: label.trim(),
    });
  }
  while ((match = nodeRegex.exec(code)) !== null) {
    const [, id, label] = match;
    // 不覆盖 decision/circle 节点
    if (!nodeMap.has(id)) {
      nodeMap.set(id, {
        id,
        type: 'process',
        label: label.trim(),
      });
    }
  }

  // 处理子图 (subgraph)
  const subgraphRegex = /subgraph\s+(\w+)\s*\n?([\s\S]*?)\n?end/g;
  const subgraphNodes = new Map<string, string[]>();
  let sgMatch;
  while ((sgMatch = subgraphRegex.exec(code)) !== null) {
    const [, subId, body] = sgMatch;
    const nodeIds = [...body.matchAll(/[A-Za-z_]\w*(?=\s*[()[{])/g)].map(m => m[0]);
    subgraphNodes.set(subId, nodeIds);
  }

  // 匹配边: A --> B, A ==> B, A -- label --> B
  const edgeRegex = /([A-Za-z_]\w*)\s*-+>?[^>]*>?([A-Za-z_]\w*)/g;
  const edgeLabelRegex = /([A-Za-z_]\w*)\s*--\s*([^>]+?)\s*-->\s*([A-Za-z_]\w*)/g;

  let edgeMatch;
  while ((edgeMatch = edgeLabelRegex.exec(code)) !== null) {
    const [, from, label, to] = edgeMatch;
    if (nodeMap.has(from) && nodeMap.has(to)) {
      edges.push({
        id: `e_${edges.length}`,
        from,
        to,
        label: label.trim(),
      });
    }
  }

  // 简单边（无标签）
  const simpleEdgeRegex = /([A-Za-z_]\w*)\s*-{2,}>?\s*([A-Za-z_]\w*)/g;
  while ((edgeMatch = simpleEdgeRegex.exec(code)) !== null) {
    const from = edgeMatch[1];
    const to = edgeMatch[2];
    // 避免重复
    if (!edges.some(e => e.from === from && e.to === to) && nodeMap.has(from) && nodeMap.has(to)) {
      edges.push({
        id: `e_${edges.length}`,
        from,
        to,
      });
    }
  }

  // 合并节点
  for (const node of nodeMap.values()) {
    nodes.push(node);
  }

  logger.log(`Parsed ${nodes.length} nodes, ${edges.length} edges`);
  return { nodes, edges, diagramType: 'flowchart' };
}

/**
 * 解析 Mermaid 时序图
 */
export function parseMermaidSequence(code: string): MermaidParseResult {
  logger.log('Parsing Mermaid sequence diagram');

  const nodes: MermaidNode[] = [];
  const edges: MermaidEdge[] = [];
  const participants = new Set<string>();
  let nodeIdCounter = 0;

  // 提取参与者: participant Name
  const participantRegex = /participant\s+(\w+)/g;
  let partMatch;
  while ((partMatch = participantRegex.exec(code)) !== null) {
    participants.add(partMatch[1]);
  }

  // 也匹配 alias: participant "Display Name" as Alias
  const aliasRegex = /participant\s+"[^"]+"\s+as\s+(\w+)/g;
  while ((partMatch = aliasRegex.exec(code)) !== null) {
    participants.add(partMatch[1]);
  }

  let index = 0;
  for (const participant of participants) {
    nodes.push({
      id: participant,
      type: 'process',
      label: participant,
    });
    index++;
  }

  // 提取消息: A -> B: label
  const messageRegex = /(\w+)\s*->>?\s*(\w+)\s*:\s*([^\n]+)/g;
  while ((partMatch = messageRegex.exec(code)) !== null) {
    const [, from, to, label] = partMatch;
    if (participants.has(from) && participants.has(to)) {
      edges.push({
        id: `e_${edges.length}`,
        from,
        to,
        label: label.trim(),
        type: 'sequence',
      });
    }
  }

  // 提取自调用: A ->> A: label
  const selfCallRegex = /(\w+)\s*->>\s*\1\s*:\s*([^\n]+)/g;
  while ((partMatch = selfCallRegex.exec(code)) !== null) {
    const [, actor, label] = partMatch;
    if (participants.has(actor)) {
      edges.push({
        id: `e_${edges.length}`,
        from: actor,
        to: actor,
        label: label.trim(),
        type: 'sequence',
      });
    }
  }

  logger.log(`Parsed ${nodes.length} participants, ${edges.length} messages`);
  return { nodes, edges, diagramType: 'sequence' };
}

/**
 * 主入口：自动检测图表类型并解析
 */
export function parseMermaid(code: string, _options: MermaidParseOptions = {}): MermaidParseResult {
  const trimmed = code.trim();

  if (trimmed.startsWith('sequenceDiagram')) {
    return parseMermaidSequence(trimmed);
  }

  if (trimmed.startsWith('stateDiagram') || trimmed.startsWith('stateDiagram-v2')) {
    // 状态图暂按流程图解，后续可扩展
    logger.log('State diagram detected, falling back to flowchart parser');
    return parseMermaidFlowchart(trimmed);
  }

  // 默认为流程图
  return parseMermaidFlowchart(trimmed);
}
