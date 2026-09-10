/**
 * .lsd Schema v1.0 — TypeScript 类型定义
 *
 * 本文件供客户端/服务端代码直接引用，与 JSON Schema 保持同步。
 * 版本：v1.0
 * 更新日期：2026-08-25
 */

// ─────────────────────────────────────────────────────────────────────────────
// 顶层文档
// ─────────────────────────────────────────────────────────────────────────────

export interface LsdDocument {
  /** Schema 版本标识，v1.0 固定为 "1.0" */
  schemaVersion: '1.0';
  /** 文档元信息 */
  meta: Meta;
  /** 画布页面列表，至少包含 1 个 */
  pages: Page[];
  /** 组件/模板资产库（可选） */
  assets?: Asset[];
  /** 版本历史记录（可选，v1.1 引入） */
  versionHistory?: VersionHistory;
  /** 文档全局设置（可选） */
  settings?: DocumentSettings;
  /** 演示故事（可选，v1.2 引入）：手动编排的章节序列，随 .lsd 持久化、分享回放可用 */
  story?: DocumentStory;
}

// ─────────────────────────────────────────────────────────────────────────────
// 演示故事（NetDraw Journey 借鉴）
// ─────────────────────────────────────────────────────────────────────────────

export interface DocumentStory {
  /** 章节列表，播放顺序即数组顺序 */
  chapters: StoryChapter[];
  /** 是否已由用户手动编排/调整过（false 表示仍是自动生成草稿） */
  edited?: boolean;
}

