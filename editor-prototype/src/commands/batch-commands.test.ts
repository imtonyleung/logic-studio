import { describe, it, expect } from 'vitest';
import { AlignCommand, FormatBrushCommand, DistributeCommand } from './batch-commands';
import type { Node, Page } from '../model';

function makePage(nodes: Partial<Node>[]): Page {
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
      style: { ...{ fillColor: '#ffffff', strokeColor: '#2563eb', strokeWidth: 1.5, fontSize: 13, textAlign: 'center', textWrap: true }, ...(n.style ?? {}) },
      edges: [],
      groups: [],
      data: {},
      zIndex: 0,
    })) as Node[],
    edges: [],
    groups: [],
    data: {},
    viewport: { x: 0, y: 0, zoom: 1 },
    background: '#fafafa',
    grid: { visible: false, size: 20, type: 'dot' as any },
  } as Page;
}

const selectedIds = new Set(['n_0', 'n_1', 'n_2']);

describe('AlignCommand', () => {
  it('左对齐 → 所有节点 x 相同', () => {
    const page = makePage([
      { id: 'n_0', x: 100, y: 0 },
      { id: 'n_1', x: 200, y: 50 },
      { id: 'n_2', x: 300, y: 100 },
    ]);
    const cmd = new AlignCommand({ direction: 'left' }, selectedIds);
    expect(cmd.execute(page)).toBe(true);
    expect(page.nodes[0]!.x).toBe(100);
    expect(page.nodes[1]!.x).toBe(100);
    expect(page.nodes[2]!.x).toBe(100);
  });

  it('水平居中 → 所有节点中心对齐', () => {
    const page = makePage([
      { id: 'n_0', x: 0, y: 0, width: 100 },
      { id: 'n_1', x: 200, y: 0, width: 100 },
      { id: 'n_2', x: 400, y: 0, width: 100 },
    ]);
    const cmd = new AlignCommand({ direction: 'hcenter' }, selectedIds);
    expect(cmd.execute(page)).toBe(true);
    const centers = page.nodes.map((n) => n.x + n.width / 2);
    expect(centers[0]).toBeCloseTo(centers[1]);
    expect(centers[1]).toBeCloseTo(centers[2]);
  });

  it('undo → 恢复原位置', () => {
    const page = makePage([
      { id: 'n_0', x: 100, y: 0 },
      { id: 'n_1', x: 200, y: 50 },
      { id: 'n_2', x: 300, y: 80 },
    ]);
    const cmd = new AlignCommand({ direction: 'top' }, selectedIds);
    cmd.execute(page);
    // top 对齐将所有节点 y 设为最小值 0
    expect(page.nodes[0]!.y).toBe(0);
    expect(page.nodes[1]!.y).toBe(0);
    expect(page.nodes[2]!.y).toBe(0);
    cmd.undo(page);
    expect(page.nodes[0]!.y).toBe(0);
    expect(page.nodes[1]!.y).toBe(50);
    expect(page.nodes[2]!.y).toBe(80);
  });

  it('redo → 再次对齐后仍可撤销', () => {
    const page = makePage([
      { id: 'n_0', x: 100, y: 0 },
      { id: 'n_1', x: 200, y: 50 },
      { id: 'n_2', x: 300, y: 100 },
    ]);
    const cmd = new AlignCommand({ direction: 'left' }, selectedIds);
    cmd.execute(page);
    cmd.undo(page);
    expect(page.nodes[1]!.x).toBe(200);
    cmd.execute(page); // redo 等价
    expect(page.nodes[1]!.x).toBe(100);
    cmd.undo(page);
    expect(page.nodes[1]!.x).toBe(200);
  });
});

describe('FormatBrushCommand', () => {
  it('格式刷 → 复制源节点样式', () => {
    const page = makePage([
      { id: 'src', style: { fillColor: '#ff0000', fontSize: 18 } },
      { id: 'tgt1', style: { fillColor: '#00ff00' } },
      { id: 'tgt2', style: { fillColor: '#0000ff' } },
    ]);
    const cmd = new FormatBrushCommand({ sourceNodeId: 'src', targetNodeIds: ['tgt1', 'tgt2'] }, selectedIds);
    expect(cmd.execute(page)).toBe(true);
    expect(page.nodes.find((n) => n.id === 'tgt1')?.style.fillColor).toBe('#ff0000');
    expect(page.nodes.find((n) => n.id === 'tgt2')?.style.fillColor).toBe('#ff0000');
  });

  it('copySize → 同步大小', () => {
    const page = makePage([
      { id: 'src', width: 200, height: 100 },
      { id: 'tgt1', width: 120, height: 60 },
    ]);
    const cmd = new FormatBrushCommand({ sourceNodeId: 'src', targetNodeIds: ['tgt1'], copySize: true }, selectedIds);
    cmd.execute(page);
    expect(page.nodes.find((n) => n.id === 'tgt1')?.width).toBe(200);
    expect(page.nodes.find((n) => n.id === 'tgt1')?.height).toBe(100);
  });
});

describe('DistributeCommand', () => {
  it('水平分布 → 间距相等', () => {
    const page = makePage([
      { id: 'n_0', x: 0, width: 100 },
      { id: 'n_1', x: 300, width: 100 },
      { id: 'n_2', x: 600, width: 100 },
    ]);
    const cmd = new DistributeCommand({ direction: 'horizontal', distributeType: 'space' }, selectedIds);
    expect(cmd.execute(page)).toBe(true);
    // 总跨度 600，三个节点各100宽，算法居中后：
    // 新总跨度 = 600 - (300-0) - (600-300) = 保持原跨度 600
    // 但会重新排布使间距相等，x 坐标以中心为基准调整
    const xCoords = page.nodes.map((n) => n.x);
    // 检查间距是否相等
    const gaps = [xCoords[1] - xCoords[0] - 100, xCoords[2] - xCoords[1] - 100];
    expect(gaps[0]).toBeCloseTo(gaps[1]);
    // 检查第一个节点是否在合理范围内（算法会居中）
    expect(xCoords[0]).toBeGreaterThanOrEqual(0);
  });
});
