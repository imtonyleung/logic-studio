/**
 * lsd-code · 代码语言注册表（M3-3）
 *
 * 统一「lsd ↔ 代码文本」的转换接口，供代码面板（M3-4）等上层按语言 id
 * 调用，屏蔽各语言转换器的具体差异。
 *
 * 已内置注册：
 *  - mermaid  : flowchart 双向转换（M3-1）
 *  - plantuml : activity 图双向转换（M3-2）
 */
import { lsdToMermaid, mermaidToLsd } from './mermaid-converter';
import { lsdToPlantUml, plantUmlToLsd } from './plantuml-converter';
import type { LsdDocument } from '../model/types';

// ── 统一接口 ─────────────────────────────────────────────────────────────────

/** 代码解析结果（统一） */
export interface CodeParseResult {
  document: LsdDocument | null;
  error?: string;
}

/** 代码语言适配器接口 */
export interface CodeLanguageAdapter {
  /** 语言唯一 id，如 'mermaid' / 'plantuml' */
  id: string;
  /** 显示名（中文） */
  name: string;
  /** 文件扩展名（含点），用于导入文件类型识别 */
  fileExtensions: string[];
  /** lsd → 代码文本（options 透传给具体转换器） */
  toCode(doc: LsdDocument, options?: Record<string, unknown>): string;
  /** 代码文本 → lsd */
  fromCode(text: string): CodeParseResult;
  /** 快速探测：文本是否属于该语言（由实现方按语法特征判断） */
  detect(text: string): boolean;
}

// ── 注册表 ───────────────────────────────────────────────────────────────────

export class CodeConverterRegistry {
  private adapters = new Map<string, CodeLanguageAdapter>();
  private order: string[] = [];

  /** 注册适配器（同名覆盖） */
  register(adapter: CodeLanguageAdapter): void {
    if (!this.adapters.has(adapter.id)) {
      this.order.push(adapter.id);
    }
    this.adapters.set(adapter.id, adapter);
  }

  /** 按 id 获取适配器 */
  get(id: string): CodeLanguageAdapter | undefined {
    return this.adapters.get(id);
  }

  /** 已注册语言列表（按注册顺序） */
  list(): CodeLanguageAdapter[] {
    return this.order.map((id) => this.adapters.get(id)!);
  }

  /** lsd → 代码文本；未知语言抛错 */
  toCode(doc: LsdDocument, id: string, options?: Record<string, unknown>): string {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new Error(`未注册的代码语言：${id}（已注册：${this.order.join(', ') || '无'}）`);
    }
    return adapter.toCode(doc, options);
  }

  /** 代码文本 → lsd；未知语言抛错 */
  fromCode(text: string, id: string): CodeParseResult {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new Error(`未注册的代码语言：${id}（已注册：${this.order.join(', ') || '无'}）`);
    }
    return adapter.fromCode(text);
  }

  /** 按注册顺序探测文本属于哪种语言；都不匹配返回 undefined */
  detect(text: string): CodeLanguageAdapter | undefined {
    for (const id of this.order) {
      const adapter = this.adapters.get(id)!;
      if (adapter.detect(text)) return adapter;
    }
    return undefined;
  }
}

/** 全局注册表单例 */
export const codeConverterRegistry = new CodeConverterRegistry();

// ── 内置注册 ─────────────────────────────────────────────────────────────────

codeConverterRegistry.register({
  id: 'mermaid',
  name: 'Mermaid',
  fileExtensions: ['.mmd', '.mermaid'],
  toCode: (doc, options) => lsdToMermaid(doc, options as Parameters<typeof lsdToMermaid>[1]),
  fromCode: (text) => mermaidToLsd(text),
  detect: (text) => /^\s*(flowchart|graph)\s/i.test(text),
});

codeConverterRegistry.register({
  id: 'plantuml',
  name: 'PlantUML',
  fileExtensions: ['.puml', '.plantuml', '.iuml'],
  toCode: (doc, options) => lsdToPlantUml(doc, options as Parameters<typeof lsdToPlantUml>[1]),
  fromCode: (text) => plantUmlToLsd(text),
  detect: (text) => /^\s*@startuml/i.test(text),
});
