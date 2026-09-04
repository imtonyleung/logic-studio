/**
 * lsd-code · CodeMirror 语言扩展 —— 单元测试（M3-4）
 */
import { describe, it, expect } from 'vitest';
import { mermaidLanguage, plantUmlLanguage } from './languages';

describe('languages · Mermaid 高亮扩展', () => {
  it('定义语言扩展', () => {
    expect(mermaidLanguage).toBeDefined();
    expect(mermaidLanguage.name).toBe('mermaid');
  });
});

describe('languages · PlantUML 高亮扩展', () => {
  it('定义语言扩展', () => {
    expect(plantUmlLanguage).toBeDefined();
    expect(plantUmlLanguage.name).toBe('plantuml');
  });
});
