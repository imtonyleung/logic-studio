#!/bin/bash
# Logic Studio (思图) - 一键部署脚本
# 用法: ./deploy.sh [dev|prod]

set -e

ENV=${1:-prod}
COMPOSE_FILE="docker-compose.yml"

# 检查 .env
if [ ! -f ".env" ]; then
  echo "[WARN] .env not found, copying from .env.example..."
  cp backend/.env.example .env
fi

echo "=== Logic Studio Deployment ($ENV) ==="

case "$ENV" in
  dev)
    echo "Starting in development mode..."
    docker compose -f $COMPOSE_FILE up -d
    echo "Done. Backend: http://localhost:3000"
    echo "        Frontend: http://localhost:80"
    ;;
  prod|*)
    echo "Starting in production mode..."
    docker compose -f $COMPOSE_FILE up -d --build
    echo "Done."
    echo ""
    echo "Post-deployment checklist:"
    echo "  1. Verify health: docker compose ps"
    echo "  2. Check backend logs: docker compose logs -f backend"
    echo "  3. Access frontend at http://YOUR_SERVER_IP"
    ;;
esac
