-- Migration: 006 provider column as connection label
-- 设计决策（借鉴金鳞池 llm_settings.label，2026-09-06 用户拍板）：
--   user_ai_tokens.provider 不再限定 openai/anthropic/azure/ollama/custom 枚举，
--   改存用户自由命名的「连接名」（label）。真实协议由 base_url + model 决定
--   （统一 OpenAI Chat Completions 兼容端点；AiProviderFactory 对未知命名 fallback 到 OpenAiProvider）。
--   故将列宽 VARCHAR(20) 放宽到 VARCHAR(100)；旧记录（如 'openai'）自动成为一条以该词命名的配置，无破坏。

ALTER TABLE user_ai_tokens ALTER COLUMN provider TYPE VARCHAR(100);
