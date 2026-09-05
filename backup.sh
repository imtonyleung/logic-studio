#!/usr/bin/env bash
# Logic Studio（思图）每日备份：PostgreSQL dump
#
# 用法：在仓库根目录执行  ./backup.sh
# 建议 crontab 每日执行：  0 3 * * *  cd /opt/logic-studio && ./backup.sh >> backups/backup.log 2>&1
# 依赖：容器 lsd_postgres 运行中；仓库根存在 .env（gen-env.sh 生成）
# 恢复示例：docker exec -i -e PGPASSWORD="$POSTGRES_PASSWORD" lsd_postgres \
#           pg_restore -U logicstudio -d logicstudio --clean --if-exists < db_YYYYmmdd_HHMMSS.dump
set -euo pipefail
cd "$(dirname "$0")"

ENV_FILE=".env"
[ -f "$ENV_FILE" ] || { echo "[ERROR] 缺少 .env（先运行 ./gen-env.sh）" >&2; exit 1; }
set -a; # shellcheck disable=SC1091
source "$ENV_FILE"; set +a

BK_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BK_DIR"
TS="$(date +%Y%m%d_%H%M%S)"

echo "[$(date '+%F %T')] 开始备份..."
# PostgreSQL 自定义格式 dump → 拷贝出容器 → 清理容器内临时文件
docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" lsd_postgres \
  pg_dump -U "${POSTGRES_USER:-logicstudio}" -d "${POSTGRES_DB:-logicstudio}" -F c \
  -f "/tmp/lsd_backup_${TS}.dump"
docker cp "lsd_postgres:/tmp/lsd_backup_${TS}.dump" "$BK_DIR/db_${TS}.dump"
docker exec lsd_postgres rm -f "/tmp/lsd_backup_${TS}.dump"

# 清理 30 天前的备份
find "$BK_DIR" -name 'db_*.dump' -mtime +30 -delete

echo "[OK] 备份完成: $BK_DIR/db_${TS}.dump"
