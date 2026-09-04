# M0-M6 全量审计报告

> 审计日期: 2026-09-01
> 审计范围: M0 工程基座 → M6 协作与版本

---

## 🔴 P0 关键缺陷（阻塞上线）

### 1. 死代码：冲突处理函数未定义
**文件**: `editor-prototype/src/Editor.tsx` (L132-146)
```typescript
// 这些函数引用了不存在的状态变量
const handleConflictMerge = async () => {  // setShowConflict 未定义
  setShowConflict(false);
  await loadDoc();
};

const handleConflictOverride = async () => {  // setShowConflict 未定义
  setShowConflict(false);
  await handleSave();
};

const handleConflictCancel = () => {
  setShowConflict(false);
};
```
**影响**: 虽然不报错，但代码冗余，表明曾经实现了 ConflictModal 但已移除。
**修复**: 删除这三函数。

---

### 2. 数据流断裂：graphData 默认值问题
**文件**: `backend/src/documents/document.service.ts` (L362-374)
```typescript
private toDto(row: any): Document {
  return {
    // ...
    graphData: {},  // ← 永远是空对象！
    // ...
  };
}
```
**问题**: `findById` 和 `findAll` 返回的文档始终带 `graphData: {}`，没有实际内容。前端加载文档时会看到空白画布。
**影响**: 所有文档打开后内容为空。
**修复**:
```typescript
// 需要从 document_contents 表查询最新版本的 content_json
const contentResult = await this.client.query(
  `SELECT content_json FROM document_contents
   WHERE document_id = $1 ORDER BY version DESC LIMIT 1`,
  [row.id]
);
graphData: contentResult.rows[0]?.content_json ?? {},
```

---

### 3. 数据库密码不一致
**文件**: `backend/.env` vs `docker-compose.yml`
```
# backend/.env (正确)
DATABASE_URL="postgresql://logicstudio:logicstudio123@localhost:5433/..."

# docker-compose.yml (错误)
environment:
  DATABASE_URL: postgresql://logicstudio:logicstudio@postgres:5432/...
                                       ↑ 密码不同！
```
**影响**: Docker 部署时后端无法连接数据库。
**修复**: 统一使用 `logicstudio123`。

---

### 4. JWT_SECRET 强度不足
**文件**: `backend/.env` (L9)
```
JWT_SECRET="dev-jwt-secret-change-in-production"
```
**问题**: 健康检查服务要求 ≥32 字符，此密钥刚好 41 字符勉强通过，但生产环境绝对不能用。
**建议**: 使用环境变量注入，不要硬编码在 .env 中提交到版本控制。

---

## 🟡 P1 重要缺陷

### 5. 自动保存可能丢失最后修改
**文件**: `editor-prototype/src/Editor.tsx` (L102-119)
```typescript
const handleGraphChange = (graph: any) => {
  // ...
  saveTimerRef.current = setTimeout(async () => {
    await api.documents.update(documentId, { graphData: graph });
  }, 1000);
};
```
**问题**: 用户编辑后关闭页面（1秒内），auto-save 未完成，数据丢失。
**修复**: 添加 `beforeunload` 事件监听，强制同步保存。

---

### 6. 锁的心跳超时逻辑错误
**文件**: `editor-prototype/src/components/LockManager.tsx` (L39-51)
```typescript
const result = await api.lock.heartbeat(documentId);
if (!result.extended) {  // ← heartbeat 接口不会返回 extended=false
  hasLockRef.current = false;
  setHasLock(false);
  setIsReadOnly(true);
}
```
**问题**: `extend()` 方法要么成功要么抛异常，不会返回 `{extended: false}`。这段逻辑永远不会执行。
**修复**: 改为在 catch 块中处理心跳失败：
```typescript
try {
  await api.lock.heartbeat(documentId);
} catch {
  hasLockRef.current = false;
  setHasLock(false);
  setIsReadOnly(true);
}
```

---

### 7. 审计日志 user_id/username 类型不匹配
**文件**: `schema/database-schema-v1.1.sql` (L265-273)
```sql
CREATE TABLE audit_logs (
    user_id     VARCHAR(255),  -- ← 应该是 UUID
    username    TEXT,
    -- ...
);
```
**问题**: `changed_by` 字段在 `document_contents` 表定义为 VARCHAR(255)，但用户 ID 是 UUID 类型。
**影响**: 审计日志中用户 ID 存储为字符串，无法关联到用户表。
**修复**: 将 `user_id` 改为 `UUID REFERENCES users(id)`。

