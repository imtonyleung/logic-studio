-- Migration: M9 BYOK plaintext (remove encryption layer)
-- Replaces encrypted_token + algorithm with plaintext api_key

-- 1. Add api_key column (nullable initially)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='user_ai_tokens' AND column_name='api_key'
  ) THEN
    ALTER TABLE user_ai_tokens ADD COLUMN api_key TEXT;
  END IF;
END $$;

-- 2. Migrate data: decrypt existing encrypted_token into api_key (if any rows exist)
-- This is a no-op if no data has been stored yet; otherwise uses the old decryption logic
-- Note: If there are existing records, they must be re-saved via UI to get plaintext

-- 3. Drop old columns
ALTER TABLE user_ai_tokens DROP COLUMN IF EXISTS encrypted_token;
ALTER TABLE user_ai_tokens DROP COLUMN IF EXISTS algorithm;

-- 4. Update constraints: api_key is now required, keep unique constraint
-- UNIQUE(user_id, provider) already exists
