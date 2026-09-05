-- Migration: M6 Collaboration & Versioning
-- Adds: version metadata columns on document_contents, audit_logs table

-- 1. document_contents: 版本元数据（6.2.4 版本命名与标签 / 审计关联）
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='document_contents' AND column_name='label'
  ) THEN
    ALTER TABLE document_contents ADD COLUMN label TEXT DEFAULT NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='document_contents' AND column_name='tags'
  ) THEN
    ALTER TABLE document_contents ADD COLUMN tags TEXT[] DEFAULT '{}';
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='document_contents' AND column_name='changed_by'
  ) THEN
    ALTER TABLE document_contents ADD COLUMN changed_by VARCHAR(255) DEFAULT NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='document_contents' AND column_name='changed_by_username'
  ) THEN
    ALTER TABLE document_contents ADD COLUMN changed_by_username TEXT DEFAULT NULL;
  END IF;
END $$;

-- 2. 操作审计日志表（6.2.5）
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id VARCHAR(255) NOT NULL,
  user_id VARCHAR(255) DEFAULT NULL,
  username TEXT DEFAULT NULL,
  action VARCHAR(50) NOT NULL,
  detail JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_doc ON audit_logs(document_id, created_at DESC);
