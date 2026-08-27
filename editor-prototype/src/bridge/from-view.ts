/**
 * lsd-bridge · React Flow 视图事件 → 文档命令
 *
 * 将 React Flow 派发的变更（拖拽/调整尺寸/删除/连线）转为命令执行，
 * 统一进入命令历史，保证撤销/重做/保存都基于正式文档模型。
 */
import type { NodeChange, EdgeChange, Connection } from '@xyflow/react';
import type { CommandHistory } from '../commands/history';
import {
  UpdateNodeCommand,
  RemoveNodeCommand,
  UpdateEdgeCommand,
  RemoveEdgeCommand,
  AddEdgeCommand,
  createEdge,
} from '../commands/document-commands';
import type { Edge } from '../model/types';

/** 应用节点视图变更（拖拽移动/尺寸调整/删除） */
export function applyNodeChanges(history: CommandHistory, changes: NodeChange[]): void {
  for (const change of changes) {
    switch (change.type) {
      case 'position':
        if (change.position) {
          history.execute(
            new UpdateNodeCommand(
              change.id,
              { x: change.position.x, y: change.position.y },
              '移动节点',
            ),
          );
        }
        break;
      case 'dimensions':
        if (change.dimensions) {
          history.execute(
            new UpdateNodeCommand(
              change.id,
              { width: change.dimensions.width, height: change.dimensions.height },
              '调整大小',
            ),
          );
        }
        break;
      case 'remove':
        history.execute(new RemoveNodeCommand(change.id), '删除节点');
        break;
      default:
        // add/select/replace/reset：选择态由 Editor 层处理，其余不落文档
        break;
    }
  }
}

/** 应用连线视图变更（删除） */
export function applyEdgeChanges(history: CommandHistory, changes: EdgeChange[]): void {
  for (const change of changes) {
    switch (change.type) {
      case 'remove':
        history.execute(new RemoveEdgeCommand(change.id), '删除连线');
        break;
      default:
        break;
    }
  }
}

/**
 * 处理画布连线（onConnect）：创建 .lsd 边并执行命令。
 * 返回创建的边；若与已有连线重复（同源同目标）返回 null。
 */
export function connectToEdge(history: CommandHistory, connection: Connection): Edge | null {
  const page = history.currentPage;
  const duplicated = page.edges.some(
    (e) => e.from === connection.source && e.to === connection.target,
  );
  if (duplicated) return null;

  const edge = createEdge({
    from: connection.source,
    to: connection.target,
    ...(connection.sourceHandle ? { sourceHandle: connection.sourceHandle } : {}),
    ...(connection.targetHandle ? { targetHandle: connection.targetHandle } : {}),
  });
  history.execute(new AddEdgeCommand(edge), '添加连线');
  return edge;
}

/** 更新连线标签（双击连线改名等） */
export function updateEdgeLabel(history: CommandHistory, edgeId: string, label: string): void {
  history.execute(new UpdateEdgeCommand(edgeId, { label }), '修改连线文本');
}
