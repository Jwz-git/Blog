/** 登录会话：Origin 校验、按 Cookie 识别当前用户，以及路由使用的权限检查。 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { CookieSerializeOptions } from '@fastify/cookie'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { originOf, type Config } from './config.js'
import type { Database } from './db.js'
import { HttpError } from './validation.js'

export const SESSION_COOKIE = 'jwz_session'
export const SESSION_DAYS = 30

export type Role = 'user' | 'admin'

export interface SessionUser {
  id: string
  login: string
  avatarUrl: string
  role: Role
  bannedAt: Date | null
}

declare module 'fastify' {
  interface FastifyRequest {
    user: SessionUser | null
  }
}

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url')

/** 长度不同直接返回 false，长度相同时做定长比较，避免通过响应时间猜出内容。 */
export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

export const cookieOptions = (config: Config, maxAge: number, path = '/'): CookieSerializeOptions => ({
  httpOnly: true,
  secure: config.secureCookies,
  sameSite: 'lax',
  path,
  maxAge
})

export const publicUser = (user: SessionUser) => ({
  id: user.id,
  login: user.login,
  avatarUrl: user.avatarUrl,
  role: user.role
})

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export function registerSession(app: FastifyInstance, { config, db }: { config: Config; db: Database }) {
  const trustedOrigins = new Set([...config.allowedOrigins, originOf(config.apiPublicUrl)].filter(Boolean))

  app.decorateRequest('user', null)

  // 会修改数据的请求必须来自本站或白名单来源，防止其他网站借用户的 Cookie 发起请求。
  // 浏览器总会为这类请求带上 Origin；没有 Origin 的多半是命令行工具，交给登录态和限流把关。
  app.addHook('onRequest', async request => {
    if (SAFE_METHODS.has(request.method)) return
    const origin = request.headers.origin
    if (!origin || origin === `${request.protocol}://${request.host}` || trustedOrigins.has(origin)) return
    throw new HttpError(403, 'invalid_origin')
  })

  app.addHook('preHandler', async request => {
    const token = request.cookies[SESSION_COOKIE]
    if (!token) return
    const { rows } = await db.query<SessionUser>(
      `SELECT u.id::text AS id, u.login, u.avatar_url AS "avatarUrl", u.role, u.banned_at AS "bannedAt"
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [sha256(token)]
    )
    request.user = rows[0] ?? null
  })
}

/** 返回已登录且未被封禁的用户，否则抛出对应的错误。 */
export function activeUser(request: FastifyRequest): SessionUser {
  if (!request.user) throw new HttpError(401, 'authentication_required')
  if (request.user.bannedAt) throw new HttpError(403, 'user_banned')
  return request.user
}

export async function requireUser(request: FastifyRequest) {
  activeUser(request)
}

export async function requireAdmin(request: FastifyRequest) {
  if (activeUser(request).role !== 'admin') throw new HttpError(403, 'admin_required')
}
