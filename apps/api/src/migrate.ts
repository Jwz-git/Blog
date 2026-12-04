/** 执行数据库迁移：npm run migrate -w @jwz/api，或在容器里 node /app/api/migrate.js。 */
import { loadConfig } from './config.js'
import { createDatabase } from './db.js'
import { runMigrations } from './migrations.js'

const db = createDatabase(loadConfig().databaseUrl)
try {
  const ran = await runMigrations(db)
  console.log(ran.length ? `数据库迁移完成：${ran.join(', ')}` : '数据库已是最新结构')
} finally {
  await db.close()
}
