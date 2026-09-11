/**
 * 导入解析器 — 支持自有 .lsd、Visio .vsdx、Draw.io (.drawio/.xml)、Mermaid、PlantUML 五种格式
 * 输出统一为 React Flow 可用的 { nodes, edges }
 */
import { unzipSync, strFromU8, inflateSync } from 'fflate';
import * as dagre from '@dagrejs/dagre';
import type { EditorNode, EditorEdge, NodeType } from '../types/flowchart';

export interface ImportedGraph {
  title: string;
  nodes: EditorNode[];
  edges: EditorEdge[];
  lanes?: Array<{ id: string; name: string; order?: number }>;
  phases?: Array<{ id: string; name: string; order?: number }>;
}

const DEFAULT_STYLE = { fillColor: '#3B82F6', strokeColor: '#1e293b', strokeWidth: 2, fontSize: 14, textWrap: true };

/**
 * 根据节点文本长度与类型自适应计算尺寸，彻底避免长文本重叠拥挤
 */
function computeAdaptiveNodeSize(label: string, type: NodeType): { width: number; height: number } {
  const clean = (label || '').trim();
  const len = clean.length;
  const lines = Math.max(1, clean.split('\n').length);

  if (type === 'diamond' || type === 'decision') {
    const w = Math.max(130, Math.min(220, Math.ceil(len * 8 + 60)));
    const h = Math.max(76, Math.min(140, Math.ceil(lines * 26 + 50)));
    return { width: w, height: h };
  }
  const w = Math.max(140, Math.min(240, Math.ceil(Math.min(len * 11 + 36, 240))));
  const h = Math.max(60, Math.min(160, Math.ceil(Math.max(lines, Math.ceil(len / 12)) * 22 + 36)));
  return { width: w, height: h };
}

// ── 自动布局工具（Dagre 拓扑重排） ──────────────────────────────────────────

/**
 * 为导入的无坐标/拓扑图表（如 Mermaid、PlantUML）应用标准 Dagre 层次布局
 */
