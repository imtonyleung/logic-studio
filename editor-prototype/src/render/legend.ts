/**
 * lsd-render · Legend 图例自动生成
 *
 * 从当前图的实际数据中提取「用到的节点类型 + 连线线型」生成图例条目。
 * 纯现场生成，不存储 —— 图一变，下次生成就是新的，永远不过期。
 */
import type { ViewNode, ViewEdge } from '../bridge/to-view';
import type { EdgeLineType } from '../model/types';

/** 节点类型中文名映射（图例展示用） */
export const NODE_TYPE_NAMES: Record<string, string> = {
  rect: '矩形',
  process: '处理',
  terminator: '开始/结束',
  diamond: '菱形',
  decision: '判断',
  data: '数据',
  document: '文档',
  cylinder: '圆柱',
  database: '数据库',
  cloud: '云',
  hexagon: '六边形',
  circle: '圆形',
  manualOperation: '手工操作',
  predefinedProcess: '预定义处理',
  card: '卡片',
  tape: '磁带',
  entity: '实体',
  relationship: '关系',
  boundary: '边界',
  selfContainedSystem: '独立系统',
  externalEntity: '外部实体',
  page: '页面',
  actor: '参与者',
  lifeline: '生命线',
  activation: '激活条',
  combinedFragment: '组合片段',
  destruction: '对象销毁',
  message: '消息',
  lifeseline: '生命线',
  // 状态机
  initial: '初始状态',
  final: '终止状态',
  state: '状态',
  choice: '判定分支',
  forkJoin: '分叉汇合',
  compositeState: '复合状态',
  activity: '活动',
  useCase: '用例',
  image: '图片',
  // 流程图连接符
  connector: '页内连接',
  offPageConnector: '离页连接',
  // 架构角色
  svc_frontend: '前端应用',
  svc_backend: '后端微服务',
  svc_database: '数据库服务',
  svc_cloud: '云服务',
  svc_security: '安全网关',
  svc_message: '消息总线',
  svc_external: '外部系统',
  zone: '区域边界',
  // C7 网络安全/系统架构素材
  internet: '互联网',
  firewall: '防火墙',
  router: '路由器',
  switch: '交换机',
  server: '服务器',
  laptop: '笔记本',
  phone: '手机',
};

/** 连线线型中文名映射 */
export const LINE_TYPE_NAMES: Record<EdgeLineType, string> = {
  straight: '直线',
  orthogonal: '正交折线',
  bezier: '贝塞尔曲线',
};

function asLineType(v: unknown): EdgeLineType | undefined {
  if (v === 'straight' || v === 'orthogonal' || v === 'bezier') return v;
  return undefined;
}

export interface LegendEntry {
  kind: 'node' | 'edge';
  /** 节点类型（kind=node 时） */
  type?: string;
  /** 连线线型（kind=edge 时） */
  lineType?: EdgeLineType;
  /** 展示名 */
  label: string;
  /** 用到的节点填充色（kind=node 时取实际使用色） */
  color?: string;
  /** 用到的连线颜色（kind=edge 时） */
  strokeColor?: string;
}

export interface LegendData {
  entries: LegendEntry[];
  /** 生成时间（本地自检用） */
  generatedAt: number;
}

/**
 * 从节点/连线数据自动生成图例条目。
 * 节点按类型去重，连线按「线型 + 颜色」去重。
 */
export function buildLegend(nodes: ViewNode[], edges: ViewEdge[]): LegendData {
  const nodeEntries: LegendEntry[] = [];
  const seenNodeTypes = new Set<string>();

  for (const n of nodes) {
    const t = n.type ?? 'rect';
    if (seenNodeTypes.has(t)) continue;
    seenNodeTypes.add(t);
    nodeEntries.push({
      kind: 'node',
      type: t,
      label: NODE_TYPE_NAMES[t] ?? t,
      color: n.data?.style?.fillColor ?? '#ffffff',
    });
  }

  // 连线按线型去重；线型缺省视为 straight
  const edgeEntries: LegendEntry[] = [];
  const seenLineTypes = new Set<string>();
  const DEFAULT_STROKE = '#64748b';

  for (const e of edges) {
    const lt = asLineType(e.data?.lsdLineType) ?? 'straight';
    const key = lt;
    if (seenLineTypes.has(key)) continue;
    seenLineTypes.add(key);
    const strokeColor =
      (typeof e.style?.stroke === 'string' ? e.style.stroke : undefined) ??
      DEFAULT_STROKE;
    edgeEntries.push({
      kind: 'edge',
      lineType: lt,
      label: LINE_TYPE_NAMES[lt] ?? lt,
      strokeColor,
    });
  }

  // 排序：节点在前，连线在后
  const entries = [...nodeEntries, ...edgeEntries];
  return { entries, generatedAt: Date.now() };
}
