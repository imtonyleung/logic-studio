/**
 * lsd-kernel · 命令模式核心接口
 *
 * 命令就地修改传入的活动页（Page 引用），并自行捕获撤销所需的旧值。
 */
import type { Page } from '../model/types';

export interface Command {
  /** 唯一标识（用于合并判定） */
  readonly id: string;
  /** 人类可读标签（历史面板/时间轴显示） */
  readonly label: string;
  /**
   * 在页面上执行变更（就地修改）。
   * 返回 false 表示无实际变更（调用方不应产生历史记录）。
   */
  execute(page: Page): boolean;
  /** 撤销（就地恢复旧值） */
  undo(page: Page): void;
  /** 重做（默认复用 execute） */
  redo?(page: Page): void;
  /** 是否可与相邻命令合并（如连续拖动/连续输入），实现时更新自身目标状态 */
  canMergeWith?(next: Command): boolean;
  /** 将 next 的状态并入自身（不执行 next，仅吸收其变更目标） */
  merge?(next: Command): void;
}

/** 历史条目：一条撤销单元（可为单个命令或事务命令组） */
export interface HistoryEntry {
  readonly id: string;
  readonly label: string;
  readonly commands: Command[];
  /**
   * 检查点折叠产生的快照条目：
   * - 提供 snapshot → undo 整体恢复快照（无限撤销的保底）
   * - redo 仍通过 commands 重放
   */
  readonly snapshot?: Page;
}

export interface HistorySnapshot {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  /** 撤销栈长度（已执行命令数） */
  length: number;
  /** 版本号，每次变更自增，供 UI 派发重新派生视图 */
  version: number;
}

/** 时间轴条目（供回放 UI 使用） */
export interface TimelineEntry {
  /** 时间轴全局序号（0 起，最新命令在末尾） */
  index: number;
  label: string;
  /** 相对当前光标位置：在撤销区或重做区 */
  side: 'undo' | 'redo';
}
