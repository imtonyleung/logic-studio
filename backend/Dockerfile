# Logic Studio Backend - Production Dockerfile
# 多阶段构建：编译阶段 + 运行阶段
FROM node:22-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --only=production && npm cache clean --force

# 复制源码（编译用）
COPY tsconfig.build.json tsconfig.json ./
COPY prisma/ ./prisma/
COPY src/ ./src/

# 构建 TypeScript
RUN npm ci && npx prisma generate && npm run build

# ── 运行阶段 ──────────────────────────────────────────────
FROM node:22-alpine AS runner

# 安装 wget 用于健康检查
RUN apk add --no-cache wget

WORKDIR /app

# 只复制产物（最小镜像）
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY package.json ./

EXPOSE 3000

# 非 root 运行（最小权限）：产物目录归 node 用户，npx 缓存写 /home/node
RUN chown -R node:node /app
USER node

# Prisma 迁移 + 启动
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main"]
