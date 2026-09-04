/**
 * lsd-code · PlantUML 双向转换器（M3-2）
 *
 * 功能：
 *  - lsdToPlantUml(doc)  : LsdDocument → PlantUML activity 图文本
 *  - plantUmlToLsd(text) : PlantUML activity 图语法子集 → LsdDocument
 *
 * 支持的 PlantUML 语法子集（v1）：
 *  - 包裹：@startuml ... @enduml
 *  - 节点：:label; 或 :label as alias;（别名用于连线引用）
 *  - 起止：start（→ terminator「开始」）/ stop / end（→ terminator「结束」）
 *  - 连线：A --> B / A -> B / A --- B（无箭头）/ A -[dashed]-> B（虚线）
 *          A -[bold]-> B（粗线）/ A -->|标签| B（带标签）
 *  - 分区：partition "名称" { ... }（映射为 Page.groups）
 *  - 注释：' 行注释
 *
 * 未支持（返回错误信息）：sequenceDiagram / classDiagram / if/else 分支 /
 *  泳道 / note / 颜色样式指令。
 *
 * 形状降级：PlantUML activity 语法节点形状有限，to 方向所有节点输出为
 * 活动节点（:label as id;），terminator 不映射 start/stop 关键字（保持
 * 结构与连线显式可往返）；from 方向默认 rect，start/stop/end 生成 terminator。
 */
import type { LsdDocument, Page, Node, Edge, Group } from '../model/types';

// ── 工具 ─────────────────────────────────────────────────────────────────────

