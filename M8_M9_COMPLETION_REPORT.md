# M8 + M9 完成报告
> 日期: 2026-08-27 | 状态: ✅ 编译通过（M8/M9 零错误）

---

## 一、M8: AI 辅助导入功能

### 新增文件

| 文件 | 说明 |
|------|------|
| `backend/src/import-visio/visio.converter.ts` | Visio `.vsdx` XML 解析器，提取 Shape/Connect 映射到 LS-IR Node/Edge |
| `backend/src/import-mermaid/mermaid.converter.ts` | Mermaid 流程图/时序图解析器，支持 subgraph |
| `backend/src/import-plantuml/plantuml.converter.ts` | PlantUML 流程图/时序图解析器 |
| `backend/src/import/import.service.ts` | 统一导入服务，按扩展名路由到各格式转换器 |
| `backend/src/import/import.controller.ts` | `/api/import/upload` 端点（支持 Multer 文件上传） |
| `backend/src/import/import.module.ts` | ImportModule（含 FileUploadModule 依赖） |

### API 端点
```
POST /api/ai/import/upload   (multipart/form-data, field name: "file")
  → 支持 .vsdx / .mmd / .puml
  → 返回 { success, format, nodeCount, edgeCount, lsd? }
```

### 支持的格式映射
| 格式 | 转换方式 |
|------|---------|
| `.vsdx` | ZIP 解压 → document.xml → Visio shape/line 解析 |
| `.mmd` | Mermaid 语法解析 → LS-IR 节点+边 |
| `.puml` | PlantUML 语法解析 → LS-IR 节点+边 |
| `.txt/.md/.docx` | 纯文本提取 → Route A AI 生成 |

---

## 二、M9: AI 双路线集成

### 2.1 安全存储：AES-GCM Token 加密

**核心文件：**
- `backend/src/ai/ai-token-encryption.service.ts` — AES-256-GCM 加解密服务
- `backend/src/ai/ai-token-manager.ts` — 替换了原 bcrypt 错误实现，改为 DB 存储加密 token

**设计要点：**
- 明文 API Key 仅在服务端内存中出现，从不序列化、不写入日志
- 存储格式：`IV(12B) || ciphertext || authTag(16B)` Base64 编码
- 密钥由环境变量 `AI_ENCRYPTION_KEY`（hex 或 sha256 派生）提供
- `getDecrypteToken()` 方法仅在被调用的瞬间解密，绝不返回明文给前端

### 2.2 多 Provider 抽象层

**核心文件：**
- `backend/src/ai/ai.provider.ts` — 抽象类 + 三个实现

| Provider | 默认模型 | 默认 baseUrl |
|----------|---------|-------------|
| OpenAI | gpt-4o | api.openai.com/v1 |
| Anthropic | claude-3-5-sonnet-20241022 | api.anthropic.com |
| Ollama | llama3 | localhost:11434 |

- `AiProviderFactory.create(provider, configService)` 工厂方法动态实例化
- 每个 Provider 实现统一接口：`setCredentials()` + `chat(messages)`

### 2.3 文档解析服务

**核心文件：**
- `backend/src/ai/doc-parse.service.ts`

支持：
- `.txt` — 直接读取 UTF-8
- `.md` — 移除 Markdown 语法（标题/粗体/链接/代码块）
- `.docx` — JSZip 解压 → word/document.xml → `<w:t>` 标签提取

### 2.4 双路线 AI Service 重写

**重写文件：**
- `backend/src/ai/ai.service.ts` — 完全重写，支持 Route A + Route B

#### Route A: 文档 → 流程图
```
用户文件(.txt/.md/.docx/.vsdx/.mmd/.puml)
        ↓
   文件解析服务
        ↓
   已有LS-IR格式 → 直接返回（无需AI调用）
        ↓
   纯文本 → LLM 生成 LS-IR JSON
        ↓
   JSON 解析 + 校验 → 返回 LsdDocument
```

#### Route B: 草图 → AI 辅助完善
```
用户在编辑器中的草稿 (LsdDocument) + 自然语言指令
        ↓
   摘要当前图状态 (节点/边列表)
        ↓
   LLM 理解意图 → 修改 LS-IR
        ↓
   返回更新后的完整 LsdDocument
```

### 2.5 数据库迁移

**新增文件：**
- `backend/prisma/migrations/002_ai_features.sql`

新增表：
| 表名 | 用途 |
|------|------|
| `user_ai_tokens` | 存储用户加密的 LLM API Key（含 provider/baseUrl/model） |
| `ai_conversations` | AI 对话会话记录（关联 document_id） |
| `ai_messages` | 对话消息历史（含 tokens_used） |

### 2.6 控制器新增端点

**更新文件：**
- `backend/src/ai/ai.controller.ts` — 补充全部 M8/M9 端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/ai/token` | GET | 查询已配置 Provider（不含明文） |
| `/api/ai/token` | POST | 保存/更新加密 Token |
| `/api/ai/token/:provider` | DELETE | 移除 Token |
| `/api/ai/import/upload` | POST | M8 文件导入（multer） |
| `/api/ai/route-b` | POST | Route B 草图完善 |
| `/api/ai/audit` | POST | 图审核 |
| `/api/ai/chat` | POST | 聊天模式 |
| `/api/ai/conversations` | GET | 会话列表 |
| `/api/ai/conversations/:id` | GET/DELETE | 会话详情/删除 |

### 2.7 模块整合

**更新文件：**
- `backend/src/ai/ai.module.ts` — 引入 ImportModule、DocParseService、EncryptionService
- `backend/src/app.module.ts` — 移除重复 provider（LockService/AIService/TemplateService 现在各自在其 Module 内管理）

---

## 三、编译验证

### M8/M9 引入的错误：**0**

原有遗留错误（非本次引入，与本次改动无关）：
- `conflict.service.ts` — 预设的冲突策略枚举值与类型不符
- `document.controller.ts` — 缺少 `Query` 装饰器导入
- `export.*` — 类型装饰器需用 `import type`
- `permission.service.ts` — 缺少 `Logger` 导入
- `share.controller.ts` — ShareLink 字段名不匹配

---

## 四、待完成事项

1. **环境变量配置**：部署时需设置 `AI_ENCRYPTION_KEY`（32字节 hex 或任意字符串，会自动 sha256 派生）
2. **数据库迁移执行**：`prisma db execute --file prisma/migrations/002_ai_features.sql`
3. **前端 UI**：Token 配置面板、Route A/B 交互入口、审核面板展示
4. **PlantUML `.import.controller.ts`**：补充 `Express.Multer.File` → `any`（已完成）

---

## 五、文件清单

新增/修改的后端文件（M8+M9）：

```
backend/src/
├── import/                          [新建]
│   ├── import.service.ts
│   ├── import.controller.ts
│   └── import.module.ts
├── import-visio/                    [新建]
│   └── visio.converter.ts
├── import-mermaid/                  [新建]
│   └── mermaid.converter.ts
├── import-plantuml/                 [新建]
│   └── plantuml.converter.ts
└── ai/                              [更新]
    ├── ai-token-encryption.service.ts  [新建]
    ├── ai-token-manager.ts             [重写]
    ├── ai.provider.ts                  [新建]
    ├── doc-parse.service.ts            [新建]
    ├── ai.service.ts                   [重写]
    ├── ai.controller.ts                [更新]
    └── ai.module.ts                    [更新]

backend/prisma/migrations/002_ai_features.sql  [新建]
backend/package.json  (新增 adm-zip, jszip 依赖)
```
