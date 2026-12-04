import type { Config } from './config.js'
import type { Database } from './db.js'

/** 各组路由共用的依赖。测试时可以换成测试数据库和假的 fetch。 */
export interface Deps {
  config: Config
  db: Database
  fetch: typeof fetch
}
