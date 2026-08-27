/**
 * lsd-kernel · 命令历史管理器
 *
 * - 无限撤销/重做：undoStack + redoStack
 * - 事务：一次 execute 接受命令数组，打包为一条可撤销单元（undo 逆序回滚）
 * - 合并策略：连续同类命令（拖拽/输入）并入上一条，一次手势 = 一条历史
 * - 折叠压缩：撤销栈超过阈值时，将最老一批命令折叠为基线快照，保证"无限历史"且内存受控
 * - 时间轴回放：暴露全量命令链与光标位置，支持 seekTo 精确回放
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

let entrySeq = 0;

export class CommandHistory {
  private page: Page;
  private basePage: Page;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private version = 0;
  private listeners = new Set<(snap: HistorySnapshot) => void>();
  private opts: Required<CommandHistoryOptions>;

  constructor(page: Page, options: CommandHistoryOptions = {}) {
    this.page = page;
    this.basePage = clonePage(page);
    this.opts = { ...DEFAULT_OPTIONS, ...options };
  }

  /* ── 执行 ──────────────────────────────────────────── */

  /** 执行命令（单条或事务数组）。返回是否产生历史记录 */
  execute(commands: Command | Command[], label?: string): boolean {
    const list = Array.isArray(commands) ? commands : [commands];

    // 事务：整体执行，只有部分命令生效时按实际生效者打包
    const executed: Command[] = [];
    for (const cmd of list) {
      const changed = cmd.execute(this.page);
      if (changed) executed.push(cmd);
    }
    if (executed.length === 0) return false;

    // 单命令且可合并 → 并入上一条，不再新建历史
    if (executed.length === 1) {
      const top = this.undoStack[this.undoStack.length - 1];
      if (top && top.commands.length === 1 && top.commands[0].canMergeWith?.(executed[0])) {
        top.commands[0].merge!(executed[0]);
        this.foldIfNeeded();
        this.fire();
        return true;
      }
    }

    this.undoStack.push({
      id: `h_${++entrySeq}`,
      label: label ?? (list.length > 1 ? '批量操作' : executed[0].label),
      commands: executed,
    });
    this.redoStack = [];
    this.foldIfNeeded();
    this.fire();
    return true;
  }

  /* ── 撤销/重做 ─────────────────────────────────────── */

  undo(): boolean {
    const entry = this.undoStack.pop();
    if (!entry) return false;
    if (entry.snapshot) {
      // 检查点折叠条目：整体恢复快照，保证无限撤销可回到初始状态
      Object.assign(this.page, clonePage(entry.snapshot));
    } else {
      for (let i = entry.commands.length - 1; i >= 0; i--) {
        entry.commands[i].undo(this.page);
      }
    }
    this.redoStack.push(entry);
    this.fire();
    return true;
  }

  redo(): boolean {
    const entry = this.redoStack.pop();
    if (!entry) return false;
    for (const cmd of entry.commands) {
      if (cmd.redo) cmd.redo(this.page);
      else cmd.execute(this.page);
    }
    this.undoStack.push(entry);
    this.fire();
    return true;
  }

  /* ── 历史管理 ──────────────────────────────────────── */

  /** 清空历史（加载新文档时调用），page 切换为新的活动页 */
  reset(newPage: Page): void {
    this.page = newPage;
    this.basePage = clonePage(newPage);
    this.undoStack = [];
    this.redoStack = [];
    this.fire();
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
  get undoLabel(): string | null {
    return this.undoStack.length > 0 ? this.undoStack[this.undoStack.length - 1].label : null;
  }
  get redoLabel(): string | null {
    return this.redoStack.length > 0 ? this.redoStack[this.redoStack.length - 1].label : null;
  }
  get currentPage(): Page {
    return this.page;
  }

  snapshot(): HistorySnapshot {
    return {
      canUndo: this.canUndo,
      canRedo: this.canRedo,
      undoLabel: this.undoLabel,
      redoLabel: this.redoLabel,
      length: this.undoStack.length,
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
    const entries: TimelineEntry[] = [];
    this.undoStack.forEach((e, i) => entries.push({ index: i, label: e.label, side: 'undo' }));
    this.redoStack.forEach((e, i) => entries.push({
      index: this.undoStack.length + i,
      label: e.label,
      side: 'redo',
    }));
    return entries;
  }

  /** 当前光标在时间轴上的位置（0 = 初始状态，entries.length = 最新） */
  get timelineCursor(): number {
    return this.undoStack.length;
  }

  /**
   * 回放到指定时间轴位置（0 = 初始，或 getTimeline().length = 最新）。
   * 通过连续 undo/redo 步进实现精确回放。
   */
  seekTo(target: number): boolean {
    let cur = this.undoStack.length;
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
  private foldIfNeeded(): void {
    const { maxHistory, foldBatch } = this.opts;
    if (this.undoStack.length <= maxHistory) return;

    const oldest = this.undoStack.splice(0, foldBatch);
    // 折叠批首条若是检查点则继承其快照（保留更早状态的可回退性），否则取基线
    const snapshot = oldest[0].snapshot ?? clonePage(this.basePage);
    const commands = oldest.flatMap((e) => e.commands);

    this.undoStack.unshift({
      id: `ck_${++entrySeq}`,
      label: `检查点（${oldest.length} 步）`,
      commands,
      snapshot,
    });

    // 前推基线：折叠批命令在新基线上重放，供下一轮检查点使用
    for (const cmd of commands) {
      cmd.execute(this.basePage);
    }
  }

  private fire(): void {
    this.version++;
    const snap = this.snapshot();
    this.listeners.forEach((l) => l(snap));
  }
}
