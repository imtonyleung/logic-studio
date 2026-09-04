/**
 * P1 · specs 真实几何 lint（render/geometry-lint.ts）+ P3 质量回归基线。
 *
 * 守卫目标：
 * 1. examples/netsec/*.lsd 全量走 parse → pageToView → lintGeometry：
 *    zone 容器豁免（内含节点/内部连线不误报），0 error，并锁定计数基线防回归；
 * 2. 恶意用例命中检测：
 *    - 实体节点重叠        → node-collision（error）
 *    - straight 连线穿节点 → edge-node-intersect（warning）
 *    - 两直线交叉          → edge-crossing（warning）
 *    - zone 容器内含节点/连线 → 不误报（0 问题）
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseLsdText } from '../model/io';
import { pageToView } from '../bridge/to-view';
import type { ViewEdge, ViewNode } from '../bridge/to-view';
import { lintGeometry } from './geometry-lint';

const NETSEC_DIR = path.resolve(process.cwd(), '..', 'examples', 'netsec');

/* ── 测试小工具 ─────────────────────────────────────────── */

function vNode(id: string, x: number, y: number, w: number, h: number, type = 'rect', label = id): ViewNode {
  return { id, type, position: { x, y }, width: w, height: h, data: { label } } as unknown as ViewNode;
}

function vEdge(id: string, source: string, target: string, lineType: 'straight' | 'orthogonal' = 'straight'): ViewEdge {
  return { id, source, target, data: { lsdLineType: lineType } } as unknown as ViewEdge;
}

/* ── P3：示例回归基线 ───────────────────────────────────── */

const EXAMPLES: { file: string; nodes: number; edges: number }[] = [
  { file: '企业网络安全分区架构.lsd', nodes: 14, edges: 9 },
  { file: 'Web 应用网络拓扑.lsd', nodes: 10, edges: 7 },
];

/**
 * 几何指标快照基线（2026-09-03 首次实测回填）。
 * - errors=0（无实体碰撞）为硬契约；
 * - 穿节点/交叉为 warning 级 —— 这些是「真实几何自检」才能发现的信号（旧 render-audit 假路径看不到）。
 *   若日后刻意改进示例布局使指标下降，请同步更新本基线（测试失败即提示）。
 */
const BASELINE: Record<string, { nodeOverlapArea: number; throughNodeEdges: number; crossingPairs: number }> = {
  '企业网络安全分区架构.lsd': { nodeOverlapArea: 0, throughNodeEdges: 1, crossingPairs: 2 },
  'Web 应用网络拓扑.lsd': { nodeOverlapArea: 0, throughNodeEdges: 1, crossingPairs: 0 },
};

describe('P3 质量回归基线（examples/netsec）', () => {
  for (const { file } of EXAMPLES) {
    it(`${file} lintGeometry 0 error 且几何指标与基线一致`, () => {
      const text = readFileSync(path.join(NETSEC_DIR, file), 'utf-8');
      const { document } = parseLsdText(text);
      const { nodes, edges } = pageToView(document.pages[0]!);
      const report = lintGeometry(nodes, edges);

      // 硬契约：zone 容器豁免后示例不应有实体碰撞（0 error）
      expect(report.errors, report.issues.map((i) => i.message).join('\n')).toBe(0);
      expect(report.totalIssues).toBe(report.errors + report.warnings + report.infos);
      expect(report.issues.every((i) => i.affectedIds && i.affectedIds.length > 0)).toBe(true);

      // 回归基线：锁定几何指标快照
      expect(report.metrics).toEqual(BASELINE[file]);
    });
  }
});

/* ── P1：恶意用例命中检测 ───────────────────────────────── */

describe('P1 几何 lint 规则命中', () => {
  it('实体节点重叠 → node-collision（error）', () => {
    const nodes = [vNode('A', 0, 0, 80, 40), vNode('B', 60, 10, 80, 40)];
    const report = lintGeometry(nodes, []);
    const hit = report.issues.filter((i) => i.code === 'node-collision');
    expect(report.errors).toBe(1);
    expect(hit).toHaveLength(1);
    expect(hit[0]!.affectedIds).toEqual(expect.arrayContaining(['A', 'B']));
  });

  it('straight 连线穿过中间节点 → edge-node-intersect（warning），端点节点豁免', () => {
    const nodes = [
      vNode('A', 0, 0, 80, 40),   // center (40,20)
      vNode('C', 240, 0, 80, 40), // center (280,20)
      vNode('D', 110, -30, 80, 100),
    ];
    const edges = [vEdge('e1', 'A', 'C')]; // straight: (40,20)→(280,20)，穿过 D
    const report = lintGeometry(nodes, edges);
    const hit = report.issues.filter((i) => i.code === 'edge-node-intersect');
    expect(report.errors).toBe(0);
    expect(hit).toHaveLength(1);
    expect(hit[0]!.affectedIds).toEqual(expect.arrayContaining(['e1', 'D']));
    expect(hit[0]!.affectedIds).not.toContain('A');
    expect(hit[0]!.affectedIds).not.toContain('C');
  });

  it('两直线交叉（非端点邻域）→ edge-crossing（warning）', () => {
    const nodes = [
      vNode('A', 0, 80, 80, 40),   // horizontal y=100: (40,100)→(440,100)
      vNode('C', 400, 80, 80, 40),
      vNode('B', 240, 0, 40, 40),  // vertical x=260: (260,20)→(260,220)
      vNode('F', 240, 200, 40, 40),
    ];
    const edges = [vEdge('h', 'A', 'C'), vEdge('v', 'B', 'F')];
    const report = lintGeometry(nodes, edges);
    const hit = report.issues.filter((i) => i.code === 'edge-crossing');
    expect(report.errors).toBe(0);
    expect(hit).toHaveLength(1);
    expect(hit[0]!.affectedIds).toEqual(expect.arrayContaining(['h', 'v']));
  });

  it('同源扇出共享端点不误报 edge-crossing', () => {
    const nodes = [
      vNode('A', 0, 100, 60, 40),  // center (30,120)
      vNode('B', 300, 0, 60, 40),
      vNode('C', 300, 200, 60, 40),
    ];
    // 两条 straight 边同源于 A：A→B 与 A→C 仅共享起点 (30,120)
    const edges = [vEdge('e1', 'A', 'B'), vEdge('e2', 'A', 'C')];
    const report = lintGeometry(nodes, edges);
    expect(report.issues.filter((i) => i.code === 'edge-crossing')).toHaveLength(0);
  });

  it('zone 容器豁免：内含节点与内部连线不误报', () => {
    const nodes = [
      vNode('Z', 0, 0, 600, 400, 'zone', '核心区'),
      vNode('A', 60, 60, 80, 40),
      vNode('C', 400, 60, 80, 40),
    ];
    const edges = [vEdge('e1', 'A', 'C')]; // straight 横穿 zone 内部，但 zone 可穿越
    const report = lintGeometry(nodes, edges);
    expect(report.errors).toBe(0);
    expect(report.warnings).toBe(0);
    expect(report.totalIssues).toBe(0);
  });

  it('健康分与汇总字段一致性', () => {
    const nodes = [vNode('A', 0, 0, 80, 40), vNode('B', 60, 10, 80, 40)];
    const report = lintGeometry(nodes, []);
    expect(report.score).toBe(80); // 100 - 1 error × 20
    expect(report.totalIssues).toBe(1);
    expect(report.metrics.nodeOverlapArea).toBeGreaterThan(0);
  });
});
