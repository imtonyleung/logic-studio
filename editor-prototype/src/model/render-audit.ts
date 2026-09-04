/**
 * Render Audit · 渲染自检器
 *
 * 检测渲染层面的质量问题：
 * - 文本溢出节点边界
 * - 节点间几何碰撞
 * - 连线穿过节点
 * - 标签可读性（颜色对比度）
 */
import type { Page, Node, Edge } from '../model';
import { detectCollisions as detectBoxCollisions, polylineIntersectsRect } from '../render/geometry';

export type AuditSeverity = 'error' | 'warning' | 'info';

export type AuditCode =
  | 'text-overflow'        // 文本溢出节点
  | 'node-collision'       // 节点碰撞
  | 'edge-node-intersect'  // 连线穿过节点
  | 'edge-crossing'        // 连线与连线交叉（specs 几何 lint 新增）
  | 'low-contrast'         // 低对比度（可读性差）
  | 'label-clipped'        // 标签被裁剪
  | 'overflow-boundary'    // 节点超出画布边界
  | 'min-font-size'        // 最小字号不足（屏幕 <12px、打印 <10.7px）
  | 'clickable-area';      // 可点击面积不足（节点 <44px、连线命中带 <3px）

export interface AuditIssue {
  code: AuditCode;
  severity: AuditSeverity;
  message: string;
  path: string;
  affectedIds?: string[];
  metrics?: Record<string, number>;
}

export interface AuditReport {
  totalIssues: number;
  errors: number;
  warnings: number;
  infos: number;
  issues: AuditIssue[];
  score: number; // 0-100，越高越好
}

/* ── 文本度量模拟（基于平均字符宽度） ────────────────── */

const AVG_CHAR_WIDTH = 8; // 像素，针对默认字体
const LINE_HEIGHT = 1.4;
const PADDING_X = 24;
const PADDING_Y = 12;

function estimateTextBounds(text: string, fontSize: number = 14): { width: number; height: number } {
  const lines = text.split('\n');
  const maxWidth = Math.max(...lines.map((l) => l.length * fontSize * 0.6));
  const height = lines.length * fontSize * LINE_HEIGHT;
  return { width: maxWidth, height };
}

/* ── 主入口 ───────────────────────────────────────────── */

