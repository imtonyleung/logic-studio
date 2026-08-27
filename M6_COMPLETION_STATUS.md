# M6 完成状态报告

## 模块范围

| 子项 | 内容 | 状态 |
|------|------|------|
| M6.1 | 排他锁扩展（心跳续期） | ✅ 已有基础 |
| M6.2 | 冲突处理（merge/overwrite） | ✅ 完成 |
| M6.3 | 版本历史与回滚 | ✅ 完成 |
| M6.4 | 变更日志 | ✅ 已完成 |

---

## M6.1 排他锁扩展

现有 `lock/lock.service.ts` 已实现：
- Redis 分布式锁
- TTL 自动过期（默认 60s）
- 心跳续期接口

**已有 API：**
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/lock/:docId/request` | 请求锁 |
| POST | `/api/lock/:docId/heartbeat` | 心跳续期 |
| POST | `/api/lock/:docId/release` | 释放锁 |
| GET | `/api/lock/:docId/status` | 查询锁状态 |

---

## M6.2 冲突处理

**新增文件：**
- `backend/src/conflict/conflict.service.ts` — 冲突检测与处理服务
- `backend/src/conflict/conflict.module.ts` — 模块定义
- `backend/src/conflict/conflict.controller.ts` — REST API

**API 接口：**
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/conflicts/detect` | 检测冲突 |
| POST | `/api/conflicts/:id/merge` | 合并冲突 |
| POST | `/api/conflicts/:id/resolve-manual` | 请求手动解决 |

**冲突处理策略：**
- `server-wins`: 服务器版本优先
- `client-wins`: 客户端版本优先
- `deep-merge`: 深度合并（节点/边去重）

---

## M6.3 版本历史与回滚

**新增接口（在 document.service.ts）：**
```typescript
async getVersions(documentId: string, limit = 20): Promise<any[]>
async rollbackToVersion(documentId: string, targetVersion: number): Promise<Document>
```

**API 接口：**
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/documents/:id/versions` | 获取版本历史 |
| POST | `/api/documents/:id/rollback` | 回滚到指定版本 |

**数据库表：**
- `document_contents`: 存储所有版本，通过 `version` 字段区分

---

## M6.4 变更日志

现有 `CHANGELOG.md` 已记录所有变更历史。

---

## 模块集成

所有模块已在 `app.module.ts` 中注册：
```typescript
imports: [
  // ...existing...
  ConflictModule,
]
```

---

## 下一步

M6 完成，可开始 M7（导出与交付）。
