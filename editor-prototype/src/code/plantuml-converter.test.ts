/**
 * lsd-code · PlantUML 双向转换器 —— 单元测试（M3-2）
 */
import { describe, it, expect } from 'vitest';
import {
  lsdToPlantUml,
  plantUmlToLsd,
  sanitizeLabel,
  parseNodeLine,
  parseEdgeLine,
  buildIdMap,
} from './plantuml-converter';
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
          { id: 'e_3', from: 'n_3', to: 'n_4', style: { arrowhead: 'none' } },
        ],
      },
    ],
  };
}

describe('plantuml-converter · 工具函数', () => {
  it('sanitizeLabel 转义冲突字符', () => {
    expect(sanitizeLabel('普通文本')).toBe('普通文本');
    expect(sanitizeLabel('分号;冒号:')).toBe('分号；冒号：');
    expect(sanitizeLabel('花括号{}')).toBe('花括号｛｝');
  });

  it('buildIdMap 生成安全别名并处理冲突', () => {
    const map = buildIdMap(['n_1', 'n_2', 'n-3']);
    expect(map.get('n_1')).toBe('n_1');
    expect(map.get('n_2')).toBe('n_2');
    expect(map.get('n-3')).toBe('n_3');
    // 两个不同 id 映射到同一安全 id 时追加后缀
    const map2 = buildIdMap(['a-b', 'a_b']);
    const vals = [...map2.values()];
    expect(new Set(vals).size).toBe(2);
  });

  it('parseNodeLine 解析节点定义', () => {
    expect(parseNodeLine(':开始;')).toEqual({ label: '开始' });
    expect(parseNodeLine(':填写订单 as n_2;')).toEqual({ label: '填写订单', alias: 'n_2' });
    expect(parseNodeLine('A --> B')).toBeNull();
  });

  it('parseEdgeLine 解析各类连线', () => {
    expect(parseEdgeLine('A --> B')).toEqual({ from: 'A', to: 'B', arrow: true, dashed: false, thick: false });
    expect(parseEdgeLine('A -> B')).toEqual({ from: 'A', to: 'B', arrow: true, dashed: false, thick: false });
    expect(parseEdgeLine('A --- B')).toEqual({ from: 'A', to: 'B', arrow: false, dashed: false, thick: false });
    expect(parseEdgeLine('A -[dashed]-> B')).toEqual({ from: 'A', to: 'B', arrow: true, dashed: true, thick: false });
    expect(parseEdgeLine('A -[bold]-> B')).toEqual({ from: 'A', to: 'B', arrow: true, dashed: false, thick: true });
    expect(parseEdgeLine('A -->|提交| B')).toEqual({ from: 'A', to: 'B', label: '提交', arrow: true, dashed: false, thick: false });
    expect(parseEdgeLine('not an edge')).toBeNull();
  });
});

describe('plantuml-converter · to 方向（lsd → plantuml）', () => {
  it('基础转换：包裹 + 节点 + 连线', () => {
    const out = lsdToPlantUml(sampleDoc());
    expect(out).toContain('@startuml');
    expect(out).toContain('@enduml');
    expect(out).toContain(':开始 as n_1;');
    expect(out).toContain(':处理订单 as n_2;');
    expect(out).toContain(':有库存? as n_3;');
    expect(out).toContain(':结束 as n_4;');
    expect(out).toContain('n_1 --> n_2');
    expect(out).toContain('n_2 -->|提交| n_3');
    expect(out).toContain('n_3 --- n_4'); // arrowhead none
  });

  it('虚线/粗线连线映射', () => {
    const doc = sampleDoc();
    // e_2 原带 label「提交」，清掉后验证粗线输出
    doc.pages[0].edges[0].style = { dashArray: '5,5' };
    doc.pages[0].edges[1].label = undefined;
    doc.pages[0].edges[1].style = { strokeWidth: 4 };
    const out = lsdToPlantUml(doc);
    expect(out).toContain('n_1 -[dashed]-> n_2');
    expect(out).toContain('n_2 -[bold]-> n_3');
  });

  it('partition 分组输出', () => {
    const doc = sampleDoc();
    doc.pages[0].groups = [{ id: 'g_1', name: '业务层', nodes: ['n_2', 'n_3'] }];
    const out = lsdToPlantUml(doc);
    expect(out).toContain('partition "业务层" {');
    expect(out).toContain('  :处理订单 as n_2;');
    expect(out).toContain('}');
  });
});

