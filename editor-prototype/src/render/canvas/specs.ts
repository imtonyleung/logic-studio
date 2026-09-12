/**
 * lsd-render/canvas · 画布渲染描述层（纯函数，不依赖 zrender）
 *
 * 将 ViewNode/ViewEdge 转为平台无关的 ShapeSpec 描述，
 * 由 CanvasStage 物化为 zrender 元素。可单测。
 */
import type { ViewEdge, ViewNode } from '../../bridge/to-view';
import type { Lane, LabelPosition, NodeStyle, Phase } from '../../model/types';
import type { ArrowheadType, EdgeLineType } from '../../model/types';
import { polygonPoints, scalePathData, scaledSvgPath, symbolDefForType } from '../symbols';
import { bezierPath, getPort, getPortSpread, roundedPath, routeBezierPoints, routeOrthogonalPoints } from '../routing';
import type { PortSide } from '../routing';
import { sampleBezier } from '../geometry';
import type { MeasureFn } from './text-measure';
import { defaultMeasure } from './text-measure';
import { computeSwimlaneLayout, LANE_HEADER_H, PHASE_H } from '../swimlane-layout';

// ── 描述类型 ────────────────────────────────────────────────────────────────

interface StrokeSpec {
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  opacity?: number;
  dashArray?: string;
}

export type ShapeSpec =
  | ({ kind: 'rect'; x: number; y: number; width: number; height: number; r?: number } & StrokeSpec)
  | ({ kind: 'polygon'; points: [number, number][] } & StrokeSpec)
  | ({ kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number } & StrokeSpec)
  | ({ kind: 'polyline'; points: [number, number][]; d?: string } & StrokeSpec)
  | ({
      kind: 'path';
      /** 节点左上角（d 基于 0,0 基准，物化时平移） */
      x: number;
      y: number;
      /** 自定义形状 path d（已从 viewBox 100 缩放到节点宽高） */
      d: string;
    } & StrokeSpec)
  | {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      /** 逐行文本（方案C），供 SVG tspan / Canvas 多行渲染 */
      lines?: string[];
      fontSize: number;
      fill: string;
      fontWeight?: string;
      fontFamily?: string;
      align: 'left' | 'center' | 'right';
      baseline: 'top' | 'middle' | 'bottom';
      maxWidth: number;
    }
  | {
      kind: 'subprocess';
      x: number;
      y: number;
      width: number;
      height: number;
      /** 内部竖线条数，默认 2 */
      innerLines?: number;
    } & StrokeSpec;

export interface NodeDraw {
  nodeId: string;
  /** 几何图形（不含文本） */
  shapes: ShapeSpec[];
  /** 文字（LOD 可隐藏） */
  label: ShapeSpec | null;
}

export interface EdgeDraw {
  edgeId: string;
  shapes: ShapeSpec[];
  /** 跨页边目标 pageId */
  targetPageId?: string;
  /** 流动动画标记（CanvasStage 据此播放虚线动画） */
  animated?: boolean;
}

/** 泳道背景描述（头部条 + 内容区底 + 序号前缀/EX 变体） */
export interface LaneSpec {
  laneId: string;
  name: string;
  order: number;
  exception: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  headerHeight: number;
}