export function auditRender(page: Page, canvasSize?: { width: number; height: number }): AuditReport {
  const issues: AuditIssue[] = [];
  const { nodes, edges } = page;

  // 1. 文本溢出检测
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const textBounds = estimateTextBounds(node.label, node.style?.fontSize ?? 14);
    const nodeContentWidth = textBounds.width + PADDING_X * 2;
    const nodeContentHeight = textBounds.height + PADDING_Y * 2;

    if (nodeContentWidth > node.width || nodeContentHeight > node.height) {
      issues.push({
        code: 'text-overflow',
        severity: 'warning',
        message: `节点 "${node.label.slice(0, 20)}..." 文字可能溢出 (${Math.round(nodeContentWidth)}×${Math.round(nodeContentHeight)} > ${node.width}×${node.height})`,
        path: `nodes[${i}]`,
        affectedIds: [node.id],
        metrics: { textWidth: nodeContentWidth, textHeight: nodeContentHeight, nodeWidth: node.width, nodeHeight: node.height },
      });
    }
  }

  // 2. 节点碰撞检测
  const collisions = detectCollisions(nodes);
  for (const collision of collisions) {
    issues.push({
      code: 'node-collision',
      severity: 'error',
      message: `节点碰撞: ${collision.nodeIds[0]} 与 ${collision.nodeIds[1]} 重叠 ${(collision.overlap.x * collision.overlap.y).toFixed(0)}px²`,
      path: `nodes`,
      affectedIds: collision.nodeIds,
      metrics: collision.overlap,
    });
  }

  // 3. 连线穿过节点检测
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    const sourceNode = nodes.find((n) => n.id === edge.from);
    const targetNode = nodes.find((n) => n.id === edge.to);

    if (sourceNode && targetNode) {
      const crossingNodes = checkEdgeCrossesNodes(edge, sourceNode, targetNode, nodes);
      if (crossingNodes.length > 0) {
        issues.push({
          code: 'edge-node-intersect',
          severity: 'warning',
          message: `连线穿过 ${crossingNodes.length} 个节点: ${crossingNodes.join(', ')}`,
          path: `edges[${i}]`,
          affectedIds: [edge.id, ...crossingNodes],
        });
      }
    }
  }

  // 4. 最小字号检测（rd-001）
  const MIN_FONT_SIZE_SCREEN = 12;    // 屏幕 warning
  const MIN_FONT_SIZE_PRINT = 10.7;   // 打印 error

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const fs = node.style?.fontSize ?? 13;
    if (fs < MIN_FONT_SIZE_PRINT) {
      issues.push({
        code: 'min-font-size',
        severity: 'error',
        message: `节点 "${node.label.slice(0, 20)}..." 字号 ${fs}px 低于打印下限 ${MIN_FONT_SIZE_PRINT}px`,
        path: `nodes[${i}]`,
        affectedIds: [node.id],
        metrics: { fontSize: fs, threshold: MIN_FONT_SIZE_PRINT },
      });
    } else if (fs < MIN_FONT_SIZE_SCREEN) {
      issues.push({
        code: 'min-font-size',
        severity: 'warning',
        message: `节点 "${node.label.slice(0, 20)}..." 字号 ${fs}px 低于推荐 ${MIN_FONT_SIZE_SCREEN}px`,
        path: `nodes[${i}]`,
        affectedIds: [node.id],
        metrics: { fontSize: fs, threshold: MIN_FONT_SIZE_SCREEN },
      });
    }
  }

  // 泳道头/组标签字号检查
  if (page.lanes) {
    for (let i = 0; i < page.lanes.length; i++) {
      const lane = page.lanes[i];
      const fs = 13;
      if (fs < MIN_FONT_SIZE_PRINT) {
        issues.push({
          code: 'min-font-size',
          severity: 'error',
          message: `泳道 "${lane.name.slice(0, 20)}" 标签字号 ${fs}px 低于打印下限 ${MIN_FONT_SIZE_PRINT}px`,
          path: `lanes[${i}]`,
          affectedIds: [lane.id],
          metrics: { fontSize: fs, threshold: MIN_FONT_SIZE_PRINT },
        });
      } else if (fs < MIN_FONT_SIZE_SCREEN) {
        issues.push({
          code: 'min-font-size',
          severity: 'warning',
          message: `泳道 "${lane.name.slice(0, 20)}" 标签字号 ${fs}px 低于推荐 ${MIN_FONT_SIZE_SCREEN}px`,
          path: `lanes[${i}]`,
          affectedIds: [lane.id],
          metrics: { fontSize: fs, threshold: MIN_FONT_SIZE_SCREEN },
        });
      }
    }
  }
  if (page.groups) {
    for (let i = 0; i < page.groups.length; i++) {
      const g = page.groups[i];
      const fs = g.style?.labelFontSize ?? 13;
      if (fs < MIN_FONT_SIZE_PRINT) {
        issues.push({
          code: 'min-font-size',
          severity: 'error',
          message: `组 "${g.name.slice(0, 20)}" 标签字号 ${fs}px 低于打印下限 ${MIN_FONT_SIZE_PRINT}px`,
          path: `groups[${i}]`,
          affectedIds: [g.id],
          metrics: { fontSize: fs, threshold: MIN_FONT_SIZE_PRINT },
        });
      } else if (fs < MIN_FONT_SIZE_SCREEN) {
        issues.push({
          code: 'min-font-size',
          severity: 'warning',
          message: `组 "${g.name.slice(0, 20)}" 标签字号 ${fs}px 低于推荐 ${MIN_FONT_SIZE_SCREEN}px`,
          path: `groups[${i}]`,
          affectedIds: [g.id],
          metrics: { fontSize: fs, threshold: MIN_FONT_SIZE_SCREEN },
        });
      }
    }
  }

  // 5. 可点击面积检测（rd-002）
  const MIN_CLICKABLE_SIZE = 44;  // WCAG 最小触摸目标
  const MIN_HIT_STROKE = 3;       // 连线最小命中带

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const minSide = Math.min(node.width, node.height);
    if (minSide < MIN_CLICKABLE_SIZE) {
      issues.push({
        code: 'clickable-area',
        severity: 'warning',
        message: `节点 "${node.label.slice(0, 20)}..." 最小边 ${minSide}px 低于推荐 ${MIN_CLICKABLE_SIZE}px`,
        path: `nodes[${i}]`,
        affectedIds: [node.id],
        metrics: { minSide, threshold: MIN_CLICKABLE_SIZE },
      });
    }
  }

  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    const sw = edge.style?.strokeWidth ?? 2;
    if (sw < MIN_HIT_STROKE) {
      issues.push({
        code: 'clickable-area',
        severity: 'warning',
        message: `连线 #${i} 线宽 ${sw}px 低于推荐 ${MIN_HIT_STROKE}px`,
        path: `edges[${i}]`,
        affectedIds: [edge.id],
        metrics: { strokeWidth: sw, threshold: MIN_HIT_STROKE },
      });
    }
  }

  // 6. 低对比度检测（rd-003，修正配对）
  const bg = page.background ?? '#ffffff';

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const fillColor = node.style?.fillColor ?? '#ffffff';
    const fontColor = node.style?.fontColor ?? '#1f2733';
    const ratio = estimateContrastRatio(fontColor, fillColor);
    if (ratio < 3) {
      issues.push({
        code: 'low-contrast',
        severity: 'warning',
        message: `节点 "${node.label.slice(0, 20)}..." 文字色(${fontColor}) vs 填充色(${fillColor}) 对比度仅 ${ratio.toFixed(1)}:1`,
        path: `nodes[${i}]`,
        affectedIds: [node.id],
        metrics: { contrastRatio: ratio },
      });
    }
  }

  // 泳道/组标签对比度
  if (page.lanes) {
    for (let i = 0; i < page.lanes.length; i++) {
      const lane = page.lanes[i];
      const labelColor = lane.style?.labelColor ?? '#1f2733';
      const headerColor = lane.style?.headerColor ?? '#e2e8f0';
      const ratio = estimateContrastRatio(labelColor, headerColor);
      if (ratio < 3) {
        issues.push({
          code: 'low-contrast',
          severity: 'warning',
          message: `泳道 "${lane.name.slice(0, 20)}" 标签色(${labelColor}) vs 头底色(${headerColor}) 对比度仅 ${ratio.toFixed(1)}:1`,
          path: `lanes[${i}]`,
          affectedIds: [lane.id],
          metrics: { contrastRatio: ratio },
        });
      }
    }
  }
  if (page.groups) {
    for (let i = 0; i < page.groups.length; i++) {
      const g = page.groups[i];
      const labelFontColor = g.style?.labelFontColor ?? '#1f2733';
      const labelBg = g.style?.fillColor ?? '#e2e8f0';
      const ratio = estimateContrastRatio(labelFontColor, labelBg);
      if (ratio < 3) {
        issues.push({
          code: 'low-contrast',
          severity: 'warning',
          message: `组 "${g.name.slice(0, 20)}" 标签色(${labelFontColor}) vs 组底色(${labelBg}) 对比度仅 ${ratio.toFixed(1)}:1`,
          path: `groups[${i}]`,
          affectedIds: [g.id],
          metrics: { contrastRatio: ratio },
        });
      }
    }
  }

  // 连线 vs 画布背景对比度
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    const strokeColor = edge.style?.strokeColor ?? '#64748b';
    const ratio = estimateContrastRatio(strokeColor, bg);
    if (ratio < 3) {
      issues.push({
        code: 'low-contrast',
        severity: 'warning',
        message: `连线 #${i} 线色(${strokeColor}) vs 背景(${bg}) 对比度仅 ${ratio.toFixed(1)}:1`,
        path: `edges[${i}]`,
        affectedIds: [edge.id],
        metrics: { contrastRatio: ratio },
      });
    }
  }

  // 7. 画布边界检测
  if (canvasSize) {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const overflowX = Math.max(0, node.x + node.width - canvasSize.width);
      const overflowY = Math.max(0, node.y + node.height - canvasSize.height);
      if (overflowX > 0 || overflowY > 0) {
        issues.push({
          code: 'overflow-boundary',
          severity: 'info',
          message: `节点 "${node.label.slice(0, 20)}..." 超出画布边界 (${Math.round(overflowX)}px × ${Math.round(overflowY)}px)`,
          path: `nodes[${i}]`,
          affectedIds: [node.id],
          metrics: { overflowX, overflowY },
        });
      }
    }
  }

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.filter((i) => i.severity === 'info').length;

  // 计算健康分（满分 100）
  const score = Math.max(0, 100 - errors * 20 - warnings * 5 - infos * 1);

  return {
    totalIssues: issues.length,
    errors,
    warnings,
    infos,
    issues,
    score,
  };
}

