import { describe, it, expect } from 'vitest';
import { CreateSubflowCommand } from './subflow-commands';
import { createNode, createEdge } from './document-commands';
import type { Page, Node } from '../model/types';

function makePage(): Page {
  return {
    id: 'page1',
    name: '主流程',
    nodes: [],
    edges: [],
    groups: [],
  };
}

/** 构造一个简单的三节点流程：A → B → C，以及外部节点 X */
function buildScenario(): Page {
  const page = makePage();
  page.nodes.push(
    createNode({ id: 'n_a', type: 'process', x: 0, y: 0, label: 'A' }),
    createNode({ id: 'n_b', type: 'process', x: 160, y: 0, label: 'B' }),
    createNode({ id: 'n_c', type: 'process', x: 320, y: 0, label: 'C' }),
    createNode({ id: 'n_x', type: 'process', x: 0, y: 160, label: 'X' }),
  );
  page.edges.push(
    createEdge({ id: 'e_ab', from: 'n_a', to: 'n_b', label: 'ab' }),
    createEdge({ id: 'e_bc', from: 'n_b', to: 'n_c', label: 'bc' }),
    // 外部边：X → B（进边）、C → X（出边）→ 创建子流程后应吸附到子流程节点
    createEdge({ id: 'e_xb', from: 'n_x', to: 'n_b', label: 'xb' }),
    createEdge({ id: 'e_cx', from: 'n_c', to: 'n_x', label: 'cx' }),
  );
  return page;
}