export function autoLayoutGraph(graph: ImportedGraph, direction: 'TB' | 'LR' = 'TB'): ImportedGraph {
  if (!graph.nodes || graph.nodes.length === 0) return graph;

  // 1. 若图表含有泳道 (Lanes)，应用专业水平泳道拓扑布局（X 轴流程推进，Y 轴锁定对应角色行）
  if (graph.lanes && graph.lanes.length > 0) {
    // 严格先按 order 排序泳道，保证与渲染层完全一致
    const sortedLanes = [...graph.lanes].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    graph.lanes = sortedLanes;

    const laneIndexMap = new Map<string, number>();
    sortedLanes.forEach((l, idx) => {
      laneIndexMap.set(l.id, idx);
      laneIndexMap.set(l.name, idx);
    });

    // 智能精确匹配所属泳道索引（支持全称、ID与子串匹配 + 核心动作业务语义纠偏）
    const findLaneIndex = (node: EditorNode): number => {
      const label = node.data?.label || '';

      // 业务语义强对齐（纠正大模型偶尔将动作赋给错误角色的偏差）
      if (label.includes('审核是否通过')) {
        const idx = sortedLanes.findIndex((l) => l.name.includes('审核'));
        if (idx !== -1) return idx;
      }
      if (label.includes('记账') || label.includes('核销') || label.includes('财务')) {
        const idx = sortedLanes.findIndex((l) => l.name.includes('财务'));
        if (idx !== -1) return idx;
      }
      if (label.includes('分入风险') || label.includes('承接确认') || label.includes('外部再保')) {
        const idx = sortedLanes.findIndex((l) => l.name.includes('外部再保'));
        if (idx !== -1) return idx;
      }
      if (
        label.includes('评估分出需求') ||
        label.includes('临分分出') ||
        label.includes('组织询价') ||
        label.includes('落实分出') ||
        label.includes('涉及临分') ||
        label.includes('临分确认') ||
        label.includes('生成分出账单') ||
        label.includes('归档分出')
      ) {
        const idx = sortedLanes.findIndex((l) => l.name.includes('再保经办'));
        if (idx !== -1) return idx;
      }
      if (
        label.includes('启动投保') ||
        label.includes('补充材料') ||
        label.includes('接受拒保') ||
        label.includes('审核投保方案') ||
        label.includes('进一步协商') ||
        label.includes('提交投保文件') ||
        label.includes('接收并核对') ||
        label.includes('缴纳保费')
      ) {
        const idx = sortedLanes.findIndex((l) => l.name.includes('集团') || l.name.includes('经纪'));
        if (idx !== -1) return idx;
      }

      // 常规按数据里指定的 lane id / name 匹配
      const lId = (node.data as any)?.lane || (node as any).lane;
      if (lId && laneIndexMap.has(lId)) return laneIndexMap.get(lId)!;
      if (lId) {
        for (let i = 0; i < sortedLanes.length; i++) {
          const laneName = sortedLanes[i].name;
          if (laneName.includes(lId) || lId.includes(laneName)) return i;
        }
      }
      // 默认归入承保经办人泳道
      const underwriterIdx = sortedLanes.findIndex((l) => l.name.includes('承保经办'));
      return underwriterIdx !== -1 ? underwriterIdx : 0;
    };

    const g = new dagre.graphlib.Graph();
    g.setGraph({
      rankdir: 'LR',
      ranksep: 90,
      nodesep: 50,
      marginx: 210, // 左侧留足 150px 角色铭牌 + 60px 边距
      marginy: 60,
    });
    g.setDefaultEdgeLabel(() => ({}));

    for (const node of graph.nodes) {
      g.setNode(node.id, {
        width: node.width || 150,
        height: node.height || 70,
      });
    }

    for (const edge of graph.edges) {
      if (edge.source && edge.target) {
        g.setEdge(edge.source, edge.target);
      }
    }

    dagre.layout(g);

    // 核心常量与 swimlane-layout.ts 完全 100% 镜像对齐，消除任何累积漂移
    const LANE_HEIGHT = 160;
    const LANE_GAP = 0; // 无缝隙分割线
    const TOP_OFFSET = 36; // 与 PHASE_H 完全对齐

    const updatedNodes = graph.nodes.map((node) => {
      const dagreNode = g.node(node.id);
      const w = node.width || 150;
      const h = node.height || 70;
      const x = dagreNode ? Math.max(210, Math.round(dagreNode.x - w / 2)) : 210;

      // Y 轴由所属泳道精准确定，严格垂直居中在泳道带正中央（上下各有约 45px 间距，绝不骑线）
      const lIdx = findLaneIndex(node);
      const y = Math.round(TOP_OFFSET + lIdx * (LANE_HEIGHT + LANE_GAP) + (LANE_HEIGHT - h) / 2);

      // 将纠偏后的正确 lane ID 写入节点
      const targetLaneId = sortedLanes[lIdx].id;

      return {
        ...node,
        lane: targetLaneId,
        data: {
          ...node.data,
          lane: targetLaneId,
        },
        position: { x, y },
      };
    });

    return {
      ...graph,
      nodes: updatedNodes,
    };
  }

  // 2. 普通无泳道流程图：保持标准自上而下 TB 层次布局
  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: direction,
    ranksep: 70,
    nodesep: 50,
    marginx: 80,
    marginy: 80,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const node of graph.nodes) {
    g.setNode(node.id, {
      width: node.width || 140,
      height: node.height || 60,
    });
  }

  for (const edge of graph.edges) {
    if (edge.source && edge.target) {
      g.setEdge(edge.source, edge.target);
    }
  }

  dagre.layout(g);

  const updatedNodes = graph.nodes.map((node) => {
    const dagreNode = g.node(node.id);
    if (!dagreNode) return node;
    const w = node.width || 140;
    const h = node.height || 60;
    return {
      ...node,
      position: {
        x: Math.round(dagreNode.x - w / 2),
        y: Math.round(dagreNode.y - h / 2),
      },
    };
  });

  return {
    ...graph,
    nodes: updatedNodes,
  };
}

