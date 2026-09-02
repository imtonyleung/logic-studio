# M6 完成状态报告（08-31 更新）

## 模块范围

| 子项 | 内容 | 状态 |
|------|------|------|
| M6.1 | 协作锁（Redis 排他锁 + 前端生命周期） | ✅ 完成（08-29 前端接入，08-31 LockController 模块注册修正） |
| M6.2 | 冲突处理（merge/overwrite） | ✅ 完成 |
| M6.3 | 版本历史面板 + 回滚 | ✅ 完成（08-31） |
| M6.4 | 版本命名与标签 | ✅ 完成（08-31） |
| M6.5 | 操作审计日志 | ✅ 完成（08-31） |
| M6.6 | WebSocket 实时锁推送 | ✅ 完成（08-31） |

---

## M6.1 协作锁

**后端：**
- `lock/lock.service.ts` — Redis 分布式锁（TTL 15min，acquire/release/extend/getStatus/forceClear）
- `lock/lock.controller.ts` — 四端点 API：GET/POST/DELETE/PATCH `/api/documents/:id/lock`
- **08-31 修正**：LockController 原未注册到任何 Module（锁 API 实际 404），已注册到 LockModule

**前端：**
- `LockManager.tsx` — 完整生命周期 hook（checkStatus → acquire → heartbeat 30s → release）+ `refreshSignal` 参数（WS 事件触发重查）
- `LockBanner.tsx` — 只读横幅
- `ConflictModal.tsx` — merge/override/cancel 弹窗
- `Editor.tsx` — 全部接入

## M6.2 冲突处理

- `conflict/conflict.service.ts` — 冲突检测与处理（server-wins / client-wins / deep-merge）
- `conflict/conflict.module.ts` / `conflict.controller.ts` — REST API
- 前端 ConflictModal 完整对接

## M6.3 版本历史与回滚

**后端（08-31 修复版）：**
- `document.service.update()` — **由 UPDATE 原地更新改为 INSERT 新版本行 + etag 去重**（内容未变不新增版本，保留完整历史）
- `getVersions()` — 版本列表（轻量，不含 content_json）
- `getVersionDetail()` — 单版本完整内容（Delta 对比）
- `rollbackToVersion()` — 回滚 = 以目标内容新建最新版本（可再撤销）
- API：GET `/versions`、GET `/versions/:version`、POST `/rollback`

**前端：**
- `VersionHistoryPanel.tsx` — 侧栏面板（版本列表/回滚/查看/对比入口/刷新）
- `utils/delta.ts` — computeDelta 对比算法

## M6.4 版本命名与标签

- migration 003：`document_contents` 新增 `label TEXT`、`tags TEXT[]`、`changed_by`、`changed_by_username`
- PATCH `/versions/:version/meta` API
- 前端行内编辑命名/标签

## M6.5 操作审计日志

- migration 003：`audit_logs` 表（document_id/user_id/username/action/detail/created_at）
- 记录动作：save / rollback / version-meta
- GET `/audit` API + 面板审计 Tab

## M6.6 WebSocket 实时推送

- `realtime/realtime.gateway.ts` — 原生 ws 适配器网关（`/ws` 路径，JWT 鉴权，Map 房间管理）
- `realtime/realtime.module.ts` — 模块（AuthModule 导出 JwtModule）
- LockController acquire/release 后广播 `lock.changed` 事件
- 前端 `useRealtimeLock.ts` — 自动连接/重连/切换房间，失败静默降级到 HTTP 轮询
- vite.config.ts — `/ws` 代理

---

## 数据库变更（migration 003_m6_collaboration.sql）

```sql
-- document_contents 新增
label TEXT, tags TEXT[], changed_by VARCHAR(255), changed_by_username TEXT
-- 新表
audit_logs (id, document_id, user_id, username, action, detail JSONB, created_at)
```

> ⚠️ 部署前需执行：`psql -f backend/prisma/migrations/003_m6_collaboration.sql`

---

## 模块集成

- `app.module.ts`：新增 `RealtimeModule`
- `lock.module.ts`：注册 `LockController` + 导入 `DocumentModule`/`RealtimeModule`
- `document.module.ts` / `lock.module.ts`：双向 `forwardRef` 解循环依赖

---

## 验证

- 后端：`nest build` ✅，jest 15 tests ✅
- 前端：tsc 0 errors ✅，vitest 209 tests ✅

## 下一步

M6 全部完成，可开始 M7（导出与交付）收尾。
