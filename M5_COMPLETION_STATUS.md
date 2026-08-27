# M5 完成状态报告

## 模块范围

| 子项 | 内容 | 状态 |
|------|------|------|
| M5.1 | 文件上传（MinIO） | ✅ 完成 |
| M5.2 | 文档搜索/筛选 | ✅ 完成 |
| M5.3 | 权限模型（用户/团队/角色） | ✅ 完成 |
| M5.4 | 模板服务完善 | ✅ 已有基础 |

---

## M5.1 文件上传（MinIO）

**新增文件：**
- `backend/src/upload/file-upload.service.ts` — 文件上传服务，支持预签名 URL、Buffer 上传、下载 URL 生成
- `backend/src/upload/file-upload.module.ts` — 模块定义
- `backend/src/upload/file-upload.controller.ts` — REST API：`POST /api/upload/presign`、`GET /api/upload/:key`、`DELETE /api/upload/:key`

**API 接口：**
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/upload/presign` | 生成预签名上传 URL |
| GET | `/api/upload/:key` | 获取文件下载 URL |
| DELETE | `/api/upload/:key` | 删除文件 |

---

## M5.2 文档搜索/筛选

**新增文件：**
- `backend/src/search/document-search.service.ts` — 文档搜索服务，支持全文搜索、类型过滤、标签过滤
- `backend/src/search/document-search.module.ts` — 模块定义
- `backend/src/search/search.controller.ts` — REST API

**API 接口：**
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/search/documents?q=&type=&tags=&page=&pageSize=` | 文档列表搜索 |
| POST | `/api/search/documents/:id/content` | 文档内内容搜索 |

**现有更新：**
- `document.service.ts` — 添加 `search` 和 `type` 参数支持
- `document.controller.ts` — 添加搜索查询参数

---

## M5.3 权限模型（用户/团队/角色）

**新增文件：**
- `backend/src/permission/permission.service.ts` — 权限服务，支持角色判断、团队管理
- `backend/src/permission/permission.module.ts` — 模块定义
- `backend/src/permission/team.controller.ts` — 团队管理 API

**API 接口：**
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/teams` | 获取我的团队 |
| POST | `/api/teams/:id/members` | 添加团队成员 |
| GET | `/api/teams/:id/members` | 获取成员列表 |
| PATCH | `/api/teams/:id/members/:userId` | 更新成员角色 |
| DELETE | `/api/teams/:id/members/:userId` | 移除成员 |

**角色体系：**
- `Role`: 'admin' | 'editor' | 'viewer'
- `TeamMemberRole`: 'owner' | 'admin' | 'editor' | 'viewer'

---

## M5.4 模板服务

现有 `templates/template.service.ts` 已具备完整功能，无需新增。

---

## 模块集成

所有模块已在 `app.module.ts` 中注册：
```typescript
imports: [
  // ...existing...
  FileUploadModule,
  SearchModule,
  PermissionModule,
]
```

---

## 下一步

M5 完成，可开始 M6（协作与版本）。
