/**
 * 组装 Fastify 应用，但不监听端口：server.ts 负责启动，测试直接用 app.inject() 发请求。
 * 所有接口都在 /api/v1 下，出错时统一返回 { error: 错误码 }，前端据此显示中文提示。
 */
import Fastify, { type FastifyError, type FastifyServerOptions } from 'fastify'
import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import type { Config } from './config.js'
import type { Database } from './db.js'
import type { Deps } from './deps.js'
import { adminRoutes } from './routes/admin.js'
import { articleRoutes } from './routes/articles.js'
import { authRoutes } from './routes/auth.js'
import { commentRoutes } from './routes/comments.js'
import { registerSession } from './session.js'
import { HttpError } from './validation.js'

export interface AppOptions {
  config: Config
  db: Database
  /** 调用 GitHub 接口用的 fetch，测试时可以替换 */
  fetch?: typeof fetch
  logger?: FastifyServerOptions['logger']
  /** 每个 IP 每分钟的请求上限 */
  rateLimitMax?: number
}

export async function buildApp({
  config,
  db,
  fetch: fetchImpl = fetch,
  logger = false,
  rateLimitMax = 120
}: AppOptions) {
  const app = Fastify({ logger, trustProxy: true, bodyLimit: 16 * 1024 })
  const deps: Deps = { config, db, fetch: fetchImpl }

  await app.register(cookie)
  await app.register(cors, { origin: config.allowedOrigins, credentials: true })
  await app.register(helmet, { contentSecurityPolicy: false })
  await app.register(rateLimit, { max: rateLimitMax, timeWindow: '1 minute' })

  app.setErrorHandler<FastifyError | HttpError>((error, request, reply) => {
    if (error instanceof HttpError) return reply.code(error.statusCode).send({ error: error.code })
    const status = error.statusCode ?? 500
    if (status === 429) return reply.code(429).send({ error: 'rate_limited' })
    // 请求体不是合法 JSON、超过大小限制等
    if (status >= 400 && status < 500) return reply.code(status).send({ error: 'invalid_request' })
    request.log.error(error)
    return reply.code(500).send({ error: 'internal_error' })
  })
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: 'not_found' }))

  registerSession(app, { config, db })

  await app.register(
    async api => {
      api.get('/health', async (request, reply) => {
        try {
          await db.query('SELECT 1')
          return { status: 'ok' }
        } catch (error) {
          request.log.error(error)
          return reply.code(503).send({ status: 'error' })
        }
      })
      await api.register(authRoutes(deps))
      await api.register(articleRoutes(deps))
      await api.register(commentRoutes(deps))
      await api.register(adminRoutes(deps))
    },
    { prefix: '/api/v1' }
  )

  return app
}
