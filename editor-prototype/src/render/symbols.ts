/**
 * lsd-render · SymbolDef 符号定义
 *
 * 数据驱动的符号体系：每种节点类型映射为几何形状（rect / ellipse / polygon）+ 归一化锚点 + 默认样式。
 * SVG 主渲染（React Flow 节点）与 Canvas 大图模式（zrender）共用同一份几何描述，避免视觉漂移。
 * 未知类型回退为矩形，保证任意数据可渲染。
 */
import type { LabelPosition, NodeStyle } from '../model/types';

export type SymbolGeometry = 'rect' | 'ellipse' | 'polygon' | 'path';

export interface AnchorPoint {
  /** 归一化位置 0~1（相对节点宽/高） */
  x: number;
  y: number;
  /** 锚点所在边 */
  side: 'top' | 'right' | 'bottom' | 'left' | 'center';
}

export interface SymbolDef {
  type: string;
  geometry: SymbolGeometry;
  /** polygon 顶点（归一化 0~1） */
  points?: readonly (readonly [number, number])[];
  /** path 几何：SVG path d，基于 viewBox 0 0 100 100（物化时缩放至节点尺寸） */
  svgPath?: string;
  /**
   * C7：网络安全/架构素材的内嵌白线图标（viewBox 0 0 100 100）。
   * 用于「rect 卡片底 + 居中图标」组合素材：几何仍为 rect（可命中/边框/连锚点），
   * 渲染时在卡片中央叠绘 lineCap 白线稿。缺省不叠加。
   */
  iconSvg?: string;
  /** rect 圆角比例 0~1（相对 min(w,h)），1 表示胶囊 */
  radiusRatio?: number;
  /** 默认尺寸 */
  defaultWidth: number;
  defaultHeight: number;
  /** 标签默认位置 */
  labelPosition: LabelPosition;
  /** 默认样式 */
  defaultStyle: NodeStyle;
  /** 锚点（归一化），默认取 4 向中心 */
  anchors?: readonly AnchorPoint[];
}

const RECT_STYLE: NodeStyle = {
  fillColor: '#ffffff',
  strokeColor: '#475569',
  strokeWidth: 1.5,
  fontSize: 13,
  textAlign: 'center',
};

/** 四向中心锚点 */
const FOUR_WAY_ANCHORS: readonly AnchorPoint[] = [
  { x: 0.5, y: 0, side: 'top' },
  { x: 1, y: 0.5, side: 'right' },
  { x: 0.5, y: 1, side: 'bottom' },
  { x: 0, y: 0.5, side: 'left' },
];

function def(
  type: string,
  geometry: SymbolGeometry,
  opts: Partial<Pick<SymbolDef, 'points' | 'radiusRatio' | 'labelPosition' | 'defaultStyle' | 'anchors' | 'iconSvg' | 'svgPath'>> &
    Pick<SymbolDef, 'defaultWidth' | 'defaultHeight'>,
): SymbolDef {
  return {
    type,
    geometry,
    labelPosition: 'center',
    defaultStyle: { ...RECT_STYLE },
    anchors: FOUR_WAY_ANCHORS,
    ...opts,
  };
}

