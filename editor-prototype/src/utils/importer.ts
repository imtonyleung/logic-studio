/**
 * 导入解析器 — 支持自有 .lsd、Visio .vsdx、Mermaid、PlantUML 四种格式
 * 输出统一为 React Flow 可用的 { nodes, edges }
 */
import { unzipSync, strFromU8 } from 'fflate';
import type { EditorNode, EditorEdge, NodeType } from '../types/flowchart';

export interface ImportedGraph {
  title: string;
  nodes: EditorNode[];
  edges: EditorEdge[];
}

const DEFAULT_STYLE = { fillColor: '#3B82F6', strokeColor: '#1e293b', strokeWidth: 2, fontSize: 14, textWrap: true };

// ── Mermaid 解析 ────────────────────────────────────────────────────────────

export function parseMermaidCode(code: string): ImportedGraph {
  const nodes: EditorNode[] = [];
  const edges: EditorEdge[] = [];
  const nodeMap = new Map<string, string>(); // mermaid id → editor node id
  let nodeIdCounter = 0;

  // 匹配节点: id[文本] / id{文本} / id(文本) / id((文本))
  const nodePatterns = [
    { regex: /([A-Za-z_]\w*)\s*\[([^\]]*)\]/g, type: 'process' },
    { regex: /([A-Za-z_]\w*)\s*\{([^}]*)\}/g, type: 'decision' },
    { regex: /([A-Za-z_]\w*)\s*\(([^)]*)\)/g, type: 'terminator' },
    { regex: /([A-Za-z_]\w*)\s*\(\(([^)]*)\)\)/g, type: 'terminator' },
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
      position: { x: 100 + (nodeIdCounter % 3) * 200, y: 100 + Math.floor(nodeIdCounter / 3) * 100 },
      data: { label, style: { ...DEFAULT_STYLE } },
      width: 120,
      height: 60,
    });
    nodeIdCounter++;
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

  return {
    title: 'Mermaid 导入',
    nodes,
    edges,
  };
}

// ── PlantUML 解析 ───────────────────────────────────────────────────────────

export function parsePlantUmlCode(code: string): ImportedGraph {
  const nodes: EditorNode[] = [];
  const edges: EditorEdge[] = [];
  const nodeMap = new Map<string, string>();
  let nodeIdCounter = 0;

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
        position: { x: 100 + (nodeIdCounter % 3) * 200, y: 100 + Math.floor(nodeIdCounter / 3) * 100 },
        data: { label: desc || label, style: { ...DEFAULT_STYLE } },
        width: 120,
        height: 60,
      });
      nodeIdCounter++;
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

  return {
    title: 'PlantUML 导入',
    nodes,
    edges,
  };
}

/**
 * 根据文件扩展名/内容识别格式并解析
 */
export async function importFile(file: File): Promise<ImportedGraph> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.vsdx')) return parseVsdx(file);
  if (name.endsWith('.mmd') || name.endsWith('.mermaid')) {
    const text = await file.text();
    return parseMermaidCode(text);
  }
  if (name.endsWith('.puml') || name.endsWith('.plantuml')) {
    const text = await file.text();
    return parsePlantUmlCode(text);
  }
  if (name.endsWith('.json') || name.endsWith('.lsd')) return parseFlowchartJson(file);
  // 兜底：尝试按 JSON 解析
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
    // 有尺寸的 shape（Visio 提供了 Width/Height）按原尺寸换算；
    // 缺尺寸的 shape（主控形状/简化保存）按标签自适应，避免小框文字溢出。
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
