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

export type AuditSeverity = 'error' | 'warning' | 'info';

export type AuditCode =
  | 'text-overflow'       // 文本溢出节点
  | 'node-collision'      // 节点碰撞
  | 'edge-node-intersect' // 连线穿过节点
  | 'low-contrast'        // 低对比度（可读性差）
  | 'label-clipped'       // 标签被裁剪
  | 'overflow-boundary';  // 节点超出画布边界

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

  // 4. 低对比度检测
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.style?.fillColor && node.style?.fontSize) {
      const contrastRatio = estimateContrastRatio(node.style.fillColor, '#000000');
      if (contrastRatio < 3) {
        issues.push({
          code: 'low-contrast',
          severity: 'warning',
          message: `节点 "${node.label.slice(0, 20)}..." 文字对比度较低 (${contrastRatio.toFixed(1)}:1)，建议调整颜色`,
          path: `nodes[${i}]`,
          affectedIds: [node.id],
          metrics: { contrastRatio },
        });
      }
    }
  }

  // 5. 画布边界检测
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

function detectCollisions(nodes: Node[]): Array<{ nodeIds: [string, string]; overlap: { x: number; y: number } }> {
  const collisions: Array<{ nodeIds: [string, string]; overlap: { x: number; y: number } }> = [];

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const overlapX = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
      const overlapY = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

      if (overlapX > 5 && overlapY > 5) {
        collisions.push({
          nodeIds: [a.id, b.id],
          overlap: { x: overlapX, y: overlapY },
        });
      }
    }
  }

  return collisions;
}

/**
 * 检测连线是否穿过中间节点
 * 简化版：检查边路径上的点是否与节点矩形相交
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
    if (pointsIntersectRect(pathPoints, node)) {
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

function pointsIntersectRect(points: Array<{ x: number; y: number }>, rect: Node): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    if (lineIntersectsRect(points[i], points[i + 1], rect)) {
      return true;
    }
  }
  return false;
}

function lineIntersectsRect(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  rect: Node
): boolean {
  const left = rect.x;
  const right = rect.x + rect.width;
  const top = rect.y;
  const bottom = rect.y + rect.height;

  // 检查线段是否与矩形四条边相交
  return (
    lineIntersectsLine(p1, p2, { x: left, y: top }, { x: right, y: top }) ||
    lineIntersectsLine(p1, p2, { x: right, y: top }, { x: right, y: bottom }) ||
    lineIntersectsLine(p1, p2, { x: right, y: bottom }, { x: left, y: bottom }) ||
    lineIntersectsLine(p1, p2, { x: left, y: bottom }, { x: left, y: top })
  );
}

function lineIntersectsLine(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  p4: { x: number; y: number }
): boolean {
  const denom = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
  if (Math.abs(denom) < 0.0001) return false;

  const t = ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) / denom;
  const u = -((p1.x - p2.x) * (p1.y - p3.y) - (p1.y - p2.y) * (p1.x - p3.x)) / denom;

  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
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
