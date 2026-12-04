/**
 * 按文件名顺序执行 migrations/*.sql，已执行过的记录在 schema_migrations 表里。
 * 每个文件在单独的事务中执行；脚本本身也应写成可重复执行（IF NOT EXISTS），
 * 这样在引入这张记录表之前就已部署的数据库也能安全地补录。
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Database } from './db.js'

export const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations/', import.meta.url))

export async function runMigrations(db: Database, directory = MIGRATIONS_DIR): Promise<string[]> {
  await db.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())'
  )
  const { rows } = await db.query<{ name: string }>('SELECT name FROM schema_migrations')
  const applied = new Set(rows.map(row => row.name))
  const files = (await readdir(directory)).filter(file => file.endsWith('.sql')).sort()
  const ran: string[] = []
  for (const file of files) {
    if (applied.has(file)) continue
    const sql = await readFile(join(directory, file), 'utf8')
    await db.transaction(async client => {
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file])
    })
    ran.push(file)
  }
  return ran
}