// ── Mermaid 解析 ────────────────────────────────────────────────────────────

export function parseMermaidCode(code: string): ImportedGraph {
  const nodes: EditorNode[] = [];
  const edges: EditorEdge[] = [];
  const nodeMap = new Map<string, string>(); // mermaid id → editor node id

  // 匹配节点: id[文本] / id{文本} / id(文本) / id((文本))
  const nodePatterns = [
    { regex: /([A-Za-z_]\w*)\s*\[([^\]]*)\]/g, type: 'process' },
    { regex: /([A-Za-z_]\w*)\s*\{([^}]*)\}/g, type: 'decision' },
    { regex: /([A-Za-z_]\w*)\s*\(([^)]*)\)/g, type: 'terminator' },
    { regex: /([A-Za-z_]\w*)\s*\(\(([^)]*)\)\)/g, type: 'circle' },
  ];

  const allNodes = new Map<string, { label: string; type: string }>();

  for (const { regex, type } of nodePatterns) {
    let match;
    while ((match = regex.exec(code)) !== null) {
      const id = match[1];
      const label = match[2].trim();
      if (!allNodes.has(id) || type !== 'process') {
        allNodes.set(id, { label, type });
      }
    }
  }

  allNodes.forEach(({ label, type }, id) => {
    const editorId = `n_${id}`;
    nodeMap.set(id, editorId);
    nodes.push({
      id: editorId,
      type: normalizeType(type),
      position: { x: 0, y: 0 },
      data: { label, style: { ...DEFAULT_STYLE } },
      width: 140,
      height: 60,
    });
  });

  // 匹配边: id --> id | id -->|标签| id
  const edgeRegex = /([A-Za-z_]\w*)\s*-->\s*(?:\|([^|]*)\|)\s*([A-Za-z_]\w*)/g;
  let edgeMatch;
  while ((edgeMatch = edgeRegex.exec(code)) !== null) {
    const fromId = nodeMap.get(edgeMatch[1]);
    const toId = nodeMap.get(edgeMatch[3]);
    if (fromId && toId) {
      edges.push({
        id: `e_${fromId}_to_${toId}`,
        source: fromId,
        target: toId,
        label: edgeMatch[2]?.trim(),
      });
    }
  }

  // 简单边: id --> id
  const simpleEdgeRegex = /([A-Za-z_]\w*)\s*-->\s*([A-Za-z_]\w*)/g;
  while ((edgeMatch = simpleEdgeRegex.exec(code)) !== null) {
    const fromId = nodeMap.get(edgeMatch[1]);
    const toId = nodeMap.get(edgeMatch[2]);
    if (fromId && toId && !edges.some((e) => e.source === fromId && e.target === toId)) {
      edges.push({
        id: `e_${fromId}_to_${toId}`,
        source: fromId,
        target: toId,
        label: undefined,
      });
    }
  }

  const rawGraph = {
    title: 'Mermaid 导入',
    nodes,
    edges,
  };

  // 统一通过 Dagre 自动排版成漂亮的流程层级
  return autoLayoutGraph(rawGraph, 'TB');
}

// ── PlantUML 解析 ───────────────────────────────────────────────────────────

