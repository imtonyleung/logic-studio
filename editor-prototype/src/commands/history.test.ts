import { describe, it, expect } from 'vitest';
import { CommandHistory } from './history';
import {
  AddNodeCommand,
  RemoveNodeCommand,
  UpdateNodeCommand,
  createNode,
  createEdge,
} from './document-commands';
import type { Page } from '../model/types';

function makePage(): Page {
  return { id: 'page1', name: '测试', nodes: [], edges: [] };
}

function node(id: string) {
  return createNode({ id, type: 'rect', x: 0, y: 0 });
}

describe('history · 命令历史', () => {
  it('执行 → 撤销 → 重做', () => {
    const page = makePage();
    const h = new CommandHistory(page);

    expect(h.execute(new AddNodeCommand(node('n1')))).toBe(true);
    expect(page.nodes).toHaveLength(1);
    expect(h.canUndo).toBe(true);

    h.undo();
    expect(page.nodes).toHaveLength(0);
    expect(h.canRedo).toBe(true);

    h.redo();
    expect(page.nodes).toHaveLength(1);
  });

  it('连续同类命令合并为一条历史（拖拽场景）', () => {
    const page = makePage();
    page.nodes.push(node('n1'));
    const h = new CommandHistory(page);

    h.execute(new UpdateNodeCommand('n1', { x: 10, y: 10 }));
    h.execute(new UpdateNodeCommand('n1', { x: 20, y: 20 }));
    h.execute(new UpdateNodeCommand('n1', { x: 30, y: 30 }));

    expect(h.snapshot().length).toBe(1);
    h.undo();
    expect(page.nodes[0].x).toBe(0); // 回到手势前
    expect(page.nodes[0].y).toBe(0);
  });

  it('不同节点不合并', () => {
    const page = makePage();
    page.nodes.push(node('n1'), node('n2'));
    const h = new CommandHistory(page);

    h.execute(new UpdateNodeCommand('n1', { x: 10 }));
    h.execute(new UpdateNodeCommand('n2', { x: 20 }));

    expect(h.snapshot().length).toBe(2);
  });

  it('事务（命令数组）为一条历史，undo 逆序回滚', () => {
    const page = makePage();
    const h = new CommandHistory(page);

    h.execute([new AddNodeCommand(node('n1')), new AddNodeCommand(node('n2'))], '批量添加');
    expect(page.nodes).toHaveLength(2);
    expect(h.snapshot().length).toBe(1);

    h.undo();
    expect(page.nodes).toHaveLength(0);
  });

  it('删除节点连带删除关联连线，undo 完整恢复', () => {
    const page = makePage();
    page.nodes.push(node('n1'), node('n2'));
    page.edges.push(createEdge({ id: 'e1', from: 'n1', to: 'n2' }));
    const h = new CommandHistory(page);

    h.execute(new RemoveNodeCommand('n1'));
    expect(page.nodes).toHaveLength(1);
    expect(page.edges).toHaveLength(0);

    h.undo();
    expect(page.nodes).toHaveLength(2);
    expect(page.edges).toHaveLength(1);
  });

  it('重复添加同一节点不产生历史', () => {
    const page = makePage();
    const h = new CommandHistory(page);
    const n = node('n1');

    expect(h.execute(new AddNodeCommand(n))).toBe(true);
    expect(h.execute(new AddNodeCommand(n))).toBe(false);
    expect(h.snapshot().length).toBe(1);
  });

  it('时间轴 seekTo 精确回放', () => {
    const page = makePage();
    const h = new CommandHistory(page);

    h.execute(new AddNodeCommand(node('n1')));
    h.execute(new AddNodeCommand(node('n2')));
    h.execute(new AddNodeCommand(node('n3')));
    expect(h.timelineCursor).toBe(3);

    expect(h.seekTo(1)).toBe(true);
    expect(page.nodes.map((n) => n.id)).toEqual(['n1']);

    expect(h.seekTo(3)).toBe(true);
    expect(page.nodes).toHaveLength(3);

    expect(h.seekTo(0)).toBe(true);
    expect(page.nodes).toHaveLength(0);
  });

  it('超过阈值触发检查点折叠，仍可撤销到初始状态', () => {
    const page = makePage();
    const h = new CommandHistory(page, { maxHistory: 30, foldBatch: 10 });

    for (let i = 0; i < 50; i++) {
      h.execute(new AddNodeCommand(node(`n${i}`)));
    }
    expect(page.nodes).toHaveLength(50);
    expect(h.snapshot().length).toBeLessThanOrEqual(30);

    // 连续撤销到空（无限撤销：折叠检查点保证可回到初始）
    let guard = 0;
    while (h.canUndo && guard++ < 500) h.undo();
    expect(page.nodes).toHaveLength(0);
  });

  it('折叠后重做可重建完整状态', () => {
    const page = makePage();
    const h = new CommandHistory(page, { maxHistory: 20, foldBatch: 10 });

    for (let i = 0; i < 40; i++) {
      h.execute(new AddNodeCommand(node(`n${i}`)));
    }
    expect(page.nodes).toHaveLength(40);

    let guard = 0;
    while (h.canUndo && guard++ < 400) h.undo();
    expect(page.nodes).toHaveLength(0);

    guard = 0;
    while (h.canRedo && guard++ < 400) h.redo();
    expect(page.nodes).toHaveLength(40);
  });

  it('订阅回调收到版本递增通知', () => {
    const page = makePage();
    const h = new CommandHistory(page);
    const versions: number[] = [];
    h.subscribe((snap) => versions.push(snap.version));

    h.execute(new AddNodeCommand(node('n1')));
    h.undo();
    h.redo();

    expect(versions).toEqual([1, 2, 3]);
  });

  /* ── 2.4.1 多页面：每页独立撤销栈 ─────────────────────── */

  it('注册多页并切换，各页独立历史', () => {
    const p1 = makePage();
    const h = new CommandHistory(p1);
    const p2: Page = { id: 'page2', name: '子页', nodes: [], edges: [] };
    h.registerPage(p2);

    expect(h.pageIds).toEqual(['page1', 'page2']);
    expect(h.hasPage('page2')).toBe(true);
    expect(h.getPage('page2')).toBe(p2);

    // 页 1 加节点
    h.execute(new AddNodeCommand(node('n1')));
    expect(p1.nodes).toHaveLength(1);
    expect(h.snapshot().length).toBe(1);

    // 切到页 2：空历史，操作互不影响
    expect(h.switchPage('page2')).toBe(true);
    expect(h.currentPage).toBe(p2);
    expect(h.canUndo).toBe(false);

    h.execute(new AddNodeCommand(node('n2')));
    expect(p2.nodes).toHaveLength(1);
    expect(p1.nodes).toHaveLength(1);
    expect(h.snapshot().length).toBe(1);

    // 切回页 1：撤销只作用于页 1
    h.switchPage('page1');
    h.undo();
    expect(p1.nodes).toHaveLength(0);
    expect(p2.nodes).toHaveLength(1);

    // 页 2 撤销
    h.switchPage('page2');
    h.undo();
    expect(p2.nodes).toHaveLength(0);
  });

  it('switchPage 切换不存在的页返回 false', () => {
    const h = new CommandHistory(makePage());
    expect(h.switchPage('nope')).toBe(false);
  });

  it('unregisterPage 注销活动页时回退首页', () => {
    const p1 = makePage();
    const h = new CommandHistory(p1);
    const p2: Page = { id: 'page2', name: '子页', nodes: [], edges: [] };
    h.registerPage(p2);
    h.switchPage('page2');
    expect(h.currentPage).toBe(p2);

    h.unregisterPage('page2');
    expect(h.hasPage('page2')).toBe(false);
    expect(h.currentPage).toBe(p1);
    expect(h.pageIds).toEqual(['page1']);
  });

  it('unregisterPage 不注销最后一页', () => {
    const p1 = makePage();
    const h = new CommandHistory(p1);
    h.unregisterPage('page1');
    expect(h.hasPage('page1')).toBe(true);
  });

  it('getAllPages 按注册顺序返回全部页面', () => {
    const p1 = makePage();
    const h = new CommandHistory(p1);
    const p2: Page = { id: 'page2', name: '子页', nodes: [], edges: [] };
    h.registerPage(p2);
    expect(h.getAllPages().map((p) => p.id)).toEqual(['page1', 'page2']);
  });
});
