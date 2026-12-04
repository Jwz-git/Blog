#!/bin/sh
# 备份博客数据库：sh deploy/compose/backup.sh，可配合 cron 每天执行。
# 备份写到 BACKUP_DIR（默认 /backups），自动删除 14 天前的旧备份。
# 恢复：gunzip -c 备份文件.sql.gz | docker exec -i jwz-blog psql -U blog -d blog
set -eu
backup_dir="${BACKUP_DIR:-/backups}"
mkdir -p "$backup_dir"
file="$backup_dir/blog-$(date +%Y%m%d-%H%M%S).sql.gz"
trap 'rm -f "$file.partial"' EXIT
# 先写临时文件，pg_dump 失败时不会留下看似正常的空备份
docker exec jwz-blog sh -c 'set -o pipefail; pg_dump -U blog -d blog | gzip' > "$file.partial"
mv "$file.partial" "$file"
find "$backup_dir" -name 'blog-*.sql.gz' -mtime +14 -delete
echo "$file"
