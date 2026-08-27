import { describe, it, expect } from 'vitest';
import { validateDocument } from './validate';
import type { LsdDocument } from './types';

function baseDoc(): LsdDocument {
  return {
    schemaVersion: '1.0',
    meta: {
      id: 'doc_1',
      name: '图',
      createdAt: '2026-08-27T00:00:00.000Z',
      updatedAt: '2026-08-27T00:00:00.000Z',
    },
    pages: [
      {
        id: 'page1',
        name: '图',
        nodes: [
          { id: 'n_1', type: 'rect', x: 0, y: 0, width: 120, height: 60, label: 'A', style: {} },
          { id: 'n_2', type: 'rect', x: 200, y: 0, width: 120, height: 60, label: 'B', style: {} },
        ],
        edges: [{ id: 'e_1', from: 'n_1', to: 'n_2', style: {} }],
      },
    ],
  };
}

describe('validate · 文档深校验', () => {
  it('合法文档 → valid', () => {
    const report = validateDocument(baseDoc());
    expect(report.valid).toBe(true);
    expect(report.issues).toHaveLength(0);
  });

  it('高主版本 schemaVersion → 不兼容 error', () => {
    const doc = baseDoc();
    doc.schemaVersion = '2.0' as never;
    const report = validateDocument(doc);
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.code === 'schema.version.unsupported')).toBe(true);
  });

  it('同页重复节点 ID → error', () => {
    const doc = baseDoc();
    doc.pages[0].nodes[1].id = 'n_1';
    const report = validateDocument(doc);
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.code === 'node.id.duplicate')).toBe(true);
  });

  it('连线指向不存在节点 → error', () => {
    const doc = baseDoc();
    doc.pages[0].edges[0].to = 'n_ghost';
    const report = validateDocument(doc);
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.code === 'edge.endpoint.invalid')).toBe(true);
  });

  it('几何非法（宽高为 0）→ error', () => {
    const doc = baseDoc();
    doc.pages[0].nodes[0].width = 0;
    const report = validateDocument(doc);
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.code === 'node.geometry.invalid')).toBe(true);
  });

  it('未知节点类型 → warning（不阻断）', () => {
    const doc = baseDoc();
    doc.pages[0].nodes[0].type = 'hyperCube' as never;
    const report = validateDocument(doc);
    expect(report.valid).toBe(true);
    expect(report.warnings.some((e) => e.code === 'node.type.unknown')).toBe(true);
  });

  it('自环连线 → warning（不阻断）', () => {
    const doc = baseDoc();
    doc.pages[0].edges[0].to = 'n_1';
    const report = validateDocument(doc);
    expect(report.valid).toBe(true);
    expect(report.warnings.some((e) => e.code === 'edge.endpoint.invalid')).toBe(true);
  });

  it('空 pages → error', () => {
    const doc = baseDoc();
    doc.pages = [];
    const report = validateDocument(doc);
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.code === 'pages.empty')).toBe(true);
  });

  it('meta 缺 name → error', () => {
    const doc = baseDoc();
    doc.meta.name = '';
    const report = validateDocument(doc);
    expect(report.errors.some((e) => e.code === 'meta.name.invalid')).toBe(true);
  });
});