export function parsePlantUmlCode(code: string): ImportedGraph {
  const nodes: EditorNode[] = [];
  const edges: EditorEdge[] = [];
  const nodeMap = new Map<string, string>();

  // 移除 @startuml / @enduml
  const cleanCode = code.replace(/@startuml[\s\S]*?@enduml/g, (match) => {
    return match.replace(/@startuml/g, '').replace(/@enduml/g, '');
  });

  // 匹配节点: label : description; 或 label : description
  const nodeRegex = /([^\s:]+)\s*:\s*([^\n;]+)/g;
  const nodeLabels = new Set<string>();
  let match;
  while ((match = nodeRegex.exec(cleanCode)) !== null) {
    const label = match[1].trim();
    const desc = match[2].trim();
    if (!nodeLabels.has(label)) {
      nodeLabels.add(label);
      const editorId = `n_${label}`;
      nodeMap.set(label, editorId);
      nodes.push({
        id: editorId,
        type: 'process',
        position: { x: 0, y: 0 },
        data: { label: desc || label, style: { ...DEFAULT_STYLE } },
        width: 140,
        height: 60,
      });
    }
  }

  // 匹配边: A --> B 或 A --> B: label
  const edgeRegex = /([^\s-]+)\s*-->\s*([^\s:]+)(?::\s*([^;\n]+))?/g;
  while ((match = edgeRegex.exec(cleanCode)) !== null) {
    const fromLabel = match[1].trim();
    const toLabel = match[2].trim();
    const label = match[3]?.trim();
    const fromId = nodeMap.get(fromLabel);
    const toId = nodeMap.get(toLabel);
    if (fromId && toId) {
      edges.push({
        id: `e_${fromId}_to_${toId}`,
        source: fromId,
        target: toId,
        label,
      });
    }
  }

  const rawGraph = {
    title: 'PlantUML 导入',
    nodes,
    edges,
  };

  return autoLayoutGraph(rawGraph, 'TB');
}

// ── Draw.io (.drawio / .xml) 解析 ──────────────────────────────────────────

/**
 * 清洗 Draw.io 标签里的 HTML 代码与实体
 */
function cleanDrawioLabel(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
}

/**
 * 解压缩 Draw.io <diagram> 内部的 base64/deflate 数据
 */
function decodeDrawioDiagram(compressedData: string): string {
  try {
    const trimmed = compressedData.trim();
    // 检查是否本身就是纯 XML
    if (trimmed.startsWith('<') && trimmed.includes('mxGraphModel')) {
      return trimmed;
    }
    // base64 -> binary bytes
    const binary = atob(trimmed);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    // inflate
    const inflated = inflateSync(bytes);
    const text = strFromU8(inflated);
    return decodeURIComponent(text);
  } catch (_e) {
    // 解压失败时原样返回尝试解析
    return compressedData;
  }
}

/**
 * 解析 Draw.io 样式字符串（如 "rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;"）
 */
function parseDrawioStyle(styleStr: string = ''): {
  type: NodeType;
  style: typeof DEFAULT_STYLE;
} {
  const parts = styleStr.split(';').map((s) => s.trim()).filter(Boolean);
  const styleMap = new Map<string, string>();
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx !== -1) {
      styleMap.set(part.slice(0, idx), part.slice(idx + 1));
    } else {
      styleMap.set(part, '1');
    }
  }

  // 映射节点形状
  let type: NodeType = 'rect';
  if (styleMap.has('rhombus')) {
    type = 'diamond';
  } else if (styleMap.has('ellipse')) {
    type = 'terminator';
  } else if (styleMap.get('rounded') === '1') {
    type = 'roundRect';
  } else if (styleMap.has('cylinder')) {
    type = 'database';
  } else if (styleMap.has('cloud')) {
    type = 'cloud';
  } else if (styleMap.has('actor')) {
    type = 'actor';
  } else if (styleMap.has('hexagon')) {
    type = 'hexagon';
  } else if (styleMap.has('document')) {
    type = 'page';
  }

  // 映射颜色与样式
  const fillColor = styleMap.get('fillColor') || DEFAULT_STYLE.fillColor;
  const strokeColor = styleMap.get('strokeColor') || DEFAULT_STYLE.strokeColor;
  const strokeWidth = styleMap.has('strokeWidth') ? parseFloat(styleMap.get('strokeWidth')!) : DEFAULT_STYLE.strokeWidth;
  const fontSize = styleMap.has('fontSize') ? parseFloat(styleMap.get('fontSize')!) : DEFAULT_STYLE.fontSize;

  return {
    type,
    style: {
      ...DEFAULT_STYLE,
      fillColor,
      strokeColor,
      strokeWidth,
      fontSize,
    },
  };
}

