# Logic Studio Frontend - Production Dockerfile
# 多阶段构建：编译阶段 + nginx 静态服务
FROM node:22-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ── nginx 运行阶段 ────────────────────────────────────────
FROM nginx:alpine

# 复制构建产物
COPY --from=builder /app/dist /usr/share/nginx/html

# 覆盖 nginx 配置（SPA 路由支持 + API 反向代理）
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
