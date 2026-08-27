-- ============================================================================
-- Logic Studio 系统 — PostgreSQL DDL
-- 版本：v1.0
-- 更新日期：2026-08-25
-- 说明：所有表使用 InnoDB 兼容的 PostgreSQL 语法
-- ============================================================================

-- 启用 UUID 扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 启用 tsvector 全文检索（搜索功能用）
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 启用时间维度类型
CREATE EXTENSION IF NOT EXISTS "hstore";

-- ============================================================================
-- 1. 用户与认证
-- ============================================================================

-- 1.1 用户表
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email         VARCHAR(255) NOT NULL UNIQUE,
    username      VARCHAR(64) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    avatar_url    TEXT,
    display_name  VARCHAR(100),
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

COMMENT ON TABLE user_ai_tokens IS '用户 AI API Token 加密存储表';

-- 索引
CREATE INDEX idx_user_ai_tokens_user_id ON user_ai_tokens(user_id);
CREATE INDEX idx_user_ai_tokens_provider ON user_ai_tokens(provider);

-- 1.3 用户用量统计表（每月重置）
CREATE TABLE user_ai_usage (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider        VARCHAR(32) NOT NULL,
    model           VARCHAR(128),
    period_month    CHAR(7) NOT NULL,
    input_tokens    BIGINT NOT NULL DEFAULT 0,
    output_tokens   BIGINT NOT NULL DEFAULT 0,
    request_count   BIGINT NOT NULL DEFAULT 0,
    estimated_cost  DECIMAL(10, 6) NOT NULL DEFAULT 0,
    currency        VARCHAR(3) NOT NULL DEFAULT 'USD',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, provider, period_month)
);

COMMENT ON TABLE user_ai_usage IS '用户 AI Token 用量月度统计表';

CREATE INDEX idx_user_ai_usage_user_period ON user_ai_usage(user_id, period_month);

-- ============================================================================
-- 2. 文档管理
-- ============================================================================

