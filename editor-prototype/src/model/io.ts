/**
 * lsd-model · 序列化/反序列化
 *
 * - 解析 .lsd 文本（JSON）→ LsdDocument
 * - 兼容遗留扁平格式（schemaVersion + nodes/edges），自动迁移为正式嵌套格式
 * - 字符串化 LsdDocument → .lsd 文本
 */
import type { LsdDocument, Meta } from './types';
import { migrateDocument } from './migrate';
import { validateDocument, type ValidationReport } from './validate';

export interface ParseResult {
  /** 迁移后的正式文档 */
  document: LsdDocument;
  /** 迁移动作：none=原本就是正式格式；legacy=从扁平旧格式迁移而来 */
  migration: 'none' | 'legacy';
  /** 结构校验报告（容忍性加载：有 error 仍可尝试渲染，但不建议保存） */
  report: ValidationReport;
}

/** 从 .lsd 文本解析文档（自动兼容旧扁平格式） */
export function parseLsdText(text: string, meta?: Partial<Meta>): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new Error(`无法解析 .lsd 文件：${err instanceof Error ? err.message : String(err)}`);
  }

  const isLegacy = isLegacyFlatFormat(raw);
  const document = migrateDocument(raw, meta);
  const report = validateDocument(document);

  return { document, migration: isLegacy ? 'legacy' : 'none', report };
}

function isLegacyFlatFormat(raw: unknown): boolean {
  return (
    raw !== null
    && typeof raw === 'object'
    && !Array.isArray(raw)
    && (raw as Record<string, unknown>).schemaVersion === undefined
    && Array.isArray((raw as Record<string, unknown>).nodes)
  );
}

/** 将正式文档字符串化为 .lsd 文本（schemaVersion 固定 1.0） */
export function serializeDocument(doc: LsdDocument): string {
  return JSON.stringify(doc, null, 2);
}

/** 快速复制文档（深拷贝），供撤销快照等场景使用 */
export function cloneDocument(doc: LsdDocument): LsdDocument {
  return JSON.parse(serializeDocument(doc)) as LsdDocument;
}
