# 数据库 ER 设计 v1.0

> 状态：待开发
> 更新日期：2026-08-25

---

## 一、实体总览

共 **18 个核心实体**，分为 5 个域：

```
┌─────────────────────────────────────────────────────────────┐
│                        用户域                               │
│  user ── owns ──▶ document ◀── collaborates ── user        │
│       └── has ──▶ subscription                             │
│       └── stores ─▶ ai_token                               │
├─────────────────────────────────────────────────────────────┤
│                        文档域                               │
│  document ── contains ──▶ page                              │
│       ├── has ──▶ version                                  │
│       ├── has_comment ──▶ comment                          │
│       ├── encrypted ──▶ doc_e2e_key                         │
│       └── triggers ──▶ webhook_dispatch                    │
├─────────────────────────────────────────────────────────────┤
│                       协作域                                │
│  document ◀── shares ── user (collaborator)                 │
│       ├── presence ──▶ ws_presence                          │
│       └── audit ──▶ audit_log                               │
├─────────────────────────────────────────────────────────────┤
│                      集成域                                │
│  integration ── authenticates ──▶ oauth_account             │
│  plugin ─── installed_by ──▶ user                           │
├─────────────────────────────────────────────────────────────┤
│                       系统域                                │
│  notification ── targets ──▶ user                           │
│  template ─── owned_by ──▶ user                             │
└─────────────────────────────────────────────────────────────┘
```

---

## 二、ER 关系说明

### 2.1 用户域

```
user (主键: id)
  │
  ├─ 1:N ─▶ document (owner_id)         -- 文档归属
  ├─ 1:N ─▶ subscription (user_id)      -- 账号等级
  ├─ 1:1 ─▶ ai_token (user_id)          -- AI API Key
  ├─ 1:N ─▶ integration (owner_id)      -- 第三方集成
  ├─ 1:N ─▶ plugin_install (user_id)    -- 已安装插件
  └─ 1:N ─▶ notification (user_id)      -- 收到的通知
```

### 2.2 文档域

```
document (主键: id)
  │
  ├─ 1:N ─▶ page (document_id)          -- 页面元信息
  ├─ 1:N ─▶ version (document_id)       -- 版本快照
  ├─ 1:N ─▶ comment (document_id)       -- 评论
  ├─ 1:1 ─▶ doc_e2e_key (document_id)   -- E2E 密钥（可选）
  ├─ M:N ─▶ user (via doc_collaborator) -- 协作者
  └─ 1:N ─▶ audit_log (resource_id + type='document')
```

### 2.3 协作域

```
doc_collaborator (document_id, user_id, role)
  │
  └─ N:1 ─▶ user (via user_id)

ws_presence (session_id)
  │
  ├─ N:1 ─▶ document (document_id)      -- 当前所在文档
  └─ N:1 ─▶ user (user_id)             -- 在线用户

comment (主键: id)
  │
  └─ N:1 ─▶ user (author_id)           -- 评论作者
       │
       └─ mentions ─▶ user (mentioned_user_id, 可选)

audit_log (主键: id)
  │
  └─ N:1 ─▶ user (user_id)             -- 操作者
```

### 2.4 集成域

```
integration (主键: id)
  │
  ├─ N:1 ─▶ user (owner_id)            -- 所有者
  ├─ 1:N ─▶ oauth_account (integration_id) -- OAuth 凭证
  └─ 1:N ─▶ webhook_config (integration_id) -- 事件回调

plugin (主键: id)
  │
  └─ 1:N ─▶ plugin_install (plugin_id) -- 安装记录

plugin_install
  │
  └─ N:1 ─▶ user (user_id)
```

### 2.5 系统域

```
notification (主键: id)
  │
  └─ N:1 ─▶ user (target_user_id)

template (主键: id)
  │
  └─ N:1 ─▶ user (owner_id)            -- 模板所有者
```

---

## 三、关键关系说明

| 关系 | 说明 |
|------|------|
| `user → document` | 一对多，每个文档有唯一 owner |
| `document ↔ user` (协作) | 多对多，通过 `doc_collaborator` 中间表，含 role 字段 |
| `document → page` | 一对多，page 存元信息，完整数据在 document.jsonb.pages 中 |
| `document → version` | 一对多，每次手动或自动保存生成一个版本记录 |
| `comment → user` (mention) | 可选多对一，@提及目标用户 |
| `integration → oauth_account` | 一对多，一个集成可以有多个账号凭证 |
| `plugin → plugin_install` | 一对多，同一插件可被多个用户安装 |
| `audit_log` | 宽表设计，resource_type 区分操作对象 |

---

## 四、存储策略

| 数据类型 | 存储位置 | 说明 |
|---------|---------|------|
| 用户元数据 | PostgreSQL `users` | 基础信息 |
| 文档内容（JSONB） | PostgreSQL `documents.content` | 万级文档，JSONB 足够 |
| 页面/节点/连线 | PostgreSQL `pages`（元信息）+ `documents.content`（完整数据） | 搜索和聚合查 `pages`，完整编辑查 `content` |
| 版本快照（JSON） | S3/MinIO 对象存储 | 大文件落对象，DB 存引用路径 |
| 协作状态（Yjs Doc） | Redis Hash | 热数据，进程重启可重建 |
| Presence 状态 | Redis Sorted Set | 按 document_id 分区 |
| 审核日志 | PostgreSQL `audit_logs` | 归档保留 180 天 |
| AI Token（密文） | PostgreSQL `ai_tokens.key_encrypted` | 加密存储 |
| E2E 文档密钥 | PostgreSQL `doc_e2e_keys` | 每文档一把密钥，协作者公钥加密 |

---

*本文档为 DDL 实现的依据，所有表均需遵循命名规范与字符集统一（UTF8）。*
