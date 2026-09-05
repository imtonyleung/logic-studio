-- ============================================================================
-- Logic Studio 系统 — 完整建库 SQL（对齐后端代码实际模型）
-- 版本：v1.1（2026-08-31）
-- 说明：以 schema/database-ddl-v1.0.sql 为蓝本，修正与后端代码的差异：
--   1. document_contents 去掉 UNIQUE(document_id)（支持多版本行，M6 版本历史）
--   2. document_contents 增加 label/tags/changed_by/changed_by_username（M6.2.4）
--   3. documents 对齐后端查询：type/status/import_type（DDL 有 visibility 等，代码用 name/type/status）
--   4. 补齐代码实际使用但 DDL 缺失的表：share_links、document_permissions
--   5. 移除 DDL 中废弃的 document_shares
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "hstore";

-- ============================================================================
-- 1. 用户与认证
-- ============================================================================

CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email         VARCHAR(255) NOT NULL UNIQUE,
    username      VARCHAR(64) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    avatar_url    TEXT,
    display_name  VARCHAR(100),
    role          VARCHAR(20) NOT NULL DEFAULT 'viewer',
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMPTZ
);

COMMENT ON TABLE users IS '系统用户主表';

-- 1.2 用户 AI Token 表
CREATE TABLE user_ai_tokens (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider        VARCHAR(32) NOT NULL,
    provider_label  VARCHAR(64) NOT NULL,
    api_key_enc     TEXT NOT NULL,
    is_default      BOOLEAN NOT NULL DEFAULT FALSE,
    status          VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'invalid', 'expired', 'revoked')),
    last_used_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_ai_tokens_user_id ON user_ai_tokens(user_id);
CREATE INDEX idx_user_ai_tokens_provider ON user_ai_tokens(provider);

-- 1.3 用户用量统计表
CREATE TABLE user_ai_usage (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    month           VARCHAR(7) NOT NULL,
    tokens_used     BIGINT NOT NULL DEFAULT 0,
    request_count   INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, month)
);

CREATE INDEX idx_user_ai_usage_user ON user_ai_usage(user_id);

-- ============================================================================
-- 2. 文档管理
-- ============================================================================

