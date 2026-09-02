/**
 * lsd-kernel · 命令历史管理器（多页面版）
 *
 * - 无限撤销/重做：undoStack + redoStack
 * - 多页面：每页独立维护 {page, basePage, undoStack, redoStack}，切页互不干扰
 * - 事务：一次 execute 接受命令数组，打包为一条可撤销单元（undo 逆序回滚）
 * - 合并策略：连续同类命令（拖拽/输入）并入上一条，一次手势 = 一条历史
 * - 折叠压缩：撤销栈超过阈值时，将最老一批命令折叠为基线快照，保证"无限历史"且内存受控
 * - 时间轴回放：暴露全量命令链与光标位置，支持 seekTo 精确回放
 *
 * 2.4.1 跨页子流程：registerPage/unregisterPage/switchPage 支撑子流程页面生命周期，
 * 每个页面拥有独立的撤销栈；execute/undo/redo 始终作用于当前活动页。
 */
import type { Page } from '../model/types';
import type { Command, HistoryEntry, HistorySnapshot, TimelineEntry } from './types';

export interface CommandHistoryOptions {
  /** 撤销栈上限，超过后触发折叠压缩 */
  maxHistory?: number;
  /** 每次折叠的条数 */
  foldBatch?: number;
}

const DEFAULT_OPTIONS: Required<CommandHistoryOptions> = {
  maxHistory: 500,
  foldBatch: 100,
};

function clonePage(page: Page): Page {
  return JSON.parse(JSON.stringify(page)) as Page;
}

/** 单页历史状态：页面引用 + 独立撤销/重做栈 + 折叠基线 */
interface PageState {
  page: Page;
  basePage: Page;
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];
}

let entrySeq = 0;

export class CommandHistory {
  private pageStates = new Map<string, PageState>();
  /** 注册顺序（页面导航/枚举依据），首个页面为根页 */
  private order: string[] = [];
  private activePageId: string;
  private version = 0;
  private listeners = new Set<(snap: HistorySnapshot) => void>();
  private opts: Required<CommandHistoryOptions>;

  constructor(page: Page, options: CommandHistoryOptions = {}) {
    this.opts = { ...DEFAULT_OPTIONS, ...options };
    this.pageStates.set(page.id, this.makeState(page));
    this.order.push(page.id);
    this.activePageId = page.id;
  }

  private makeState(page: Page): PageState {
    return { page, basePage: clonePage(page), undoStack: [], redoStack: [] };
  }

  private state(): PageState {
    const s = this.pageStates.get(this.activePageId);
    if (!s) throw new Error(`[CommandHistory] 活动页不存在: ${this.activePageId}`);
    return s;
  }

  /* ── 多页面（2.4.1 跨页子流程） ────────────────────── */

  /** 注册新页面（如创建子流程），独立空历史；已存在则忽略 */
  registerPage(page: Page): void {
    if (this.pageStates.has(page.id)) return;
    this.pageStates.set(page.id, this.makeState(page));
    this.order.push(page.id);
    this.fire();
  }

  /** 注销页面并清理其历史（如撤销创建子流程）；活动页被注销时回退到首页 */
  unregisterPage(pageId: string): void {
    if (!this.pageStates.has(pageId)) return;
    if (this.order.length <= 1) return; // 至少保留一页
    this.pageStates.delete(pageId);
    this.order = this.order.filter((id) => id !== pageId);
    if (this.activePageId === pageId) {
      this.activePageId = this.order[0]!;
    }
    this.fire();
  }

  /** 切换活动页（保留各页历史）；返回是否切换成功 */
  switchPage(pageId: string): boolean {
    if (!this.pageStates.has(pageId) || pageId === this.activePageId) return false;
    this.activePageId = pageId;
    this.fire();
    return true;
  }

  hasPage(pageId: string): boolean {
    return this.pageStates.has(pageId);
  }

  getPage(pageId: string): Page | undefined {
    return this.pageStates.get(pageId)?.page;
  }

  /** 页面 ID 列表（注册顺序，首项为根页） */
  get pageIds(): string[] {
    return [...this.order];
  }

  /** 全部页面（注册顺序，供外部重建文档） */
  getAllPages(): Page[] {
    return this.order.map((id) => this.pageStates.get(id)!.page);
  }

  /* ── 执行 ──────────────────────────────────────────── */

  /** 执行命令（单条或事务数组）。返回是否产生历史记录 */
  execute(commands: Command | Command[], label?: string): boolean {
    const state = this.state();
    const page = state.page;
    const list = Array.isArray(commands) ? commands : [commands];

    // 事务：整体执行，只有部分命令生效时按实际生效者打包
    const executed: Command[] = [];
    for (const cmd of list) {
      const changed = cmd.execute(page);
      if (changed) executed.push(cmd);
    }
    if (executed.length === 0) return false;

    // 单命令且可合并 → 并入上一条，不再新建历史
    if (executed.length === 1) {
      const top = state.undoStack[state.undoStack.length - 1];
      if (top && top.commands.length === 1 && top.commands[0].canMergeWith?.(executed[0])) {
        top.commands[0].merge!(executed[0]);
        this.foldIfNeeded(state);
        this.fire();
        return true;
      }
    }

    state.undoStack.push({
      id: `h_${++entrySeq}`,
      label: label ?? (list.length > 1 ? '批量操作' : executed[0].label),
      commands: executed,
    });
    state.redoStack = [];
    this.foldIfNeeded(state);
    this.fire();
    return true;
  }

