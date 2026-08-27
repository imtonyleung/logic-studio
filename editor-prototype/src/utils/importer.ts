/**
 * 导入解析器 — 支持自有 .lsd 与 Visio .vsdx 两种格式
 * 输出统一为 React Flow 可用的 { nodes, edges }
 */
import { unzipSync, strFromU8 } from 'fflate';
import type { EditorNode, EditorEdge, NodeType } from '../types/flowchart';

export interface ImportedGraph {
  title: string;
  nodes: EditorNode[];
  edges: EditorEdge[];
}

const DEFAULT_STYLE = { fillColor: '#3B82F6', strokeColor: '#1e293b', strokeWidth: 2, fontSize: 14 };

/**
 * 根据文件扩展名/内容识别格式并解析
 */
export async function importFile(file: File): Promise<ImportedGraph> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.vsdx')) return parseVsdx(file);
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
    const width = num(cells.get('Width')) || 1;
    const height = num(cells.get('Height')) || 0.5;
    const label = shapeText(shape, ns) || cells.get('Label') || `形状 ${id}`;
    const nameU = shape.getAttribute('NameU') || '';

    // Visio 单位是英寸，转为屏幕像素（1in = 72px，居中偏移）
    const scale = 72;
    nodeMap.set(id, {
      id,
      type: mapVisioType(nameU, label),
      position: { x: pinX * scale - (width * scale) / 2, y: pinY * scale - (height * scale) / 2 },
      data: { label, style: mapVisioStyle(nameU) },
      width: width * scale,
      height: height * scale,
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