describe('plantuml-converter · from 方向（plantuml → lsd）', () => {
  it('基础转换：生成 LsdDocument', () => {
    const { document } = plantUmlToLsd(
      '@startuml\n' +
      ':开始;\n' +
      ':处理;\n' +
      '开始 --> 处理\n' +
      '处理 -->|完成| 结束\n' +
      ':结束;\n' +
      '@enduml',
    );
    expect(document).not.toBeNull();
    const doc = document!;
    expect(doc.schemaVersion).toBe('1.0');
    expect(doc.pages).toHaveLength(1);
    // 节点：开始/处理/结束 + 连线引用的 __node 自动节点
    const p = doc.pages[0];
    expect(p.nodes.length).toBeGreaterThanOrEqual(3);
    expect(p.edges.length).toBeGreaterThanOrEqual(2);
    const labels = p.nodes.map((n) => n.label);
    expect(labels).toContain('开始');
    expect(labels).toContain('处理');
    expect(labels).toContain('结束');
    const labeled = p.edges.find((e) => e.label === '完成');
    expect(labeled).toBeDefined();
  });

  it('start/stop 关键字生成 terminator', () => {
    const { document } = plantUmlToLsd(
      '@startuml\n' +
      'start\n' +
      ':处理;\n' +
      'stop\n' +
      '@enduml',
    );
    const doc = document!;
    const start = doc.pages[0].nodes.find((n) => n.label === '开始')!;
    expect(start.type).toBe('terminator');
    const stop = doc.pages[0].nodes.find((n) => n.label === '结束')!;
    expect(stop.type).toBe('terminator');
  });

  it('partition 分组导入', () => {
    const { document } = plantUmlToLsd(
      '@startuml\n' +
      'partition "业务层" {\n' +
      '  :查询;\n' +
      '  :缓存;\n' +
      '}\n' +
      '缓存 --> 返回\n' +
      ':返回;\n' +
      '@enduml',
    );
    const doc = document!;
    expect(doc.pages[0].groups).toHaveLength(1);
    expect(doc.pages[0].groups![0].name).toBe('业务层');
    expect(doc.pages[0].groups![0].nodes.length).toBeGreaterThanOrEqual(2);
  });

  it('虚线/粗线映射到样式', () => {
    const { document } = plantUmlToLsd(
      '@startuml\n' +
      ':A;\n' +
      ':B;\n' +
      ':C;\n' +
      'A -[dashed]-> B\n' +
      'B -[bold]-> C\n' +
      '@enduml',
    );
    const doc = document!;
    const dashed = doc.pages[0].edges.find((e) => e.from === 'n_A')!;
    expect(dashed.style.dashArray).toBe('5,5');
    const thick = doc.pages[0].edges.find((e) => e.from === 'n_B')!;
    expect(thick.style.strokeWidth).toBe(3);
  });

  it('往返转换：lsd → plantuml → lsd 保持节点数与边数', () => {
    const out = lsdToPlantUml(sampleDoc());
    const { document } = plantUmlToLsd(out);
    const doc = document!;
    expect(doc.pages[0].nodes).toHaveLength(4);
    expect(doc.pages[0].edges).toHaveLength(3);
    const labels = doc.pages[0].nodes.map((n) => n.label);
    expect(labels).toContain('处理订单');
    expect(labels).toContain('有库存?');
  });

  it('不支持的图返回错误', () => {
    const res = plantUmlToLsd('@startsequence\n  A -> B');
    expect(res.document).toBeNull();
    expect(res.error).toContain('@start');
  });

  it('空内容返回错误', () => {
    const res = plantUmlToLsd('   \n\' 只有注释\n');
    expect(res.document).toBeNull();
    expect(res.error).toBe('空内容');
  });

  it('非法首行返回错误', () => {
    const res = plantUmlToLsd('flowchart TD\n  A-->B');
    expect(res.document).toBeNull();
    expect(res.error).toContain('首行');
  });
});
