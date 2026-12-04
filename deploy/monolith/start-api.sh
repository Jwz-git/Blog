#!/bin/sh
# 等 PostgreSQL 就绪后执行数据库迁移，再启动 API。
# 没有设置 DATABASE_URL 时，API 和迁移脚本通过下面的 PG* 变量连接容器内的数据库。
set -eu
export PGHOST="${PGHOST:-127.0.0.1}"
export PGUSER="${PGUSER:-blog}"
export PGDATABASE="${PGDATABASE:-blog}"
export PGPASSWORD="${PGPASSWORD:-${POSTGRES_PASSWORD:-}}"
# Caddy 在同一个容器里转发 /api/*，API 只需监听本机
export HOST="${HOST:-127.0.0.1}"

until pg_isready -q; do sleep 1; done
node /app/api/migrate.js
exec node /app/api/server.js
