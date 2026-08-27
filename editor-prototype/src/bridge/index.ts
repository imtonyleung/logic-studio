/**
 * lsd-bridge · 视图桥接层统一出口
 *
 * M1-3 交付：正式文档模型 ⇄ React Flow 视图模型双向映射。
 */
export { pageToView } from './to-view';
export type { ViewModel, ViewNode, ViewEdge } from './to-view';
export {
  applyNodeChanges,
  applyEdgeChanges,
  connectToEdge,
  updateEdgeLabel,
} from './from-view';
