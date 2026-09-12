/**
 * lsd-kernel · 文档操作命令集
 *
 * 全部命令就地修改活动页（Page 引用），并在 execute 时捕获撤销所需的旧值，
 * 保证 undo 幂等、redo 可重复执行。
 */
import type {
  Node, NodeType, NodeStyle, Edge, EdgeStyle, Page,
} from '../model/types';
import type { Command } from './types';

/* ── 工具 ─────────────────────────────────────────────── */

function genId(prefix: 'n_' | 'e_'): string {
  return `${prefix}${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

/** 捕获目标对象上 patch 涉及键的旧值（统一类型以避免索引签名联合问题） */
function captureOld<T extends object>(target: T, patch: Partial<T>): Partial<T> {
  const old: Partial<T> = {};
  for (const key of Object.keys(patch) as (keyof T)[]) {
    old[key] = target[key];
  }
  return old;
}

function findNode(page: Page, id: string): Node | undefined {
  return page.nodes.find((n) => n.id === id);
}
function findEdge(page: Page, id: string): Edge | undefined {
  return page.edges.find((e) => e.id === id);
}

const DEFAULT_NODE_STYLE: NodeStyle = {
  fillColor: '#ffffff',
  strokeColor: '#2563eb',
  strokeWidth: 1.5,
  fontSize: 13,
  textAlign: 'center',
  textWrap: true,
};

const DEFAULT_EDGE_STYLE: EdgeStyle = {
  strokeColor: '#64748b',
  strokeWidth: 1.5,
  arrowhead: 'classic',
};

/** 创建节点（用于添加与复制） */
export function createNode(
  partial: Partial<Node> & { id?: string; type: NodeType; x: number; y: number },
): Node {
  const id = partial.id ?? genId('n_');
  return {
    id,
    type: partial.type,
    x: partial.x,
    y: partial.y,
    width: partial.width ?? 120,
    height: partial.height ?? 60,
    label: partial.label ?? '',
    style: { ...DEFAULT_NODE_STYLE, ...(partial.style ?? {}) },
    ...(partial.data !== undefined ? { data: partial.data } : {}),
    ...(partial.ports !== undefined ? { ports: partial.ports } : {}),
    ...(partial.zIndex !== undefined ? { zIndex: partial.zIndex } : {}),
    ...(partial.rotation !== undefined ? { rotation: partial.rotation } : {}),
    ...(partial.children !== undefined ? { children: partial.children } : {}),
    ...(partial.collapsed !== undefined ? { collapsed: partial.collapsed } : {}),
    ...(partial.labelPosition !== undefined ? { labelPosition: partial.labelPosition } : {}),
    ...(partial.lane !== undefined ? { lane: partial.lane } : {}),
    ...(partial.col !== undefined ? { col: partial.col } : {}),
  };
}

/** 创建连线（默认正交布线：对齐→直线、错位→折线，符合 Archify 风格） */
export function createEdge(
  partial: Partial<Edge> & { id?: string; from: string; to: string },
): Edge {
  const id = partial.id ?? genId('e_');
  return {
    id,
    from: partial.from,
    to: partial.to,
    style: { ...DEFAULT_EDGE_STYLE, ...(partial.style ?? {}) },
    lineType: partial.lineType ?? 'orthogonal',
    ...(partial.label !== undefined ? { label: partial.label } : {}),
    ...(partial.type !== undefined ? { type: partial.type } : {}),
    ...(partial.points !== undefined ? { points: partial.points } : {}),
    ...(partial.animated !== undefined ? { animated: partial.animated } : {}),
    ...(partial.order !== undefined ? { order: partial.order } : {}),
    ...(partial.fromPort !== undefined ? { fromPort: partial.fromPort } : {}),
    ...(partial.toPort !== undefined ? { toPort: partial.toPort } : {}),
    ...(partial.sourceHandle !== undefined ? { sourceHandle: partial.sourceHandle } : {}),
    ...(partial.targetHandle !== undefined ? { targetHandle: partial.targetHandle } : {}),
  };
}

/* ── 节点命令 ─────────────────────────────────────────── */

export class AddNodeCommand implements Command {
  readonly id = 'add-node';
  readonly label: string;
  constructor(private node: Node, label = '添加节点') {
    this.label = label;
  }
  execute(page: Page): boolean {
    if (findNode(page, this.node.id)) return false;
    page.nodes.push(this.node);
    return true;
  }
  undo(page: Page): void {
    page.nodes = page.nodes.filter((n) => n.id !== this.node.id);
  }
}

export class RemoveNodeCommand implements Command {
  readonly id = 'remove-node';
  readonly label: string;
  private node: Node | null = null;
  private removedEdges: Edge[] = [];
  constructor(private nodeId: string, label = '删除节点') {
    this.label = label;
  }
  execute(page: Page): boolean {
    const n = findNode(page, this.nodeId);
    if (!n) return false;
    this.node = JSON.parse(JSON.stringify(n)) as Node;
    page.nodes = page.nodes.filter((x) => x.id !== this.nodeId);
    this.removedEdges = page.edges.filter((e) => e.from === this.nodeId || e.to === this.nodeId);
    page.edges = page.edges.filter((e) => e.from !== this.nodeId && e.to !== this.nodeId);
    if (page.groups) {
      page.groups.forEach((g) => {
        g.nodes = g.nodes.filter((id) => id !== this.nodeId);
      });
    }
    return true;
  }
  undo(page: Page): void {
    if (!this.node) return;
    page.nodes.push(this.node);
    if (this.removedEdges.length > 0) page.edges.push(...this.removedEdges);
    this.node = null;
    this.removedEdges = [];
  }
}

export type NodePatch = Partial<Pick<Node, 'x' | 'y' | 'width' | 'height' | 'label' | 'zIndex' | 'rotation' | 'collapsed' | 'lane' | 'col' | 'data'>>;

export class UpdateNodeCommand implements Command {
  readonly id = 'update-node';
  readonly label: string;
  private old: NodePatch | null = null;
  private nodeId: string;
  private patch: NodePatch;
  constructor(nodeId: string, patch: NodePatch, label = '更新节点') {
    this.nodeId = nodeId;
    this.patch = patch;
    this.label = label;
  }
  execute(page: Page): boolean {
    const n = findNode(page, this.nodeId);
    if (!n) return false;
    this.old = captureOld(n, this.patch) as NodePatch;
    Object.assign(n, this.patch);
    return true;
  }
  undo(page: Page): void {
    const n = findNode(page, this.nodeId);
    if (n && this.old) Object.assign(n, this.old);
  }
  canMergeWith(next: Command): boolean {
    return next instanceof UpdateNodeCommand && next.nodeId === this.nodeId;
  }
  merge(next: Command): void {
    this.patch = { ...this.patch, ...(next as UpdateNodeCommand).patch };
  }
}

export class UpdateNodeStyleCommand implements Command {
  readonly id = 'update-node-style';
  readonly label: string;
  private old: NodeStyle = {};
  private nodeId: string;
  private stylePatch: NodeStyle;
  constructor(nodeId: string, stylePatch: NodeStyle, label = '更新样式') {
    this.nodeId = nodeId;
    this.stylePatch = stylePatch;
    this.label = label;
  }
  execute(page: Page): boolean {
    const n = findNode(page, this.nodeId);
    if (!n) return false;
    this.old = captureOld(n.style, this.stylePatch) as NodeStyle;
    Object.assign(n.style, this.stylePatch);
    return true;
  }
  undo(page: Page): void {
    const n = findNode(page, this.nodeId);
    if (n) Object.assign(n.style, this.old);
  }
  canMergeWith(next: Command): boolean {
    return next instanceof UpdateNodeStyleCommand && next.nodeId === this.nodeId;
  }
  merge(next: Command): void {
    this.stylePatch = { ...this.stylePatch, ...(next as UpdateNodeStyleCommand).stylePatch };
  }
}

/* ── 连线命令 ─────────────────────────────────────────── */

export class AddEdgeCommand implements Command {
  readonly id = 'add-edge';
  readonly label: string;
  constructor(private edge: Edge, label = '添加连线') {
    this.label = label;
  }
  execute(page: Page): boolean {
    if (findEdge(page, this.edge.id)) return false;
    page.edges.push(this.edge);
    return true;
  }
  undo(page: Page): void {
    page.edges = page.edges.filter((e) => e.id !== this.edge.id);
  }
}

export class RemoveEdgeCommand implements Command {
  readonly id = 'remove-edge';
  readonly label: string;
  private edge: Edge | null = null;
  constructor(private edgeId: string, label = '删除连线') {
    this.label = label;
  }
  execute(page: Page): boolean {
    const e = findEdge(page, this.edgeId);
    if (!e) return false;
    this.edge = JSON.parse(JSON.stringify(e)) as Edge;
    page.edges = page.edges.filter((x) => x.id !== this.edgeId);
    return true;
  }
  undo(page: Page): void {
    if (this.edge) {
      page.edges.push(this.edge);
      this.edge = null;
    }
  }
}

export type EdgePatch = Partial<Pick<Edge, 'label' | 'style' | 'type' | 'lineType' | 'points' | 'animated' | 'order' | 'fromPort' | 'toPort' | 'sourceHandle' | 'targetHandle' | 'labelPosition'>>;

export class UpdateEdgeCommand implements Command {
  readonly id = 'update-edge';
  readonly label: string;
  private old: EdgePatch | null = null;
  private edgeId: string;
  private patch: EdgePatch;
  constructor(edgeId: string, patch: EdgePatch, label = '更新连线') {
    this.edgeId = edgeId;
    this.patch = patch;
    this.label = label;
  }
  execute(page: Page): boolean {
    const e = findEdge(page, this.edgeId);
    if (!e) return false;
    this.old = captureOld(e, this.patch) as EdgePatch;
    // style 深合并：只覆盖 patch 涉及的键，保留其余样式
    if (this.patch.style) {
      e.style = { ...e.style, ...this.patch.style };
    }
    const { style: _style, ...rest } = this.patch;
    Object.assign(e, rest);
    return true;
  }
  undo(page: Page): void {
    const e = findEdge(page, this.edgeId);
    if (!e || !this.old) return;
    if (this.old.style) {
      e.style = { ...e.style, ...this.old.style };
    }
    const { style: _style, ...rest } = this.old;
    Object.assign(e, rest);
  }
  canMergeWith(next: Command): boolean {
    return next instanceof UpdateEdgeCommand && next.edgeId === this.edgeId;
  }
  merge(next: Command): void {
    this.patch = { ...this.patch, ...(next as UpdateEdgeCommand).patch };
  }
}

/* ── 页面命令 ─────────────────────────────────────────── */

export type PagePatch = Partial<Pick<Page, 'name' | 'background' | 'grid' | 'viewport' | 'layers' | 'groups'>>;

export class UpdatePageCommand implements Command {
  readonly id = 'update-page';
  readonly label: string;
  private old: PagePatch | null = null;
  private patch: PagePatch;
  constructor(patch: PagePatch, label = '更新页面设置') {
    this.patch = patch;
    this.label = label;
  }
  execute(page: Page): boolean {
    this.old = captureOld(page, this.patch) as PagePatch;
    Object.assign(page, this.patch);
    return true;
  }
  undo(page: Page): void {
    if (this.old) Object.assign(page, this.old);
  }
  canMergeWith(next: Command): boolean {
    return next instanceof UpdatePageCommand;
  }
  merge(next: Command): void {
    this.patch = { ...this.patch, ...(next as UpdatePageCommand).patch };
  }
}