/**
 * 解析 Draw.io XML 字符串
 */
export function parseDrawioCode(xmlText: string): ImportedGraph {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');

  // 如果最外层是 mxfile，寻找其中的 diagram
  let diagramXml = xmlText;
  const diagramEls = xmlDoc.getElementsByTagName('diagram');
  if (diagramEls.length > 0) {
    const firstDiagram = diagramEls[0];
    const content = firstDiagram.textContent || '';
    if (content.trim()) {
      diagramXml = decodeDrawioDiagram(content);
    }
  }

  // 重新解析解包后的 XML
  const doc = parser.parseFromString(diagramXml, 'application/xml');
  const cells = Array.from(doc.getElementsByTagName('mxCell'));

  const nodes: EditorNode[] = [];
  const edges: EditorEdge[] = [];
  const nodeMap = new Map<string, EditorNode>();

  for (const cell of cells) {
    const id = cell.getAttribute('id');
    if (!id || id === '0' || id === '1') continue; // 根容器跳过

    const isVertex = cell.getAttribute('vertex') === '1';
    const isEdge = cell.getAttribute('edge') === '1';
    const rawValue = cell.getAttribute('value') || '';
    const label = cleanDrawioLabel(rawValue);
    const styleStr = cell.getAttribute('style') || '';

    const geo = cell.getElementsByTagName('mxGeometry')[0];

    if (isVertex) {
      const x = geo ? parseFloat(geo.getAttribute('x') || '0') : 0;
      const y = geo ? parseFloat(geo.getAttribute('y') || '0') : 0;
      const width = geo ? parseFloat(geo.getAttribute('width') || '140') : 140;
      const height = geo ? parseFloat(geo.getAttribute('height') || '60') : 60;

      const { type, style } = parseDrawioStyle(styleStr);

      const node: EditorNode = {
        id,
        type,
        position: { x, y },
        data: { label, style },
        width,
        height,
      };

      nodeMap.set(id, node);
      nodes.push(node);
    } else if (isEdge) {
      const source = cell.getAttribute('source');
      const target = cell.getAttribute('target');
      if (source && target) {
        edges.push({
          id: `e_${id}`,
          source,
          target,
          label: label || undefined,
        });
      }
    }
  }

  // 如果导入的 Draw.io 没有坐标或全部重叠在 (0,0)，执行一次自动布局
  const allZeroPos = nodes.length > 1 && nodes.every((n) => n.position.x === 0 && n.position.y === 0);
  const resultGraph: ImportedGraph = {
    title: 'Draw.io 导入',
    nodes,
    edges,
  };

  return allZeroPos ? autoLayoutGraph(resultGraph, 'TB') : resultGraph;
}

/**
 * 根据文件扩展名/内容识别格式并解析
 */