  /* ── 撤销/重做 ─────────────────────────────────────── */

  undo(): boolean {
    const state = this.state();
    const entry = state.undoStack.pop();
    if (!entry) return false;
    if (entry.snapshot) {
      // 检查点折叠条目：整体恢复快照，保证无限撤销可回到初始状态
      Object.assign(state.page, clonePage(entry.snapshot));
    } else {
      for (let i = entry.commands.length - 1; i >= 0; i--) {
        entry.commands[i].undo(state.page);
      }
    }
    state.redoStack.push(entry);
    this.fire();
    return true;
  }

  redo(): boolean {
    const state = this.state();
    const entry = state.redoStack.pop();
    if (!entry) return false;
    for (const cmd of entry.commands) {
      if (cmd.redo) cmd.redo(state.page);
      else cmd.execute(state.page);
    }
    state.undoStack.push(entry);
    this.fire();
    return true;
  }

  /* ── 历史管理 ──────────────────────────────────────── */

  /** 清空全部历史（加载新文档时调用），切换为单一活动页 */
  reset(newPage: Page): void {
    this.pageStates.clear();
    this.order = [];
    this.pageStates.set(newPage.id, this.makeState(newPage));
    this.order.push(newPage.id);
    this.activePageId = newPage.id;
    this.fire();
  }

  get canUndo(): boolean {
    return this.state().undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.state().redoStack.length > 0;
  }
  get undoLabel(): string | null {
    const s = this.state();
    return s.undoStack.length > 0 ? s.undoStack[s.undoStack.length - 1].label : null;
  }
  get redoLabel(): string | null {
    const s = this.state();
    return s.redoStack.length > 0 ? s.redoStack[s.redoStack.length - 1].label : null;
  }
  get currentPage(): Page {
    return this.state().page;
  }

  snapshot(): HistorySnapshot {
    return {
      canUndo: this.canUndo,
      canRedo: this.canRedo,
      undoLabel: this.undoLabel,
      redoLabel: this.redoLabel,
      length: this.state().undoStack.length,
      version: this.version,
    };
  }

  /** 订阅历史变化（撤销/重做/执行/折叠/重置） */
  subscribe(listener: (snap: HistorySnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /* ── 时间轴回放 ────────────────────────────────────── */

  /** 全量时间轴（撤销区在前 + 重做区在后），index 为全局光标 */
  getTimeline(): TimelineEntry[] {
    const state = this.state();
    const entries: TimelineEntry[] = [];
    state.undoStack.forEach((e, i) => entries.push({ index: i, label: e.label, side: 'undo' }));
    state.redoStack.forEach((e, i) => entries.push({
      index: state.undoStack.length + i,
      label: e.label,
      side: 'redo',
    }));
    return entries;
  }

  /** 当前光标在时间轴上的位置（0 = 初始状态，entries.length = 最新） */
  get timelineCursor(): number {
    return this.state().undoStack.length;
  }

  /**
   * 回放到指定时间轴位置（0 = 初始，或 getTimeline().length = 最新）。
   * 通过连续 undo/redo 步进实现精确回放。
   */
  seekTo(target: number): boolean {
    let cur = this.state().undoStack.length;
    let steps = 0;
    while (cur > target) {
      if (!this.undo()) return false;
      cur--;
      steps++;
      if (steps > this.opts.maxHistory * 2) break; // 防御
    }
    while (cur < target) {
      if (!this.redo()) return false;
      cur++;
      steps++;
      if (steps > this.opts.maxHistory * 2) break;
    }
    return cur === target;
  }

  /* ── 内部 ──────────────────────────────────────────── */

  /**
   * 折叠压缩（检查点方案）：撤销栈超限时，把最老一批命令折叠为一条检查点条目。
   *
   * 检查点条目同时持有：
   * - snapshot：折叠批最老命令执行前的状态 → undo 时整体恢复（无限撤销的保底）
   * - commands：折叠批全部命令 → redo 时逐条重放
   *
   * 折叠后 basePage 前推为"折叠批之后的状态"，作为下一条检查点的基线。
   */
  private foldIfNeeded(state: PageState): void {
    const { maxHistory, foldBatch } = this.opts;
    if (state.undoStack.length <= maxHistory) return;

    const oldest = state.undoStack.splice(0, foldBatch);
    // 折叠批首条若是检查点则继承其快照（保留更早状态的可回退性），否则取基线
    const snapshot = oldest[0].snapshot ?? clonePage(state.basePage);
    const commands = oldest.flatMap((e) => e.commands);

    state.undoStack.unshift({
      id: `ck_${++entrySeq}`,
      label: `检查点（${oldest.length} 步）`,
      commands,
      snapshot,
    });

    // 前推基线：折叠命令在新基线上重放，供下一轮检查点使用
    for (const cmd of commands) {
      cmd.execute(state.basePage);
    }
  }

  private fire(): void {
    this.version++;
    const snap = this.snapshot();
    this.listeners.forEach((l) => l(snap));
  }
}
