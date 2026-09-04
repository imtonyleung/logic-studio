/**
 * Geometry Lint · specs 真实几何质量闸（P1，借鉴 fireworks validate_svg）
 *
 * 与 model/render-audit.ts（page 级估计：假边路径 + 不认容器）互补：
 * 本模块以 pageToSpecs / edgeToSpecs 的【真实绘制几何】（polyline 折线 + 节点 body bbox）
 * 为输入做确定性几何校验，服务端 / 导入 / AI 出图 / 画布共用同一套几何。
 *
 * 规则（全部为确定性计算，无 LLM 判断）：
 * - node-collision      · 实体节点矩形重叠（zone 容器豁免 —— 节点本就叠加其内）
 * - edge-node-intersect · 连线穿过非相邻实体节点（zone 容器可穿越；默认正交布线本就避障，
 *                         该规则主要兜住 straight/bezier 直连与导入后未重布的边）
 * - edge-crossing       · 连线与连线交叉（共享端点附近不计，避免同源扇出误报）
 *
 * 输出复用 model/render-audit 的 AuditIssue / AuditReport，可直接进 ValidationReportPanel。
 */
import type { AuditCode, AuditIssue, AuditReport } from '../model/render-audit';
import { pageToSpecs } from './canvas/specs';
import type { ShapeSpec } from './canvas/specs';
import { detectCollisions, segmentsIntersect } from './geometry';
import type { ViewEdge, ViewNode } from '../bridge/to-view';

/* ── 常量 ─────────────────────────────────────────────────────────── */

/** 矩形收缩量：贴在边界擦过的连线不计为「穿过」（与端口贴边保持一致） */
const EDGE_INSET = 1.5;
/** 连线端点邻域：两条线在此范围内相交视为共享端点，不构成交叉 */
const ENDPOINT_TOLERANCE = 4;
/** 节点碰撞阈值：两轴重叠都 > 此值才判定（与 render-audit 一致，防 1px 误报） */
const COLLISION_MIN_OVERLAP = 5;

/* ── 几何小工具 ───────────────────────────────────────────────────── */

interface RectLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PointLike {
  x: number;
  y: number;
}

function shrinkRect(r: RectLike, inset: number): RectLike | null {
  const width = r.width - inset * 2;
  const height = r.height - inset * 2;
  if (width <= 0 || height <= 0) return null;
  return { x: r.x + inset, y: r.y + inset, width, height };
}