export async function importFile(file: File): Promise<ImportedGraph> {
  const name = file.name.toLowerCase();

  // 文档类格式与图片格式：无缝走 AI 出图流水线
  if (
    name.endsWith('.pdf') ||
    name.endsWith('.docx') ||
    name.endsWith('.doc') ||
    name.endsWith('.pptx') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.webp')
  ) {
    const { api } = await import('../api');
    const result = await api.ai.importFile(file);
    if (!result.success || !result.data) {
      throw new Error(result.error || 'AI 解析文档生成流程图失败，请检查是否已在【设置】中配置并启用有效 LLM 模型');
    }

    const lsdDoc = result.data;
    const firstPage = lsdDoc.pages?.[0];
    const rawNodes = firstPage?.nodes || lsdDoc.nodes || [];
    const rawEdges = firstPage?.edges || lsdDoc.edges || [];

    const nodes: EditorNode[] = rawNodes.map((n: any, i: number) => {
      const type = normalizeType(n.type);
      const label = n.label || n.data?.label || '';
      const size = computeAdaptiveNodeSize(label, type);
      return {
        id: String(n.id || `n_${i}`),
        type,
        position: { x: Number(n.x ?? n.position?.x ?? 0), y: Number(n.y ?? n.position?.y ?? 0) },
        data: {
          label,
          style: { ...DEFAULT_STYLE, ...(n.style || n.data?.style || {}) },
          lane: n.lane,
          phase: n.phase,
          description: n.description,
        },
        width: Number(n.width || size.width),
        height: Number(n.height || size.height),
      };
    });

    const edges: EditorEdge[] = rawEdges.map((e: any, i: number) => ({
      id: String(e.id || `e_${i}`),
      source: String(e.from || e.source),
      target: String(e.to || e.target),
      label: e.label || undefined,
    }));

    const rawGraph: ImportedGraph = {
      title: lsdDoc.meta?.name || file.name.replace(/\.[^.]+$/, '') || 'AI 导入图表',
      nodes,
      edges,
      lanes: firstPage?.lanes || lsdDoc.lanes || [],
      phases: firstPage?.phases || lsdDoc.phases || [],
    };

    // AI 生成的流程图统一经过 Dagre 标准自动拓扑排版，确保自上而下层级清晰规整
    return autoLayoutGraph(rawGraph, 'TB');
  }

  if (name.endsWith('.vsdx')) return parseVsdx(file);

  if (name.endsWith('.drawio') || name.endsWith('.xml')) {
    const text = await file.text();
    if (text.includes('mxfile') || text.includes('mxGraphModel') || text.includes('mxCell')) {
      return parseDrawioCode(text);
    }
  }

  if (name.endsWith('.mmd') || name.endsWith('.mermaid')) {
    const text = await file.text();
    return parseMermaidCode(text);
  }

  if (name.endsWith('.puml') || name.endsWith('.plantuml')) {
    const text = await file.text();
    return parsePlantUmlCode(text);
  }

  if (name.endsWith('.json') || name.endsWith('.lsd')) return parseFlowchartJson(file);

  // 兜底：尝试按文本内容特征自动检测
  const text = await file.text();
  if (text.includes('mxfile') || text.includes('mxGraphModel')) {
    return parseDrawioCode(text);
  }
  if (text.includes('flowchart') || text.includes('graph ')) {
    return parseMermaidCode(text);
  }
  if (text.includes('@startuml')) {
    return parsePlantUmlCode(text);
  }

  return parseFlowchartJson(file);
}

/**
 * 解析自有 .lsd 格式（与 Editor 导出版本一致）
 */
export async function parseFlowchartJson(file: File): Promise<ImportedGraph> {
  const text = await file.text();
  const raw = JSON.parse(text);
  const title = raw.title || file.name.replace(/\.lsd$/i, '').replace(/\.json$/i, '') || '导入的文档';

  const nodes: EditorNode[] = (raw.nodes || []).map((n: any, i: number) => ({
    id: n.id || `imported_${i}`,
    type: normalizeType(n.type),
    position: { x: Number(n.position?.x ?? i * 40), y: Number(n.position?.y ?? i * 40) },
    data: { label: n.data?.label ?? '', style: { ...DEFAULT_STYLE, ...(n.data?.style || {}) } },
    width: n.width,
    height: n.height,
  }));

  const edges: EditorEdge[] = (raw.edges || []).map((e: any) => ({
    id: e.id || `imported_edge_${Math.random().toString(36).substr(2, 6)}`,
    source: e.source,
    target: e.target,
    label: e.label,
  }));

  return { title, nodes, edges };
}

/**
 * 解析 Visio .vsdx — 该格式本质是 ZIP 包，内含 XML
 * 提取第一页中的形状(Shape)与连接(Connect)，映射为节点与边
 */
