/**
 * lsd-code · Mermaid 双向转换器 —— 单元测试（M3-1）
 */
import { describe, it, expect } from 'vitest';
import {
  lsdToMermaid,
  mermaidToLsd,
  escapeLabel,
  unescapeLabel,
  buildIdMap,
  parseNodeDef,
  parseEdgeLine,
  inferShape,
} from './mermaid-converter';
import type { LsdDocument } from '../model/types';

function sampleDoc(): LsdDocument {
  return {
    schemaVersion: '1.0',
    meta: {
      id: 'doc_001',
      name: '示例流程',
      createdAt: '2026-08-30T00:00:00.000Z',
      updatedAt: '2026-08-30T00:00:00.000Z',
    },
    pages: [
      {
        id: 'page1',
        name: '示例流程',
        nodes: [
          { id: 'n_1', type: 'terminator', x: 0, y: 0, width: 120, height: 60, label: '开始', style: {} },
          { id: 'n_2', type: 'process', x: 200, y: 0, width: 140, height: 60, label: '处理订单', style: {} },
          { id: 'n_3', type: 'diamond', x: 400, y: 0, width: 140, height: 80, label: '有库存?', style: {} },
          { id: 'n_4', type: 'terminator', x: 600, y: 0, width: 120, height: 60, label: '结束', style: {} },
        ],
        edges: [
          { id: 'e_1', from: 'n_1', to: 'n_2', style: {} },
          { id: 'e_2', from: 'n_2', to: 'n_3', label: '提交', style: {} },
          { id: 'e_3', from: 'n_3', to: 'n_4', style: {} },
        ],
      },
    ],
  };
}

describe('mermaid-converter · 工具函数', () => {
  it('escapeLabel 转义换行与引号', () => {
    expect(escapeLabel('多\n行')).toBe('多\\n行');
    expect(escapeLabel('含"引号"')).toBe('含\\"引号\\"');
    expect(escapeLabel('普通文本')).toBe('普通文本');
  });

  it('unescapeLabel 还原转义', () => {
    expect(unescapeLabel('多\\n行')).toBe('多\n行');
    expect(unescapeLabel('含\\"引号\\"')).toBe('含"引号"');
    expect(unescapeLabel('a\\\\b')).toBe('a\\b');
  });

  it('buildIdMap 生成安全 id 并处理冲突', () => {
    const map = buildIdMap(['n_1', 'n_2', 'n-3']);
    expect(map.get('n_1')).toBe('n_1');
    expect(map.get('n_2')).toBe('n_2');
    expect(map.get('n-3')).toBe('n_3');
    // 冲突：两个 id 映射到同一安全 id 时自动追加后缀
    const map2 = buildIdMap(['a-b', 'a_b']);
    const vals = [...map2.values()];
    expect(new Set(vals).size).toBe(2);
  });

  it('inferShape 识别各类形状', () => {
    expect(inferShape('{判断}')).toBe('diamond');
    expect(inferShape('((圆))')).toBe('circle');
    expect(inferShape('[(库)]')).toBe('cylinder');
    expect(inferShape('[/斜/]')).toBe('hexagon');
    expect(inferShape('[普通]')).toBe('rect');
    expect(inferShape('(圆角)')).toBe('roundRect');
  });

  it('parseNodeDef 提取 id/label/type', () => {
    expect(parseNodeDef('A["开始"]')).toEqual({ id: 'A', type: 'rect', label: '开始' });
    expect(parseNodeDef('B{有库存?}')).toEqual({ id: 'B', type: 'diamond', label: '有库存?' });
    expect(parseNodeDef('C')).toEqual({ id: 'C', type: 'rect', label: 'C' });
    expect(parseNodeDef('D((用户))')).toEqual({ id: 'D', type: 'circle', label: '用户' });
  });

  it('parseEdgeLine 解析各类连线', () => {
    expect(parseEdgeLine('A-->B')).toEqual({ from: 'A', to: 'B', fromDef: 'A', toDef: 'B', arrow: true, dashed: false, thick: false });
    expect(parseEdgeLine('A---B')).toEqual({ from: 'A', to: 'B', fromDef: 'A', toDef: 'B', arrow: false, dashed: false, thick: false });
    expect(parseEdgeLine('A-.->B')).toEqual({ from: 'A', to: 'B', fromDef: 'A', toDef: 'B', arrow: true, dashed: true, thick: false });
    expect(parseEdgeLine('A==>B')).toEqual({ from: 'A', to: 'B', fromDef: 'A', toDef: 'B', arrow: true, dashed: false, thick: true });
    expect(parseEdgeLine('A-->|提交|B')).toEqual({ from: 'A', to: 'B', fromDef: 'A', toDef: 'B', label: '提交', arrow: true, dashed: false, thick: false });
    expect(parseEdgeLine('A-- 提交 -->B')).toEqual({ from: 'A', to: 'B', fromDef: 'A', toDef: 'B', label: '提交', arrow: true, dashed: false, thick: false });
    expect(parseEdgeLine('not an edge')).toBeNull();
    // 连线中带形状定义
    const shaped = parseEdgeLine('A["开始"] --> B{判断}')!;
    expect(shaped.from).toBe('A');
    expect(shaped.to).toBe('B');
    expect(shaped.fromDef).toBe('A["开始"]');
    expect(shaped.toDef).toBe('B{判断}');
  });
});