/** 阶段顶部带描述 */
export interface PhaseSpec {
  phaseId: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

// ── 样式解析 ────────────────────────────────────────────────────────────────

export interface ResolvedNodeStyle {
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  fillOpacity: number;
  opacity: number;
  strokeDashArray?: string;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: string;
  textAlign: 'left' | 'center' | 'right';
  textWrap?: boolean;
  fontColor?: string;
}

const DEFAULT_NODE_STYLE: ResolvedNodeStyle = {
  fillColor: '#ffffff',
  strokeColor: '#475569',
  strokeWidth: 1.5,
  fillOpacity: 1,
  opacity: 1,
  fontSize: 13,
  textAlign: 'center',
  textWrap: false,
  fontColor: '#1f2733',
};

export function resolveNodeStyle(style: NodeStyle | undefined): ResolvedNodeStyle {
  return {
    fillColor: style?.fillColor ?? DEFAULT_NODE_STYLE.fillColor,
    strokeColor: style?.strokeColor ?? DEFAULT_NODE_STYLE.strokeColor,
    strokeWidth: style?.strokeWidth ?? DEFAULT_NODE_STYLE.strokeWidth,
    fillOpacity: style?.fillOpacity ?? DEFAULT_NODE_STYLE.fillOpacity,
    opacity: style?.opacity ?? DEFAULT_NODE_STYLE.opacity,
    strokeDashArray: style?.strokeDashArray,
    fontSize: style?.fontSize ?? DEFAULT_NODE_STYLE.fontSize,
    fontFamily: style?.fontFamily,
    fontWeight: style?.fontWeight,
    textAlign: style?.textAlign ?? DEFAULT_NODE_STYLE.textAlign,
    textWrap: style?.textWrap ?? DEFAULT_NODE_STYLE.textWrap,
    fontColor: style?.fontColor ?? DEFAULT_NODE_STYLE.fontColor,
  };
}

/** 超长文本按 maxWidth 截断（Canvas 无自动换行，LOD 下只显示单行） */
function truncate(text: string, fontSize: number, maxWidth: number, measure?: MeasureFn): string {
  const m = measure ?? defaultMeasure;
  const w = m(text, fontSize);
  if (w <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (m(text.slice(0, mid), fontSize) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, Math.max(lo - 1, 1)) + '…';
}

/**
 * 按最大宽度换行，返回多行文本（方案C单一实现）
 * @param measure 可注入的测量器，默认 defaultMeasure（canvas 或估算表回退）
 * @param maxLines 最大行数，超出截断加省略号
 */
function wrapText(
  text: string,
  fontSize: number,
  maxWidth: number,
  measure: MeasureFn = defaultMeasure,
  maxLines?: number,
): string[] {
  const approx = (s: string) => measure(s, fontSize);
  if (approx(text) <= maxWidth) return [text];
  const lines: string[] = [];
  let remaining = text;
  while (remaining.length > 0) {
    if (approx(remaining) <= maxWidth) {
      lines.push(remaining);
      break;
    }
    // 二分查找最大可容纳字符数
    let lo = 1;
    let hi = remaining.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (approx(remaining.slice(0, mid)) <= maxWidth) lo = mid;
      else hi = mid - 1;
    }
    // 尽力在单词边界断行
    let breakAt = lo;
    for (let i = lo; i >= 1; i--) {
      if (remaining[i] === ' ' || remaining[i] === '\n') {
        breakAt = i;
        break;
      }
    }
    lines.push(remaining.slice(0, breakAt).trimEnd());
    remaining = remaining.slice(breakAt).trimStart();

    // 超出 maxLines 截断，最后一行加省略号
    if (maxLines !== undefined && lines.length >= maxLines) {
      const last = lines.pop()!;
      lines.push(truncate(last, fontSize, maxWidth));
      break;
    }
  }
  return lines;
}

/** 计算多行文本的显示行数、最大宽度和总高度 */
function measureTextLines(text: string, fontSize: number, lineHeight: number = 1.3, measure?: MeasureFn): {
  lines: string[];
  lineCount: number;
  maxWidth: number;
  totalHeight: number;
} {
  const lines = text.split('\n');
  const lineCount = lines.length;
  const m = measure ?? defaultMeasure;
  let maxWidth = 0;
  for (const line of lines) {
    const w = m(line, fontSize);
    if (w > maxWidth) maxWidth = w;
  }
  return {
    lines,
    lineCount,
    maxWidth,
    totalHeight: lineCount * fontSize * lineHeight,
  };
}

// ── 节点 → 描述 ────────────────────────────────────────────────────────────

export function nodeToSpecs(
  node: ViewNode,
  options?: { lod?: 'full' | 'low'; measure?: MeasureFn },
): NodeDraw {
  // B6：系统边界/区域容器（zone）专属渲染 —— 虚线圆角容器 + 左上角顶部标签
  if (node.type === 'zone') {
    return zoneToSpecs(node);
  }

  const def = symbolDefForType(node.type);
  const { x, y } = node.position;
  const width = node.width;
  const height = node.height;
  const w = Math.max(width ?? def.defaultWidth, 1);
  const h = Math.max(height ?? def.defaultHeight, 1);
  const style = resolveNodeStyle(node.data?.style);
  const dashArray = style.strokeDashArray;
  const fillOpacity = style.fillOpacity * style.opacity;
  const shapeStyle = {
    fill: style.fillColor,
    stroke: style.strokeColor,
    lineWidth: style.strokeWidth,
    opacity: fillOpacity,
    dashArray,
  };

  let shape: ShapeSpec;
  const shapes: ShapeSpec[] = [];

  if (node.type === 'database' || node.type === 'cylinder') {
    // 1. 标准 ISO 5807 数据库 / 圆柱体：立体椭圆封顶 + 垂直筒身与下弧面 + 中间分层微弧线
    const ry = Math.min(18, Math.max(8, h * 0.18));
    const rx = w / 2;
    // 筒身底面封闭路径
    const bodyD = `M 0 ${ry} L 0 ${h - ry} A ${rx} ${ry} 0 0 0 ${w} ${h - ry} L ${w} ${ry} Z`;
    shape = { kind: 'path', x, y, d: bodyD, ...shapeStyle };
    shapes.push(shape);
    // 顶部立体椭圆盖面
    shapes.push({
      kind: 'ellipse',
      cx: x + rx,
      cy: y + ry,
      rx,
      ry,
      ...shapeStyle,
    });
    // 中间层分隔微弧线（增强存储介质立体卷感）
    shapes.push({
      kind: 'path',
      x,
      y: y + h * 0.42,
      d: `M 0 0 A ${rx} ${ry} 0 0 0 ${w} 0`,
      fill: 'none',
      stroke: style.strokeColor,
      lineWidth: style.strokeWidth,
      opacity: shapeStyle.opacity,
    });
  } else if (node.type === 'cloud') {
    // 2. 标准云端图元：饱满多拱相交圆弧外廓 + 平直微弧底面
    const cloudRaw = 'M 18 76 H 82 A 15 15 0 0 0 85 46 A 22 22 0 0 0 42 32 A 20 20 0 0 0 18 52 A 16 16 0 0 0 18 76 Z';
    const d = scalePathData(cloudRaw, w / 100, h / 100);
    shape = { kind: 'path', x, y, d, ...shapeStyle };
    shapes.push(shape);
  } else if (node.type === 'document') {
    // 3. 标准 ISO 5807 文档图元：顶部平齐、两侧垂直、底部平滑 S 型正弦波浪卷边
    const wh = Math.min(16, Math.max(6, h * 0.16));
    const docD = `M 0 0 H ${w} V ${h - wh} C ${w * 0.75} ${h + wh * 0.6}, ${w * 0.5} ${h - wh * 1.6}, ${w * 0.5} ${h - wh * 0.5} C ${w * 0.25} ${h + wh * 0.6}, 0 ${h - wh * 1.6}, 0 ${h - wh} Z`;
    shape = { kind: 'path', x, y, d: docD, ...shapeStyle };
    shapes.push(shape);
  } else if (node.type === 'actor') {
    // 4. UML 2.5 参与者标准火柴人（头部圆球 + 垂直躯干 + 水平展开双臂 + 人字分叉双腿）
    const headR = Math.min(w * 0.22, 14);
    const headCy = y + headR + 2;
    shape = { kind: 'ellipse', cx: x + w / 2, cy: headCy, rx: headR, ry: headR, ...shapeStyle };
    shapes.push(shape);
    const neckY = headCy + headR;
    const crotchY = y + h * 0.66;
    const armY = y + h * 0.38;
    // 躯干主线
    shapes.push({
      kind: 'polyline',
      points: [[x + w / 2, neckY], [x + w / 2, crotchY]],
      stroke: style.strokeColor,
      lineWidth: style.strokeWidth * 1.2,
      opacity: shapeStyle.opacity,
    });
    // 左右手臂
    shapes.push({
      kind: 'polyline',
      points: [[x + w * 0.1, armY], [x + w * 0.9, armY]],
      stroke: style.strokeColor,
      lineWidth: style.strokeWidth * 1.2,
      opacity: shapeStyle.opacity,
    });
    // 左腿
    shapes.push({
      kind: 'polyline',
      points: [[x + w / 2, crotchY], [x + w * 0.18, y + h - 2]],
      stroke: style.strokeColor,
      lineWidth: style.strokeWidth * 1.2,
      opacity: shapeStyle.opacity,
    });
    // 右腿
    shapes.push({
      kind: 'polyline',
      points: [[x + w / 2, crotchY], [x + w * 0.82, y + h - 2]],
      stroke: style.strokeColor,
      lineWidth: style.strokeWidth * 1.2,
      opacity: shapeStyle.opacity,
    });
  } else if (def.geometry === 'ellipse') {
    shape = { kind: 'ellipse', cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2, ...shapeStyle };
    shapes.push(shape);
  } else if (def.geometry === 'polygon') {
    const pts = polygonPoints(def, w, h).map(([px, py]) => [x + px, y + py] as [number, number]);
    shape = { kind: 'polygon', points: pts, ...shapeStyle };
    shapes.push(shape);
  } else if (def.geometry === 'path' && def.svgPath) {
    // 自定义形状：viewBox 100 缩放后物化为 zrender.Path
    const d = scaledSvgPath(def, w, h) ?? '';
    shape = { kind: 'path', x, y, d, ...shapeStyle };
    shapes.push(shape);
  } else if (node.type === 'predefinedProcess') {
    // 子流程符号：矩形 + 内部两条竖线
    const lines = 2;
    shape = { kind: 'subprocess', x, y, width: w, height: h, innerLines: lines, ...shapeStyle };
    shapes.push(shape);
  } else {
    const ratio = def.radiusRatio ?? 0;
    const r = Math.round(Math.min(w, h) * ratio);
    shape = { kind: 'rect', x, y, width: w, height: h, r, ...shapeStyle };
    shapes.push(shape);
  }

  // C7：网络安全/架构素材 —— 在卡片底上叠加内嵌白线图标（def.iconSvg, viewBox 0~100）。
  // 图标等比缩放到节点短边的 ~56%，垂直居中略偏上（为底部 label 让位），
  // fill 置 none、stroke 白色（lineWidth 不随缩放，视觉恒细）。
  if (def.iconSvg && (def.geometry === 'rect' || def.geometry === 'ellipse')) {
    const iconBox = Math.min(w, h) * 0.56;
    const s = iconBox / 100;
    const d = scalePathData(def.iconSvg, s, s);
    const iconStrokeW = Math.max(1.5, Math.min(2.5, w / 60));
    shapes.push({
      kind: 'path',
      x: x + w / 2 - 50 * s,
      y: y + h / 2 - 50 * s - h * 0.04,
      d,
      fill: 'none',
      stroke: '#ffffff',
      lineWidth: iconStrokeW,
      opacity: 0.92,
    });
  }

  // 特化类型扩展：
  // 1. UML 终止状态（牛眼）：外圆环 + 内嵌实心小黑球
  if (node.type === 'final') {
    shapes.push({
      kind: 'ellipse',
      cx: x + w / 2,
      cy: y + h / 2,
      rx: Math.max(3, w * 0.26),
      ry: Math.max(3, h * 0.26),
      fill: style.strokeColor || '#0f172a',
      stroke: 'none',
      lineWidth: 0,
    });
  }

  // 2. UML 时序图生命线（lifeline）：顶部对象头矩形 + 向下贯穿垂直虚线
  if (node.type === 'lifeline') {
    const headH = 36;
    // 替换第 0 个形状为顶部对象头矩形
    shapes[0] = { kind: 'rect', x, y, width: w, height: headH, r: 4, ...shapeStyle };
    // 垂下垂直时间轴虚线
    shapes.push({
      kind: 'polyline',
      points: [
        [x + w / 2, y + headH],
        [x + w / 2, y + h],
      ],
      stroke: style.strokeColor || '#94a3b8',
      lineWidth: 1.5,
      dashArray: '6,4',
    });
  }

  // 3. 通用结构化资产/流程卡片（Smart Card）：Header分割线 + Badge胶囊 + 参数点阵 + 底部产出槽
  if (node.type === 'card') {
    const rawData = (node.data || {}) as Record<string, any>;
    const sourceData = (rawData.sourceData || {}) as Record<string, any>;
    const headerH = 26;
    const paddingX = 10;

    // Header 与 Body 分割线
    shapes.push({
      kind: 'polyline',
      points: [
        [x, y + headerH],
        [x + w, y + headerH],
      ],
      stroke: style.strokeColor || '#cbd5e1',
      lineWidth: 1,
      opacity: 0.45,
    });

    // 分类 Badge 胶囊（若指定 badge）
    const badgeVal = rawData.badge ?? sourceData.badge;
    const badgeText = typeof badgeVal === 'string' ? badgeVal : badgeVal?.text;
    if (badgeText) {
      const badgeW = Math.max(34, badgeText.length * 11 + 10);
      const bx = x + w - badgeW - 8;
      const by = y + 4;
      shapes.push({
        kind: 'rect',
        x: bx,
        y: by,
        width: badgeW,
        height: 17,
        r: 3,
        fill: 'rgba(99, 102, 241, 0.12)',
        stroke: 'rgba(99, 102, 241, 0.35)',
        lineWidth: 1,
        opacity: 0.95,
      });
      shapes.push({
        kind: 'text',
        x: bx + badgeW / 2,
        y: by + 8.5,
        text: badgeText,
        fontSize: 10,
        fill: '#4f46e5',
        fontWeight: '600',
        align: 'center',
        baseline: 'middle',
        maxWidth: badgeW,
      });
    }

    // 属性点阵清单（Attributes / Properties）
    const customBiz = (sourceData.business?.custom || {}) as Record<string, string>;
    const directAttrs = Array.isArray(rawData.attributes) ? rawData.attributes : [];
    const attrItems: string[] = [
      ...directAttrs,
      ...Object.entries(customBiz).map(([k, v]) => (v ? `${k}: ${v}` : k)),
    ];

    const hasOutput = Boolean(rawData.outputSpec || sourceData.outputSpec);
    const outputH = hasOutput ? 20 : 0;
    const maxLines = hasOutput ? 2 : 3;

    let curY = y + headerH + 6;
    attrItems.slice(0, maxLines).forEach((itemText) => {
      shapes.push({
        kind: 'text',
        x: x + paddingX,
        y: curY,
        text: `• ${itemText}`,
        fontSize: 10.5,
        fill: style.fontColor ? `${style.fontColor}b3` : '#64748b',
        align: 'left',
        baseline: 'top',
        maxWidth: w - paddingX * 2,
      });
      curY += 14;
    });

    // 底部产出标注槽（Footer Output Spec）
    const outputText = (rawData.outputSpec || sourceData.outputSpec) as string | undefined;
    if (outputText) {
      const oy = y + h - outputH;
      shapes.push({
        kind: 'rect',
        x,
        y: oy,
        width: w,
        height: outputH,
        r: 0,
        fill: 'rgba(15, 23, 42, 0.05)',
        stroke: style.strokeColor || '#cbd5e1',
        lineWidth: 1,
        opacity: 0.7,
      });
      shapes.push({
        kind: 'text',
        x: x + paddingX,
        y: oy + outputH / 2,
        text: `⚡ ${outputText}`,
        fontSize: 10,
        fill: '#0284c7',
        fontWeight: '500',
        align: 'left',
        baseline: 'middle',
        maxWidth: w - paddingX * 2,
      });
    }
  }

  const label = buildLabel(node, def.labelPosition, w, h, style, options);
  return { nodeId: node.id, shapes, label };
}

/**
 * B6：系统边界/区域容器（zone）—— 虚线圆角外框 + 左上角顶部标签。
 * 供在结构图上圈定“某个边界/网络区域/子系统范围”，其他节点叠加其内。
 */
function zoneToSpecs(node: ViewNode): NodeDraw {
  const { x, y } = node.position;
  const w = Math.max(node.width ?? 260, 1);
  const h = Math.max(node.height ?? 180, 1);
  const style = resolveNodeStyle(node.data?.style);
  const fillOpacity = style.fillOpacity * style.opacity;

  // 外框：虚线圆角矩形（默认虚线段 6,4；可用 style.strokeDashArray 覆盖）
  const body: ShapeSpec = {
    kind: 'rect',
    x,
    y,
    width: w,
    height: h,
    r: Math.round(Math.min(w, h) * 0.06),
    fill: style.fillColor,
    stroke: style.strokeColor,
    lineWidth: style.strokeWidth,
    opacity: fillOpacity,
    dashArray: style.strokeDashArray ?? '6,4',
  };

  // 顶部标签：标题文字绘制在容器内部左上角（若 label 为空则不渲染）
  let label: ShapeSpec | null = null;
  const text = (node.data?.label ?? '').trim();
  if (text) {
    const padding = 12;
    const fontSize = Math.min(style.fontSize || 13, 14);
    label = {
      kind: 'text',
      x: x + padding,
      y: y + 8,
      text,
      fontSize,
      fill: style.fontColor ?? '#e2e8f0',
      fontWeight: '600',
      fontFamily: style.fontFamily,
      align: 'left',
      baseline: 'top',
      maxWidth: Math.max(w - padding * 2, 20),
    };
  }

  return { nodeId: node.id, shapes: [body], label };
}

function buildLabel(
  node: ViewNode,
  labelPosition: LabelPosition,
  w: number,
  h: number,
  style: ResolvedNodeStyle,
  options?: { lod?: 'full' | 'low'; measure?: MeasureFn },
): ShapeSpec | null {
  const text = (node.data?.label ?? '').trim();
  if (!text) return null;
  const { x, y } = node.position;
  const padding = 6;
  const maxWidth = Math.max(w - padding * 2, 20);
  const lineHeight = 1.3;
  const measure = options?.measure ?? defaultMeasure;

  // 卡片类型（card）：标题固定位于 Header 左上角单行显示，与右侧 Badge 对应
  if (node.type === 'card') {
    const rawData = (node.data || {}) as Record<string, any>;
    const hasBadge = Boolean(rawData.badge ?? rawData.sourceData?.badge);
    return {
      kind: 'text',
      x: x + 10,
      y: y + 6,
      text: truncate(text, 12, Math.max(w - (hasBadge ? 70 : 24), 30), measure),
      fontSize: 12,
      fill: style.fontColor ?? '#0f172a',
      fontWeight: '600',
      fontFamily: style.fontFamily,
      align: 'left',
      baseline: 'top',
      maxWidth: Math.max(w - (hasBadge ? 70 : 24), 30),
    };
  }

  // LOD：缩放 <0.5 时跳过拆行，直接单行省略（复用现有 truncate）
  if (options?.lod === 'low') {
    const displayText = truncate(text, style.fontSize, maxWidth, measure);
    return {
      kind: 'text',
      x: x + w / 2,
      y: y + h / 2,
      text: displayText,
      fontSize: style.fontSize,
      fill: style.fontColor ?? '#1f2733',
      fontWeight: style.fontWeight,
      fontFamily: style.fontFamily,
      align: style.textAlign,
      baseline: 'middle' as const,
      maxWidth,
    };
  }

  // 文本适配：自动换行 → 收缩 → 省略号
  let displayText: string;
  let lines: string[];
  let fontSize = style.fontSize;

  if (style.textWrap) {
    // 尝试换行
    lines = wrapText(text, fontSize, maxWidth, measure);
    // 判断是否超高
    const totalHeight = lines.length * fontSize * lineHeight;
    // 允许使用节点高度的 80% 作为文本区
    const maxTextHeight = Math.max(h - padding * 2, fontSize * lineHeight);

    if (totalHeight > maxTextHeight && fontSize > 8) {
      // 收缩字号尝试（≤5 次迭代，方案C约束）
      let shrunkFontSize = fontSize;
      let shrunkLines: string[] | null = null;
      const shrinkSteps = [fontSize - 2, fontSize - 4, fontSize - 6, fontSize - 8, 8];
      for (const fs of shrinkSteps) {
        if (fs <= 0) break;
        const candidate = wrapText(text, fs, maxWidth, measure);
        const cl = candidate.length * fs * lineHeight;
        if (cl <= maxTextHeight) {
          shrunkFontSize = fs;
          shrunkLines = candidate;
          break;
        }
      }
      if (shrunkLines) {
        fontSize = shrunkFontSize;
        lines = shrunkLines;
        displayText = lines.join('\n');
      } else {
        // 收缩也放不下 → 单行省略号
        displayText = truncate(text, fontSize, maxWidth, measure);
        lines = [displayText];
      }
    } else {
      displayText = lines.join('\n');
    }
  } else {
    displayText = truncate(text, fontSize, maxWidth, measure);
    lines = [displayText];
  }

  // 计算文本锚点位置：水平锚点根据 style.textAlign 精确对齐（left 紧贴左边距，right 紧贴右边距，center 居中）
  let cx = x + w / 2;
  if (style.textAlign === 'left') {
    cx = x + padding;
  } else if (style.textAlign === 'right') {
    cx = x + w - padding;
  }

  let cy = y + h / 2;
  let baseline: 'top' | 'middle' | 'bottom' = 'middle';

  if (node.type === 'actor') {
    cx = x + w / 2;
    cy = y + h + 4;
    baseline = 'top';
  } else if (labelPosition === 'top') {
    cy = y + padding;
    baseline = 'top';
  } else if (labelPosition === 'bottom') {
    cy = y + h - padding;
    baseline = 'bottom';
  } else if (labelPosition === 'left') {
    cx = x + padding;
  } else if (labelPosition === 'right') {
    cx = x + w - padding;
  }

  // 垂直居中对齐：zrender 的 Text 原生支持多行文本基于 y 坐标进行 verticalAlign: 'middle' 绝对居中
  // 切勿手动减去多行高度差（否则会导致文字整体向上偏移，无法在方框内居中）
  if (baseline === 'middle') {
    cy = y + h / 2;
  }

  return {
    kind: 'text',
    x: cx,
    y: cy,
    text: displayText,
    lines,
    fontSize,
    fill: style.fontColor ?? '#1f2733',
    fontWeight: style.fontWeight,
    fontFamily: style.fontFamily,
    align: style.textAlign,
    baseline,
    maxWidth,
  };
}

// ── 边 → 描述 ───────────────────────────────────────────────────────────────

export interface Point {
  x: number;
  y: number;
}

/** 同侧多连线展开上下文（用于 Automatic Port Spread） */
export interface PortSpreadContext {
  srcIndex: number;
  srcTotal: number;
  tgtIndex: number;
  tgtTotal: number;
}

function nodeCenter(node: ViewNode): Point {
  return { x: node.position.x + (node.width ?? 0) / 2, y: node.position.y + (node.height ?? 0) / 2 };
}

/** 从 source 端口/中心 到 target 端口/中心，支持三种布线 + 6 种箭头 + 动画标记 */
export function edgeToSpecs(
  edge: ViewEdge,
  nodeById: Map<string, ViewNode>,
  spreadCtx?: PortSpreadContext,
): EdgeDraw | null {
  const source = nodeById.get(edge.source);
  const target = nodeById.get(edge.target);
  if (!source || !target) return null;

  const stroke = (edge.style?.stroke as string | undefined) ?? '#64748b';
  const lineWidth = Number(edge.style?.strokeWidth ?? 2);
  const dashArray = (edge.style?.strokeDasharray as string | undefined) ?? undefined;
  const crossPage = edge.data?.crossPage === true;
  const targetPageId = edge.data?.targetPageId as string | undefined;
  const animated = edge.animated === true || edge.data?.lsdAnimated === true;
  const arrowhead: ArrowheadType =
    (edge.data?.lsdArrowhead as ArrowheadType | undefined) ?? 'classic';
  // 默认正交布线：横竖对齐的节点自然连成直线，错位节点自动折线（Archify 风格，杜绝斜连/曲线连）
  const lineType: EdgeLineType = (edge.data?.lsdLineType as EdgeLineType | undefined) ?? 'orthogonal';

  // 端口解析：sourceHandle/targetHandle 直接携带 side（如 'right'/'source-right'）；
  // 兼容 fromPort/toPort（经 data.lsdFromPort/lsdToPort 透传）
  const srcSide = resolveSide(edge.sourceHandle ?? (edge.data?.lsdFromPort as string | undefined));
  const tgtSide = resolveSide(edge.targetHandle ?? (edge.data?.lsdToPort as string | undefined));

  // 计算两节点几何相对方位（Auto Port Docking 兜底）
  const sCenter = nodeCenter(source);
  const tCenter = nodeCenter(target);
  const dx = tCenter.x - sCenter.x;
  const dy = tCenter.y - sCenter.y;

  let effectiveSrcSide: PortSide = srcSide ?? 'right';
  let effectiveTgtSide: PortSide = tgtSide ?? 'left';

  // 仅当用户未显式指定端口时，根据相对空间方位自动智能吸附（若用户已调整则严格锁定用户选择）
  if (!srcSide || !tgtSide) {
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (!srcSide) effectiveSrcSide = dx >= 0 ? 'right' : 'left';
      if (!tgtSide) effectiveTgtSide = dx >= 0 ? 'left' : 'right';
    } else {
      if (!srcSide) effectiveSrcSide = dy >= 0 ? 'bottom' : 'top';
      if (!tgtSide) effectiveTgtSide = dy >= 0 ? 'top' : 'bottom';
    }
  }