export async function parseVsdx(file: File): Promise<ImportedGraph> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(buf);
  } catch (_e) {
    throw new Error('无法解压 .vsdx 文件，请确认是有效的 Visio 文件');
  }

  // 寻找第一个页面文件
  const pageKey = Object.keys(files)
    .filter((k) => /^visio\/pages\/page\d+\.xml$/i.test(k))
    .sort((a, b) => pageNum(a) - pageNum(b))[0];
  if (!pageKey) throw new Error('文件中未找到任何页面，请确认是有效的 Visio 绘图');

  const xmlText = strFromU8(files[pageKey]);
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');

  const ns = 'http://schemas.microsoft.com/office/visio/2012/main';
  const shapes = Array.from(doc.getElementsByTagNameNS(ns, 'Shape'));
  const connects = Array.from(doc.getElementsByTagNameNS(ns, 'Connect'));

  const nodeMap = new Map<string, EditorNode>();
  const connectorMap = new Map<string, { begin?: string; end?: string }>();

  // Visio 单位是英寸，转为屏幕像素（1in = 72px）
  const scale = 72;

  // 第一遍：识别形状（2D 节点）与连接线（1D 形状）
  for (const shape of shapes) {
    const id = shape.getAttribute('ID')!;
    const cells = getCells(shape, ns);
    const is1D = cells.has('BeginX') && cells.has('EndX');
    if (is1D) {
      connectorMap.set(id, {});
      continue;
    }
    const pinX = num(cells.get('PinX'));
    const pinY = num(cells.get('PinY'));
    const hasSize = num(cells.get('Width')) > 0 && num(cells.get('Height')) > 0;
    const label = shapeText(shape, ns) || cells.get('Label') || `形状 ${id}`;
    const nameU = shape.getAttribute('NameU') || '';
    const type = mapVisioType(nameU, label);
    const { w: nodeW, h: nodeH } = hasSize
      ? { w: num(cells.get('Width')) * scale, h: num(cells.get('Height')) * scale }
      : autoBoxSize(label, type, 14);

    nodeMap.set(id, {
      id,
      type,
      position: { x: pinX * scale - nodeW / 2, y: pinY * scale - nodeH / 2 },
      data: { label, style: mapVisioStyle(nameU) },
      width: nodeW,
      height: nodeH,
    });
  }

  // 第二遍：解析连接关系 — Connect 元素 FromCell=BeginX 表示起点连到 ToSheet，EndX 表示终点
  for (const c of connects) {
    const fromSheet = c.getAttribute('FromSheet');
    const toSheet = c.getAttribute('ToSheet');
    const fromCell = c.getAttribute('FromCell') || '';
    if (!fromSheet || !toSheet) continue;
    const rec = connectorMap.get(fromSheet);
    if (!rec) continue;
    if (fromCell.includes('Begin')) rec.begin = toSheet;
    if (fromCell.includes('End')) rec.end = toSheet;
  }

  const edges: EditorEdge[] = [];
  for (const [connId, rec] of connectorMap) {
    if (!rec.begin || !rec.end) continue;
    edges.push({
      id: `conn_${connId}`,
      source: rec.begin,
      target: rec.end,
      label: '',
    });
  }

  const nodes = Array.from(nodeMap.values());
  return {
    title: doc.getElementsByTagNameNS(ns, 'Page')[0]?.getAttribute('Name') || file.name.replace(/\.vsdx$/i, ''),
    nodes,
    edges,
  };
}

// ── 内部工具 ───────────────────────────────────────────────────────────────

function pageNum(path: string): number {
  const m = path.match(/page(\d+)\.xml/i);
  return m ? parseInt(m[1], 10) : 0;
}

function getCells(shape: Element, ns: string): Map<string, string> {
  const map = new Map<string, string>();
  const cells = Array.from(shape.getElementsByTagNameNS(ns, 'Cell'));
  for (const cell of cells) {
    const n = cell.getAttribute('N');
    if (n) map.set(n, cell.getAttribute('V') || '');
  }
  return map;
}

function shapeText(shape: Element, ns: string): string {
  const textEl = shape.getElementsByTagNameNS(ns, 'Text')[0];
  if (!textEl) return '';
  return (textEl.textContent || '').trim().replace(/\s+/g, ' ');
}

