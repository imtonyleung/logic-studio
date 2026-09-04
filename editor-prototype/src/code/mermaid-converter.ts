/**
 * lsd-code · Mermaid 双向转换器（M3-1）
 *
 * 功能：
 *  - lsdToMermaid(doc)   : LsdDocument → Mermaid flowchart 文本
 *  - mermaidToLsd(text)  : Mermaid flowchart 语法子集 → LsdDocument
 *
 * 支持的 Mermaid 语法子集（v1）：
 *  - 方向声明：flowchart TD / TB / BT / LR / RL
 *  - 节点形状：A / A["文本"] / A((圆)) / A{菱形} / A[/斜六边形/]
 *  - 连线：A-->B / A---B / A-.->B / A==>B / A-- 标签 -->B / A-->|标签|B
 *  - 子图：subgraph 名称 [标题] ... end（映射为 Page.groups）
 *  - 注释：%% 行注释
 *
 * 未支持（返回错误信息）：sequenceDiagram / stateDiagram-v2 / classDef /
 *  id 别名与特殊字符（空格、括号等需用引号包裹的节点 id）。
 *
 * 跨页子流程节点（predefinedProcess + data.targetPageId）在 to 方向降级为
 * 普通节点（保留 label 与紫色描边），from 方向不产生子流程节点。
 */
import type { LsdDocument, Page, Node, Edge, Group } from '../model/types';

// ── 工具 ─────────────────────────────────────────────────────────────────────

/** 将 label 转义为 Mermaid 双引号字符串（换行 → \n 字面量，引号转义） */
export function escapeLabel(label: string): string {
  return label
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r\n/g, '\n')
    .replace(/\n/g, '\\n');
}

/** 将 Mermaid 双引号字符串还原为 label（\n → 换行，\" → "，\\ → \） */
export function unescapeLabel(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length) {
      const n = s[i + 1];
      if (n === 'n') { out += '\n'; i++; continue; }
      if (n === 't') { out += '\t'; i++; continue; }
      out += n; i++; continue;
    }
    out += c;
  }
  return out;
}

/** 节点 id → Mermaid 安全 id（仅字母/数字/下划线，非法字符替换为 _） */
export function mermaidId(id: string): string {
  const safe = id.replace(/[^A-Za-z0-9_]/g, '_');
  return safe.length > 0 ? safe : '_';
}

/** 节点 id 去重映射（Mermaid id 冲突时追加后缀） */
export function buildIdMap(ids: string[]): Map<string, string> {
  const map = new Map<string, string>();
  const used = new Set<string>();
  for (const id of ids) {
    const base = mermaidId(id);
    let candidate = base;
    let i = 1;
    while (used.has(candidate)) {
      candidate = `${base}_${i++}`;
    }
    used.add(candidate);
    map.set(id, candidate);
  }
  return map;
}

// ── 形状映射 ────────────────────────────────────────────────────────────────

/** lsd 节点形状 → Mermaid 节点形状标记（含引号包装的 label） */
export function nodeShapeToMermaid(type: Node['type'], label: string): string {
  const safe = `"${escapeLabel(label)}"`;
  switch (type) {
    case 'diamond':
    case 'decision':
      return `{${safe}}`;
    case 'circle':
    case 'actor':
      return `((${safe}))`;
    case 'hexagon':
    case 'cloud':
      return `[/${safe}/]`;
    case 'cylinder':
    case 'database':
      return `[(${safe})]`;
    case 'terminator':
    case 'roundRect':
      return `(${safe})`;
    default:
      return `[${safe}]`;
  }
}