/** 从绘制描述推导节点 body 包围盒（首个实体 shape；path 无尺寸信息 → null 由调用方回退） */
function bboxOfShape(shape: ShapeSpec): RectLike | null {
  switch (shape.kind) {
    case 'rect':
    case 'subprocess':
      return { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
    case 'ellipse':
      return { x: shape.cx - shape.rx, y: shape.cy - shape.ry, width: shape.rx * 2, height: shape.ry * 2 };
    case 'polygon':
    case 'polyline': {
      const xs = shape.points.map((p) => p[0]);
      const ys = shape.points.map((p) => p[1]);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      return { x: minX, y: minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
    }
    default:
      return null;
  }
}

function segDistToPoint(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** 交点是否靠近任一条折线的任一端点（端点邻域内 → 视为共享端点，跳过） */
function isNearAnyEndpoint(
  ptsA: [number, number][],
  ptsB: [number, number][],
  x: number,
  y: number,
): boolean {
  for (const [px, py] of [ptsA[0], ptsA[ptsA.length - 1], ptsB[0], ptsB[ptsB.length - 1]]) {
    if (Math.hypot(px - x, py - y) <= ENDPOINT_TOLERANCE) return true;
  }
  return false;
}

/** 两折线是否在非端点邻域处相交（相邻段的交点） */
function polylinesCross(
  a: [number, number][],
  b: [number, number][],
): { crosses: boolean; x?: number; y?: number } {
  for (let i = 0; i < a.length - 1; i++) {
    const [ax1, ay1] = a[i]!;
    const [ax2, ay2] = a[i + 1]!;
    for (let j = 0; j < b.length - 1; j++) {
      const [bx1, by1] = b[j]!;
      const [bx2, by2] = b[j + 1]!;
      // 平行共线用端点距离判定（segmentsIntersect 对平行返回 false）
      const d1x = ax2 - ax1;
      const d1y = ay2 - ay1;
      const d2x = bx2 - bx1;
      const d2y = by2 - by1;
      const cross = d1x * d2y - d1y * d2x;
      if (Math.abs(cross) < 1e-10) {
        // 共线重叠：检查 b 的端点是否落在 a 的线段上（非端点邻域）
        for (const [px, py] of b.slice(1, b.length - 1)) {
          const onA =
            Math.abs((ay2 - ay1) * px - (ax2 - ax1) * py + ax2 * ay1 - ay2 * ax1) < 1e-6 &&
            px >= Math.min(ax1, ax2) - 1e-6 &&
            px <= Math.max(ax1, ax2) + 1e-6 &&
            py >= Math.min(ay1, ay2) - 1e-6 &&
            py <= Math.max(ay1, ay2) + 1e-6;
          if (onA && !isNearAnyEndpoint(a, b, px, py)) return { crosses: true, x: px, y: py };
        }
        continue;
      }
      const t = ((bx1 - ax1) * d2y - (by1 - ay1) * d2x) / cross;
      const u = ((bx1 - ax1) * d1y - (by1 - ay1) * d1x) / cross;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        const ix = ax1 + t * d1x;
        const iy = ay1 + t * d1y;
        if (!isNearAnyEndpoint(a, b, ix, iy)) return { crosses: true, x: ix, y: iy };
      }
    }
  }
  return { crosses: false };
}

/* ── 主入口 ───────────────────────────────────────────────────────── */

export interface GeometryLintResult extends AuditReport {
  /** 逐项原始几何指标（回归基线用） */
  metrics: {
    nodeOverlapArea: number;
    throughNodeEdges: number;
    crossingPairs: number;
  };
}

/**
 * 对视图层的真实绘制几何做确定性质量闸。
 * @param nodes 视图节点（含 type，zone 视为可穿越容器）
 * @param edges 视图连线（几何取 edgeToSpecs 产物 —— 与画布/导出同源）
 */
export function lintGeometry(nodes: ViewNode[], edges: ViewEdge[]): GeometryLintResult {
  const issues: AuditIssue[] = [];

  const containerIds = new Set(nodes.filter((n) => n.type === 'zone').map((n) => n.id));
  const labelById = new Map(nodes.map((n) => [n.id, n.data?.label ?? n.id]));
  const edgeEndpoint = new Map(edges.map((e) => [e.id, { source: e.source, target: e.target }]));

  const draw = pageToSpecs(nodes, edges);

  // 节点 body bbox：以绘制 shape 为准，取不到（path 无尺寸）时回退 ViewNode 盒
  const rectById = new Map<string, RectLike>();
  for (const nd of draw.nodes) {
    const first = nd.shapes[0];
    let rect = first ? bboxOfShape(first) : null;
    if (!rect) {
      const vn = nodes.find((n) => n.id === nd.nodeId);
      if (vn && vn.width && vn.height) {
        rect = { x: vn.position.x, y: vn.position.y, width: vn.width, height: vn.height };
      }
    }
    if (rect) rectById.set(nd.nodeId, rect);
  }

  // 边折线：polyline shape 即画布/导出真实路径
  const edgePts = new Map<string, [number, number][]>();
  for (const ed of draw.edges) {
    const poly = ed.shapes.find((s) => s.kind === 'polyline');
    if (poly && poly.kind === 'polyline' && poly.points.length >= 2) {
      edgePts.set(ed.edgeId, poly.points);
    }
  }

  // ── 1. node-collision：实体（非 zone）节点两两重叠 ──
  const solidNodes = nodes.filter((n) => !containerIds.has(n.id));
  const boxes: { id: string; x: number; y: number; width: number; height: number }[] = [];
  for (const n of solidNodes) {
    const r = rectById.get(n.id);
    if (r) boxes.push({ id: n.id, ...r });
  }

  const collisions = detectCollisions(boxes, { minOverlap: COLLISION_MIN_OVERLAP });
  let nodeOverlapArea = 0;
  for (const c of collisions) {
    const area = c.overlap.x * c.overlap.y;
    nodeOverlapArea += area;
    issues.push({
      code: 'node-collision',
      severity: 'error',
      message: `节点碰撞: ${c.ids[0]} 与 ${c.ids[1]} 重叠 ${area.toFixed(0)}px²`,
      path: 'nodes',
      affectedIds: [...c.ids],
      metrics: { overlapX: c.overlap.x, overlapY: c.overlap.y },
    });
  }

  // ── 2. edge-node-intersect：连线穿过非相邻实体节点（容器可穿越）──
  const obstacles: { id: string; rect: RectLike }[] = [];
  for (const n of solidNodes) {
    const r = rectById.get(n.id);
    if (r) obstacles.push({ id: n.id, rect: r });
  }

  let throughNodeEdges = 0;
  for (const [edgeId, pts] of edgePts) {
    const ep = edgeEndpoint.get(edgeId);
    const hit: string[] = [];
    const ptObjs: PointLike[] = pts.map(([x, y]) => ({ x, y }));
    for (const ob of obstacles) {
      if (ep && (ob.id === ep.source || ob.id === ep.target)) continue;
      const shrunk = shrinkRect(ob.rect, EDGE_INSET);
      if (!shrunk) continue;
      if (polylineHitsRect(ptObjs, shrunk)) hit.push(ob.id);
    }
    if (hit.length > 0) {
      throughNodeEdges += 1;
      const names = hit.map((id) => labelById.get(id) ?? id).join('、');
      issues.push({
        code: 'edge-node-intersect',
        severity: 'warning',
        message: `连线穿过 ${hit.length} 个节点: ${names}`,
        path: 'edges',
        affectedIds: [edgeId, ...hit],
      });
    }
  }

  // ── 3. edge-crossing：连线交叉（同源扇出/共享端点邻域不计）──
  const edgeList = Array.from(edgePts.entries());
  let crossingPairs = 0;
  for (let i = 0; i < edgeList.length; i++) {
    for (let j = i + 1; j < edgeList.length; j++) {
      const [idA, ptsA] = edgeList[i]!;
      const [idB, ptsB] = edgeList[j]!;
      const hit = polylinesCross(ptsA, ptsB);
      if (hit.crosses) {
        crossingPairs += 1;
        issues.push({
          code: 'edge-crossing',
          severity: 'warning',
          message: `连线交叉: ${labelById.get(idA) ?? idA} ↔ ${labelById.get(idB) ?? idB}`,
          path: 'edges',
          affectedIds: [idA, idB],
          metrics: hit.x !== undefined && hit.y !== undefined ? { x: Math.round(hit.x), y: Math.round(hit.y) } : undefined,
        });
      }
    }
  }

  // ── 汇总（与 render-audit 相同的分制）──
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.filter((i) => i.severity === 'info').length;
  const score = Math.max(0, 100 - errors * 20 - warnings * 5 - infos * 1);

  return {
    totalIssues: issues.length,
    errors,
    warnings,
    infos,
    issues,
    score,
    metrics: { nodeOverlapArea, throughNodeEdges, crossingPairs },
  };
}

/* ── 局部实现（避免与 geometry.ts 的签名耦合） ─────────────────────── */

/** 折线是否与（已收缩的）矩形相交（端点包含在矩形内即视为相交） */
function polylineHitsRect(points: PointLike[], r: RectLike): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (segmentHitsRect(a, b, r)) return true;
  }
  return false;
}

function segmentHitsRect(p1: PointLike, p2: PointLike, r: RectLike): boolean {
  // 快速排除：两端同侧
  if (p1.x < r.x && p2.x < r.x) return false;
  if (p1.x > r.x + r.width && p2.x > r.x + r.width) return false;
  if (p1.y < r.y && p2.y < r.y) return false;
  if (p1.y > r.y + r.height && p2.y > r.y + r.height) return false;

  if (pointInRect(p1, r) || pointInRect(p2, r)) return true;

  const corners: [PointLike, PointLike][] = [
    [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y }],
    [{ x: r.x + r.width, y: r.y }, { x: r.x + r.width, y: r.y + r.height }],
    [{ x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }],
    [{ x: r.x, y: r.y + r.height }, { x: r.x, y: r.y }],
  ];
  return corners.some(([e1, e2]) => segmentsIntersect(p1, p2, e1, e2));
}

function pointInRect(p: PointLike, r: RectLike): boolean {
  return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
}

/** 便捷类型出口（供 ValidationReportPanel / AI 层引用） */
export type { AuditCode };