  // 结合同侧多端口自动展开（Automatic Port Spread）：多线接入同侧时错开端口，避免扎堆重叠
  const s = spreadCtx
    ? getPortSpread(source, effectiveSrcSide, spreadCtx.srcIndex, spreadCtx.srcTotal)
    : getPort(source, effectiveSrcSide);
  const t = spreadCtx
    ? getPortSpread(target, effectiveTgtSide, spreadCtx.tgtIndex, spreadCtx.tgtTotal)
    : getPort(target, effectiveTgtSide);

  // 路由（bezier 采样为多段折线逼近）
  let points: [number, number][];
  let roundedD: string | undefined = undefined;
  if (lineType === 'orthogonal') {
    // 避障：其余节点作为障碍，绕开中间节点（根治 edge-node-intersect）
    const obstacles = Array.from(nodeById.values())
      .filter((n) => n.id !== source.id && n.id !== target.id)
      .map((n) => ({ x: n.position.x, y: n.position.y, width: n.width ?? 0, height: n.height ?? 0 }));
    points = routeOrthogonalPoints([s.x, s.y], [t.x, t.y], { obstacles });
    // 借鉴 archify roundedPath：生成带平滑圆角的二次贝塞尔路径供渲染层使用，同时保留 points 几何骨架
    if (points.length >= 3) {
      roundedD = roundedPath(points, 6);
    }
  } else if (lineType === 'bezier') {
    points = sampleBezier(routeBezierPoints([s.x, s.y], [t.x, t.y]));
    roundedD = bezierPath([s.x, s.y], [t.x, t.y]);
  } else {
    points = [[s.x, s.y], [t.x, t.y]];
  }