/** 4+1 图类型符号注册表（依据 chart-drawing-standards-v2） */
export const SYMBOL_DEFS: readonly SymbolDef[] = [
  // ── flowchart / ISO 5807 ──────────────────────────────────────────────
  def('rect', 'rect', { defaultWidth: 140, defaultHeight: 60 }),
  def('process', 'rect', { radiusRatio: 0.2, defaultWidth: 140, defaultHeight: 60 }),
  def('terminator', 'rect', { radiusRatio: 1, defaultWidth: 140, defaultHeight: 50 }),
  def('diamond', 'polygon', {
    points: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
    defaultWidth: 120,
    defaultHeight: 76,
  }),
  def('decision', 'polygon', {
    points: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
    defaultWidth: 120,
    defaultHeight: 76,
  }),
  def('data', 'polygon', {
    points: [[0.12, 0], [1, 0], [0.88, 1], [0, 1]],
    defaultWidth: 140,
    defaultHeight: 60,
  }),
  def('document', 'polygon', {
    points: [[0, 0], [1, 0], [1, 0.85], [0.5, 1], [0, 0.85]],
    defaultWidth: 140,
    defaultHeight: 64,
  }),
  def('cylinder', 'rect', { radiusRatio: 0.5, defaultWidth: 120, defaultHeight: 80 }),
  def('database', 'ellipse', { defaultWidth: 120, defaultHeight: 80 }),
  def('cloud', 'ellipse', { defaultWidth: 140, defaultHeight: 80 }),
  def('hexagon', 'polygon', {
    points: [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]],
    defaultWidth: 140,
    defaultHeight: 60,
  }),
  def('circle', 'ellipse', { defaultWidth: 60, defaultHeight: 60 }),
  def('manualOperation', 'polygon', {
    points: [[0, 0], [1, 0], [0.85, 1], [0.15, 1]],
    defaultWidth: 140,
    defaultHeight: 60,
  }),
  def('predefinedProcess', 'rect', { defaultWidth: 140, defaultHeight: 60 }),
  // ISO 5807 §3.3.1 页内连接符（圆形，36x36）
  def('connector', 'ellipse', { defaultWidth: 36, defaultHeight: 36 }),
  // ISO 5807 §3.3.2 离页/跨页连接符（五边形，40x44）
  def('offPageConnector', 'polygon', {
    points: [[0, 0], [1, 0], [1, 0.65], [0.5, 1], [0, 0.65]],
    defaultWidth: 40,
    defaultHeight: 44,
  }),
  // 通用结构化资产/流程卡片（Smart Card：带 Badge、参数点阵与产出槽）
  def('card', 'rect', { radiusRatio: 0.08, defaultWidth: 170, defaultHeight: 84, labelPosition: 'top' }),
  def('tape', 'rect', { defaultWidth: 140, defaultHeight: 60 }),

  // ── structure / C4 + UML + ArchiMate ──────────────────────────────────
  def('entity', 'rect', { radiusRatio:0.2, defaultWidth: 160, defaultHeight: 64 }),
  def('relationship', 'polygon', {
    points: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
    defaultWidth: 100,
    defaultHeight: 60,
  }),
  def('boundary', 'rect', {
    radiusRatio: 0.12,
    defaultWidth: 220,
    defaultHeight: 160,
    labelPosition: 'top',
    defaultStyle: {
      fillColor: 'rgba(100, 116, 139, 0.05)',
      strokeColor: '#64748b',
      strokeDashArray: '4,4',
      strokeWidth: 1.5,
      fontSize: 12,
      textAlign: 'left',
    },
  }),
  def('selfContainedSystem', 'rect', { radiusRatio: 0.3, defaultWidth: 160, defaultHeight: 90 }),
  def('externalEntity', 'rect', { defaultWidth: 160, defaultHeight: 70 }),
  def('page', 'rect', { defaultWidth: 160, defaultHeight: 110 }),
  // B6 v1.2：系统边界/区域容器（虚线圆角容器 + 顶部标签；labelPosition 'top'）
  def('zone', 'rect', {
    radiusRatio: 0.06,
    defaultWidth: 260,
    defaultHeight: 180,
    labelPosition: 'top',
    defaultStyle: {
      fillColor: 'rgba(100, 116, 139, 0.06)',
      strokeColor: '#64748b',
      strokeDashArray: '6,4',
      strokeWidth: 1.5,
      fontSize: 13,
      textAlign: 'left',
      fontColor: '#e2e8f0',
    },
  }),

  // ── C7 v1.3：网络安全/系统架构素材 ─────────────────────────────────────
  // NetDraw 素材借鉴：彩色卡片底（对齐思图 --lsd-sem-* 语义色深档，保证白线稿
  // 对比度）+ 内嵌白色稿图标 + 底部标签。几何为 rect（命中/连线/锚点同普通节点）。
  // 图标一律 viewBox 0 0 100 100，坐标规划在 x∈[12,88] y∈[12,88] 内居中。
  def('internet', 'rect', {
    radiusRatio: 0.14,
    defaultWidth: 148,
    defaultHeight: 96,
    labelPosition: 'bottom',
    iconSvg:
      'M50 12 A38 38 0 1 1 49.9 88 A38 38 0 1 1 50 12 M12 50 H88 ' +
      'M50 12 C37 27 37 73 50 88 C63 73 63 27 50 12',
    defaultStyle: {
      fillColor: '#b08a3e',       // --lsd-sem-cloud（暗档）
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('firewall', 'rect', {
    radiusRatio: 0.12,
    defaultWidth: 132,
    defaultHeight: 104,
    labelPosition: 'bottom',
    iconSvg:
      'M24 18 H76 A4 4 0 0 1 80 22 V78 A4 4 0 0 1 76 82 H24 A4 4 0 0 1 20 78 V22 A4 4 0 0 1 24 18 Z ' +
      'M20 44 H80 M20 62 H80 M50 18 V44 M38 44 V62 M62 44 V62 M50 62 V82',
    defaultStyle: {
      fillColor: '#b05e76',       // --lsd-sem-security（暗档）
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('router', 'rect', {
    radiusRatio: 0.12,
    defaultWidth: 148,
    defaultHeight: 92,
    labelPosition: 'bottom',
    iconSvg:
      'M26 58 H74 A6 6 0 0 1 80 64 V70 A8 8 0 0 1 72 78 H28 A8 8 0 0 1 20 70 V64 A6 6 0 0 1 26 58 Z ' +
      'M38 58 V44 M62 58 V44 M38 44 L26 32 M62 44 L74 32',
    defaultStyle: {
      fillColor: '#b06e45',       // --lsd-sem-message（暗档）
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('switch', 'rect', {
    radiusRatio: 0.12,
    defaultWidth: 148,
    defaultHeight: 88,
    labelPosition: 'bottom',
    iconSvg:
      'M18 42 H82 A6 6 0 0 1 88 48 V70 A8 8 0 0 1 80 78 H20 A8 8 0 0 1 12 70 V48 A6 6 0 0 1 18 42 Z ' +
      'M26 50 H38 V62 H26 Z M46 50 H58 V62 H46 Z M66 50 H74 V62 H66 Z',
    defaultStyle: {
      fillColor: '#5c6b7e',       // --lsd-sem-external（暗档）
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('server', 'rect', {
    radiusRatio: 0.12,
    defaultWidth: 132,
    defaultHeight: 100,
    labelPosition: 'bottom',
    iconSvg:
      'M34 12 H66 A8 8 0 0 1 74 20 V80 A8 8 0 0 1 66 88 H34 A8 8 0 0 1 26 80 V20 A8 8 0 0 1 34 12 Z ' +
      'M34 32 H66 M34 50 H66 M34 68 H66 M40 20 A3 3 0 1 0 40 21 M52 20 A3 3 0 1 0 52 21',
    defaultStyle: {
      fillColor: '#4e8e74',       // --lsd-sem-backend（暗档）
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('laptop', 'rect', {
    radiusRatio: 0.12,
    defaultWidth: 156,
    defaultHeight: 88,
    labelPosition: 'bottom',
    iconSvg:
      'M26 26 H74 A4 4 0 0 1 78 30 V56 H22 V30 A4 4 0 0 1 26 26 Z M30 32 H70 V50 H30 Z ' +
      'M12 62 H88 L80 74 H20 Z',
    defaultStyle: {
      fillColor: '#3e8c97',       // --lsd-sem-frontend（暗档）
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('phone', 'rect', {
    radiusRatio: 0.16,
    defaultWidth: 120,
    defaultHeight: 100,
    labelPosition: 'bottom',
    iconSvg:
      'M40 10 H60 A10 10 0 0 1 70 20 V80 A10 10 0 0 1 60 90 H40 A10 10 0 0 1 30 80 V20 A10 10 0 0 1 40 10 Z ' +
      'M42 18 H58 M42 80 H58',
    defaultStyle: {
      fillColor: '#6e68a8',       // --lsd-sem-database（暗档）
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),

  // ── 现代架构与技术语义印章（借鉴 archify Semantic Sigil 纯线稿中立角色标准） ──
  // 零商标争议、100% 合规。色彩严格绑定本项目的 UI 视觉规范 v1（LSD 设计 Token 体系）。
  def('svc_frontend', 'rect', {
    radiusRatio: 0.14,
    defaultWidth: 140,
    defaultHeight: 88,
    labelPosition: 'bottom',
    iconSvg: 'M16 20 H84 A8 8 0 0 1 92 28 V76 A8 8 0 0 1 84 84 H16 A8 8 0 0 1 8 76 V28 A8 8 0 0 1 16 20 Z M8 38 H92 M22 29 A3 3 0 1 1 21.9 29 M32 29 A3 3 0 1 1 31.9 29',
    defaultStyle: {
      fillColor: '#3e8c97',       // --lsd-sem-frontend
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('svc_backend', 'rect', {
    radiusRatio: 0.14,
    defaultWidth: 140,
    defaultHeight: 88,
    labelPosition: 'bottom',
    iconSvg: 'M38 28 L18 50 L38 72 M62 28 L82 50 L62 72 M54 22 L46 78',
    defaultStyle: {
      fillColor: '#4e8e74',       // --lsd-sem-backend
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('svc_database', 'rect', {
    radiusRatio: 0.14,
    defaultWidth: 140,
    defaultHeight: 88,
    labelPosition: 'bottom',
    iconSvg: 'M50 18 C30 18 20 23 20 28 C20 33 30 38 50 38 C70 38 80 33 80 28 C80 23 70 18 50 18 Z M20 28 V52 C20 57 30 62 50 62 C70 62 80 57 80 52 V28 M20 52 V76 C20 81 30 86 50 86 C70 86 80 81 80 76 V52',
    defaultStyle: {
      fillColor: '#6e68a8',       // --lsd-sem-database
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('svc_cloud', 'rect', {
    radiusRatio: 0.14,
    defaultWidth: 140,
    defaultHeight: 88,
    labelPosition: 'bottom',
    iconSvg: 'M32 78 H74 A18 18 0 0 0 74 42 A24 24 0 0 0 30 46 A16 16 0 0 0 32 78 Z',
    defaultStyle: {
      fillColor: '#b08a3e',       // --lsd-sem-cloud
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('svc_security', 'rect', {
    radiusRatio: 0.14,
    defaultWidth: 140,
    defaultHeight: 88,
    labelPosition: 'bottom',
    iconSvg: 'M50 16 L80 26 V48 C80 66 66 80 50 86 C34 80 20 66 20 48 V26 Z M36 50 L46 60 L66 40',
    defaultStyle: {
      fillColor: '#b05e76',       // --lsd-sem-security
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('svc_message', 'rect', {
    radiusRatio: 0.14,
    defaultWidth: 140,
    defaultHeight: 88,
    labelPosition: 'bottom',
    iconSvg: 'M16 32 H84 M16 50 H84 M16 68 H84 M30 32 A4 4 0 1 1 29.9 32 M66 50 A4 4 0 1 1 65.9 50 M44 68 A4 4 0 1 1 43.9 68',
    defaultStyle: {
      fillColor: '#b06e45',       // --lsd-sem-message
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),
  def('svc_external', 'rect', {
    radiusRatio: 0.14,
    defaultWidth: 140,
    defaultHeight: 88,
    labelPosition: 'bottom',
    iconSvg: 'M20 34 H66 A4 4 0 0 1 70 38 V80 A4 4 0 0 1 66 84 H20 A4 4 0 0 1 16 80 V38 A4 4 0 0 1 20 34 Z M52 20 H80 V48 M78 22 L44 56',
    defaultStyle: {
      fillColor: '#5c6b7e',       // --lsd-sem-external
      strokeColor: 'rgba(15, 23, 42, 0.18)',
      strokeWidth: 1.5,
      fontSize: 12,
      fontColor: '#ffffff',
    },
  }),

  // ── sequence / UML 2.5 ────────────────────────────────────────────────
  // actor 外部参与者
  def('actor', 'ellipse', { defaultWidth: 60, defaultHeight: 90 }),
  // lifeline 对象生命线（带头部矩形与垂直时间轴）
  def('lifeline', 'rect', { radiusRatio: 0.1, defaultWidth: 80, defaultHeight: 320 }),
  // activation 激活条（执行规格，生命线上的细长矩形）
  def('activation', 'rect', {
    defaultWidth: 16,
    defaultHeight: 80,
    defaultStyle: { fillColor: '#ffffff', strokeColor: '#475569', strokeWidth: 1.5, fontSize: 10, textAlign: 'center' },
  }),
  // combinedFragment 组合片段（alt/loop/opt 容器）
  def('combinedFragment', 'rect', {
    radiusRatio: 0.04,
    defaultWidth: 240,
    defaultHeight: 160,
    labelPosition: 'top',
    defaultStyle: { fillColor: 'rgba(100, 116, 139, 0.04)', strokeColor: '#64748b', strokeWidth: 1.5, strokeDashArray: '4,3', fontSize: 12, textAlign: 'left' },
  }),
  // destruction 对象销毁符（生命线末端大黑叉）
  def('destruction', 'polygon', {
    points: [[0.1, 0.1], [0.5, 0.5], [0.9, 0.1], [1, 0.2], [0.6, 0.6], [1, 1], [0.9, 1.1], [0.5, 0.7], [0.1, 1.1], [0, 1], [0.4, 0.6], [0, 0.2]],
    defaultWidth: 24,
    defaultHeight: 24,
    defaultStyle: { fillColor: '#0f172a', strokeColor: '#0f172a', strokeWidth: 1.5, fontSize: 10, textAlign: 'center' },
  }),
  // 兼容旧时序图类型
  def('message', 'rect', { radiusRatio: 0.2, defaultWidth: 120, defaultHeight: 44 }),
  def('lifeseline', 'rect', { radiusRatio: 1, defaultWidth: 20, defaultHeight: 400 }),

  // ── stateMachine / UML 2.5 ────────────────────────────────────────────
  // initial 初始伪状态（实心黑色圆球）
  def('initial', 'ellipse', {
    defaultWidth: 24,
    defaultHeight: 24,
    defaultStyle: { fillColor: '#1e293b', strokeColor: '#0f172a', strokeWidth: 1, fontSize: 10, textAlign: 'center' },
  }),
  // final 终止状态（牛眼圆环）
  def('final', 'ellipse', {
    defaultWidth: 28,
    defaultHeight: 28,
    defaultStyle: { fillColor: '#ffffff', strokeColor: '#1e293b', strokeWidth: 2, fontSize: 10, textAlign: 'center' },
  }),
  // state 常规状态（圆角矩形）
  def('state', 'rect', { radiusRatio: 0.25, defaultWidth: 140, defaultHeight: 60 }),
  // choice 判定伪状态（分支菱形）
  def('choice', 'polygon', {
    points: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
    defaultWidth: 48,
    defaultHeight: 48,
  }),
  // forkJoin 并发分叉与汇合（黑色粗横条）
  def('forkJoin', 'rect', {
    defaultWidth: 80,
    defaultHeight: 8,
    defaultStyle: { fillColor: '#1e293b', strokeColor: '#0f172a', strokeWidth: 1, fontSize: 10, textAlign: 'center' },
  }),
  // compositeState 复合状态（带子状态的大圆角矩形）
  def('compositeState', 'rect', {
    radiusRatio: 0.08,
    defaultWidth: 220,
    defaultHeight: 150,
    labelPosition: 'top',
    defaultStyle: { fillColor: 'rgba(100, 116, 139, 0.05)', strokeColor: '#64748b', strokeWidth: 1.5, fontSize: 12, textAlign: 'left' },
  }),
  // 兼容旧状态机类型
  def('activity', 'rect', { radiusRatio: 1, defaultWidth: 140, defaultHeight: 52 }),
  def('useCase', 'ellipse', { defaultWidth: 140, defaultHeight: 64 }),

  // ── 其他 ──────────────────────────────────────────────────────────────
  def('image', 'rect', { defaultWidth: 160, defaultHeight: 120 }),
];

/** 动态符号注册表：内置 + registerSymbolDef 注册的自定义形状 */
const BY_TYPE = new Map<string, SymbolDef>(SYMBOL_DEFS.map((d) => [d.type, d]));
const FALLBACK = SYMBOL_DEFS.find((d) => d.type === 'rect') as SymbolDef;

/** 按类型取符号定义，未知类型回退为矩形 */
export function symbolDefForType(type: string): SymbolDef {
  return BY_TYPE.get(type) ?? FALLBACK;
}

/**
 * 注册自定义形状（v1.1.3）。
 * - 重复注册以最后一次为准
 * - svgPath 基于 viewBox 0 0 100 100，渲染时等比缩放
 * - 其余字段缺省回退内置 rect 定义（锚点/默认样式/标签位置）
 */
export function registerSymbolDef(def: Partial<SymbolDef> & Pick<SymbolDef, 'type' | 'geometry'>): void {
  if (!def || !def.type) return;
  BY_TYPE.set(def.type, { ...FALLBACK, ...def });
}

/**
 * 对 SVG path data 应用缩放 sx/sy（x 乘 sx，y 乘 sy）。
 * 逐 token 解析，保持命令与相对/绝对语义不变（H/V 命令单坐标特判）。
 */
function fmtNum(v: number): string {
  const r = v.toFixed(2);
  return r.replace(/\.?0+$/, '');
}

export function scalePathData(d: string, sx: number, sy: number): string {
  const tokens = d.match(/[a-zA-Z]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g) ?? [];
  let cmd = '';
  let paramIndex = 0;
  const out: string[] = [];

  for (const t of tokens) {
    if (/[a-zA-Z]/.test(t)) {
      cmd = t;
      paramIndex = 0;
      out.push(t);
      continue;
    }

    const v = parseFloat(t);
    const upperCmd = cmd.toUpperCase();

    if (upperCmd === 'H') {
      out.push(fmtNum(v * sx));
      paramIndex++;
    } else if (upperCmd === 'V') {
      out.push(fmtNum(v * sy));
      paramIndex++;
    } else if (upperCmd === 'A') {
      // SVG A 命令 7 参数循环: rx, ry, rotation, large-arc, sweep, x, y
      const mod = paramIndex % 7;
      if (mod === 0) {
        out.push(fmtNum(v * sx)); // rx
      } else if (mod === 1) {
        out.push(fmtNum(v * sy)); // ry
      } else if (mod === 2) {
        out.push(fmtNum(v));      // rotation 角度保持原样
      } else if (mod === 3 || mod === 4) {
        out.push(String(Math.round(v))); // 标志位必须为整数 0 或 1，绝不可乘以比例变小数
      } else if (mod === 5) {
        out.push(fmtNum(v * sx)); // x
      } else if (mod === 6) {
        out.push(fmtNum(v * sy)); // y
      }
      paramIndex++;
    } else {
      // M, L, C, S, Q, T 等成对坐标：偶数索引为 x，奇数索引为 y
      const isX = paramIndex % 2 === 0;
      out.push(fmtNum(isX ? v * sx : v * sy));
      paramIndex++;
    }
  }
  return out.join(' ');
}

/** 将 svgPath（0~100 viewBox）缩放到节点宽高，返回可直接使用的 path d */
export function scaledSvgPath(def: SymbolDef, width: number, height: number): string | undefined {
  if (!def.svgPath) return undefined;
  return scalePathData(def.svgPath, width / 100, height / 100);
}

/** 从 SVG 字符串提取首个 <path> 及其 viewBox（SVG 上传/粘贴解析） */
export function parseSvgToPath(svgText: string): { d: string; width: number; height: number } | null {
  if (!svgText) return null;
  const pathMatch = svgText.match(/<path[^>]*\bd=["']([^"']+)["']/i);
  if (!pathMatch) return null;
  const d = pathMatch[1];
  const vb = svgText.match(/viewBox=["']\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*["']/i);
  const width = vb ? parseFloat(vb[3]) : 100;
  const height = vb ? parseFloat(vb[4]) : 100;
  return { d, width: width > 0 ? width : 100, height: height > 0 ? height : 100 };
}

/** 将任意 viewBox 的 path 坐标归一化到 0~100 坐标系（注册前调用） */
export function normalizePathToViewBox(d: string, width: number, height: number): string {
  const safeW = width > 0 ? width : 100;
  const safeH = height > 0 ? height : 100;
  return scalePathData(d, 100 / safeW, 100 / safeH);
}

/** 归一化多边形 → 实际像素坐标 */
export function polygonPoints(def: SymbolDef, width: number, height: number): [number, number][] {
  const pts = def.points ?? [];
  return pts.map(([px, py]) => [px * width, py * height] as [number, number]);
}

/** 按归一化锚点取实际像素锚点（供连线路由使用） */
export function anchorPoint(def: SymbolDef, index: number, width: number, height: number): { x: number; y: number; side: string } {
  const a = def.anchors?.[index] ?? def.anchors?.[0] ?? { x: 0.5, y: 0.5, side: 'center' as const };
  return { x: a.x * width, y: a.y * height, side: a.side };
}

/** 判断类型是否在注册表中（供 ShapePanel 过滤未知形状） */
export function hasSymbolDef(type: string): boolean {
  return BY_TYPE.has(type);
}
