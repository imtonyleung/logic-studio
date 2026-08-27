import { Logger } from '@nestjs/common';

/**
 * PlantUML → LSD 转换器
 *
 * 解析 PlantUML 语法，映射到 LS-IR Node/Edge 模型。
 */

export interface PlantUmlParseOptions {}

export interface PlantUmlNode {
  id: string;
  type: string;
  label: string;
  style?: Record<string, unknown>;
}

export interface PlantUmlEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  type?: 'default' | 'bpmn';
}

export interface PlantUmlParseResult {
  nodes: PlantUmlNode[];
  edges: PlantUmlEdge[];
  diagramType: 'flowchart' | 'sequence' | 'state' | 'class' | 'unknown';
}

const logger = new Logger('PlantUmlConverter');

/**
 * 解析 PlantUML 流程图
 */
export function parsePlantUmlFlowchart(code: string): PlantUmlParseResult {
  logger.log('Parsing PlantUML flowchart');

  const nodes: PlantUmlNode[] = [];
  const edges: PlantUmlEdge[] = [];
  const nodeMap = new Map<string, PlantUmlNode>();
  let nodeIdCounter = 0;

  // 匹配节点定义: id[label] 或 id: label
  const bracketNodeRegex = /(\w+)\s*\[\s*([^\]]*)\s*\]/g;
  const colonNodeRegex = /(\w+)\s*:\s*([^\n\[]+)/g;

  let match;
  while ((match = bracketNodeRegex.exec(code)) !== null) {
    const [, id, label] = match;
    if (!nodeMap.has(id)) {
      nodeMap.set(id, { id, type: 'process', label: label.trim() });
    }
  }
  while ((match = colonNodeRegex.exec(code)) !== null) {
    const [, id, label] = match;
    // 跳过连线（含 -> 的行）
    if (id.includes('→') || id.includes('-')) continue;
    if (!nodeMap.has(id) && label.trim()) {
      nodeMap.set(id, { id, type: 'process', label: label.trim() });
    }
  }

  // 匹配菱形决策节点: id[(label)]
  const diamondRegex = /(\w+)\s*\(\[[^\]]*\]\)/g;
  while ((match = diamondRegex.exec(code)) !== null) {
    const id = match[1];
    if (nodeMap.has(id)) {
      nodeMap.set(id, { ...nodeMap.get(id)!, type: 'decision' });
    }
  }

  // 匹配连线: A --> B 或 A --> B: label
  const edgeRegex = /(\w+)\s*-+\>+\s*(\w+)\s*:\s*([^\n]+)/g;
  while ((match = edgeRegex.exec(code)) !== null) {
    const [, from, to, label] = match;
    if (nodeMap.has(from) && nodeMap.has(to)) {
      edges.push({
        id: `e_${edges.length}`,
        from,
        to,
        label: label.trim(),
      });
    }
  }

  // 简单连线
  const simpleEdgeRegex = /(\w+)\s*-+\>+\s*(\w+)/g;
  while ((match = simpleEdgeRegex.exec(code)) !== null) {
    const from = match[1];
    const to = match[2];
    if (!edges.some(e => e.from === from && e.to === to) && nodeMap.has(from) && nodeMap.has(to)) {
      edges.push({
        id: `e_${edges.length}`,
        from,
        to,
      });
    }
  }

  for (const node of nodeMap.values()) {
    nodes.push(node);
  }

  logger.log(`Parsed ${nodes.length} nodes, ${edges.length} edges`);
  return { nodes, edges, diagramType: 'flowchart' };
}

/**
 * 解析 PlantUML 时序图
 */
export function parsePlantUmlSequence(code: string): PlantUmlParseResult {
  logger.log('Parsing PlantUML sequence diagram');

  const nodes: PlantUmlNode[] = [];
  const edges: PlantUmlEdge[] = [];
  const participants = new Set<string>();

  // 提取参与者: participant Name
  const participantRegex = /participant\s+(\w+)/gi;
  let match;
  while ((match = participantRegex.exec(code)) !== null) {
    participants.add(match[1]);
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
  const messageRegex = /(\w+)\s*->\s*(\w+)\s*:\s*([^\n]+)/g;
  while ((match = messageRegex.exec(code)) !== null) {
    const [, from, to, label] = match;
    if (participants.has(from) && participants.has(to)) {
      edges.push({
        id: `e_${edges.length}`,
        from,
        to,
        label: label.trim(),
        type: 'default',
      });
    }
  }

  logger.log(`Parsed ${nodes.length} participants, ${edges.length} messages`);
  return { nodes, edges, diagramType: 'sequence' };
}

/**
 * 主入口：自动检测图表类型并解析
 */
export function parsePlantUml(code: string, _options: PlantUmlParseOptions = {}): PlantUmlParseResult {
  const trimmed = code.trim().toLowerCase();

  if (trimmed.includes('@start') && trimmed.includes('sequence')) {
    return parsePlantUmlSequence(trimmed);
  }

  if (trimmed.includes('@start') && trimmed.includes('state')) {
    logger.log('State diagram detected, using flowchart parser');
    return parsePlantUmlFlowchart(trimmed);
  }

  if (trimmed.includes('@start') && trimmed.includes('class')) {
    logger.log('Class diagram detected, using flowchart parser');
    return parsePlantUmlFlowchart(trimmed);
  }

  // 默认流程图
  return parsePlantUmlFlowchart(trimmed);
}
