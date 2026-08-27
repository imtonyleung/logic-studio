# API 版本管理策略 v1.0

> 状态：待开发
> 更新日期：2026-08-25

---

## 一、版本策略原则

### 1.1 核心承诺

- **向后兼容**：同一 MAJOR 版本内的 MINOR/PATCH 升级，客户端无需任何改动
- **废弃可迁移**：废弃的 API 提供至少 3 个月的迁移窗口
- **明确生命周期**：每个版本有明确的活跃期和支持期

### 1.2 版本号规则（语义化）

| 场景 | 版本号变化 | 说明 |
|------|-----------|------|
| 新增向后兼容的接口/字段 | `/v1` → `/v2` 仅在有破坏性变更时升级 MAJOR | 新增功能默认在同一版本内 |
| 修改或删除现有接口 | MAJOR 版本 +1 | 需要客户端适配 |
| 仅修复 Bug，不改行为 | 版本号不变 | 直接热修复 |

---

## 二、版本生命周期

```
┌──────────────────────────────────────────────────────────────┐
│                    API 版本生命周期                           │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  ●──────●═══════════●────────────────────●                   │
│  发布    活跃支持    废弃通知              下线                │
│  (v1)   (0-18月)    (3个月)               (v1终结)            │
│         │           │                     │                  │
│         │           │                     └─ 客户端必须升级   │
│         │           └─ 停止新功能，仅修 Bug                      │
│         └─ 正常迭代开发期                                      │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

| 阶段 | 持续时间 | 服务端行为 | 通知方式 |
|------|---------|-----------|---------|
| **活跃支持** | 18个月 | 接收请求，提供完整功能 | — |
| **废弃通知** | 3个月 | 返回 `Deprecation` 响应头 + 弃用警告 | API 响应头 + 管理后台通知 |
| **下线** | — | 返回 410 Gone | 提前 30 天邮件/站内信通知 |

---

## 三、废弃通知机制

### 3.1 响应头规范

当请求访问已废弃的 API 时，服务端返回以下响应头：

```http
HTTP/1.1 200 OK
Deprecation: true
Sunset: Sat, 31 Dec 2027 23:59:59 GMT
Link: <https://docs.logicstudio.app/api/migration/v1-to-v2>; rel="successor-version"
```

| 响应头 | 含义 |
|--------|------|
| `Deprecation: true` | 此端点已被弃用 |
| `Sunset` | 废弃生效日期（RFC 7231 格式） |
| `Link` | 新版本的迁移指南链接 |

### 3.2 响应体警告（可选）

对于已废弃的端点，JSON 响应体中可选附加警告字段：

```json
{
  "data": { ... },
  "_warnings": [
    {
      "code": "DEPRECATED_ENDPOINT",
      "message": "/api/v1/users/{id} 将于 2027-12-31 下线，请使用 /api/v2/users/{id}",
      "link": "https://docs.logicstudio.app/api/migration/v1-to-v2"
    }
  ]
}
```

---

## 四、迁移指南模板

每次 API 版本升级时，必须提供迁移指南，包含：

| 章节 | 内容 |
|------|------|
| **概述** | 本次变更的原因和影响范围 |
| **变更清单** | 逐条列出破坏性变更 |
| **新旧对比** | 示例请求/响应对比 |
| **迁移步骤** | 分步操作指南 |
| **代码示例** | 各语言 SDK 的迁移示例 |
| **时间线** | 废弃日期和下线日期 |
| **回滚方案** | 紧急情况下如何回退到旧版本 |

---

## 五、版本控制实践

### 5.1 URL 版本路径（当前方案）

```
/api/v1/documents          ← 当前活跃版本
/api/v2/documents          ← 新版（发布前）
/api/v1/legacy/documents   ← 废弃版（兼容期保留）
```

### 5.2 多版本并行

服务端同时运行多个版本：

```typescript
// 路由注册示例
app.register('/api/v1', v1Router);
app.register('/api/v2', v2Router);

// 废弃版本标记（响应头注入）
v1Router.all('/users/:id', (req, res) => {
  res.setHeader('Deprecation', 'true');
  res.setHeader('Sunset', 'Sat, 31 Dec 2027 23:59:59 GMT');
  // ... 原有逻辑不变
});
```

### 5.3 客户端版本适配

客户端根据服务端响应的 `Link` 头自动提示升级：

```typescript
// 前端拦截器示例
axios.interceptors.response.use(
  response => {
    if (response.headers.deprecation === 'true') {
      showUpgradeBanner({
        message: '部分 API 即将废弃，请更新至最新版本',
        link: response.headers.link,
      });
    }
    return response;
  },
  error => Promise.reject(error)
);
```

---

## 六、向后兼容规则

### 6.1 允许的操作（不升级 MAJOR）

| 操作 | 示例 |
|------|------|
| 新增请求参数（可选） | 新增 `?include=tags` 查询参数 |
| 新增响应字段 | 在 `/documents` 响应中增加 `editorCount` 字段 |
| 新增枚举值 | `visibility` 新增 `"internal"` 选项 |
| 新增可选响应字段 | 在用户信息中增加 `avatarUrl`（nullable） |

### 6.2 必须升级 MAJOR 的操作

| 操作 | 示例 |
|------|------|
| 删除请求参数 | 移除 `?include=tags` 支持 |
| 删除响应字段 | 移除 `/documents` 响应中的 `description` |
| 修改字段类型 | `pageCount` 从 `number` 改为 `string` |
| 修改枚举值 | 移除 `visibility` 的 `"public"` 选项 |
| 改变验证规则 | 邮箱格式校验从宽松改为严格 |
| 更改鉴权方式 | 从 Bearer Token 改为 mTLS |

---

## 七、废弃 API 的处理

### 7.1 废弃标记流程

```
1. 技术决策：确定废弃哪些 API
2. 发布公告：在产品公告页 + API 文档标记
3. 代码改动：添加 Deprecation 响应头
4. 迁移窗口：3 个月宽限期
5. 强制下线：返回 410 Gone
6. 文档清理：从活跃文档中移除
```

### 7.2 下线后的处理

```typescript
// 废弃 API 下线后
app.get('/api/v1/legacy/users/:id', (req, res) => {
  res.status(410).json({
    error: 'GONE',
    message: '/api/v1/users/:id 已下线，请使用 /api/v2/users/:id',
    migrationGuide: 'https://docs.logicstudio.app/api/migration/v1-to-v2',
  });
});
```

---

## 八、版本时间线示例

| 版本 | 发布日 | 活跃支持期 | 废弃通知期 | 下线日期 |
|------|--------|-----------|-----------|---------|
| v1 | 2026-09-01 | 2026-09 ~ 2028-02 | 2028-03 ~ 2028-05 | 2028-06-01 |
| v2 | 2027-03-01 | 2027-03 ~ 2028-09 | 2028-10 ~ 2029-01 | 2029-02-01 |

---

*本策略作为 API 治理的基础规范，所有 API 变更需遵循此生命周期管理。*
