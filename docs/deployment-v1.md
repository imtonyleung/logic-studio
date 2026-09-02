# Logic Studio (思图) 部署手册 v1

## 环境要求

- Docker 24+ / Docker Compose v2.20+
- 服务器内存 ≥ 1GB（运行全套服务）
- 公网 IP 或域名（生产环境）
- 建议：2核4G 起步

---

## 架构说明

```
Internet
    |
    v (可选：Cloudflare Tunnel / Nginx Reverse Proxy)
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
JWT_SECRET=<openssl rand -hex 32>                    # 至少 32 字符随机串
FRONTEND_URL=https://your-domain.com                 # 你的域名（CORS 用）

# PostgreSQL（生产建议使用托管数据库）
DATABASE_URL=postgresql://user:pass@host:5432/logicstudio
```

生成随机密钥：
```bash
openssl rand -hex 32   # JWT_SECRET
```

### 2. 上传代码到服务器

```bash
# 方式 A：git clone
git clone <your-repo-url> logic-studio
cd logic-studio

# 方式 B：SCP 上传
scp -r /path/to/logic-studio user@your-server:~/
```

### 3. 启动服务

```bash
# 构建并启动所有服务
./deploy.sh prod

# 或手动启动
docker compose up -d --build
```

### 4. 验证健康状态

```bash
# 查看所有服务状态（应全部 healthy）
docker compose ps

# 查看后端启动日志
docker compose logs -f backend

# 检查端口监听
ss -tlnp | grep -E '80|3000'
```

### 5. 首次访问

浏览器打开 `https://your-domain.com`，注册第一个账号即为管理员。

---

## SSL/HTTPS（生产必需）

### 方案一：Cloudflare Tunnel（推荐，最简单）

适合已有 Cloudflare 域名的场景：

```bash
# 安装 cloudflared
sudo apt install cloudflared

# 创建隧道（替换 your-domain.com）
cloudflared tunnel --url http://localhost:80
```

CF Dashboard 配置：
1. Networks → Zero Trust → Tunnels
2. 创建隧道，选择 cloudflared
3. 添加 Public Hostname：`logic.your-domain.com` → `http://localhost:80`

### 方案二：Certbot + Nginx

```bash
# 安装 certbot
sudo apt install certbot python3-certbot-nginx

# 获取证书
sudo certbot --nginx -d your-domain.com
```

---

## 各服务端口

| 服务 | 容器端口 | 宿主机端口 | 用途 |
|------|---------|-----------|------|
| Frontend (nginx) | 80 | 80 | Web 应用入口 |
| Backend (NestJS) | 3000 | 3000 | API + WebSocket |
| PostgreSQL | 5432 | 5432 | 关系数据库 |
| Redis | 6379 | 6379 | 缓存 + 协作锁 |
| MinIO API | 9000 | 9000 | 对象存储 |
| MinIO Console | 9001 | 9001 | Web 管理界面 |

---

## 运维常用命令

```bash
# 查看所有服务状态
docker compose ps

# 查看实时日志
docker compose logs -f

# 停止所有服务
docker compose down

# 停止并清理数据卷（⚠️ 数据会丢失！）
docker compose down -v

# 重建并重启
docker compose up -d --build

# 仅重启后端
docker compose restart backend

# 进入后端容器调试
docker compose exec backend sh

# 进入 PostgreSQL 容器
docker compose exec postgres psql -U logicstudio -d logicstudio
```

---

## 数据备份

### 数据库备份

```bash
# 备份 PostgreSQL
docker compose exec postgres pg_dump -U logicstudio logicstudio > backup_$(date +%Y%m%d).sql

# 恢复数据库
docker compose exec -T postgres psql -U logicstudio logicstudio < backup_20260902.sql
```

### 文件存储备份

```bash
# 备份 MinIO 数据卷
docker run --rm -v logicstudio_minio_data:/data -v $(pwd):/backup alpine tar czf /backup/minio_backup_$(date +%Y%m%d).tar.gz /data

# 恢复
docker run --rm -v logicstudio_minio_data:/data -v $(pwd):/backup alpine tar xzf /backup/minio_backup_20260902.tar.gz -C /data
```

### 定期备份脚本

```bash
#!/bin/bash
# backup.sh - 每日自动备份
BACKUP_DIR="/opt/logic-studio/backups"
DATE=$(date +%Y%m%d)

mkdir -p $BACKUP_DIR

# 备份数据库
docker compose exec -T postgres pg_dump -U logicstudio logicstudio > $BACKUP_DIR/db_$DATE.sql

# 备份 MinIO
docker run --rm -v logicstudio_minio_data:/data -v $BACKUP_DIR:/backup alpine tar czf /backup/minio_$DATE.tar.gz /data

# 清理 30 天前的备份
find $BACKUP_DIR -name "*.sql" -o -name "minio_*.tar.gz" | xargs rm -f -mtime +30
```

---

## 版本升级

### 升级步骤

```bash
# 1. 备份数据（见上方）
./backup.sh

# 2. 拉取最新代码
git pull origin master

# 3. 重建并重启
docker compose up -d --build

# 4. 检查日志
docker compose logs -f backend
```

### 数据库迁移

Prisma 会在启动时自动执行未应用的迁移。无需手动操作。

---

## 故障排查

| 现象 | 可能原因 | 解决方式 |
|------|---------|---------|
| 后端启动失败，报 `JWT_SECRET too short` | `.env` 未设置或过短 | 执行 `openssl rand -hex 32` 填入 |
| 前端无法连接后端 | CORS 或 nginx 配置问题 | 检查 `FRONTEND_URL` 和 nginx proxy 配置 |
| MinIO 上传失败 | Bucket 未创建 | 登录 MinIO Console 手动创建 bucket |
| 数据库连接失败 | PostgreSQL 未就绪 | `docker compose up -d postgres` 等待启动后再启动后端 |
| 协作锁失效 | Redis 未启动或超时 | `docker compose ps redis` 检查状态 |
| 页面 404 | SPA 路由未配置 | 检查 nginx.conf 中 `try_files` 配置 |

---

## 安全建议

1. **修改默认密码**：MinIO、PostgreSQL 默认密码生产环境必须修改
2. **限制端口暴露**：仅暴露 80/443，数据库/Redis 不对外
3. **定期备份**：设置 cron 定时备份
4. **日志监控**：关注异常登录、高频错误

---

## 下一步

- [ ] PWA 完善（manifest.json + service worker）
- [ ] 性能监控（Prometheus + Grafana）
- [ ] 自动化部署（CI/CD）

