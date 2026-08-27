/**
 * lsd-render · 渲染引擎出口
 *
 * M1-4：SVG 主渲染（React Flow 交互编辑）+ Canvas 大图模式（zrender 加速浏览）。
 * 符号系统 SymbolDef 为 M1-8 形状体系的前置基础设施。
 */
export * from './symbols';
export * from './performance';
export { CanvasStage } from './canvas/CanvasStage';
export type { ShapeSpec, NodeDraw, EdgeDraw, PageDraw, ResolvedNodeStyle } from './canvas/specs';
export { nodeToSpecs, edgeToSpecs, pageToSpecs, resolveNodeStyle } from './canvas/specs';