  const shapes: ShapeSpec[] = [
    {
      kind: 'polyline',
      points,
      d: roundedD,
      stroke,
      lineWidth,
      dashArray: animated ? '8,6' : crossPage ? '6,4' : dashArray,
    },
  ];

  if (arrowhead !== 'none') {
    const arrow = buildArrowhead(arrowhead, points, stroke, lineWidth);
    if (arrow) shapes.push(...arrow);
  }

  return { edgeId: edge.id, shapes, targetPageId, animated };
}

/** 从 handle/port id 解析端口方向（'right' / 'source-right' / 'target-bottom'） */
function resolveSide(handle: string | undefined): PortSide | null {
  if (!handle) return null;
  const side = handle.replace(/^(source|target)-/, '') as PortSide;
  return (['top', 'bottom', 'left', 'right'] as PortSide[]).includes(side) ? side : null;
}

/** 按箭头类型生成尾部形状（base 为末端点，方向取自最后一段） */
function buildArrowhead(
  arrowhead: ArrowheadType,
  points: [number, number][],
  stroke: string,
  lineWidth: number,
): ShapeSpec[] {
  const last = points[points.length - 1];
  const prev = points[points.length - 2] ?? last;
  let dx = last[0] - prev[0];
  let dy = last[1] - prev[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [];
  dx /= len;
  dy /= len;
  const vx = -dy;
  const vy = dx;

  const arrowLen = 9 + lineWidth;
  const arrowHalf = 4 + lineWidth / 2;

  const base: [number, number] = [last[0], last[1]];
  const wing1: [number, number] = [
    last[0] - arrowLen * dx + arrowHalf * vx,
    last[1] - arrowLen * dy + arrowHalf * vy,
  ];
  const wing2: [number, number] = [
    last[0] - arrowLen * dx - arrowHalf * vx,
    last[1] - arrowLen * dy - arrowHalf * vy,
  ];

  switch (arrowhead) {
    case 'classic':
      // 开放 V 形
      return [{ kind: 'polyline', points: [wing1, base, wing2], stroke, lineWidth }];
    case 'triangle':
    case 'block':
      return [{ kind: 'polygon', points: [base, wing1, wing2], fill: stroke }];
    case 'diamond':
      return [
        {
          kind: 'polygon',
          points: [
            base,
            wing1,
            [last[0] - arrowLen * 2 * dx, last[1] - arrowLen * 2 * dy],
            wing2,
          ],
          fill: stroke,
        },
      ];
    case 'circle':
      return [
        {
          kind: 'ellipse',
          cx: last[0] - arrowLen * 0.5 * dx,
          cy: last[1] - arrowLen * 0.5 * dy,
          rx: arrowLen * 0.55,
          ry: arrowLen * 0.55,
          fill: stroke,
        },
      ];
    default:
      return [];
  }
}

// ── 整页描述 ───────────────────────────────────────────────────────────────

export interface PageDraw {
  nodes: NodeDraw[];
  edges: EdgeDraw[];
  lanes: LaneSpec[];
  phases: PhaseSpec[];
}

export function pageToSpecs(nodes: ViewNode[], edges: ViewEdge[], lanes?: Lane[], phases?: Phase[]): PageDraw {
  const nodeById = new Map<string, ViewNode>(nodes.map((n) => [n.id, n]));
  const laneSpecs: LaneSpec[] = [];
  const phaseSpecs: PhaseSpec[] = [];

  const layout = computeSwimlaneLayout(nodes, lanes ?? [], phases ?? []);
  if (layout) {
    for (const lane of layout.lanes) {
      laneSpecs.push({
        laneId: lane.id,
        name: lane.name,
        order: lane.order,
        exception: lane.exception,
        x: lane.rect.x,
        y: lane.rect.y,
        width: lane.rect.width,
        height: lane.rect.height,
        headerHeight: LANE_HEADER_H,
      });
    }
    for (const phase of layout.phases) {
      phaseSpecs.push({
        phaseId: phase.id,
        name: phase.name,
        x: phase.rect.x,
        y: phase.rect.y,
        width: phase.rect.width,
        height: phase.rect.height,
      });
    }
  }

  // 统计每条边的同侧连线索引与总量（Automatic Port Spread 自动分散避让）
  const srcSideCount = new Map<string, number>();
  const tgtSideCount = new Map<string, number>();

  const edgeSides = edges.map((edge) => {
    const srcSide = resolveSide(edge.sourceHandle ?? (edge.data?.lsdFromPort as string | undefined));
    const tgtSide = resolveSide(edge.targetHandle ?? (edge.data?.lsdToPort as string | undefined));
    const srcKey = srcSide ? `${edge.source}:${srcSide}` : '';
    const tgtKey = tgtSide ? `${edge.target}:${tgtSide}` : '';
    if (srcKey) srcSideCount.set(srcKey, (srcSideCount.get(srcKey) || 0) + 1);
    if (tgtKey) tgtSideCount.set(tgtKey, (tgtSideCount.get(tgtKey) || 0) + 1);
    return { srcKey, tgtKey };
  });

  const srcSideSeen = new Map<string, number>();
  const tgtSideSeen = new Map<string, number>();

  const spreadContexts: PortSpreadContext[] = edgeSides.map((item) => {
    let srcIndex = 0;
    let srcTotal = 1;
    if (item.srcKey) {
      srcIndex = srcSideSeen.get(item.srcKey) || 0;
      srcSideSeen.set(item.srcKey, srcIndex + 1);
      srcTotal = srcSideCount.get(item.srcKey) || 1;
    }
    let tgtIndex = 0;
    let tgtTotal = 1;
    if (item.tgtKey) {
      tgtIndex = tgtSideSeen.get(item.tgtKey) || 0;
      tgtSideSeen.set(item.tgtKey, tgtIndex + 1);
      tgtTotal = tgtSideCount.get(item.tgtKey) || 1;
    }
    return { srcIndex, srcTotal, tgtIndex, tgtTotal };
  });

  return {
    nodes: nodes.map((n) => nodeToSpecs(n)),
    edges: edges
      .map((e, idx) => edgeToSpecs(e, nodeById, spreadContexts[idx]))
      .filter((e): e is EdgeDraw => e !== null),
    lanes: laneSpecs,
    phases: phaseSpecs,
  };
}
