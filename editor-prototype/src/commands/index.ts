/**
 * lsd-kernel · 编辑器内核统一出口
 *
 * M1-2 交付：命令模式 + 事务 + 无限撤销重做 + 折叠压缩 + 时间轴回放。
 * M2   交付：批量操作命令扩展（对齐、格式刷、等间距分布）。
 */
export type { Command, HistoryEntry, HistorySnapshot, TimelineEntry } from './types';
export { CommandHistory } from './history';
export type { CommandHistoryOptions } from './history';
export {
  AddNodeCommand,
  RemoveNodeCommand,
  UpdateNodeCommand,
  UpdateNodeStyleCommand,
  AddEdgeCommand,
  RemoveEdgeCommand,
  UpdateEdgeCommand,
  UpdatePageCommand,
  createNode,
  createEdge,
} from './document-commands';
export type { NodePatch, EdgePatch, PagePatch } from './document-commands';
export {
  AlignCommand,
  FormatBrushCommand,
  DistributeCommand,
  LayoutCommand,
  createAlignCommand,
  createFormatBrushCommand,
  createDistributeCommand,
  createLayoutCommand,
} from './batch-commands';
export type { AlignCommandOptions, FormatBrushCommandOptions, DistributeCommandOptions, AlignDirection, DistributeDirection, DistributeType } from './batch-commands';
export { CreateSubflowCommand } from './subflow-commands';
export type { CreateSubflowCommandOptions } from './subflow-commands';
