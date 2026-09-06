-- Migration: 005 fix user_ai_tokens schema drift
-- 根因：002_ai_features 用 CREATE TABLE IF NOT EXISTS 想重建 user_ai_tokens 为新结构，
--      但 001_init 已建过旧结构（provider_label/api_key_enc/is_default/status），
--      IF NOT EXISTS 直接跳过 → 表停留在旧结构；004_byok_plaintext 只补了 api_key 列。
-- 后果：后端 ai-token-manager.ts 全部 SQL 引用 base_url/model/usage_count/is_active 等
--      不存在的列 → GET /ai/token、保存 key、Route A/B 全链路 500。
-- 修复：DROP 后按 002 权威结构重建（该表无任何外键引用，且历史数据为空/迁移时可丢弃）。

DROP TABLE IF EXISTS user_ai_tokens;

CREATE TABLE user_ai_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(20) NOT NULL,  -- 'openai', 'anthropic', 'azure', 'ollama', 'custom'
  base_url TEXT,
  model VARCHAR(100),
  api_key TEXT NOT NULL,         -- plaintext BYOK API key（VPS 部署，用户自持 master key，无需额外加密层）
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  usage_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE(user_id, provider)
);
