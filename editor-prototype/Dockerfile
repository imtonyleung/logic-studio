# Logic Studio Frontend - Production Dockerfile
# 注意：build context 为【仓库根】(./)，不是 editor-prototype/。
# 原因：src/model/types.ts re-export 仓库根 schema/lsd-schema-v1.0.ts
#       （src/utils/html-export 等亦直接引用），context 必须覆盖 schema/ 目录。
# 目录结构：/repo/editor-prototype = 前端内容, /repo/schema = 共享 schema

# ── 编译阶段 ──────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /repo/editor-prototype

# 依赖安装（层缓存友好）
COPY editor-prototype/package.json editor-prototype/package-lock.json ./
RUN npm ci

# 前端源码
COPY editor-prototype/ ./
# 共享类型源（src/model 的 ../../../schema 指向此处）
COPY schema /repo/schema

RUN npm run build

# ── nginx 运行阶段 ────────────────────────────────────────
FROM nginx:alpine

# 复制构建产物
COPY --from=builder /repo/editor-prototype/dist /usr/share/nginx/html

# 覆盖 nginx 配置（SPA 路由支持 + API 反向代理）
RUN rm /etc/nginx/conf.d/default.conf
COPY editor-prototype/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