describe('mermaid-converter · to 方向（lsd → mermaid）', () => {
  it('基础转换：方向声明 + 节点 + 连线', () => {
    const out = lsdToMermaid(sampleDoc());
    expect(out).toContain('flowchart TD');
    expect(out).toContain('n_1("开始")');
    expect(out).toContain('n_2["处理订单"]');
    expect(out).toContain('n_3{"有库存?"}');
    expect(out).toContain('n_1-->n_2');
    expect(out).toContain('n_2-- "提交" -->n_3');
  });

  it('terminator 映射为圆角括号', () => {
    const out = lsdToMermaid(sampleDoc());
    expect(out).toContain('n_1("开始")');
    expect(out).toContain('n_4("结束")');
  });

  it('支持指定方向', () => {
    const out = lsdToMermaid(sampleDoc(), { direction: 'LR' });
    expect(out).toContain('flowchart LR');
  });

  it('跨页子流程节点降级为普通节点', () => {
    const doc = sampleDoc();
    doc.pages[0].nodes.push({
      id: 'n_5',
      type: 'predefinedProcess',
      x: 0, y: 300, width: 160, height: 80,
      label: '子流程',
      style: { strokeColor: '#7C3AED' },
      data: { targetPageId: 'page2', subflow: true },
    });
    const out = lsdToMermaid(doc);
    expect(out).toContain('n_5');
    expect(out).toContain('子流程');
  });

  it('subgraph 分组输出', () => {
    const doc = sampleDoc();
    doc.pages[0].groups = [{ id: 'g_1', name: '业务层', nodes: ['n_2', 'n_3'] }];
    const out = lsdToMermaid(doc);
    expect(out).toContain('subgraph g_1["业务层"]');
    expect(out).toContain('    n_2["处理订单"]');
    expect(out).toContain('  end');
  });

  it('虚线/粗线连线映射', () => {
    const doc = sampleDoc();
    doc.pages[0].edges[0].style = { dashArray: '5,5' };
    doc.pages[0].edges[2].style = { strokeWidth: 4 };
    const out = lsdToMermaid(doc);
    expect(out).toContain('n_1-.->n_2');
    expect(out).toContain('n_3==>n_4');
  });
});

describe('mermaid-converter · from 方向（mermaid → lsd）', () => {
  it('基础转换：生成 LsdDocument', () => {
    const { document } = mermaidToLsd(
      'flowchart TD\n' +
      '  A["开始"] --> B["处理"]\n' +
      '  B --> C{判断}\n' +
      '  C -->|是| D["结束"]',
    );
    expect(document).not.toBeNull();
    const doc = document!;
    expect(doc.schemaVersion).toBe('1.0');
    expect(doc.pages).toHaveLength(1);
    expect(doc.pages[0].nodes).toHaveLength(4);
    expect(doc.pages[0].edges).toHaveLength(3);
    // id 前缀
    expect(doc.pages[0].nodes.map((n) => n.id)).toEqual(['n_A', 'n_B', 'n_C', 'n_D']);
    // label 与形状还原
    const c = doc.pages[0].nodes.find((n) => n.id === 'n_C')!;
    expect(c.type).toBe('diamond');
    expect(c.label).toBe('判断');
    // 边 label 与箭头
    const e = doc.pages[0].edges.find((x) => x.from === 'n_C')!;
    expect(e.label).toBe('是');
    expect(e.style.arrowhead).toBe('classic');
  });

  it('支持 LR 方向与 subgraph 分组', () => {
    const { document } = mermaidToLsd(
      'flowchart LR\n' +
      '  subgraph g1["业务层"]\n' +
      '    A["查询"] --> B["缓存"]\n' +
      '  end\n' +
      '  B --> C["返回"]',
    );
    const doc = document!;
    expect(doc.meta.description).toContain('LR');
    expect(doc.pages[0].groups).toHaveLength(1);
    expect(doc.pages[0].groups![0].name).toBe('业务层');
    expect(doc.pages[0].groups![0].nodes).toEqual(['n_A', 'n_B']);
  });

  it('虚线/粗线映射到样式', () => {
    const { document } = mermaidToLsd(
      'flowchart TD\n' +
      '  A-.->B\n' +
      '  B==>C',
    );
    const doc = document!;
    const dashed = doc.pages[0].edges.find((e) => e.from === 'n_A')!;
    expect(dashed.style.dashArray).toBe('5,5');
    const thick = doc.pages[0].edges.find((e) => e.from === 'n_B')!;
    expect(thick.style.strokeWidth).toBe(3);
  });

  it('往返转换：lsd → mermaid → lsd 保持节点数与边数', () => {
    const mermaid = lsdToMermaid(sampleDoc());
    const { document } = mermaidToLsd(mermaid);
    const doc = document!;
    expect(doc.pages[0].nodes).toHaveLength(4);
    expect(doc.pages[0].edges).toHaveLength(3);
    // id 幂等：n_ 前缀不叠加（n_1 → n_1，而非 n_n_1）
    expect(doc.pages[0].nodes.map((n) => n.id)).toContain('n_1');
    expect(doc.pages[0].edges[0].from).toBe('n_1');
    // 关键 label 保留
    const labels = doc.pages[0].nodes.map((n) => n.label);
    expect(labels).toContain('处理订单');
    expect(labels).toContain('有库存?');
    expect(labels).toContain('开始');
  });

  it('不支持的图返回错误', () => {
    const res = mermaidToLsd('sequenceDiagram\n  A->>B: 你好');
    expect(res.document).toBeNull();
    expect(res.error).toContain('sequenceDiagram');
  });

  it('空内容返回错误', () => {
    const res = mermaidToLsd('   \n%% 只有注释\n');
    expect(res.document).toBeNull();
    expect(res.error).toBe('空内容');
  });

  it('非法首行返回错误', () => {
    const res = mermaidToLsd('graph TD\n  A-->B');
    expect(res.document).toBeNull();
    expect(res.error).toContain('graph');
  });
});
