# 项目日志 - Day 2 (2026-08-26)

## 已完成

### Step 1: 后端服务骨架搭建 ✅

**项目目录**: `c:\Users\Dtinsure\Documents\ChatGPT\流程图软件设计\backend`

**技术栈**:
- NestJS 11 + Express
- PostgreSQL 18 (本地)
- JWT 认证 + Passport
- bcryptjs 密码加密
- class-validator 请求验证

**数据库表**:
- `User` - 用户表
- `Document` - 文档表
- `Member` - 协作文档关系表

**API 端点** (localhost:3000):
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /auth/register | 用户注册 |
| POST | /auth/login | 用户登录 |
| GET | /documents | 获取文档列表 |
| GET | /documents/:id | 获取单个文档 |
| POST | /documents | 创建文档 |
| PATCH | /documents/:id | 更新文档 |
| DELETE | /documents/:id | 删除文档 |

**验证结果**: 全部通过 ✅

## 待完成

### Step 2: 编辑器内核集成 (React Flow + 后端 API)
### Step 3: 协作服务 (Yjs + Redis)
### Step 4: AI 服务 (LLM 适配层)

## 启动命令

```powershell
cd c:\Users\Dtinsure\Documents\ChatGPT\流程图软件设计\backend
npm run build && node dist/main.js
```
