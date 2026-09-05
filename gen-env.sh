#!/usr/bin/env bash
# Logic Studio（思图）- 生成生产随机密钥 .env
#
# 用法：在仓库根目录执行  ./gen-env.sh
#   - 幂等：若 .env 已存在则跳过，绝不覆盖（避免误换密钥导致存量数据失联）
#   - 全新部署 / 新 VPS：直接执行生成一套全新随机密钥
#   - .env 已被 .gitignore 忽略，不会进入版本库
set -euo pipefail
cd "$(dirname "$0")"

ENV_FILE=".env"
if [ -f "$ENV_FILE" ]; then
  echo "[SKIP] $ENV_FILE 已存在。如需重新生成请先删除（注意：会更换全部密钥）。"
  exit 0
fi

# 生成强随机串（hex，可安全用于 URL/连接串）
PG_PASS="$(openssl rand -hex 24)"        # PostgreSQL 密码（48 hex）
MINIO_PASS="$(openssl rand -hex 24)"     # MinIO root 密码（48 hex）
JWT_SECRET="$(openssl rand -hex 32)"     # JWT 签名密钥（64 hex）
AI_ENC_KEY="$(openssl rand -hex 32)"     # AI 密钥加密（64 hex，HealthCheckService 启动硬校验）

if [ -z "$PG_PASS" ] || [ -z "$MINIO_PASS" ] || [ -z "$JWT_SECRET" ] || [ -z "$AI_ENC_KEY" ]; then
  echo "[ERROR] openssl 生成失败" >&2
  exit 1
fi

umask 177   # 生成后文件权限 600，仅属主可读
cat > "$ENV_FILE" <<EOF
# Logic Studio - 生产密钥（由 gen-env.sh 自动生成，勿提交到 git）
# 部署到新 VPS 时：在服务器仓库根目录重新执行 ./gen-env.sh 生成全新密钥
POSTGRES_USER=logicstudio
POSTGRES_PASSWORD=${PG_PASS}
POSTGRES_DB=logicstudio
MINIO_ROOT_USER=logicstudio
MINIO_ROOT_PASSWORD=${MINIO_PASS}
JWT_SECRET=${JWT_SECRET}
AI_ENCRYPTION_KEY=${AI_ENC_KEY}
EOF

echo "[OK] 已生成 $ENV_FILE"
echo "     POSTGRES_PASSWORD / MINIO_ROOT_PASSWORD / JWT_SECRET / AI_ENCRYPTION_KEY 均为随机值"
echo "     权限 600；已被 .gitignore 忽略。"
