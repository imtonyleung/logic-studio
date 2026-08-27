# 插件权限模型规范 v1.0

> 状态：待开发
> 更新日期：2026-08-25

---

## 一、设计目标

为社区插件提供安全隔离的执行环境，同时允许插件在用户授权下访问必要能力。

**核心原则**：最小权限 + 显式授权 + 运行时隔离

---

## 二、插件架构

```
┌─────────────────────────────────────────────────────┐
│                   主进程（Electron/Node）              │
│  ┌──────────────┐   ┌──────────────┐                │
│  │  Web Worker  │   │   iframe     │                │
│  │  (计算密集型)  │   │ (DOM渲染)    │                │
│  └──────┬───────┘   └──────┬───────┘                │
│         │                  │                        │
│  ┌──────▼──────────────────▼───────┐               │
│  │       Plugin Sandbox API        │               │
│  │  - 白名单方法调用                 │               │
│  │  - 权限拦截                      │               │
│  └──────────────┬──────────────────┘               │
│                 │ IPC / postMessage               │
│  ┌──────────────▼──────────────────┐               │
│  │     主应用进程（React + Canvas）  │               │
│  └─────────────────────────────────┘               │
└─────────────────────────────────────────────────────┘
```

- **Web Worker**：负责纯计算（布局算法、文件解析、格式转换）
- **iframe**：负责 DOM 渲染（预览面板、配置弹窗）
- **Plugin Sandbox API**：暴露给插件的安全接口层，所有越权调用被拦截并记录审计日志

---

## 三、权限白名单

插件在安装时声明所需权限，用户授权后才生效。

### 3.1 权限分类

| 权限标识 | 权限名称 | 说明 | 默认状态 |
|---------|---------|------|---------|
| `read:document` | 读取文档内容 | 获取当前文档的节点、连线、页面数据 | ✅ 自动授权 |
| `write:document` | 写入文档内容 | 修改节点/连线/页面 | ❌ 需用户确认 |
| `read:assets` | 读取资产库 | 访问模板、组件库数据 | ✅ 自动授权 |
| `write:assets` | 写入资产库 | 新增/修改模板和组件 | ❌ 需用户确认 |
| `network:outbound` | 出站网络请求 | 调用外部 API（图表渲染、AI、外部服务） | ❌ 需用户确认 |
| `network:inbound` | 入站网络请求 | 监听 WebSocket/Server-Sent Events | ❌ 需用户确认 |
| `file:read` | 读取本地文件 | 导入 vsdx/xlsx/pdf 等文件 | ❌ 需用户确认 |
| `file:write` | 写入本地文件 | 导出图片/文档 | ❌ 需用户确认 |
| `storage:local` | 本地持久化存储 | 在 IndexedDB/LocalStorage 存插件数据 | ✅ 自动授权（仅自己的命名空间） |
| `ui:overlay` | UI 覆盖层 | 在画布上绘制临时覆盖层（调试/标注） | ❌ 需用户确认 |
| `ai:invoke` | 调用 AI 能力 | 使用系统 AI Token 发起 LLM 调用 | ❌ 需用户确认 |

### 3.2 权限粒度细化

对于敏感操作，支持按操作粒度授权：

```json
{
  "permissions": {
    "write:document": {
      "mode": "session",        // session | per-action | always
      "scope": {
        "pageIds": ["page_abc"],  // 仅允许修改指定页面
        "nodeTypes": ["rect", "diamond"]  // 仅允许操作指定类型节点
      }
    },
    "network:outbound": {
      "allowedHosts": ["api.openai.com", "cdn.example.com"]
    }
  }
}
```

**mode 选项说明：**
- `session`：整个会话期间授权，关闭文档后失效
- `per-action`：每次操作弹出确认对话框
- `always`：永久授权（仅限低风险权限）

---

## 四、权限申请流程

### 4.1 安装时申请

插件元数据 `plugin.json` 声明所需权限：

```json
{
  "id": "my-chart-plugin",
  "version": "1.0.0",
  "name": "我的图表插件",
  "permissions": [
    "read:document",
    "write:document",
    "network:outbound"
  ],
  "networkHosts": ["api.my-service.com"]
}
```

安装时展示权限摘要，用户点击"允许"或"拒绝"。

### 4.2 运行时申请

插件在运行中需要某项权限时，调用 API 触发申请：

```typescript
// 插件代码
const result = await sandbox.requestPermission('write:document', {
  mode: 'session',
  scope: { pageIds: ['current'] }
});

if (result.granted) {
  // 执行写入操作
} else {
  // 显示提示：用户拒绝了权限
}
```

主应用收到请求后，弹出确认对话框（含权限描述和操作范围），用户确认后授权或拒绝。

### 4.3 撤销权限

用户在"设置 → 插件管理"中可随时撤销已授权的权限，撤销后对应能力立即失效。

---

## 五、沙箱隔离细则

### 5.1 Web Worker 沙箱

- 无 DOM 访问能力
- 无 `window`/`document`/`localStorage` 访问
- 可直接调用平台提供的计算函数（布局算法、格式转换等）
- 网络请求通过 `sandbox.fetch()` 代理，自动注入权限检查

### 5.2 iframe 沙箱

- 禁止 `postMessage` 发送任意 origin 消息
- 禁止 `window.open`
- 禁止直接操作父页面 DOM
- 所有与主应用的通信通过 `sandbox.postMessage()` 代理
- `srcdoc` 内容完全由平台注入，禁止加载外部 URL

### 5.3 审计日志

所有权限申请、授权、撤销、越权尝试均记录审计日志：

```json
{
  "timestamp": "2026-08-25T10:30:00Z",
  "action": "permission_request",
  "pluginId": "my-chart-plugin",
  "permission": "network:outbound",
  "targetHost": "api.my-service.com",
  "result": "granted",
  "mode": "session"
}
```

---

## 六、插件安全边界

| 能力 | 允许 | 禁止 |
|------|------|------|
| 访问当前文档数据 | ✅ | 访问其他用户/文档的数据 |
| 发起网络请求 | ✅（经代理+权限检查） | 直接 `fetch()` / `XMLHttpRequest` |
| 读写本地文件 | ✅（经用户授权+系统对话框） | 任意路径读写 |
| 存储数据 | ✅（按插件ID隔离的命名空间） | 读取其他插件数据 |
| 渲染 UI | ✅（sandbox 提供的组件 API） | 直接操作画布 DOM |
| 调用 AI | ✅（经用户授权） | 绕过系统直接使用 LLM |
| 执行系统命令 | ❌ | — |
| 访问文件系统根目录 | ❌ | — |
| 加载远程代码 | ❌ | — |

---

## 七、插件元数据 Schema

```typescript
interface PluginManifest {
  id: string;                    // 唯一标识，格式：{author}-{name}
  version: string;               // semver
  name: string;
  description: string;
  author: string;
  icon?: string;                 // SVG 或 base64
  permissions: PermissionDecl[]; // 所需权限声明
  networkHosts?: string[];       // 允许访问的域名列表
  entry: string;                 // 入口文件（相对路径）
  types: ('editor' | 'export' | 'ai' | 'import')[];  // 插件类型
  minApiVersion: string;         // 最低兼容 API 版本
}

interface PermissionDecl {
  permission: string;            // 权限标识
  reason: string;                // 申请理由（展示给用户）
  scope?: Record<string, any>;   // 可选的作用范围限定
}
```

---

*本规范为插件生态的安全基础，所有插件必须遵守此沙箱模型。*