/* ── 辅助函数 ─────────────────────────────────────────── */

/** 节点碰撞：复用 geometry 统一实现（minOverlap=5 与原有阈值一致） */
function detectCollisions(nodes: Node[]): Array<{ nodeIds: [string, string]; overlap: { x: number; y: number } }> {
  const boxes = nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, width: n.width, height: n.height }));
  return detectBoxCollisions(boxes, { minOverlap: 5 }).map((c) => ({
    nodeIds: c.ids,
    overlap: c.overlap,
  }));
}

/**
 * 检测连线是否穿过中间节点
 * 复用 geometry 的 polylineIntersectsRect（segment×rect 求交）
 */
function checkEdgeCrossesNodes(
  edge: Edge,
  source: Node,
  target: Node,
  allNodes: Node[]
): string[] {
  const crossing: string[] = [];

  // 计算边的路径点（简化：直线或正交路径）
  const pathPoints = computeEdgePoints(source, target, edge);

  for (const node of allNodes) {
    if (node.id === source.id || node.id === target.id) continue;
    const rect = { x: node.x, y: node.y, width: node.width, height: node.height };
    if (polylineIntersectsRect(pathPoints, rect)) {
      crossing.push(node.id);
    }
  }

  return crossing;
}

function computeEdgePoints(source: Node, target: Node, _edge: Edge): Array<{ x: number; y: number }> {
  const sx = source.x + source.width / 2;
  const sy = source.y + source.height / 2;
  const tx = target.x + target.width / 2;
  const ty = target.y + target.height / 2;

  // 简化为正交路径
  const points: Array<{ x: number; y: number }> = [
    { x: sx, y: sy },
    { x: tx, y: ty },
  ];

  // 如果是正交路由，添加拐点
  if (Math.abs(tx - sx) > Math.abs(ty - sy)) {
    points.splice(1, 0, { x: tx, y: sy });
  } else {
    points.splice(1, 0, { x: sx, y: ty });
  }

  return points;
}