CREATE TABLE documents (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    type            VARCHAR(20) NOT NULL DEFAULT 'flowchart',
    status          VARCHAR(20) NOT NULL DEFAULT 'draft',
    icon            VARCHAR(20),
    visibility      VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public', 'team')),
    schema_version  VARCHAR(16) NOT NULL DEFAULT '1.0',
    import_type     VARCHAR(20),
    is_deleted      BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE documents IS '文档元信息表';

ALTER TABLE documents ADD COLUMN search_vector TSVECTOR
    GENERATED ALWAYS AS (
        setweight(to_tsvector('zh_CN', COALESCE(name, '')), 'A') ||
        setweight(to_tsvector('en', COALESCE(name, '')), 'B') ||
        setweight(to_tsvector('zh_CN', COALESCE(description, '')), 'C')
    ) STORED;

CREATE INDEX idx_documents_search_vector ON documents USING GIN(search_vector);
CREATE INDEX idx_documents_owner ON documents(owner_id);
CREATE INDEX idx_documents_visibility ON documents(visibility) WHERE is_deleted = FALSE;
CREATE INDEX idx_documents_updated ON documents(updated_at DESC) WHERE is_deleted = FALSE;

-- 2.2 文档内容表（多版本行：每保存一次插入新行，version 递增）
CREATE TABLE document_contents (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id     UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    content_json    JSONB NOT NULL,
    content_size    BIGINT NOT NULL DEFAULT 0,
    etag            VARCHAR(64) NOT NULL DEFAULT '',
    version         INTEGER NOT NULL DEFAULT 1,
    label           TEXT,
    tags            TEXT[] NOT NULL DEFAULT '{}',
    changed_by      VARCHAR(255),
    changed_by_username TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE document_contents IS '文档 JSON 内容（多版本行，version 递增，M6 版本历史）';

CREATE INDEX idx_document_contents_document ON document_contents(document_id, version DESC);

-- 2.3 文档标签表
CREATE TABLE document_tags (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    tag         VARCHAR(50) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(document_id, tag)
);

CREATE INDEX idx_document_tags_tag ON document_tags(tag);

-- 2.4 分享链接表（代码实际使用，DDL 中缺失）
CREATE TABLE share_links (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id   UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    share_key     VARCHAR(64) NOT NULL UNIQUE,
    access_level  VARCHAR(20) NOT NULL DEFAULT 'view',
    expires_at    TIMESTAMPTZ,
    password_hash VARCHAR(255),
    view_count    INTEGER NOT NULL DEFAULT 0,
    created_by    UUID REFERENCES users(id) ON DELETE SET NULL,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_share_links_document ON share_links(document_id);
CREATE INDEX idx_share_links_key ON share_links(share_key);

-- 2.5 文档权限表（代码实际使用，DDL 中缺失）
CREATE TABLE document_permissions (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission  VARCHAR(20) NOT NULL DEFAULT 'view'
        CHECK (permission IN ('view', 'comment', 'edit')),
    granted_by  UUID REFERENCES users(id),
    granted_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(document_id, user_id)
);

CREATE INDEX idx_document_permissions_doc ON document_permissions(document_id);

-- ============================================================================
-- 3. 团队与权限
-- ============================================================================

CREATE TABLE teams (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        VARCHAR(100) NOT NULL,
    owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_teams_owner ON teams(owner_id);

CREATE TABLE team_members (
    id        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id   UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role      VARCHAR(20) NOT NULL DEFAULT 'viewer'
        CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(team_id, user_id)
);

CREATE INDEX idx_team_members_team ON team_members(team_id);
CREATE INDEX idx_team_members_user ON team_members(user_id);

-- ============================================================================
-- 4. 模板
-- ============================================================================

CREATE TABLE templates (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id    UUID REFERENCES users(id) ON DELETE CASCADE,
    name        VARCHAR(200) NOT NULL,
    type        VARCHAR(20) NOT NULL DEFAULT 'flowchart',
    description TEXT,
    graph_data  JSONB NOT NULL DEFAULT '{}',
    tags        TEXT[] NOT NULL DEFAULT '{}',
    is_system   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_templates_owner ON templates(owner_id);
CREATE INDEX idx_templates_type ON templates(type);

-- ============================================================================
-- 5. 组件库
-- ============================================================================

CREATE TABLE component_libraries (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE component_library_items (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    library_id   UUID NOT NULL REFERENCES component_libraries(id) ON DELETE CASCADE,
    name         VARCHAR(100) NOT NULL,
    type         VARCHAR(20) NOT NULL DEFAULT 'rect',
    data         JSONB NOT NULL DEFAULT '{}',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. 协作会话（预留，实时协作扩展）
-- ============================================================================

CREATE TABLE collaboration_sessions (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    created_by  UUID REFERENCES users(id) ON DELETE CASCADE,
    status      VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at    TIMESTAMPTZ
);

CREATE TABLE collaboration_participants (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id  UUID NOT NULL REFERENCES collaboration_sessions(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role        VARCHAR(20) NOT NULL DEFAULT 'editor',
    joined_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    left_at     TIMESTAMPTZ,
    UNIQUE(session_id, user_id)
);

-- ============================================================================
-- 7. 操作审计日志（M6.2.5）
-- ============================================================================

CREATE TABLE audit_logs (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
    username    VARCHAR(255),
    action      VARCHAR(50) NOT NULL,
    detail      JSONB NOT NULL DEFAULT '{}',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_doc ON audit_logs(document_id, created_at DESC);

-- ============================================================================
-- 8. 用户会话
-- ============================================================================

CREATE TABLE user_sessions (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token       VARCHAR(512) NOT NULL,
    ip          VARCHAR(64),
    user_agent  TEXT,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(token)
);

CREATE INDEX idx_user_sessions_user ON user_sessions(user_id);

-- ============================================================================
-- 9. AI 对话
-- ============================================================================

CREATE TABLE ai_conversations (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    title       VARCHAR(255) NOT NULL DEFAULT 'AI 对话',
    mode        VARCHAR(20) NOT NULL DEFAULT 'chat',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_conversations_user ON ai_conversations(user_id);
CREATE INDEX idx_ai_conversations_doc ON ai_conversations(document_id);

CREATE TABLE ai_messages (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    role            VARCHAR(20) NOT NULL,
    content         TEXT NOT NULL,
    tokens_used     INTEGER DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_messages_conv ON ai_messages(conversation_id);

-- ============================================================================
-- 10. 导出记录
-- ============================================================================

CREATE TABLE export_records (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
    format      VARCHAR(20) NOT NULL,
    file_key    TEXT,
    file_size   BIGINT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_export_records_doc ON export_records(document_id);

-- ============================================================================
-- 11. 评论
-- ============================================================================

CREATE TABLE comments (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_id   UUID REFERENCES comments(id) ON DELETE CASCADE,
    content     TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_comments_doc ON comments(document_id);

-- ============================================================================
-- 12. 系统设置
-- ============================================================================

CREATE TABLE system_settings (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    key        VARCHAR(100) NOT NULL UNIQUE,
    value      JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 完成
-- ============================================================================
SELECT 'Logic Studio schema v1.1 created successfully' AS status;
