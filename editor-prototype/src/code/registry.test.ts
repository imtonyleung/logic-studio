/**
 * lsd-code · 代码语言注册表 —— 单元测试（M3-3）
 */
import { describe, it, expect } from 'vitest';
import { CodeConverterRegistry, codeConverterRegistry } from './registry';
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
          { id: 'n_2', type: 'process', x: 200, y: 0, width: 140, height: 60, label: '处理', style: {} },
          { id: 'n_3', type: 'terminator', x: 400, y: 0, width: 120, height: 60, label: '结束', style: {} },
        ],
        edges: [
          { id: 'e_1', from: 'n_1', to: 'n_2', style: {} },
          { id: 'e_2', from: 'n_2', to: 'n_3', style: {} },
        ],
      },
    ],
  };
}

describe('registry · 内置注册', () => {
  it('内置注册了 mermaid 与 plantuml', () => {
    const ids = codeConverterRegistry.list().map((a) => a.id);
    expect(ids).toContain('mermaid');
    expect(ids).toContain('plantuml');
  });

  it('文件扩展名完整', () => {
    const mm = codeConverterRegistry.get('mermaid')!;
    expect(mm.fileExtensions).toContain('.mmd');
    const pu = codeConverterRegistry.get('plantuml')!;
    expect(pu.fileExtensions).toContain('.puml');
  });
});

describe('registry · 统一转换入口', () => {
  it('toCode 生成 mermaid 文本', () => {
    const out = codeConverterRegistry.toCode(sampleDoc(), 'mermaid');
    expect(out).toContain('flowchart TD');
    expect(out).toContain('n_1("开始")');
  });

  it('toCode 生成 plantuml 文本', () => {
    const out = codeConverterRegistry.toCode(sampleDoc(), 'plantuml');
    expect(out).toContain('@startuml');
    expect(out).toContain(':开始 as n_1;');
  });

  it('toCode 支持透传 options（direction）', () => {
    const out = codeConverterRegistry.toCode(sampleDoc(), 'mermaid', { direction: 'LR' });
    expect(out).toContain('flowchart LR');
  });

  it('fromCode 解析 mermaid 文本', () => {
    const { document, error } = codeConverterRegistry.fromCode(
      'flowchart TD\n  A["开始"] --> B["处理"]',
      'mermaid',
    );
    expect(error).toBeUndefined();
    expect(document).not.toBeNull();
    expect(document!.pages[0].nodes).toHaveLength(2);
  });

  it('fromCode 解析 plantuml 文本', () => {
    const { document, error } = codeConverterRegistry.fromCode(
      '@startuml\n:开始;\n:处理;\n开始 --> 处理\n@enduml',
      'plantuml',
    );
    expect(error).toBeUndefined();
    expect(document).not.toBeNull();
    expect(document!.pages[0].edges.length).toBeGreaterThanOrEqual(1);
  });

  it('未知语言抛错', () => {
    expect(() => codeConverterRegistry.toCode(sampleDoc(), 'visio')).toThrow(/未注册/);
    expect(() => codeConverterRegistry.fromCode('x', 'visio')).toThrow(/未注册/);
  });
});

describe('registry · 语言探测', () => {
  it('detect 识别 mermaid', () => {
    const adapter = codeConverterRegistry.detect('flowchart TD\n  A-->B');
    expect(adapter?.id).toBe('mermaid');
  });

  it('detect 识别 plantuml', () => {
    const adapter = codeConverterRegistry.detect('@startuml\n:开始;');
    expect(adapter?.id).toBe('plantuml');
  });

  it('detect 不匹配返回 undefined', () => {
    expect(codeConverterRegistry.detect('随便什么文本')).toBeUndefined();
  });
});

describe('registry · 自定义注册', () => {
  it('支持注册自定义语言并覆盖同名', () => {
    const reg = new CodeConverterRegistry();
    let called = 0;
    reg.register({
      id: 'mermaid',
      name: 'Mermaid',
      fileExtensions: ['.mmd'],
      toCode: () => { called++; return 'x'; },
      fromCode: () => ({ document: null }),
      detect: () => false,
    });
    expect(reg.get('mermaid')?.name).toBe('Mermaid');
    reg.toCode(sampleDoc(), 'mermaid');
    expect(called).toBe(1);
    expect(reg.list()).toHaveLength(1);
  });
});
