import pg from 'pg'

export type Row = pg.QueryResultRow

export interface Queryable {
  query<T extends Row = Row>(text: string, values?: unknown[]): Promise<pg.QueryResult<T>>
}

export interface Database extends Queryable {
  /** 在一个事务里执行 work：正常返回时提交，抛错时回滚并把错误继续抛出。 */
  transaction<T>(work: (client: Queryable) => Promise<T>): Promise<T>
  close(): Promise<void>
}

/** connectionString 为空时，按 PostgreSQL 的惯例读取 PGHOST、PGUSER、PGPASSWORD、PGDATABASE。 */
export function createDatabase(connectionString: string): Database {
  if (!connectionString && !process.env.PGHOST) {
    throw new Error('缺少数据库连接配置：请设置 DATABASE_URL，或 PGHOST、PGUSER、PGPASSWORD、PGDATABASE')
  }
  const pool = new pg.Pool(connectionString ? { connectionString } : {})

  return {
    query<T extends Row = Row>(text: string, values: unknown[] = []) {
      return pool.query<T>(text, values)
    },
    async transaction(work) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await work({
          query<T extends Row = Row>(text: string, values: unknown[] = []) {
            return client.query<T>(text, values)
          }
        })
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {})
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end()
  }
}
