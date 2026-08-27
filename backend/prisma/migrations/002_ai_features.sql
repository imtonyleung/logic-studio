-- Migration: AI Features (M9)
-- Adds: user_ai_tokens, ai_conversations, ai_messages tables
-- Also adds: import_type to documents table for import tracking

-- 1. Add import_type column to documents table (if not exists)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='documents' AND column_name='import_type'
  ) THEN
    ALTER TABLE documents ADD COLUMN import_type VARCHAR(20) DEFAULT NULL;
  END IF;
END $$;

-- 2. Create user_ai_tokens table
CREATE TABLE IF NOT EXISTS user_ai_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(20) NOT NULL,  -- 'openai', 'anthropic', 'azure', 'ollama', 'custom'
  base_url TEXT,
  model VARCHAR(100),
  encrypted_token TEXT NOT NULL,   -- AES-256-GCM encrypted API key
  algorithm VARCHAR(20) NOT NULL,  -- 'aes-256-gcm'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  usage_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE(user_id, provider)
);

-- 3. Create ai_conversations table
CREATE TABLE IF NOT EXISTS ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL DEFAULT 'AI 对话',
  mode VARCHAR(20) NOT NULL DEFAULT 'chat',  -- 'chat', 'audit', 'route-a', 'route-b'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Create ai_messages table
CREATE TABLE IF NOT EXISTS ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL,  -- 'system', 'user', 'assistant'
  content TEXT NOT NULL,
  tokens_used INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_ai_tokens_user ON user_ai_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_ai_tokens_provider ON user_ai_tokens(provider);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user ON ai_conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_messages_conv ON ai_messages(conversation_id);