describe('CreateSubflowCommand · 跨页子流程（2.4.1）', () => {
  it('搬移选中节点到子页，内部边搬入，原位留子流程节点', () => {
    const page = buildScenario();
    const registered: Page[] = [];
    const unregistered: string[] = [];
    const cmd = new CreateSubflowCommand({
      nodeIds: ['n_a', 'n_b', 'n_c'],
      subflowName: '核心链路',
      onPageRegistered: (p) => registered.push(p),
      onPageUnregistered: (id) => unregistered.push(id),
    });

    expect(cmd.execute(page)).toBe(true);

    // 源页：只留下子流程节点（predefinedProcess）与外部节点 X
    expect(page.nodes.map((n) => n.id)).toEqual(['n_x', expect.stringMatching(/^n_/)]);
    const subNode = page.nodes.find((n) => n.type === 'predefinedProcess')!;
    expect(subNode).toBeDefined();
    expect(subNode.label).toBe('核心链路');
    expect(subNode.data).toMatchObject({
      subflow: true,
      targetPageId: expect.stringMatching(/^p_/),
    });

    // 源页边：外部边吸附到子流程节点
    expect(page.edges).toHaveLength(2);
    const xb = page.edges.find((e) => e.label === 'xb')!;
    const cx = page.edges.find((e) => e.label === 'cx')!;
    expect(xb.to).toBe(subNode.id);
    expect(cx.from).toBe(subNode.id);

    // 子页：搬入 3 节点 + 2 内部边（ID 全部重生成）
    expect(registered).toHaveLength(1);
    const child = registered[0]!;
    expect(child.name).toBe('核心链路');
    expect(child.nodes).toHaveLength(3);
    expect(child.edges).toHaveLength(2);
    // 子页节点 ID 与源页原 ID 不冲突
    const childIds = child.nodes.map((n) => n.id);
    expect(childIds).not.toContain('n_a');
    expect(new Set(childIds).size).toBe(3);
    // 内部边端点重映射到子页新 ID
    const childEdge = child.edges.find((e) => e.label === 'ab')!;
    expect(childIds).toContain(childEdge.from);
    expect(childIds).toContain(childEdge.to);
  });

  it('undo 恢复源页原状并注销子页', () => {
    const page = buildScenario();
    const registered: Page[] = [];
    const unregistered: string[] = [];
    const cmd = new CreateSubflowCommand({
      nodeIds: ['n_a', 'n_b', 'n_c'],
      subflowName: '核心链路',
      onPageRegistered: (p) => registered.push(p),
      onPageUnregistered: (id) => unregistered.push(id),
    });

    cmd.execute(page);
    const childId = registered[0]!.id;

    cmd.undo(page);

    // 源页完全还原
    expect(page.nodes.map((n) => n.id)).toEqual(['n_a', 'n_b', 'n_c', 'n_x']);
    expect(page.edges).toHaveLength(4);
    expect(unregistered).toEqual([childId]);
  });

  it('redo 恢复创建后状态并重新注册子页', () => {
    const page = buildScenario();
    const registered: Page[] = [];
    const unregistered: string[] = [];
    const cmd = new CreateSubflowCommand({
      nodeIds: ['n_a', 'n_b', 'n_c'],
      subflowName: '核心链路',
      onPageRegistered: (p) => registered.push(p),
      onPageUnregistered: (id) => unregistered.push(id),
    });

    cmd.execute(page);
    cmd.undo(page);
    cmd.redo(page);

    // 重新注册（registerPage 幂等，第二次注册同一页）
    expect(registered).toHaveLength(2);
    expect(unregistered).toHaveLength(1);
    expect(page.nodes.map((n) => n.type)).toContain('predefinedProcess');
    // 源页内容与"创建后"一致
    expect(page.nodes.filter((n) => n.type !== 'predefinedProcess').map((n) => n.id)).toEqual(['n_x']);
  });

  it('空选中不产生变更', () => {
    const page = buildScenario();
    const cmd = new CreateSubflowCommand({ nodeIds: [], subflowName: '空' });
    expect(cmd.execute(page)).toBe(false);
    expect(page.nodes).toHaveLength(4);
  });

  it('不存在的节点 ID 不产生变更', () => {
    const page = buildScenario();
    const cmd = new CreateSubflowCommand({ nodeIds: ['nope'], subflowName: '不存在' });
    expect(cmd.execute(page)).toBe(false);
  });

  it('子流程节点包围盒覆盖选中节点区域', () => {
    const page = buildScenario();
    const cmd = new CreateSubflowCommand({
      nodeIds: ['n_a', 'n_b', 'n_c'],
      subflowName: '核心链路',
    });
    cmd.execute(page);
    const subNode = page.nodes.find((n) => n.type === 'predefinedProcess')!;
    // 包围盒应覆盖 A(0,0,120,60) 到 C(320,0,120,60)
    expect(subNode.x).toBeLessThanOrEqual(0);
    expect(subNode.y).toBeLessThanOrEqual(0);
    expect(subNode.x + subNode.width).toBeGreaterThanOrEqual(440);
    expect(subNode.y + subNode.height).toBeGreaterThanOrEqual(60);
  });

  it('图层引用清理：搬走的节点从图层中移除', () => {
    const page = buildScenario();
    page.layers = [
      { id: 'l1', name: '层1', visible: true, locked: false, nodes: ['n_a', 'n_b'] },
      { id: 'l2', name: '层2', visible: true, locked: false, nodes: ['n_x'] },
    ];
    const cmd = new CreateSubflowCommand({ nodeIds: ['n_a', 'n_b'], subflowName: 'AB' });
    cmd.execute(page);
    expect(page.layers![0]!.nodes).toEqual([]);
    expect(page.layers![1]!.nodes).toEqual(['n_x']);
  });

  it('跨页边导航数据：进出边保留在源页并可点击跳转', () => {
    const page = buildScenario();
    const cmd = new CreateSubflowCommand({ nodeIds: ['n_b'], subflowName: 'B 子流程' });
    cmd.execute(page);
    const subNode = page.nodes.find((n) => n.type === 'predefinedProcess')!;
    // 三条外部边全部吸附（A→B、B→C、X→B 三条与 B 相关；A→B 与 B→C 一端是外部节点）
    const absorbed = page.edges.filter((e) => e.from === subNode.id || e.to === subNode.id);
    expect(absorbed).toHaveLength(3);
  });
});