/**
 * 简化版对比度计算（WCAG 2.0）
 */
function estimateContrastRatio(color1: string, color2: string): number {
  const lum1 = getLuminance(color1);
  const lum2 = getLuminance(color2);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (lighter + 0.05) / (darker + 0.05);
}

function getLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map((c) => {
    const srgb = c / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = hex.replace('#', '').match(/.{2}/g);
  if (!match || match.length !== 3) return null;
  return {
    r: parseInt(match[0], 16),
    g: parseInt(match[1], 16),
    b: parseInt(match[2], 16),
  };
}

/* ── 报告导出 ─────────────────────────────────────────── */

export function exportAuditReport(report: AuditReport, format: 'json' | 'markdown' = 'json'): string {
  if (format === 'markdown') {
    let md = `# 渲染自检报告\n\n`;
    md += `**健康分**: ${report.score}/100\n\n`;
    md += `- 错误: ${report.errors}\n`;
    md += `- 警告: ${report.warnings}\n`;
    md += `- 提示: ${report.infos}\n\n`;
    md += `---\n\n`;
    for (const issue of report.issues) {
      const icon = issue.severity === 'error' ? '🔴' : issue.severity === 'warning' ? '🟡' : '🔵';
      md += `${icon} **${issue.code}** [${issue.severity}] ${issue.message}\n`;
      if (issue.path) md += `  - 位置: \`${issue.path}\`\n`;
    }
    return md;
  }
  return JSON.stringify(report, null, 2);
}
