# Logic Studio (思图) 部署手册 v1

## 环境要求

- Docker 24+ / Docker Compose v2.20+
- 服务器内存 ≥ 1GB（运行全套服务）
- 公网 IP（生产环境）

---

## 快速开始（开发环境）

```bash
# 1. 复制环境变量模板
cp backend/.env.example .env

# 2. 一键启动
./deploy.sh dev
# Windows: deploy.bat dev

# 3. 访问
#   前端: http://localhost
#   后端: http://localhost:3000
#   MinIO:  http://localhost:9001 (控制台 logicstudio/logicstudio123)
```

---

## 生产部署

### 1. 准备环境变量

编辑 `.env` 文件，填入生产值：

```bash
# 必须修改的项
JWT_SECRET=<openssl rand -hex 32>
AI_ENCRYPTION_KEY=<openssl rand -hex 32>
FRONTEND_URL=https://your-domain.com

# PostgreSQL（生产建议使用托管数据库）
DATABASE_URL=postgresql://user:pass@host:5432/logicstudio
```

### 2. 上传服务器并启动

```bash
# 构建并启动所有服务
./deploy.sh prod
```

### 3. 验证健康状态

```bash
docker compose ps
# 所有服务应显示 healthy

docker compose logs -f backend  # 查看后端启动日志
```

---

## 架构说明

```
Internet
    |
    v
Nginx (frontend:80) ──→ SPA 静态文件 + API 反向代理
    |
    ├── /api/*     → backend:3000
    └── 其他       → index.html (SPA fallback)

Backend (nestjs:3000)
    ├── PostgreSQL:5432  (数据 + 用户 + 文档)
    ├── Redis:6379       (协作锁 TTL + 会话)
    └── MinIO:9000       (文件上传存储)
```

---

## 各服务端口

| 服务 | 端口 | 用途 |
|------|------|------|
| Frontend (nginx) | 80 | Web 应用入口 |
| Backend (NestJS) | 3000 | API + WebSocket |
| PostgreSQL | 5432 | 关系数据库 |
| Redis | 6379 | 缓存 + 协作锁 |
| MinIO API | 9000 | 对象存储 |
| MinIO Console | 9001 | Web 管理界面 |

---

## 运维常用命令

```bash
# 查看所有服务状态
docker compose ps

# 查看实时日志
docker compose logs -f

# 停止所有服务
docker compose down

# 停止并清理数据卷（数据会丢失！）
docker compose down -v

# 重建并重启
docker compose up -d --build

# 仅重启后端
docker compose restart backend

# 进入后端容器调试
docker compose exec backend sh
```

---

## SSL/HTTPS（生产必需）

推荐使用反向代理（如 nginx-proxy / Caddy / Traefik）或云厂商的 LB 终止 TLS。

简单方案（Caddy）：
```bash
docker run -d --name caddy \
  -p 80:80 -p 443:443 \
  -v Caddyfile:/etc/caddy/Caddyfile \
  caddy:latest
```

`Caddyfile`:
```
your-domain.com {
    reverse_proxy frontend:80
}
```

---

## 故障排查

| 现象 | 可能原因 | 解决方式 |
|------|---------|---------|
| 后端启动失败，报 `JWT_SECRET too short` | `.env` 未设置或过短 | 执行 `openssl rand -hex 32` 填入 |
| 后端启动失败，报 `AI_ENCRYPTION_KEY too short` | 同上 | 同上 |
| 前端无法连接后端 | CORS 或 nginx 配置问题 | 检查 `FRONTEND_URL` 和 nginx proxy 配置 |
| MinIO 上传失败 | Bucket 未创建 | 登录 MinIO Console 手动创建 bucket |
| 数据库连接失败 | PostgreSQL 未就绪 | `docker compose up -d postgres` 等待启动后再启动后端 |