---

### 8. 分享链接硬编码域名
**文件**: `backend/src/share/share.controller.ts` (L40)
```typescript
share_url: `https://logic-studio.com/view/${link.share_key}`,
```
**问题**: 域名硬编码，部署时无法动态获取。
**修复**: 从请求头获取 `host` 或使用环境变量配置基础域名。

---

## 🟢 P2 代码质量问题

### 9. 不必要的异步导入
**文件**: `backend/src/documents/document.service.ts` (L176)
```typescript
const crypto = await import('crypto');  // ← Node.js 内置模块，不需要动态导入
const etag = crypto.createHash('md5').update(contentJson).digest('hex');
```
**修复**: 在文件顶部静态导入：
```typescript
import * as crypto from 'crypto';
```

---

### 10. 数据库连接泄漏风险
**文件**: 多个 Service 类（DocumentService, LockService, ExportService, ShareService）
```typescript
constructor() {
  this.db = new Client({ connectionString: dbUrl });
  this.db.connect().catch(console.error);  // ← 连接失败只打印错误，不终止
}
```
**问题**: 如果连接失败，后续所有查询会静默失败。没有健康检查机制。
**建议**: 添加启动时健康检查，连接失败时抛出异常终止进程。

---

### 11. Redis 客户端未正确管理
**文件**: `backend/src/lock/lock.service.ts` (L23-33)
```typescript
this.redis = new Redis({
  host: redisHost,
  port: redisPort,
  maxRetriesPerRequest: 3,
});
// ← 没有错误处理和重连策略
```
**问题**: Redis 断连后不会自动恢复，需要重启服务。
**建议**: 添加 `'error'` 和 `'reconnecting'` 事件监听。

---

### 12. TypeScript 严格模式未启用
**文件**: `editor-prototype/tsconfig.json`（未读取，但从代码推断）
**问题**: 大量使用 `any` 类型，如 `graph: any`、`data: any`。
**建议**: 启用严格模式，定义完整的类型接口。

---

### 13. 前端缺少错误边界
**文件**: `editor-prototype/src/main.tsx`
**问题**: 没有 React Error Boundary，组件崩溃会导致整个应用白屏。
**修复**: 在 App 外层包裹 ErrorBoundary 组件。

---

## 📋 模块状态总结

| 里程碑 | 状态 | 关键问题 |
|--------|------|---------|
| M0 工程基座 | ⚠️ | Docker 密码不一致、JWT 密钥弱 |
| M1 编辑器内核 | ✅ | 无重大问题 |
| M2 语义校验 | ✅ | 无重大问题 |
| M3 双模式编辑 | ✅ | 无重大问题 |
| M4 查看器 | ✅ | 无重大问题 |
| M5 后端服务 | ⚠️ | graphData 数据流断裂、连接泄漏 |
| M6 协作版本 | ⚠️ | 心跳逻辑错误、审计日志类型问题 |

---

## 🔧 已修复的 P0 问题（2026-09-01）

### ✅ P0-1: graphData 空值
**修复**: `document.service.ts`
- 新增 `getGraphData()` 私有方法，从 `document_contents` 查询最新版本
- `findById()` 和 `findAll()` 均加载实际 graphData
- `findAll()` 改用 `Promise.all()` 并行加载，提升性能

### ✅ P0-2: Docker 密码不一致
**修复**: `docker-compose.yml` (L66)
- `DATABASE_URL` 密码统一为 `logicstudio123`

### ✅ P0-3: 死代码清理
**修复**: `editor-prototype/src/Editor.tsx` (L132-146)
- 删除 `handleConflictMerge`、`handleConflictOverride`、`handleConflictCancel` 三个函数
- 这些函数引用了不存在的 `setShowConflict` 状态

---

1. **立即修复**: #2 (graphData 空值)、#3 (Docker 密码)
2. **本周修复**: #1 (删除死代码)、#5 (自动保存)、#6 (心跳逻辑)
3. **后续迭代**: #7 (审计日志类型)、#8 (域名硬编码)、#9-13 (代码质量)

---

## ✅ 已验证正常功能

- 前端测试: 203 tests pass
- 后端模块注册: ExportModule/ShareModule 已修复
- 路由配置: EditorWrapper 正确挂载
- 锁机制: acquire/release/heartbeat 基本流程正确
- 版本历史: 累积版本 + etag 去重逻辑正确
- Delta 对比: computeDelta 工具函数正常