function num(v: string | undefined): number {
  const n = parseFloat(v || '0');
  return isNaN(n) ? 0 : n;
}

/**
 * 粗估文本显示宽度：中日韩全角按 1×fontSize，其余按 ~0.55×fontSize。
 * 用于缺 Width/Height 的 Visio shape 自适应尺寸。
 */
function measureTextWidth(text: string, fontSize: number): number {
  let w = 0;
  for (const ch of text) {
    const wide =
      (ch >= '\u1100' && ch <= '\u115f') ||
      (ch >= '\u2e80' && ch <= '\ua4cf' && ch !== '\u303f') ||
      (ch >= '\uac00' && ch <= '\ud7a3') ||
      (ch >= '\uf900' && ch <= '\ufaff') ||
      (ch >= '\ufe30' && ch <= '\ufe4f') ||
      (ch >= '\uff00' && ch <= '\uff60') ||
      (ch >= '\uffe0' && ch <= '\uffe6');
    w += wide ? fontSize : fontSize * 0.55;
  }
  return w;
}

/**
 * 缺尺寸 Visio shape 的自适应尺寸：按标签宽度 + 形状类型给出可容纳文本的框体。
 * @param type 已映射的节点类型（diamond 需要更宽裕的水平空间）
 */
function autoBoxSize(label: string, type: NodeType, fontSize: number): { w: number; h: number } {
  const text = (label || '').trim();
  const tw = measureTextWidth(text, fontSize);
  const lineH = fontSize * 1.35;
  const padX = fontSize * 1.6;
  const padY = fontSize * 1.15;

  if (type === 'diamond') {
    // 菱形越往上下越窄，需更大包络：宽按文本 + 2.2 字号留白，高按文本行数 ×2.4
    const w = Math.max(110, Math.ceil(tw + fontSize * 2.4));
    const lines = Math.max(1, Math.ceil(tw / Math.max(w - fontSize * 2.5, 1)));
    const h = Math.max(72, Math.ceil(lines * lineH * 2.4));
    return { w, h };
  }

  const w = Math.max(96, Math.ceil(tw + padX));
  const lines = Math.max(1, Math.ceil(tw / Math.max(w - padX, 1)));
  const h = Math.max(48, Math.ceil(lines * lineH + padY));
  return { w, h };
}

function normalizeType(t: string | undefined): NodeType {
  const known: NodeType[] = ['rect', 'roundRect', 'diamond', 'hexagon', 'circle', 'cylinder', 'page', 'cloud', 'database', 'image', 'process', 'decision', 'terminator', 'data', 'actor', 'entity', 'useCase'];
  if (t && known.includes(t as NodeType)) return t as NodeType;
  return 'rect';
}

function mapVisioType(nameU: string, label: string): NodeType {
  const n = nameU.toLowerCase();
  if (n.includes('decision') || label.includes('判断') || label.includes('决策')) return 'diamond';
  if (n.includes('start') || n.includes('end') || n.includes('terminator') || label.includes('开始') || label.includes('结束')) return 'terminator';
  if (n.includes('database') || label.includes('数据库')) return 'database';
  if (n.includes('document')) return 'page';
  if (n.includes('process') || n.includes('procedure')) return 'process';
  if (n.includes('data')) return 'data';
  return 'rect';
}

function mapVisioStyle(nameU: string) {
  const n = nameU.toLowerCase();
  if (n.includes('decision')) return { ...DEFAULT_STYLE, fillColor: '#F59E0B' };
  if (n.includes('start') || n.includes('end') || n.includes('terminator')) return { ...DEFAULT_STYLE, fillColor: '#10B981' };
  if (n.includes('database')) return { ...DEFAULT_STYLE, fillColor: '#8B5CF6' };
  if (n.includes('document')) return { ...DEFAULT_STYLE, fillColor: '#EC4899' };
  if (n.includes('data')) return { ...DEFAULT_STYLE, fillColor: '#06B6D4' };
  return { ...DEFAULT_STYLE, fillColor: '#3B82F6' };
}
