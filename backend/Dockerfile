# Logic Studio Backend - Production Dockerfile
# 注意：build context 为【仓库根】(./)，不是 backend/。
# 原因：src/ai/ai.service.ts 以 ../../../schema/lsd-schema-v1.0 引用仓库根共享类型，
#       context 必须覆盖 schema/ 目录。路径均以仓库根为基准。
# 目录结构：/repo/backend = backend 内容, /repo/schema = 共享 schema
#   （../../../schema 从 /repo/backend/src/ai 上溯 3 级恰好落在 /repo/schema）

# ── 编译阶段 ──────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /repo/backend

# 复制编译所需源码与配置
COPY backend/tsconfig.build.json backend/tsconfig.json ./
COPY backend/prisma ./prisma/
COPY backend/src ./src/
# 共享类型源（backend/src 的 ../../../schema 指向此处）
COPY schema /repo/schema
# Prisma 7 配置（datasource.url 已从 schema.prisma 迁出，CLI 命令需要此文件）
COPY backend/prisma.config.ts ./
COPY backend/package.json backend/package-lock.json ./

# 全量依赖（含 devDeps，供 tsc 编译）+ 构建
# 注：后端运行时用原生 pg，无任何代码 import 生成的 Prisma Client，
#     故不执行 prisma generate（省构建时间与镜像体积）；migrate 只需要 schema + prisma.config.ts。
RUN npm ci
RUN npm run build
# 本地剔除 devDeps（typescript/webpack/nest-cli/jest 等编译工具），不联网
RUN npm prune --omit=dev

# ── 运行阶段 ──────────────────────────────────────────────
FROM node:22-alpine AS runner

# 安装 wget 用于健康检查
RUN apk add --no-cache wget

WORKDIR /app

# 只复制产物（最小镜像）；--chown 从源头设属主，避免 RUN chown 触发整层复制（曾白占 642MB）
COPY --chown=node:node --from=builder /repo/backend/dist ./dist
COPY --chown=node:node --from=builder /repo/backend/node_modules ./node_modules
COPY --chown=node:node --from=builder /repo/backend/prisma ./prisma
COPY --chown=node:node --from=builder /repo/backend/prisma.config.ts ./
COPY --chown=node:node --from=builder /repo/backend/package.json ./

EXPOSE 3000

# 非 root 运行（最小权限）：产物目录归 node 用户，npx 缓存写 /home/node
USER node

# Prisma 迁移 + 启动
# 注意启动路径：src 以 ../../../schema 引用仓库根共享类型，tsc rootDir=仓库根，
# 产物落在 dist/backend/src/main.js + dist/schema/…（非 dist/main.js）
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/backend/src/main.js"]