/** 从 Mermaid 节点定义文本推断 lsd 节点形状（按最特定到最通用的顺序匹配） */
export function inferShape(def: string): Node['type'] {
  const t = def.trim();
  // 顺序重要：先匹配更具体的复合形状
  if (/^\{\{/.test(t) || /^\{/.test(t)) return 'diamond';
  if (/^\(\(/.test(t)) return 'circle';
  if (/^\[\(/.test(t)) return 'cylinder';
  if (/^\(\{/.test(t)) return 'hexagon';
  if (/^\[\//.test(t)) return 'hexagon'; // [/斜六边形/]
  if (/^\/\//.test(t)) return 'hexagon';
  if (/^\/\*/.test(t)) return 'hexagon';
  if (/^\//.test(t)) return 'hexagon';
  if (/^\[/.test(t)) return 'rect';
  if (/^\(/.test(t)) return 'roundRect';
  return 'rect';
}

/** 从 Mermaid 节点定义文本提取 label（去掉形状标记，双引号内原样保留） */
export function extractLabel(def: string): string {
  let t = def.trim();
  // 去除形状前缀符号（先匹配更具体的复合前缀）
  t = t
    .replace(/^\[\//, '')   // [/ 六边形开头
    .replace(/^\{\{/, '')
    .replace(/^\{/, '')
    .replace(/^\(\{/, '')
    .replace(/^\(\(/, '')
    .replace(/^\[\(/, '')
    .replace(/^\[/, '')
    .replace(/^\/\//, '')
    .replace(/^\/\*/, '')
    .replace(/^\(/, '');
  // 去除形状后缀符号
  t = t
    .replace(/\/\]$/, '')   // /] 六边形结尾
    .replace(/\}\}$/, '')
    .replace(/\}$/, '')
    .replace(/\)\]$/, '')
    .replace(/\)\)$/, '')
    .replace(/\]$/, '')
    .replace(/\/\/$/, '')
    .replace(/\*\/$/, '')
    .replace(/\)$/, '');
  // 双引号包裹 → 还原
  if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) {
    return unescapeLabel(t.slice(1, -1));
  }
  return t;
}

/** 解析节点定义：返回 { id, type, label }；label 为空时回退为 id */
export function parseNodeDef(def: string): { id: string; type: Node['type']; label: string } {
  let t = def.trim();
  // 形态：id 或 id[形状]
  const shapeStart = t.search(/[\[({]/);
  if (shapeStart === -1) {
    return { id: t, type: 'rect', label: t };
  }
  const id = t.slice(0, shapeStart).trim();
  const shapeDef = t.slice(shapeStart);
  const type = inferShape(shapeDef);
  const label = extractLabel(shapeDef) || id;
  return { id, type, label };
}

// ── 连线解析 ────────────────────────────────────────────────────────────────

interface RawEdge {
  from: string;
  to: string;
  /** 源节点原始定义文本（含形状），用于创建节点时保留类型 */
  fromDef?: string;
  /** 目标节点原始定义文本（含形状） */
  toDef?: string;
  label?: string;
  arrow: boolean;
  dashed: boolean;
  thick: boolean;
}

/**
 * 解析 Mermaid 连线语句。
 * 支持：A-->B / A---B / A-.->B / A==>B / A-- 标签 -->B / A-->|标签|B，
 * 以及节点带形状定义：A["开始"] --> B{判断}
 */
export function parseEdgeLine(line: string): RawEdge | null {
  const t = line.trim();
  if (t.length === 0) return null;

  // 管道式标签：A-->|标签|B 或 A -->|标签| B（先处理，避免 | 干扰后续定位）
  const pipe = t.match(/^(.+?)\s*(-\.->|\.\.->|==>|--[->]?)\s*\|([^|]*)\|\s*(.+)$/);
  if (pipe) {
    const fromNode = parseNodeDef(pipe[1]);
    const toNode = parseNodeDef(pipe[4]);
    if (!fromNode.id || !toNode.id) return null;
    return {
      from: fromNode.id,
      to: toNode.id,
      fromDef: pipe[1],
      toDef: pipe[4],
      label: pipe[3],
      arrow: pipe[2].endsWith('>'),
      dashed: pipe[2].startsWith('.') || pipe[2].includes('.'),
      thick: pipe[2].startsWith('='),
    };
  }

  // 定位所有操作符位置
  const opRe = /\.\.->|-\.->|==>|--[->]?/g;
  const ops: Array<{ index: number; op: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = opRe.exec(t)) !== null) {
    ops.push({ index: m.index, op: m[0] });
  }
  if (ops.length === 0) return null;

  // 单操作符：无标签边（A-->B / A["x"] -.-> B{判断}）
  if (ops.length === 1) {
    const { index, op } = ops[0];
    const left = t.slice(0, index).trim();
    const right = t.slice(index + op.length).trim();
    const fromNode = parseNodeDef(left);
    const toNode = parseNodeDef(right);
    if (!fromNode.id || !toNode.id) return null;
    return {
      from: fromNode.id,
      to: toNode.id,
      fromDef: left,
      toDef: right,
      arrow: op.endsWith('>'),
      dashed: op.startsWith('.') || op.includes('.'),
      thick: op.startsWith('='),
    };
  }

  // 双操作符：中缀式标签（A-- 标签 -->B）
  if (ops.length === 2) {
    const [first, second] = ops;
    const left = t.slice(0, first.index).trim();
    const label = t.slice(first.index + first.op.length, second.index).trim();
    const right = t.slice(second.index + second.op.length).trim();
    const fromNode = parseNodeDef(left);
    const toNode = parseNodeDef(right);
    if (!fromNode.id || !toNode.id) return null;
    return {
      from: fromNode.id,
      to: toNode.id,
      fromDef: left,
      toDef: right,
      label: label || undefined,
      arrow: first.op.endsWith('>') || second.op.endsWith('>'),
      dashed: first.op.includes('.') || second.op.includes('.'),
      thick: first.op.startsWith('=') || second.op.startsWith('='),
    };
  }

  return null;
}

// ── to 方向：LsdDocument → Mermaid ──────────────────────────────────────────

export interface LsdToMermaidOptions {
  /** 参与导出的页面 id（默认第一个页面） */
  pageId?: string;
  /** 输出方向（默认 TD） */
  direction?: 'TD' | 'TB' | 'BT' | 'LR' | 'RL';
}

/**
 * 将 lsd 文档转换为 Mermaid flowchart 文本。
 * 取单页（默认第一页）导出；跨页子流程节点降级为普通节点。
 */
export function lsdToMermaid(doc: LsdDocument, options: LsdToMermaidOptions = {}): string {
  const page: Page | undefined =
    doc.pages.find((p) => p.id === options.pageId) ?? doc.pages[0];
  if (!page) return '';

  const dir = options.direction ?? 'TD';
  const idMap = buildIdMap(page.nodes.map((n) => n.id));
  const lines: string[] = [];
  lines.push(`flowchart ${dir}`);
  lines.push('  %% 由 Logic Studio 思图导出');

  // 分组（subgraph）
  const groupMap = new Map<string, Set<string>>();
  const groupTitles = new Map<string, string>();
  const groupOrder = new Map<string, number>();
  page.groups?.forEach((g, idx) => {
    groupMap.set(g.id, new Set(g.nodes));
    groupTitles.set(g.id, g.name);
    groupOrder.set(g.id, idx);
  });

  const groupedIds = new Set<string>();
  const orderedGroups = [...groupMap.keys()].sort(
    (a, b) => (groupOrder.get(a) ?? 0) - (groupOrder.get(b) ?? 0),
  );
  for (const gid of orderedGroups) {
    const nodeIds = groupMap.get(gid)!;
    if (nodeIds.size === 0) continue;
    lines.push(`  subgraph ${mermaidId(gid)}["${escapeLabel(groupTitles.get(gid) ?? gid)}"]`);
    for (const nid of nodeIds) {
      const node = page.nodes.find((n) => n.id === nid);
      if (!node) continue;
      lines.push(`    ${idMap.get(nid)}${nodeShapeToMermaid(node.type, node.label)}`);
      groupedIds.add(nid);
    }
    lines.push('  end');
  }

  // 未分组节点
  for (const node of page.nodes) {
    if (groupedIds.has(node.id)) continue;
    lines.push(`  ${idMap.get(node.id)}${nodeShapeToMermaid(node.type, node.label)}`);
  }

  // 连线
  for (const edge of page.edges) {
    const from = idMap.get(edge.from);
    const to = idMap.get(edge.to);
    if (!from || !to) continue;
    let link: string;
    const isDashed = edge.style?.dashArray !== undefined && edge.style.dashArray !== '';
    const isThick = edge.style?.strokeWidth !== undefined && (edge.style.strokeWidth ?? 0) >= 3;
    if (isDashed) link = '-.->';
    else if (isThick) link = '==>';
    else link = '-->';
    if (edge.label) {
      lines.push(`  ${from}-- "${escapeLabel(edge.label)}" -->${to}`);
    } else {
      lines.push(`  ${from}${link}${to}`);
    }
  }

  return lines.join('\n');
}

// ── from 方向：Mermaid → LsdDocument ─────────────────────────────────────────

export interface MermaidParseResult {
  document: LsdDocument | null;
  error?: string;
}

function stripComment(line: string): string {
  return line.split('%%')[0];
}

/** Mermaid 节点 id → lsd 节点 id（幂等：已带 n_ 前缀则不叠加） */
function lsdNodeId(id: string): string {
  return id.startsWith('n_') ? id : `n_${id}`;
}

/**
 * 将 Mermaid flowchart 文本转换为 LsdDocument。
 * 语法不识别时返回 { document: null, error }，由调用方展示。
 */
export function mermaidToLsd(text: string): MermaidParseResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => stripComment(l).trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { document: null, error: '空内容' };
  }

  // 首行必须为 flowchart 方向声明
  const first = lines[0];
  const dirMatch = first.match(/^flowchart\s+(TD|TB|BT|LR|RL)$/i);
  if (!dirMatch) {
    if (/^(sequenceDiagram|stateDiagram|classDiagram|graph)/i.test(first)) {
      return {
        document: null,
        error: `暂不支持 ${first.split(/\s+/)[0]} 类型，M3-1 仅支持 flowchart`,
      };
    }
    return { document: null, error: `首行应为 flowchart 方向声明（TD/TB/BT/LR/RL），实际为：${first}` };
  }
  const direction = dirMatch[1].toUpperCase();

  const nodes = new Map<string, Node>();
  const edges: Array<RawEdge> = [];
  const groups: Group[] = [];
  let groupStack: Group[] = [];
  let row = 0; // 简易布局：自上而下逐行
  const warnings: string[] = [];

  const ensureNode = (id: string, def?: string): void => {
    if (nodes.has(id)) return;
    const parsed = def ? parseNodeDef(def) : { id, type: 'rect' as Node['type'], label: id };
    // 幂等：id 已带 n_ 前缀（如 lsd 往返）则不叠加，否则按 lsd 约定加前缀
    nodes.set(id, {
      id: lsdNodeId(id),
      type: parsed.type,
      x: 0,
      y: row * 120,
      width: 120,
      height: 60,
      label: parsed.label,
      style: {},
    });
    row++;
  };

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^subgraph\s+/i.test(line)) {
      // subgraph id["标题"] 或 subgraph 标题
      const m = line.match(/^subgraph\s+([A-Za-z0-9_]+)\s*(?:\["((?:[^"\\]|\\.)*)"\])?\s*(.*)$/i);
      const rawId = m?.[1] ?? `g${groupStack.length + 1}_${i}`;
      const rawTitle = m?.[2] !== undefined ? unescapeLabel(m[2]) : (m?.[3]?.trim() || rawId);
      const g: Group = { id: `g_${rawId}`, name: rawTitle, nodes: [] };
      groups.push(g);
      groupStack.push(g);
      continue;
    }
    if (/^end$/i.test(line)) {
      if (groupStack.length > 0) groupStack.pop();
      continue;
    }
    if (/^(classDef|style|linkStyle|class)\b/i.test(line)) {
      warnings.push(`已忽略样式语句：${line}`);
      continue;
    }
    // 连线
    const rawEdge = parseEdgeLine(line);
    if (rawEdge) {
      ensureNode(rawEdge.from, rawEdge.fromDef);
      ensureNode(rawEdge.to, rawEdge.toDef);
      edges.push(rawEdge);
      // 记录所属分组
      if (groupStack.length > 0) {
        const g = groupStack[groupStack.length - 1];
        const f = lsdNodeId(rawEdge.from);
        const t = lsdNodeId(rawEdge.to);
        if (!g.nodes.includes(f)) g.nodes.push(f);
        if (!g.nodes.includes(t)) g.nodes.push(t);
      }
      continue;
    }
    // 节点定义行（含形状）：A["开始"] 或 A{判断}
    const idPart = line.split(/[\[({]/)[0]?.trim();
    if (idPart && /^[A-Za-z0-9_]+$/.test(idPart)) {
      ensureNode(idPart, line);
      if (groupStack.length > 0) {
        const g = groupStack[groupStack.length - 1];
        const f = lsdNodeId(idPart);
        if (!g.nodes.includes(f)) g.nodes.push(f);
      }
      continue;
    }
    warnings.push(`无法识别的语句（已跳过）：${line}`);
  }

  // 生成页面
  const now = new Date().toISOString();
  const docId = `doc_mermaid_${Date.now().toString(36)}`;
  const page: Page = {
    id: 'page1',
    name: '从 Mermaid 导入',
    nodes: [...nodes.values()],
    edges: edges.map((e, idx) => {
      const style: Edge['style'] = {};
      if (e.dashed) style.dashArray = '5,5';
      if (e.thick) style.strokeWidth = 3;
      style.arrowhead = e.arrow ? 'classic' : 'none';
      return {
        id: `e_${idx}`,
        from: lsdNodeId(e.from),
        to: lsdNodeId(e.to),
        label: e.label,
        style,
        lineType: 'orthogonal' as const,
      };
    }),
    groups: groups.length > 0 ? groups : undefined,
    viewport: { x: 0, y: 0, zoom: 1 },
    background: '#ffffff',
    grid: { visible: true, size: 20 },
  };

  const document: LsdDocument = {
    schemaVersion: '1.0',
    meta: {
      id: docId,
      name: '从 Mermaid 导入',
      description: `来源 Mermaid（${direction}）`,
      createdAt: now,
      updatedAt: now,
    },
    pages: [page],
    settings: { theme: 'light', snapToGrid: true },
  };

  return { document };
}

// ── 主入口 ───────────────────────────────────────────────────────────────────

export interface MermaidConverter {
  toMermaid: (doc: LsdDocument, options?: LsdToMermaidOptions) => string;
  fromMermaid: (text: string) => MermaidParseResult;
}

export const mermaidConverter: MermaidConverter = {
  toMermaid: lsdToMermaid,
  fromMermaid: mermaidToLsd,
};
