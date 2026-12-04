/** API 入口：读取配置、连接数据库并监听端口；收到退出信号时等进行中的请求结束再关闭。 */
import { buildApp } from './app.js'
import { loadConfig } from './config.js'
import { createDatabase } from './db.js'

const config = loadConfig()
const db = createDatabase(config.databaseUrl)
const app = await buildApp({ config, db, logger: true })

if (!config.github)
  app.log.warn(
    'GitHub OAuth 未配置（需要 GITHUB_CLIENT_ID、GITHUB_CLIENT_SECRET 和 API_PUBLIC_URL），登录不可用'
  )

let closing = false
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    if (closing) return
    closing = true
    try {
      await app.close()
      await db.close()
      process.exit(0)
    } catch (error) {
      app.log.error(error)
      process.exit(1)
    }
  })
}

await app.listen({ host: config.host, port: config.port })
