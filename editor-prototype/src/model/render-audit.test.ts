import { describe, it, expect } from 'vitest';
import { auditRender } from './render-audit';
import type { Page } from './types';

function makePage(nodes: Partial<Page['nodes'][0]>[], edges: { from: string; to: string }[] = []): Page {
  return {
    id: 'p1',
    name: 'test',
    nodes: nodes.map((n, i) => ({
      id: n.id ?? `n_${i}`,
      type: (n.type as any) ?? 'rect',
      x: n.x ?? i * 150,
      y: n.y ?? 0,
      width: n.width ?? 120,
      height: n.height ?? 60,
      label: n.label ?? `Node ${i}`,
      style: n.style ?? {},
      ...n,
    })) as any,
    edges: edges.map((e, i) => ({
      id: `e_${i}`,
      from: e.from,
      to: e.to,
      style: {},
    })),
  } as Page;
}

describe('render-audit · 文本溢出检测', () => {
  it('短文本不溢出 → 无警告', () => {
    const page = makePage([{ id: 'n1', label: 'OK' }]);
    const report = auditRender(page);
    expect(report.issues.filter((i) => i.code === 'text-overflow')).toHaveLength(0);
  });

  it('长文本可能溢出 → warning', () => {
    const page = makePage([{ id: 'n1', label: '这是一个非常非常非常非常非常长的文本', width: 60 }]);
    const report = auditRender(page);
    expect(report.issues.some((i) => i.code === 'text-overflow')).toBe(true);
  });
});

describe('render-audit · 节点碰撞检测', () => {
  it('无碰撞 → 无错误', () => {
    const page = makePage([
      { id: 'n1', x: 0, y: 0 },
      { id: 'n2', x: 200, y: 0 },
    ]);
    const report = auditRender(page);
    expect(report.issues.filter((i) => i.code === 'node-collision')).toHaveLength(0);
  });

  it('重叠节点 → error', () => {
    const page = makePage([
      { id: 'n1', x: 0, y: 0 },
      { id: 'n2', x: 50, y: 0 },
    ]);
    const report = auditRender(page);
    expect(report.issues.some((i) => i.code === 'node-collision')).toBe(true);
  });
});

describe('render-audit · 健康分计算', () => {
  it('无问题 → 100 分', () => {
    const page = makePage([{ id: 'n1', label: 'OK' }]);
    const report = auditRender(page);
    expect(report.score).toBe(100);
  });

  it('有碰撞 → 扣分', () => {
    const page = makePage([
      { id: 'n1', x: 0, y: 0 },
      { id: 'n2', x: 50, y: 0 },
    ]);
    const report = auditRender(page);
    expect(report.score).toBeLessThan(100);
  });
});

describe('render-audit · 画布边界检测', () => {
  it('超出画布边界 → info', () => {
    const page = makePage([{ id: 'n1', x: 900, y: 0, width: 120 }], []);
    const report = auditRender(page, { width: 800, height: 600 });
    expect(report.issues.some((i) => i.code === 'overflow-boundary')).toBe(true);
  });
});
