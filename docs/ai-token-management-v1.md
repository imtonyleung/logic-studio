# AI Token 管理规范 v1.0

> 状态：待开发
> 更新日期：2026-08-25

---

## 一、设计目标

用户登录时录入自己的 LLM API Key，系统仅作为代理通道，不调用自己的 Token，也不垫付费用。

**核心原则**：用户自有 Token + 透明用量 + 一键重置

---

## 二、Token 录入流程

### 2.1 录入入口

设置页面 → AI 设置 → API Token

```
┌────────────────────────────────────────┐
│  AI 设置                              │
├────────────────────────────────────────┤
│  提供商：[ OpenAI ▼ ]                  │
│                                        │
│  API Key：[************************]   │
│  [显示/隐藏]                            │
│                                        │
│  基础 URL：[https://api.openai.com/v1] │
│  （可选，自定义端点时使用）              │
│                                        │
│  当前模型：[gpt-4o ▼ ]                 │
│                                        │
│  [保存 Token]                          │
└────────────────────────────────────────┘
```

### 2.2 支持的提供商

| 提供商 | API 端点格式 | 支持的模型 |
|--------|------------|-----------|
| OpenAI | `https://api.openai.com/v1` | gpt-4o, gpt-4o-mini, gpt-4-turbo |
| Azure OpenAI | 用户自定义基础 URL | 同 OpenAI 格式 |
| Anthropic | `https://api.anthropic.com/v1` | claude-sonnet-4, claude-haiku-4 |
| Ollama（本地） | 用户自定义基础 URL，默认 `http://localhost:11434` | 本地模型 |
| 自定义（OpenAI 兼容） | 用户自定义基础 URL | — |

### 2.3 验证流程

用户点击"保存"后，系统发送一个轻量测试请求验证 Key 有效性：

```typescript
// 验证请求示例
await fetch(providerConfig.baseUrl + '/models', {
  headers: { Authorization: `Bearer ${encryptedKey}` }
});
```

- 验证成功 → 保存加密后的 Key，进入下一步模型选择
- 验证失败 → 提示"API Key 无效或网络错误"，不保存

### 2.4 Token 验证状态展示

| 状态 | 说明 |
|------|------|
| ✅ 已配置 | Key 有效，可用 |
| ⚠️ 待验证 | 已保存，但未验证（首次设置时的过渡状态） |
| ❌ 无效 | 最近一次验证失败，已标记不可用 |
| 🔑 未配置 | 从未录入过 Key |

---

## 三、Token 存储

Token 以密文形式存储于用户关联的数据库记录中（具体加密方案见后续讨论文档）。

服务端不缓存明文 Token，每次调用时从存储中解密后注入请求头：

```
Authorization: Bearer <decrypted_token>
```

---

## 四、用量统计

### 4.1 记录内容

每次 AI 调用后，记录以下用量数据（仅用量，不含内容）：

```typescript
interface AiUsageRecord {
  userId: string;
  timestamp: string;           // ISO 8601
  provider: string;            // openai / anthropic / ollama
  model: string;               // gpt-4o / claude-sonnet-4 / ...
  inputTokens: number;
  outputTokens: number;
  promptType: 'flow_explain' | 'flow_generate' | 'flow_optimize' | 'node_suggest';
  durationMs: number;
  success: boolean;
  errorMessage?: string;       // 失败时记录原因
}
```

### 4.2 用量展示

设置页面展示用量统计：

```
┌─────────────────────────────────────────┐
│  用量统计                               │
├─────────────────────────────────────────┤
│  本月使用                                │
│  ┌───────────┬───────────┬───────────┐ │
│  │ 调用次数  │  输入Token  │  输出Token │ │
│  │   142     │   85,400  │   32,100  │ │
│  └───────────┴───────────┴───────────┘ │
│                                         │
│  分类型统计：                            │
│  流程解释  ████████████░░░░  68次       │
│  流程生成  ██████░░░░░░░░░░  35次       │
│  节点建议  ████░░░░░░░░░░░░  22次       │
│  流程优化  ██░░░░░░░░░░░░░░  17次       │
└─────────────────────────────────────────┘
```

### 4.3 数据保留

- 用量记录保留 **90 天**，之后自动清理
- 仅记录用量数据，不记录对话内容

---

## 五、Token 重置

用户在设置页面可随时：

1. **立即重置**：清空当前 Token，下次使用 AI 功能时重新录入
2. **更换提供商**：切换 OpenAI / Anthropic / Ollama 等，自动清除旧 Key

重置确认后，UI 提示：

> "已清除当前 API Key，下次使用 AI 功能时需要重新配置。"

---

## 六、安全注意事项

- API Key 仅在客户端加密后传输至服务端存储，服务端不记录明文
- 用量统计不关联对话内容，仅记录 token 数量
- 若用户 Token 额度耗尽导致请求失败，不产生服务端费用
- 不提供任何跨用户共享 Token 的能力

---

## 七、与降级方案的衔接

当 Token 无效或用量耗尽时，触发降级提示（详见 `docs/ai-fallback-scheme-v1.md`），引导用户前往设置页更新 Token。

---

*本规范与 `.lsd` 系统整体架构对齐，Token 存储加密方案待定。*
