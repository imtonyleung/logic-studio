/**
 * lsd-model · 文档模型层 —— 类型出口
 *
 * 正式类型唯一来源为 schema/lsd-schema-v1.0.ts（monorepo 根），此处 re-export，
 * 保证前端与 Schema 权威定义保持一致，避免双份类型漂移。
 */
export * from '../../../schema/lsd-schema-v1.0';
