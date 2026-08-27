/**
 * lsd-model · 文档模型层统一出口
 *
 * M1-1 交付：类型（re-export Schema v1.0）、校验器、序列化、版本迁移。
 * M2   交付：语义校验器、自动布局引擎、渲染自检。
 */
export * from './types';
export * from './validate';
export { parseLsdText, serializeDocument, cloneDocument } from './io';
export type { ParseResult } from './io';
export { checkSchemaVersion, migrateDocument, migrateLegacyFlat, SUPPORTED_SCHEMA_VERSION } from './migrate';
export type { VersionCheckResult } from './migrate';
export type { SemanticIssue, SemanticReport, RuleCode, FixSuggestion } from './semantic-validator';
export { validateSemantics, suggestFix } from './semantic-validator';
export type { LayoutAlgorithm, LayoutOptions, LayoutResult } from './layout-engine';
export { layoutPage, getDefaultLayoutOptions, applyLayoutToPage, detectCollisions } from './layout-engine';
export type { AuditIssue, AuditCode, AuditReport } from './render-audit';
export { auditRender, exportAuditReport } from './render-audit';