-- 2.1 文档表（元数据，不含文件内容）
CREATE TABLE documents (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    icon            VARCHAR(20),
    visibility      VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public', 'team')),
    schema_version  VARCHAR(16) NOT NULL DEFAULT '1.0',
    is_deleted      BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE documents IS '文档元信息表';

-- 全文检索（name + description）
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

-- 2.2 文档内容表（大对象，与元数据分离）
CREATE TABLE document_contents (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id     UUID NOT NULL UNIQUE REFERENCES documents(id) ON DELETE CASCADE,
    content_json    JSONB NOT NULL,
    content_size    BIGINT NOT NULL DEFAULT 0,
    etag            VARCHAR(64) NOT NULL DEFAULT '',
    version         INTEGER NOT NULL DEFAULT 1,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE document_contents IS '文档 JSON 内容（大对象分离存储）';

CREATE INDEX idx_document_contents_document ON document_contents(document_id);

-- 2.3 文档标签表（多对多）
CREATE TABLE document_tags (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    tag         VARCHAR(50) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(document_id, tag)
);

COMMENT ON TABLE document_tags IS '文档标签（支持中文）';

CREATE INDEX idx_document_tags_tag ON document_tags(tag);
CREATE INDEX idx_document_tags_document ON document_tags(document_id);

-- 2.4 文档分享表
CREATE TABLE document_shares (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id     UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    shared_by       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    shared_to_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shared_to_team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    permission      VARCHAR(20) NOT NULL DEFAULT 'view'
        CHECK (permission IN ('view', 'comment', 'edit')),
    password        VARCHAR(64),
    expires_at      TIMESTAMPTZ,
    view_count      INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(document_id, shared_to_user_id)
);

COMMENT ON TABLE document_shares IS '文档分享记录';

CREATE INDEX idx_document_shares_document ON document_shares(document_id);
CREATE INDEX idx_document_shares_shared_by ON document_shares(shared_by);
CREATE INDEX idx_document_shares_expires ON document_shares(expires_at) WHERE expires_at IS NOT NULL;

-- 2.5 文档版本历史表
CREATE TABLE document_versions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id     UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    version         INTEGER NOT NULL,
    summary         TEXT NOT NULL DEFAULT '',
    patch_content   TEXT,
    schema_version  VARCHAR(16) NOT NULL,
    author_id       UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(document_id, version)
);

COMMENT ON TABLE document_versions IS '文档版本历史记录';

CREATE INDEX idx_document_versions_doc ON document_versions(document_id);

-- ============================================================================
-- 3. 模板与组件库
-- ============================================================================

-- 3.1 模板表
CREATE TABLE templates (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    category        VARCHAR(64) NOT NULL DEFAULT 'general',
    thumbnail_url   TEXT,
    preview_url     TEXT,
    content_json    JSONB NOT NULL,
    is_public       BOOLEAN NOT NULL DEFAULT FALSE,
    download_count  INTEGER NOT NULL DEFAULT 0,
    rating          DECIMAL(2,1) CHECK (rating >= 0 AND rating <= 5),
    rating_count    INTEGER NOT NULL DEFAULT 0,
    created_by      UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE templates IS '流程图模板库';

CREATE INDEX idx_templates_category ON templates(category);
CREATE INDEX idx_templates_public ON templates(is_public) WHERE is_public = TRUE;
CREATE INDEX idx_templates_created ON templates(created_by, created_at DESC);

-- 3.2 组件库表
CREATE TABLE component_libraries (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    type            VARCHAR(32) NOT NULL DEFAULT 'generic'
        CHECK (type IN ('generic', 'bpmn', 'uml', 'er', 'network', 'org')),
    thumbnail_url   TEXT,
    items_count     INTEGER NOT NULL DEFAULT 0,
    is_public       BOOLEAN NOT NULL DEFAULT FALSE,
    created_by      UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE component_libraries IS '组件库（shape 集合）';

CREATE INDEX idx_component_libraries_type ON component_libraries(type);
CREATE INDEX idx_component_libraries_public ON component_libraries(is_public) WHERE is_public = TRUE;

-- 3.3 组件库条目表
CREATE TABLE component_library_items (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    library_id          UUID NOT NULL REFERENCES component_libraries(id) ON DELETE CASCADE,
    node_type           VARCHAR(64) NOT NULL,
    display_name        VARCHAR(100) NOT NULL,
    data_json           JSONB NOT NULL,
    preview_url         TEXT,
    sort_order          INTEGER NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(library_id, node_type, display_name)
);

COMMENT ON TABLE component_library_items IS '组件库条目';

CREATE INDEX idx_component_library_items_library ON component_library_items(library_id);

-- ============================================================================
-- 4. 协作系统
-- ============================================================================

-- 4.1 团队表
CREATE TABLE teams (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name            VARCHAR(100) NOT NULL,
    description     TEXT,
    avatar_url      TEXT,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_by      UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE teams IS '团队/组织';

-- 4.2 团队成员关系表
CREATE TABLE team_members (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id         UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role            VARCHAR(20) NOT NULL DEFAULT 'member'
        CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(team_id, user_id)
);

COMMENT ON TABLE team_members IS '团队成员关系';

CREATE INDEX idx_team_members_team ON team_members(team_id);
CREATE INDEX idx_team_members_user ON team_members(user_id);

-- 4.3 实时协作会话表
CREATE TABLE collaboration_sessions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id     UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    session_token   VARCHAR(64) NOT NULL UNIQUE,
    max_users       INTEGER NOT NULL DEFAULT 10,
    current_users   INTEGER NOT NULL DEFAULT 1,
    status          VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'idle', 'closed')),
    idle_timeout_ms INTEGER NOT NULL DEFAULT 60000,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_active_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE collaboration_sessions IS '实时协作会话';

CREATE INDEX idx_collaboration_sessions_document ON collaboration_sessions(document_id);
CREATE INDEX idx_collaboration_sessions_token ON collaboration_sessions(session_token);

-- 4.4 协作者表
CREATE TABLE collaboration_participants (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id          UUID NOT NULL REFERENCES collaboration_sessions(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cursor_x            INTEGER,
    cursor_y            INTEGER,
    color               VARCHAR(7) NOT NULL DEFAULT '#3B82F6',
    is_present          BOOLEAN NOT NULL DEFAULT TRUE,
    last_cursor_update  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    joined_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(session_id, user_id)
);

COMMENT ON TABLE collaboration_participants IS '协作者实时状态';

CREATE INDEX idx_collaboration_participants_session ON collaboration_participants(session_id);
CREATE INDEX idx_collaboration_participants_user ON collaboration_participants(user_id);

-- ============================================================================
-- 5. 权限与审计
-- ============================================================================

-- 5.1 操作审计日志表
CREATE TABLE audit_logs (
    id              BIGSERIAL PRIMARY KEY,
    user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
    action          VARCHAR(64) NOT NULL,
    resource_type   VARCHAR(32) NOT NULL,
    resource_id     UUID,
    ip_address      INET,
    user_agent      TEXT,
    metadata        JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE audit_logs IS '系统操作审计日志';

CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);

-- 5.2 会话 Token 表（JWT 黑名单/刷新 token）
CREATE TABLE user_sessions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      VARCHAR(128) NOT NULL,
    type            VARCHAR(20) NOT NULL DEFAULT 'access'
        CHECK (type IN ('access', 'refresh')),
    expires_at      TIMESTAMPTZ NOT NULL,
    revoked_at      TIMESTAMPTZ,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(token_hash)
);

COMMENT ON TABLE user_sessions IS '用户会话 Token 管理';

CREATE INDEX idx_user_sessions_user ON user_sessions(user_id);
CREATE INDEX idx_user_sessions_expires ON user_sessions(expires_at) WHERE revoked_at IS NULL;

-- ============================================================================
-- 6. 插件系统
-- ============================================================================

-- 6.1 插件表
CREATE TABLE plugins (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slug            VARCHAR(64) NOT NULL UNIQUE,
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    version         VARCHAR(16) NOT NULL,
    author          VARCHAR(100),
    icon_url        TEXT,
    main_entry      VARCHAR(255) NOT NULL,
    manifest_json   JSONB NOT NULL,
    is_published    BOOLEAN NOT NULL DEFAULT FALSE,
    is_internal     BOOLEAN NOT NULL DEFAULT FALSE,
    status          VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'review', 'published', 'suspended')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE plugins IS '插件注册表';

CREATE INDEX idx_plugins_slug ON plugins(slug);
CREATE INDEX idx_plugins_status ON plugins(status) WHERE is_published = TRUE;

-- 6.2 插件版本表
CREATE TABLE plugin_versions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    plugin_id       UUID NOT NULL REFERENCES plugins(id) ON DELETE CASCADE,
    version         VARCHAR(16) NOT NULL,
    changelog       TEXT,
    download_url    TEXT NOT NULL,
    integrity_hash  VARCHAR(128) NOT NULL,
    size_bytes      BIGINT NOT NULL,
    requires_node   VARCHAR(16),
    manifest_json   JSONB NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(plugin_id, version)
);

COMMENT ON TABLE plugin_versions IS '插件版本记录';

CREATE INDEX idx_plugin_versions_plugin ON plugin_versions(plugin_id);

-- 6.3 用户插件安装表
CREATE TABLE user_plugins (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plugin_id           UUID NOT NULL REFERENCES plugins(id) ON DELETE CASCADE,
    installed_version   VARCHAR(16) NOT NULL,
    config_json         JSONB DEFAULT '{}',
    permissions_granted JSONB DEFAULT '[]',
    installed_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, plugin_id)
);