/** 将 label 中的 PlantUML 语法冲突字符替换为全角等价（; : { } '） */
export function sanitizeLabel(label: string): string {
  return label
    .replace(/\r\n/g, '\n')
    .replace(/;/g, '；')
    .replace(/:/g, '：')
    .replace(/\{/g, '｛')
    .replace(/\}/g, '｝')
    .replace(/'/g, '＇');
}

/** 节点 id → PlantUML 别名（仅字母/数字/下划线，非法字符替换为 _） */
export function plantUmlId(id: string): string {
  const safe = id.replace(/[^A-Za-z0-9_]/g, '_');
  return safe.length > 0 ? safe : '_';
}

/** 节点 id 去重映射（别名冲突时追加后缀） */
export function buildIdMap(ids: string[]): Map<string, string> {
  const map = new Map<string, string>();
  const used = new Set<string>();
  for (const id of ids) {
    const base = plantUmlId(id);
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

// ── 连线解析 ────────────────────────────────────────────────────────────────

interface RawEdge {
  from: string;
  to: string;
  label?: string;
  arrow: boolean;
  dashed: boolean;
  thick: boolean;
}

/**
 * 解析 PlantUML 连线语句。
 * 支持：A --> B / A -> B / A --- B / A -[dashed]-> B / A -[bold]-> B / A -->|标签| B
 * 节点 id 支持中文字符（PlantUML 允许中文节点引用）。
 */
export function parseEdgeLine(line: string): RawEdge | null {
 const t = line.trim();
  if (t.length === 0) return null;
  // id：字母/数字/下划线/中文
  const ID = '[A-Za-z0-9_\\u4e00-\\u9fa5]+';

  // 管道式标签：A -->|标签| B 或 A --> |标签| B
  const pipe = t.match(new RegExp(`^(${ID})\\s*(-\\[[a-z#A-Z]+\\]->|-->|->|---|\\.\\.\\.>|==>)\\s*\\|([^|]*)\\|\\s*(${ID})$`));
  if (pipe) {
    return {
      from: pipe[1],
      to: pipe[4],
      label: pipe[3].trim(),
      arrow: pipe[2].endsWith('>'),
      dashed: pipe[2].includes('dashed'),
      thick: pipe[2].includes('bold') || pipe[2].startsWith('='),
    };
  }

  // 无标签：A --> B / A -[dashed]-> B / A --- B
  const simple = t.match(new RegExp(`^(${ID})\\s*(-\\[[a-z#A-Z]+\\]->|-->|->|---|\\.\\.\\.>|==>)\\s*(${ID})$`));
  if (simple) {
    return {
      from: simple[1],
      to: simple[3],
      arrow: simple[2].endsWith('>'),
      dashed: simple[2].includes('dashed'),
      thick: simple[2].includes('bold') || simple[2].startsWith('='),
    };
  }
  return null;
}

/** 解析节点定义行：:label; 或 :label as alias;；返回 null 表示不是节点行 */
export function parseNodeLine(line: string): { label: string; alias?: string } | null {
  const t = line.trim();
  const m = t.match(/^:(.+?)\s+as\s+([A-Za-z0-9_]+);?$/);
  if (m) return { label: m[1].trim(), alias: m[2] };
  const plain = t.match(/^:(.+);$/);
  if (plain) return { label: plain[1].trim() };
  return null;
}

// ── to 方向：LsdDocument → PlantUML ─────────────────────────────────────────

export interface LsdToPlantUmlOptions {
  /** 参与导出的页面 id（默认第一个页面） */
  pageId?: string;
}

/**
 * 将 lsd 文档转换为 PlantUML activity 图文本。
 * 取单页（默认第一页）导出；形状降级为活动节点，结构与 label 无损。
 */
export function lsdToPlantUml(doc: LsdDocument, options: LsdToPlantUmlOptions = {}): string {
  const page: Page | undefined =
    doc.pages.find((p) => p.id === options.pageId) ?? doc.pages[0];
  if (!page) return '';

  const idMap = buildIdMap(page.nodes.map((n) => n.id));
  const lines: string[] = [];
  lines.push('@startuml');
  lines.push("' 由 Logic Studio 思图导出");

  // 分区（partition）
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
    lines.push(`partition "${sanitizeLabel(groupTitles.get(gid) ?? gid)}" {`);
    for (const nid of nodeIds) {
      const node = page.nodes.find((n) => n.id === nid);
      if (!node) continue;
      lines.push(`  :${sanitizeLabel(node.label)} as ${idMap.get(nid)};`);
      groupedIds.add(nid);
    }
    lines.push('}');
  }

  // 未分组节点
  for (const node of page.nodes) {
    if (groupedIds.has(node.id)) continue;
    lines.push(`:${sanitizeLabel(node.label)} as ${idMap.get(node.id)};`);
  }

  // 连线
  for (const edge of page.edges) {
    const from = idMap.get(edge.from);
    const to = idMap.get(edge.to);
    if (!from || !to) continue;
    let link: string;
    const isDashed = edge.style?.dashArray !== undefined && edge.style.dashArray !== '';
    const isThick = edge.style?.strokeWidth !== undefined && (edge.style.strokeWidth ?? 0) >= 3;
    const arrow = edge.style?.arrowhead !== 'none';
    if (isDashed) link = '-[dashed]->';
    else if (isThick) link = '-[bold]->';
    else link = arrow ? '-->' : '---';
    if (edge.label) {
      lines.push(`${from} ${link}|${sanitizeLabel(edge.label)}| ${to}`);
    } else {
      lines.push(`${from} ${link} ${to}`);
    }
  }

  lines.push('@enduml');
  return lines.join('\n');
}

// ── from 方向：PlantUML → LsdDocument ───────────────────────────────────────

export interface PlantUmlParseResult {
  document: LsdDocument | null;
  error?: string;
}

function stripComment(line: string): string {
  return line.split("'")[0];
}

/**
 * 将 PlantUML activity 图文本转换为 LsdDocument。
 * 语法不识别时返回 { document: null, error }，由调用方展示。
 */
export function plantUmlToLsd(text: string): PlantUmlParseResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => stripComment(l).trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { document: null, error: '空内容' };
  }

  // 首行必须为 @startuml
  const first = lines[0];
  if (!/^@startuml$/i.test(first)) {
    if (/^@start/.test(first)) {
      return { document: null, error: `暂不支持 ${first.trim()} 类型，M3-2 仅支持 activity 图` };
    }
    return { document: null, error: `首行应为 @startuml，实际为：${first}` };
  }

  const nodes = new Map<string, Node>();
  const edges: Array<{ from: string; to: string; label?: string; arrow: boolean; dashed: boolean; thick: boolean }> = [];
  const groups: Group[] = [];
  let groupStack: Group[] = [];
  let row = 0; // 简易布局：自上而下逐行
  const warnings: string[] = [];
  let ended = false;

  const addNode = (alias: string, label: string, type: Node['type'] = 'rect'): void => {
    if (nodes.has(alias)) return;
    nodes.set(alias, {
      id: `n_${alias}`,
      type,
      x: 0,
      y: row * 120,
      width: 120,
      height: 60,
      label,
      style: {},
    });
    row++;
    if (groupStack.length > 0) {
      const g = groupStack[groupStack.length - 1];
      if (!g.nodes.includes(`n_${alias}`)) g.nodes.push(`n_${alias}`);
    }
  };

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^@enduml$/i.test(line)) {
      ended = true;
      continue;
    }
    if (/^partition\s+/i.test(line)) {
      const m = line.match(/^partition\s+"?([^"{]+)"?\s*\{?$/);
      const name = m?.[1]?.trim() || `分区${groupStack.length + 1}`;
      const g: Group = { id: `g_${groupStack.length + 1}_${i}`, name, nodes: [] };
      groups.push(g);
      groupStack.push(g);
      continue;
    }
    if (/^\}$/.test(line)) {
      if (groupStack.length > 0) groupStack.pop();
      continue;
    }
    if (/^(start|stop|end)$/i.test(line)) {
      const kw = line.toLowerCase();
      const alias = `__${kw}__`;
      addNode(alias, kw === 'start' ? '开始' : '结束', 'terminator');
      continue;
    }
    // 连线
    const rawEdge = parseEdgeLine(line);
    if (rawEdge) {
      addNode(rawEdge.from, rawEdge.from);
      addNode(rawEdge.to, rawEdge.to);
      edges.push(rawEdge);
      continue;
    }
    // 节点定义 :label; 或 :label as alias;
    const nodeDef = parseNodeLine(line);
    if (nodeDef) {
      const alias = nodeDef.alias ?? `__node_${i}__`;
      addNode(alias, nodeDef.label);
      continue;
    }
    warnings.push(`无法识别的语句（已跳过）：${line}`);
  }

  if (!ended) {
    warnings.push('缺少 @enduml 结束标记');
  }

  // 生成页面
  const now = new Date().toISOString();
  const docId = `doc_plantuml_${Date.now().toString(36)}`;
  const page: Page = {
    id: 'page1',
    name: '从 PlantUML 导入',
    nodes: [...nodes.values()],
    edges: edges.map((e, idx) => {
      const style: Edge['style'] = {};
      if (e.dashed) style.dashArray = '5,5';
      if (e.thick) style.strokeWidth = 3;
      style.arrowhead = e.arrow ? 'classic' : 'none';
      return {
        id: `e_${idx}`,
        from: `n_${e.from}`,
        to: `n_${e.to}`,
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
      name: '从 PlantUML 导入',
      description: '来源 PlantUML activity 图',
      createdAt: now,
      updatedAt: now,
    },
    pages: [page],
    settings: { theme: 'light', snapToGrid: true },
  };

  return { document };
}

// ── 主入口 ───────────────────────────────────────────────────────────────────

export interface PlantUmlConverter {
  toPlantUml: (doc: LsdDocument, options?: LsdToPlantUmlOptions) => string;
  fromPlantUml: (text: string) => PlantUmlParseResult;
}

export const plantUmlConverter: PlantUmlConverter = {
  toPlantUml: lsdToPlantUml,
  fromPlantUml: plantUmlToLsd,
};
