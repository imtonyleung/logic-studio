import { describe, it, expect } from 'vitest';
import { parseLsdText, serializeDocument } from './io';
import type { LsdDocument } from './types';

function sampleDocument(): LsdDocument {
  return {
    schemaVersion: '1.0',
    meta: {
      id: 'doc_001',
      name: '测试文档',
      createdAt: '2026-08-27T00:00:00.000Z',
      updatedAt: '2026-08-27T00:00:00.000Z',
    },
    pages: [
      {
        id: 'page1',
        name: '测试文档',
        nodes: [
          { id: 'n_1', type: 'rect', x: 0, y: 0, width: 120, height: 60, label: '开始', style: {} },
          { id: 'n_2', type: 'diamond', x: 200, y: 100, width: 140, height: 80, label: '判断', style: {} },
        ],
        edges: [
          { id: 'e_1', from: 'n_1', to: 'n_2', style: { strokeColor: '#000000' } },
        ],
      },
    ],
  };
}

describe('io · 序列化/反序列化', () => {
  it('正式文档往返无信息丢失', () => {
    const doc = sampleDocument();
    const text = serializeDocument(doc);
    const parsed = parseLsdText(text);

    expect(parsed.migration).toBe('none');
    expect(parsed.report.valid).toBe(true);
    expect(parsed.document.schemaVersion).toBe('1.0');
    expect(parsed.document.meta.name).toBe('测试文档');
    expect(parsed.document.pages[0].nodes).toHaveLength(2);
    expect(parsed.document.pages[0].edges).toHaveLength(1);
    expect(parsed.document.pages[0].edges[0].from).toBe('n_1');
    expect(parsed.document.pages[0].edges[0].style?.strokeColor).toBe('#000000');
  });

  it('遗留扁平格式自动迁移为正式嵌套文档', () => {
    const legacy = {
      schemaVersion: undefined,
      nodes: [
        { id: 'n1', type: 'rect', x: 10, y: 20, width: 100, height: 50, label: '旧节点', data: { extra: 1 } },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n1' },
      ],
    };
    const text = JSON.stringify(legacy);
    const parsed = parseLsdText(text, { id: 'doc_old', name: '旧文档' });

    expect(parsed.migration).toBe('legacy');
    expect(parsed.document.meta.id).toBe('doc_old');
    expect(parsed.document.meta.name).toBe('旧文档');
    expect(parsed.document.pages).toHaveLength(1);
    const page = parsed.document.pages[0];
    expect(page.nodes[0]).toMatchObject({ id: 'n1', x: 10, y: 20, label: '旧节点' });
    expect(page.nodes[0].data).toEqual({ extra: 1 });
    expect(page.edges[0]).toMatchObject({ id: 'e1', from: 'n1', to: 'n1' });
    // 迁移后有样式兜底（style 必填）
    expect(page.nodes[0].style).toBeDefined();
  });

  it('空内容解析为空文档（新建场景）', () => {
    const parsed = parseLsdText('{}', { name: '新图' });
    expect(parsed.report.valid).toBe(true);
    expect(parsed.document.pages).toHaveLength(1);
    expect(parsed.document.pages[0].nodes).toHaveLength(0);
  });

  it('非法 JSON 抛出可读错误', () => {
    expect(() => parseLsdText('{oops')).toThrow(/无法解析/);
  });
});
