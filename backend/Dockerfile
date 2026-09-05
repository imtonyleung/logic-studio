# Logic Studio Backend - Production Dockerfile
# 注意：build context 为【仓库根】(./)，不是 backend/。
# 原因：src/ai/ai.service.ts 以 ../../../schema/lsd-schema-v1.0 引用仓库根共享类型，
#       context 必须覆盖 schema/ 目录。路径均以仓库根为基准。
# 目录结构：/repo/backend = backend 内容, /repo/schema = 共享 schema
#   （../../../schema 从 /repo/backend/src/ai 上溯 3 级恰好落在 /repo/schema）

# ── 编译阶段 ──────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /repo/backend

# 先复制依赖清单安装（层缓存友好；npm 严格按 package.json+lock 安装，不依赖 monorepo hoist）
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --only=production && npm cache clean --force

# 复制编译所需源码与配置
COPY backend/tsconfig.build.json backend/tsconfig.json ./
COPY backend/prisma ./prisma/
COPY backend/src ./src/
# 共享类型源（backend/src 的 ../../../schema 指向此处）
COPY schema /repo/schema

# 全量依赖（含 devDeps，供 tsc 编译）+ Prisma 客户端生成 + 构建
RUN npm ci && npx prisma generate && npm run build

# ── 运行阶段 ──────────────────────────────────────────────
FROM node:22-alpine AS runner

# 安装 wget 用于健康检查
RUN apk add --no-cache wget

WORKDIR /app

# 只复制产物（最小镜像）
COPY --from=builder /repo/backend/dist ./dist
COPY --from=builder /repo/backend/node_modules ./node_modules
COPY --from=builder /repo/backend/prisma ./prisma
COPY --from=builder /repo/backend/package.json ./

EXPOSE 3000

# 非 root 运行（最小权限）：产物目录归 node 用户，npx 缓存写 /home/node
RUN chown -R node:node /app
USER node

# Prisma 迁移 + 启动
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main"]
