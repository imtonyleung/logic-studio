/**
 * lsd-kernel · 跨页子流程命令（2.4.1）
 *
 * CreateSubflowCommand：将源页中选中的一组节点"提炼"为一个子流程：
 * - 生成一个新页面（子页），搬入选中节点的深拷贝（ID 全部重生成）
 * - 选中节点之间的内部连线搬入子页（端点重映射）
 * - 源页中原位留下一个 predefinedProcess 子流程节点（data.targetPageId 指向子页）
 * - 进出边吸附：源页中一端在被搬走节点上的连线，改接到子流程节点上
 * - 图层/分组引用清理
 *
 * 子页面生命周期通过 onPageRegistered / onPageUnregistered 回调交由
 * CommandHistory（registerPage/unregisterPage）驱动，保证 undo/redo
 * 时文档页面集合与画布内容同步回滚。
 */
import type { Command } from './types';
import type { Page, Node, Edge } from '../model/types';

function genId(prefix: 'n_' | 'e_' | 'p_'): string {
  const rnd =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}${rnd}`;
}

function clonePage(page: Page): Page {
  return JSON.parse(JSON.stringify(page)) as Page;
}

function cloneNode(n: Node): Node {
  return JSON.parse(JSON.stringify(n)) as Node;
}

function cloneEdge(e: Edge): Edge {
  return JSON.parse(JSON.stringify(e)) as Edge;
}

export interface CreateSubflowCommandOptions {
  /** 源页中要搬移进子流程的节点 ID */
  nodeIds: string[];
  /** 子流程名称（子页面名 + 子流程节点标签） */
  subflowName: string;
  /** 子页 ID（可选，默认自动生成） */
  pageId?: string;
  /** 子页创建/重新注册回调（execute/redo 时调用） */
  onPageRegistered?: (page: Page) => void;
  /** 子页注销回调（undo 时调用） */
  onPageUnregistered?: (pageId: string) => void;
}

/** 子流程节点样式：沿用源节点风格 + 紫色描边区分跨页跳转 */
const SUBFLOW_ACCENT = '#7C3AED';

export class CreateSubflowCommand implements Command {
  readonly id = 'create-subflow';
  readonly label: string;
  private applied = false;
  /** 执行前的源页状态（undo 恢复用） */
  private sourceBefore: Page | null = null;
  /** 执行后的源页状态（redo 恢复用） */
  private sourceAfter: Page | null = null;
  /** 子流程页面（redo 重新注册用） */
  private childPage: Page | null = null;
  private childNodeId = '';

  constructor(private opts: CreateSubflowCommandOptions, label = '创建子流程') {
    this.label = label;
  }

  execute(sourcePage: Page): boolean {
    const { nodeIds } = this.opts;
    if (nodeIds.length === 0) return false;

    if (!this.applied) {
      // 首次执行：捕获旧态并构建子页
      this.sourceBefore = clonePage(sourcePage);
      const selected = sourcePage.nodes.filter((n) => nodeIds.includes(n.id));
      if (selected.length === 0) return false;
      if (!this.build(sourcePage, selected)) return false;
      this.applied = true;
      return true;
    }

    // redo：恢复"创建后"的源页状态 + 重新注册子页
    if (this.sourceAfter) Object.assign(sourcePage, clonePage(this.sourceAfter));
    if (this.childPage) this.opts.onPageRegistered?.(this.childPage);
    return true;
  }

  undo(sourcePage: Page): void {
    if (!this.applied) return;
    // 恢复创建前的源页（节点/连线/图层/分组全部还原）
    if (this.sourceBefore) Object.assign(sourcePage, clonePage(this.sourceBefore));
    if (this.childPage) this.opts.onPageUnregistered?.(this.childPage.id);
  }

  /** 显式 redo（applied 已为 true → 走 redo 分支恢复创建后状态） */
  redo(page: Page): void {
    this.execute(page);
  }

  /** 构建子页并改造源页。返回 false 表示无可搬移内容 */
  private build(sourcePage: Page, selected: Node[]): boolean {
    const selectedIds = new Set(selected.map((n) => n.id));
    const pageId = this.opts.pageId ?? genId('p_');

    // 子流程节点 ID 与位置（包围盒中心）
    this.childNodeId = genId('n_');
    const minX = Math.min(...selected.map((n) => n.x));
    const minY = Math.min(...selected.map((n) => n.y));
    const maxX = Math.max(...selected.map((n) => n.x + n.width));
    const maxY = Math.max(...selected.map((n) => n.y + n.height));
    const w = Math.max(160, maxX - minX);
    const h = Math.max(90, maxY - minY);

    // 子页：节点深拷贝 + ID 重生成，内部边搬入
    const idMap = new Map<string, string>();
    const childNodes: Node[] = selected.map((n) => {
      const newId = genId('n_');
      idMap.set(n.id, newId);
      return { ...cloneNode(n), id: newId };
    });

    const childEdges: Edge[] = [];
    const newSourceEdges: Edge[] = [];
    for (const e of sourcePage.edges) {
      const fromIn = selectedIds.has(e.from);
      const toIn = selectedIds.has(e.to);
      if (fromIn && toIn) {
        // 内部边 → 搬入子页（端点重映射，ID 重生成）
        childEdges.push({
          ...cloneEdge(e),
          id: genId('e_'),
          from: idMap.get(e.from)!,
          to: idMap.get(e.to)!,
        });
      } else if (fromIn || toIn) {
        // 外部边 → 吸附到子流程节点，清掉指向已删除节点的端口引用
        const absorbed: Edge = {
          ...cloneEdge(e),
          from: fromIn ? this.childNodeId : e.from,
          to: toIn ? this.childNodeId : e.to,
        };
        if (fromIn) {
          delete absorbed.fromPort;
          delete absorbed.sourceHandle;
        }
        if (toIn) {
          delete absorbed.toPort;
          delete absorbed.targetHandle;
        }
        newSourceEdges.push(absorbed);
      } else {
        newSourceEdges.push(cloneEdge(e));
      }
    }

    // 源页：移除搬走节点 + 留下子流程节点
    const anchorStyle = { ...(selected[0]?.style ?? {}) };
    sourcePage.nodes = [
      ...sourcePage.nodes.filter((n) => !selectedIds.has(n.id)),
      {
        id: this.childNodeId,
        type: 'predefinedProcess',
        x: minX + (maxX - minX) / 2 - w / 2,
        y: minY + (maxY - minY) / 2 - h / 2,
        width: w,
        height: h,
        label: this.opts.subflowName,
        style: { ...anchorStyle, strokeColor: SUBFLOW_ACCENT, strokeWidth: anchorStyle.strokeWidth ?? 1.5 },
        data: {
          targetPageId: pageId,
          subflow: true,
          sourceNodeIds: [...selectedIds],
        },
      },
    ];
    sourcePage.edges = newSourceEdges;

    // 图层/分组引用清理
    if (sourcePage.groups) {
      sourcePage.groups.forEach((g) => {
        g.nodes = g.nodes.filter((id) => !selectedIds.has(id));
      });
    }
    if (sourcePage.layers) {
      sourcePage.layers.forEach((l) => {
        l.nodes = l.nodes.filter((id) => !selectedIds.has(id));
      });
    }

    // 子页对象（ID 已定，供 data.targetPageId 引用）
    const child: Page = {
      id: pageId,
      name: this.opts.subflowName,
      nodes: childNodes,
      edges: childEdges,
      groups: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      background: sourcePage.background,
      grid: sourcePage.grid,
    };
    this.childPage = child;

    // 记录"创建后"源页状态供 redo
    this.sourceAfter = clonePage(sourcePage);

    this.opts.onPageRegistered?.(child);
    return true;
  }
}
