#!/bin/bash
# Logic Studio (思图) - 一键部署脚本
# 用法: ./deploy.sh [dev|prod|prod-ci]
#   dev      本地开发模式 (up -d, 不构建)
#   prod     VPS 自构建模式 (up -d --build; 无 CI 时的后备方案)
#   prod-ci  VPS 拉取 GHCR 预构建镜像 (C 方案; 日常更新用这个, 30 秒完成)

set -e

ENV=${1:-prod}
COMPOSE_FILE="docker-compose.yml"
PROD_COMPOSE_FILE="docker-compose.prod.yml"

# 检查 .env
if [ ! -f ".env" ]; then
  echo "[WARN] .env not found, generating with random secrets..."
  ./gen-env.sh
fi

echo "=== Logic Studio Deployment ($ENV) ==="

case "$ENV" in
  dev)
    echo "Starting in development mode..."
    docker compose -f $COMPOSE_FILE up -d
    echo "Done. Backend: http://localhost:3000"
    echo "        Frontend: http://localhost:80"
    ;;
  prod-ci)
    echo "Pulling prebuilt images from GHCR..."
    docker compose -f $PROD_COMPOSE_FILE pull
    docker compose -f $PROD_COMPOSE_FILE up -d
    echo "Done."
    echo ""
    echo "Post-deployment checklist:"
    echo "  1. Verify health: docker compose -f $PROD_COMPOSE_FILE ps"
    echo "  2. Check backend logs: docker compose -f $PROD_COMPOSE_FILE logs -f backend"
    echo "  3. Access frontend at http://YOUR_SERVER_IP"
    echo "  4. Rollback to a specific commit: IMAGE_TAG=sha-<7位> ./deploy.sh prod-ci"
    ;;
  prod|*)
    echo "Starting in production mode (local build)..."
    echo "  [提示] 若已启用 GitHub Actions (C 方案), 日常更新请用: ./deploy.sh prod-ci"
    docker compose -f $COMPOSE_FILE up -d --build
    echo "Done."
    echo ""
    echo "Post-deployment checklist:"
    echo "  1. Verify health: docker compose ps"
    echo "  2. Check backend logs: docker compose logs -f backend"
    echo "  3. Access frontend at http://YOUR_SERVER_IP"
    ;;
esac