export interface StoryChapter {
  /** 章节唯一 ID */
  id: string;
  /** 章节标题（如「第 1 步：用户登录」） */
  title: string;
  /** 本步骤高亮/讲解的节点 ID 列表（保持顺序） */
  nodes: string[];
  /** 旁白文案（可选，回放时展示） */
  description?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 元信息
// ─────────────────────────────────────────────────────────────────────────────

export interface Meta {
  /** 文档唯一标识符，格式：任意字母数字 + 下划线，8~32 字符 */
  id: string;
  /** 文档名称，1~200 字符 */
  name: string;
  /** 文档描述（可选，最多 2000 字符） */
  description?: string;
  /** 创建时间（ISO 8601） */
  createdAt: string;
  /** 最后更新时间（ISO 8601） */
  updatedAt: string;
  /** 作者标识（可选） */
  author?: string;
  /** 标签列表（可选，最多 20 个） */
  tags?: string[];
  /** 可见性（可选，默认 private） */
  visibility?: 'private' | 'public' | 'team';
  /** 文档图标（emoji 或 iconfont 名称，可选） */
  icon?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 页面
// ─────────────────────────────────────────────────────────────────────────────

export interface Page {
  /** 页面唯一 ID */
  id: string;
  /** 页面名称（1~100 字符） */
  name: string;
  /** 节点列表 */
  nodes: Node[];
  /** 连线列表 */
  edges: Edge[];
  /** 分组容器（可选） */
  groups?: Group[];
  /** 图层（可选） */
  layers?: Layer[];
  /** 泳道列表（flowchart 泳道图，可选，v1.2 引入） */
  lanes?: Lane[];
  /** 阶段列表（跨泳道顶部时段带，可选，v1.2 引入） */
  phases?: Phase[];
  /** 视图状态（可选） */
  viewport?: ViewportState;
  /** 背景颜色或图片 URL（可选） */
  background?: string;
  /** 网格设置（可选） */
  grid?: GridSettings;
}

// ─────────────────────────────────────────────────────────────────────────────
// 泳道（flowchart 水平泳道）
// ─────────────────────────────────────────────────────────────────────────────

export interface Lane {
  /** 泳道唯一 ID */
  id: string;
  /** 泳道名称（角色名） */
  name: string;
  /** 排序序号（显示前缀，可选，按此升序排列） */
  order?: number;
  /** 带变体（EX，可选，默认 false） */
  exception?: boolean;
  /** 起始建议列（0..，可选） */
  colStart?: number;
  /** 结束建议列（可选） */
  colEnd?: number;
  /** 样式（可选） */
  style?: LaneStyle;
}

export interface LaneStyle {
  /** 头部背景色 HEX（可选） */
  headerColor?: string;
  /** 泳道背景色 HEX（可选） */
  fillColor?: string;
  /** 文字颜色 HEX（可选） */
  labelColor?: string;
}

/** 阶段：跨泳道横向时段带（按列范围覆盖） */
export interface Phase {
  /** 阶段唯一 ID */
  id: string;
  /** 阶段名称 */
  name: string;
  /** 起始列（0..，可选，默认 0） */
  startCol?: number;
  /** 结束列（可选） */
  endCol?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 节点类型
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 支持的节点形状类型
 *
 * 通用流程图：rect / roundRect / diamond / hexagon / circle
 * BPMN：process / decision / terminator / data / document / manualOperation / predefinedProcess
 * ER 图：entity / relationship
 * UML：useCase / activity / state / message / lifeline / actor
 * 其他：cylinder / page / cloud / database / image / boundary / selfContainedSystem
 */
export type NodeType =
  | 'rect'
  | 'roundRect'
  | 'diamond'
  | 'hexagon'
  | 'circle'
  | 'cylinder'
  | 'page'
  | 'cloud'
  | 'database'
  | 'image'
  // BPMN
  | 'process'
  | 'decision'
  | 'terminator'
  | 'data'
  | 'document'
  | 'manualOperation'
  | 'predefinedProcess'
  | 'card'
  | 'tape'
  // UML 用例图
  | 'actor'
  | 'boundary'
  // UML ER 图
  | 'entity'
  | 'relationship'
  // UML 用例
  | 'useCase'
  // UML 活动图
  | 'activity'
  // UML 状态图
  | 'state'
  // UML 序列图
  | 'message'
  | 'lifeseline'
  // 系统上下文图
  | 'selfContainedSystem'
  | 'externalEntity'
  // B6 v1.2：系统边界/区域容器（虚线圆角容器 + 顶部标签，用于结构图分区示意）
  | 'zone'
  // C7 v1.3：网络安全/系统架构素材（NetDraw 借鉴，配色对齐 --lsd-sem-* 语义色族；
  //          卡片底 = 语义色，内置白色线稿图标，用于网络拓扑/安全分区图）
  | 'internet'
  | 'firewall'
  | 'router'
  | 'switch'
  | 'server'
  | 'laptop'
  | 'phone'
  // 现代架构与技术语义印章（Semantic Sigil 标准，绑定 --lsd-sem-* 语义色）
  | 'svc_frontend'
  | 'svc_backend'
  | 'svc_database'
  | 'svc_cloud'
  | 'svc_security'
  | 'svc_message'
  | 'svc_external'
  // 流程图连接符（ISO 5807 标准）
  | 'connector'
  | 'offPageConnector'
  // UML 2.5 时序图标准图元
  | 'lifeline'
  | 'activation'
  | 'combinedFragment'
  | 'destruction'
  // UML 2.5 状态机图标准图元
  | 'initial'
  | 'final'
  | 'choice'
  | 'forkJoin'
  | 'compositeState';

export interface Node {
  /** 节点唯一 ID，前缀 n_ */
  id: string;
  /** 节点类型 */
  type: NodeType;
  /** 画布 X 坐标（像素） */
  x: number;
  /** 画布 Y 坐标（像素） */
  y: number;
  /** 节点宽度（像素，> 0） */
  width: number;
  /** 节点高度（像素，> 0） */
  height: number;
  /** 节点文字标签 */
  label: string;
  /** 标签位置（可选，默认 center） */
  labelPosition?: LabelPosition;
  /** 节点样式 */
  style: NodeStyle;
  /** 扩展数据槽，存储业务相关任意 JSON（可选） */
  data?: Record<string, unknown>;
  /** 连接端口列表（可选，v1.2 引入） */
  ports?: Port[];
  /** 子节点 ID 列表，用于折叠/展开（可选） */
  children?: string[];
  /** 是否折叠（可选，默认 false） */
  collapsed?: boolean;
  /** 渲染层级（可选，默认 0） */
  zIndex?: number;
  /** 旋转角度 0~360（可选，默认 0） */
  rotation?: number;
  /** 所属泳道 ID（flowchart 泳道图，可选，v1.2 引入） */
  lane?: string;
  /** 泳道内建议列 0..5（可选，v1.2 引入，仅布局建议） */
  col?: number;
}

export type LabelPosition = 'center' | 'top' | 'bottom' | 'left' | 'right';

// ─────────────────────────────────────────────────────────────────────────────
// 节点样式
// ─────────────────────────────────────────────────────────────────────────────

export interface NodeStyle {
  /** 填充颜色 HEX */
  fillColor?: string;
  /** 填充不透明度 0~1（默认 1） */
  fillOpacity?: number;
  /** 边框颜色 HEX */
  strokeColor?: string;
  /** 边框宽度像素（默认 1） */
  strokeWidth?: number;
  /** 边框虚线模式如 '5,5' */
  strokeDashArray?: string;
  /** 整体不透明度 0~1 */
  opacity?: number;
  /** 字体大小 8~72 */
  fontSize?: number;
  /** 字体名称 */
  fontFamily?: string;
  /** 字重 */
  fontWeight?: string;
  /** 文字颜色 HEX（默认 #1f2733） */
  fontColor?: string;
  /** 文字对齐 left/center/right */
  textAlign?: 'left' | 'center' | 'right';
  /** 是否自动换行（默认 false） */
  textWrap?: boolean;
  /** 圆角半径像素 */
  borderRadius?: number;
  /** 图标名称 emoji 或 iconfont */
  icon?: string;
  /** 图标相对于文字的位置（默认 before） */
  iconPosition?: 'before' | 'after';
  /** 阴影样式（可选） */
  shadow?: ShadowStyle;
  /** 渐变填充（可选，覆盖 fillColor） */
  gradient?: GradientStyle;
  /** CSS 类名（HTML 导出用，可选） */
  className?: string;
}

export interface ShadowStyle {
  color?: string;
  blur?: number;
  offsetX?: number;
  offsetY?: number;
  spread?: number;
}

export type GradientType = 'linear' | 'radial';

export interface GradientStop {
  color: string;
  offset: number;
}

export interface GradientStyle {
  type: GradientType;
  colors: GradientStop[];
  angle?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 连线
// ─────────────────────────────────────────────────────────────────────────────

export type EdgeType = 'default' | 'bpmn' | 'entity' | 'sequence' | 'state';
export type ArrowheadType = 'none' | 'classic' | 'block' | 'circle' | 'triangle' | 'diamond';
/** 连线布线方式：直线 / 正交折线 / 贝塞尔曲线 */
export type EdgeLineType = 'straight' | 'orthogonal' | 'bezier';

export interface Edge {
  /** 连线唯一 ID，前缀 e_ */
  id: string;
  /** 源节点 ID */
  from: string;
  /** 目标节点 ID */
  to: string;
  /** 源端口 ID（可选） */
  fromPort?: string;
  /** 目标端口 ID（可选） */
  toPort?: string;
  /** 连线标签（可选） */
  label?: string;
  /** 标签偏移（可选） */
  labelPosition?: { offsetX?: number; offsetY?: number };
  /** 连线样式 */
  style: EdgeStyle;
  /** 连线类型（默认 default） */
  type?: EdgeType;
  /** 布线方式（默认 straight；正交/贝塞尔由路由模块计算） */
  lineType?: EdgeLineType;
  /** 自定义路径点（留空则自动路由） */
  points?: Point[];
  /** 是否流动动画（可选，默认 false） */
  animated?: boolean;
  /** 渲染优先级（可选，数值越小越先渲染） */
  order?: number;
  /** React Flow source handle（可选） */
  sourceHandle?: string;
  /** React Flow target handle（可选） */
  targetHandle?: string;
  /** 跨页目标 pageId（留空则同页；有值时视为跨页边） */
  targetPageId?: string;
}

export interface EdgeStyle {
  /** 连线颜色 HEX */
  strokeColor?: string;
  /** 连线宽度像素（默认 2） */
  strokeWidth?: number;
  /** 虚线模式如 '5,5' */
  dashArray?: string;
  /** 箭头样式（默认 classic） */
  arrowhead?: ArrowheadType;
  /** 箭头大小像素（可选） */
  arrowheadSize?: number;
  /** 曲线程度 0=直线 1=最大曲率（默认 0） */
  curviness?: number;
  /** CSS 类名（可选） */
  className?: string;
}

export interface Point {
  x: number;
  y: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 端口
// ─────────────────────────────────────────────────────────────────────────────

export type PortSide = 'top' | 'right' | 'bottom' | 'left';

export interface Port {
  id: string;
  side: PortSide;
  /** 在该边上的相对位置 0~1 */
  x?: number;
  /** 在该边上的相对位置 0~1 */
  y?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 分组（容器）
// ─────────────────────────────────────────────────────────────────────────────

export interface Group {
  /** 分组唯一 ID，前缀 g_ */
  id: string;
  /** 分组名称（1~100 字符） */
  name: string;
  /** 属于该分组的节点 ID 列表 */
  nodes: string[];
  /** 分组样式 */
  style?: GroupStyle;
  /** 父分组 ID，支持嵌套（可选） */
  parentId?: string;
}

export interface GroupStyle {
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  labelFontSize?: number;
  labelFontColor?: string;
  borderRadius?: number;
  padding?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 图层
// ─────────────────────────────────────────────────────────────────────────────

export interface Layer {
  /** 图层唯一 ID，前缀 l_ */
  id: string;
  /** 图层名称（1~100 字符） */
  name: string;
  /** 是否可见（默认 true） */
  visible: boolean;
  /** 是否锁定（默认 false） */
  locked: boolean;
  /** 该图层中的节点 ID 列表 */
  nodes: string[];
  /** 图层整体透明度 0~1（可选） */
  opacity?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 视图状态
// ─────────────────────────────────────────────────────────────────────────────

export interface ViewportState {
  /** 画布 X 偏移像素 */
  x: number;
  /** 画布 Y 偏移像素 */
  y: number;
  /** 缩放比例 0.1~5.0（默认 1.0） */
  zoom: number;
}

export interface GridSettings {
  /** 是否显示网格（默认 false） */
  visible: boolean;
  /** 网格间距像素（默认 20） */
  size: number;
  /** 网格颜色（默认灰色） */
  color?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 资产（模板/组件）
// ─────────────────────────────────────────────────────────────────────────────

export type AssetType = 'template' | 'component' | 'library';

export interface Asset {
  /** 资产唯一 ID，前缀 a_ */
  id: string;
  /** 资产类型 */
  type: AssetType;
  /** 资产名称（1~200 字符） */
  name: string;
  /** 资产数据，结构与 Node 或 Page 一致 */
  data: Record<string, unknown>;
  /** 缩略图 Base64 或 CDN URL（可选） */
  preview?: string;
  /** 分类标签（可选） */
  category?: string;
  /** 资产标签（可选） */
  tags?: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// 版本历史
// ─────────────────────────────────────────────────────────────────────────────

export interface VersionHistory {
  versions: VersionRecord[];
  currentVersionId: string;
}

export interface VersionRecord {
  id: string;
  timestamp: string;
  summary: string;
  schemaVersion: string;
  /** 本次变更 diff（可选） */
  patch?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 文档全局设置
// ─────────────────────────────────────────────────────────────────────────────

export interface DocumentSettings {
  /** 主题 light/dark/system（默认 light） */
  theme?: 'light' | 'dark' | 'system';
  /** 吸附到网格（默认 true） */
  snapToGrid?: boolean;
  /** 默认节点尺寸（可选） */
  defaultNodeSize?: { width?: number; height?: number };
  /** 默认导出格式（默认 png） */
  exportFormat?: 'png' | 'svg' | 'pdf' | 'html';
  /** 自动保存（默认 true） */
  autoSave?: boolean;
  /** 撤销步数上限（默认 50） */
  undoLimit?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// 类型守卫与工具函数
// ─────────────────────────────────────────────────────────────────────────────

/** 验证是否为合法的 LsdDocument */
export function isLsdDocument(obj: unknown): obj is LsdDocument {
  if (typeof obj !== 'object' || obj === null) return false;
  const doc = obj as Record<string, unknown>;
  return (
    typeof doc.schemaVersion === 'string' &&
    doc.schemaVersion === '1.0' &&
    typeof doc.meta === 'object' &&
    Array.isArray(doc.pages) &&
    doc.pages.length >= 1
  );
}

/** 获取节点所属页面 ID */
export function findPageForNode(document: LsdDocument, nodeId: string): Page | undefined {
  return document.pages.find((page) => page.nodes.some((n) => n.id === nodeId));
}

/** 获取节点所属分组 ID */
export function findGroupForNode(document: LsdDocument, nodeId: string): Group | undefined {
  for (const page of document.pages) {
    const group = page.groups?.find((g) => g.nodes.includes(nodeId));
    if (group) return group;
  }
  return undefined;
}

/** 检查节点间连线是否存在 */
export function hasEdge(document: LsdDocument, from: string, to: string): boolean {
  return document.pages.some((page) =>
    page.edges.some((e) => e.from === from && e.to === to)
  );
}