COMMENT ON TABLE user_plugins IS '用户已安装插件';

CREATE INDEX idx_user_plugins_user ON user_plugins(user_id);

-- ============================================================================
-- 7. AI 功能
-- ============================================================================

-- 7.1 AI 对话历史表
CREATE TABLE ai_conversations (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id     UUID REFERENCES documents(id) ON DELETE CASCADE,
    title           VARCHAR(200),
    context_summary TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE ai_conversations IS 'AI 对话会话';

CREATE INDEX idx_ai_conversations_user ON ai_conversations(user_id);
CREATE INDEX idx_ai_conversations_doc ON ai_conversations(document_id);
CREATE INDEX idx_ai_conversations_updated ON ai_conversations(updated_at DESC);

-- 7.2 AI 消息表
CREATE TABLE ai_messages (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    role        VARCHAR(16) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content     TEXT NOT NULL,
    tokens_in   INTEGER,
    tokens_out  INTEGER,
    model       VARCHAR(64),
    latency_ms  INTEGER,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE ai_messages IS 'AI 对话消息';

CREATE INDEX idx_ai_messages_conversation ON ai_messages(conversation_id);
CREATE INDEX idx_ai_messages_created ON ai_messages(conversation_id, created_at);

-- ============================================================================
-- 8. 导出与分享
-- ============================================================================

-- 8.1 导出记录表
CREATE TABLE export_records (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id     UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id),
    format          VARCHAR(16) NOT NULL
        CHECK (format IN ('png', 'svg', 'pdf', 'html', 'lsd')),
    filename        VARCHAR(255) NOT NULL,
    file_url        TEXT NOT NULL,
    file_size       BIGINT NOT NULL DEFAULT 0,
    metadata_json   JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE export_records IS '导出记录';

CREATE INDEX idx_export_records_document ON export_records(document_id);
CREATE INDEX idx_export_records_user ON export_records(user_id);
CREATE INDEX idx_export_records_created ON export_records(created_at DESC);

-- 8.2 评论表
CREATE TABLE comments (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id     UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    node_id         VARCHAR(64),
    content         TEXT NOT NULL,
    resolved_by     UUID REFERENCES users(id),
    resolved_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE comments IS '文档评论（支持节点锚定）';

CREATE INDEX idx_comments_document ON comments(document_id);
CREATE INDEX idx_comments_node ON comments(document_id, node_id);
CREATE INDEX idx_comments_created ON comments(created_at DESC);

-- ============================================================================
-- 9. 系统设置
-- ============================================================================

-- 9.1 系统配置表（KV 模式）
CREATE TABLE system_settings (
    key       VARCHAR(128) PRIMARY KEY,
    value     JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE system_settings IS '系统全局配置（KV 模式）';

-- 初始化默认配置
INSERT INTO system_settings (key, value) VALUES
    ('app.name', '"Logic Studio"'),
    ('app.version', '"1.0.0"'),
    ('app.description', '"在线流程图编辑器"'),
    ('theme.default', '"light"'),
    ('storage.max_file_size_mb', '10'),
    ('collab.max_participants', '10'),
    ('ai.default_model', '"gpt-4o-mini"');

-- ============================================================================
-- 10. 性能索引补充
-- ============================================================================

-- GiN 索引用于 JSONB 字段查询
CREATE INDEX idx_document_contents_content ON document_contents USING GIN(content_json);
CREATE INDEX idx_plugins_manifest ON plugins USING GIN(manifest_json);
CREATE INDEX idx_user_plugins_config ON user_plugins USING GIN(config_json);

-- 触发器：自动更新时间戳
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_documents_updated_at BEFORE UPDATE ON documents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_document_contents_updated_at BEFORE UPDATE ON document_contents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_plugins_updated_at BEFORE UPDATE ON plugins
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 11. 迁移脚本（down）
-- ============================================================================
/*
-- 删除所有表（按依赖反向顺序）
DROP TABLE IF EXISTS export_records CASCADE;
DROP TABLE IF EXISTS comments CASCADE;
DROP TABLE IF EXISTS ai_messages CASCADE;
DROP TABLE IF EXISTS ai_conversations CASCADE;
DROP TABLE IF EXISTS user_plugins CASCADE;
DROP TABLE IF EXISTS plugin_versions CASCADE;
DROP TABLE IF EXISTS plugins CASCADE;
DROP TABLE IF EXISTS user_sessions CASCADE;
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS collaboration_participants CASCADE;
DROP TABLE IF EXISTS collaboration_sessions CASCADE;
DROP TABLE IF EXISTS team_members CASCADE;
DROP TABLE IF EXISTS teams CASCADE;
DROP TABLE IF EXISTS component_library_items CASCADE;
DROP TABLE IF EXISTS component_libraries CASCADE;
DROP TABLE IF EXISTS templates CASCADE;
DROP TABLE IF EXISTS document_versions CASCADE;
DROP TABLE IF EXISTS document_shares CASCADE;
DROP TABLE IF EXISTS document_tags CASCADE;
DROP TABLE IF EXISTS document_contents CASCADE;
DROP TABLE IF EXISTS documents CASCADE;
DROP TABLE IF EXISTS user_ai_usage CASCADE;
DROP TABLE IF EXISTS user_ai_tokens CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS system_settings CASCADE;
*/
