#!/bin/sh
# 首次启动时初始化数据库（超级用户和数据库都叫 blog），然后交给 supervisord
# 启动 PostgreSQL、API 和 Caddy。
set -eu

if [ ! -s "$PGDATA/PG_VERSION" ]; then
  if [ -z "${POSTGRES_PASSWORD:-}" ]; then
    echo "缺少 POSTGRES_PASSWORD：请在 .env 中设置后再启动" >&2
    exit 1
  fi
  mkdir -p "$PGDATA"
  chown -R postgres:postgres "$PGDATA"
  chmod 700 "$PGDATA"
  pwfile="$(mktemp)"
  printf '%s' "$POSTGRES_PASSWORD" > "$pwfile"
  chown postgres:postgres "$pwfile"
  su-exec postgres initdb -D "$PGDATA" --username=blog --pwfile="$pwfile"
  rm -f "$pwfile"
  su-exec postgres pg_ctl -D "$PGDATA" -o "-c listen_addresses=''" -w start
  # initdb 创建的超级用户是 blog，没有名为 postgres 的角色
  su-exec postgres createdb -U blog -O blog blog
  su-exec postgres pg_ctl -D "$PGDATA" -m fast -w stop
fi

exec supervisord -c /etc/supervisord.conf

