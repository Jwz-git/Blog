/** GitHub OAuth 登录、退出与当前用户。 */
import type { FastifyPluginAsync } from 'fastify'
import type { Deps } from '../deps.js'
import {
  cookieOptions,
  publicUser,
  randomToken,
  safeEqual,
  sha256,
  SESSION_COOKIE,
  SESSION_DAYS,
  type Role
} from '../session.js'
import { safeRedirectPath } from '../validation.js'

const OAUTH_PATH = '/api/v1/auth/github'
const STATE_COOKIE = 'oauth_state'
const REDIRECT_COOKIE = 'oauth_redirect'
const OAUTH_COOKIE_SECONDS = 10 * 60
const GITHUB_TIMEOUT_MS = 10_000

interface GitHubProfile {
  id: number
  login: string
  avatarUrl: string
}

/** 登录结果通过 ?login= 告诉前端：unavailable 表示未配置，failed 表示没有完成。 */
type LoginProblem = 'unavailable' | 'failed'

export const authRoutes =
  ({ config, db, fetch }: Deps): FastifyPluginAsync =>
  async app => {
    const callbackUrl = `${config.apiPublicUrl}${OAUTH_PATH}/callback`

    /** 博客里的页面地址。path 已经过 safeRedirectPath 处理。 */
    function webUrl(path: string, problem?: LoginProblem) {
      const url = new URL(path, 'http://web.invalid')
      if (problem) url.searchParams.set('login', problem)
      return `${config.webPublicUrl}${url.pathname}${url.search}${url.hash}`
    }

    async function fetchProfile(code: string): Promise<GitHubProfile> {
      const github = config.github!
      const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ client_id: github.clientId, client_secret: github.clientSecret, code }),
        signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS)
      })
      const token = (await tokenResponse.json().catch(() => ({}))) as {
        access_token?: unknown
        error?: unknown
      }
      if (!tokenResponse.ok || typeof token.access_token !== 'string') {
        throw new Error(`GitHub token exchange failed: ${String(token.error ?? tokenResponse.status)}`)
      }

      const userResponse = await fetch('https://api.github.com/user', {
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${token.access_token}`,
          'user-agent': 'jwz-blog'
        },
        signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS)
      })
      const user = (await userResponse.json().catch(() => ({}))) as {
        id?: unknown
        login?: unknown
        avatar_url?: unknown
      }
      if (!userResponse.ok || typeof user.id !== 'number' || typeof user.login !== 'string') {
        throw new Error(`GitHub profile request failed: ${userResponse.status}`)
      }
      return {
        id: user.id,
        login: user.login,
        avatarUrl: typeof user.avatar_url === 'string' ? user.avatar_url : ''
      }
    }

    app.get<{ Querystring: { redirect?: string } }>('/auth/github', async (request, reply) => {
      const redirect = safeRedirectPath(request.query.redirect)
      if (!config.github) return reply.redirect(webUrl(redirect, 'unavailable'))

      const state = randomToken(24)
      reply
        .setCookie(STATE_COOKIE, state, cookieOptions(config, OAUTH_COOKIE_SECONDS, OAUTH_PATH))
        .setCookie(REDIRECT_COOKIE, redirect, cookieOptions(config, OAUTH_COOKIE_SECONDS, OAUTH_PATH))
      const params = new URLSearchParams({
        client_id: config.github.clientId,
        redirect_uri: callbackUrl,
        scope: 'read:user',
        state
      })
      return reply.redirect(`https://github.com/login/oauth/authorize?${params}`)
    })

    app.get<{ Querystring: { code?: string; state?: string; error?: string } }>(
      '/auth/github/callback',
      async (request, reply) => {
        const { code, state, error } = request.query
        const expected = request.cookies[STATE_COOKIE]
        const redirect = safeRedirectPath(request.cookies[REDIRECT_COOKIE])
        reply
          .clearCookie(STATE_COOKIE, { path: OAUTH_PATH })
          .clearCookie(REDIRECT_COOKIE, { path: OAUTH_PATH })

        if (!config.github) return reply.redirect(webUrl(redirect, 'unavailable'))
        // 用户在 GitHub 页面上点了取消，直接回到原来的页面
        if (error === 'access_denied') return reply.redirect(webUrl(redirect))
        if (
          typeof code !== 'string' ||
          !code ||
          typeof state !== 'string' ||
          !expected ||
          !safeEqual(state, expected)
        ) {
          request.log.warn('GitHub OAuth state mismatch or missing code')
          return reply.redirect(webUrl(redirect, 'failed'))
        }

        let profile: GitHubProfile
        try {
          profile = await fetchProfile(code)
        } catch (reason) {
          request.log.error({ err: reason }, 'GitHub OAuth failed')
          return reply.redirect(webUrl(redirect, 'failed'))
        }

        const role: Role = config.adminGithubIds.has(String(profile.id)) ? 'admin' : 'user'
        const token = randomToken()
        await db.transaction(async client => {
          const { rows } = await client.query<{ id: string }>(
            `INSERT INTO users (github_id, login, avatar_url, role) VALUES ($1, $2, $3, $4)
             ON CONFLICT (github_id) DO UPDATE
               SET login = excluded.login, avatar_url = excluded.avatar_url, role = excluded.role, updated_at = now()
             RETURNING id::text AS id`,
            [profile.id, profile.login, profile.avatarUrl, role]
          )
          // 顺手清掉已经过期的会话
          await client.query('DELETE FROM sessions WHERE expires_at <= now()')
          await client.query(
            `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${SESSION_DAYS} days')`,
            [sha256(token), rows[0].id]
          )
        })

        reply.setCookie(SESSION_COOKIE, token, cookieOptions(config, SESSION_DAYS * 24 * 60 * 60))
        return reply.redirect(webUrl(redirect))
      }
    )

    app.post('/auth/logout', async (request, reply) => {
      const token = request.cookies[SESSION_COOKIE]
      if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)])
      reply.clearCookie(SESSION_COOKIE, { path: '/' })
      return { ok: true }
    })

    app.get('/me', async request => (request.user ? publicUser(request.user) : null))
  }
