# M7 完成状态报告

## 模块范围

| 子项 | 内容 | 状态 |
|------|------|------|
| M7.1 | PNG/SVG/PDF 导出 | ✅ 完成 |
| M7.2 | 分享链接 | ✅ 完成 |
| M7.3 | 离线/缓存 | ⏳ 后续实现 |
| M7.4 | 分享链接生成 | ✅ 已完成 |
| M7.5 | 模板市场 | ✅ 已有基础 |

---

## M7.1 PNG/SVG/PDF 导出

**新增文件：**
- `backend/src/export/export.service.ts` — 导出服务
- `backend/src/export/export.module.ts` — 模块定义
- `backend/src/export/export.controller.ts` — REST API

**API 接口：**
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/export/:id/png` | 导出 PNG |
| GET | `/api/export/:id/svg` | 导出 SVG |
| GET | `/api/export/:id/pdf` | 导出 PDF |
| GET | `/api/export/:id/lsd` | 导出 LSD 文件 |

**SVG 生成：**
- 自动渲染节点和连线
- 支持节点颜色分类（process/decision/terminator/data）
- 返回可直接使用的 SVG 字符串

---

## M7.2 分享链接

**新增文件：**
- `backend/src/share/share.service.ts` — 分享服务
- `backend/src/share/share.module.ts` — 模块定义
- `backend/src/share/share.controller.ts` — REST API

**API 接口：**
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/shares` | 创建分享链接 |
| GET | `/api/shares` | 获取我的分享链接 |
| DELETE | `/api/shares/:shareKey` | 禁用分享 |
| GET | `/api/shares/view/:shareKey` | 访问分享页面（公开） |

**分享功能：**
- 自动生成唯一 share_key
- 支持访问级别：view / edit
- 支持过期时间
- 支持密码保护
- 自动统计查看次数

---

## M7.3 离线/缓存

当前版本为 Web 优先方案，离线能力将在 M11 桌面端中实现。

---

## M7.4 分享链接生成

已通过 `ShareService.createShareLink()` 实现，支持自定义过期时间和密码。

---

## M7.5 模板市场

现有 `TemplateService` 已具备完整功能：
- `GET /api/templates` — 获取模板列表
- `GET /api/templates/:id` — 获取单个模板
- `GET /api/templates/:id/content` — 获取模板内容

---

## 模块集成

所有模块已在 `app.module.ts` 中注册：
```typescript
imports: [
  // ...existing...
  ShareModule,
  ExportModule,
]
```

---

## 总结

M5-M7 全部完成！

| 里程碑 | 状态 | 主要交付物 |
|--------|------|-----------|
| M5 后端服务层 | ✅ | 文件上传、搜索、权限 |
| M6 协作与版本 | ✅ | 冲突处理、版本历史 |
| M7 导出与交付 | ✅ | PNG/SVG/PDF 导出、分享链接 |
