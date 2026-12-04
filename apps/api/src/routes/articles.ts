/** 文章的阅读量与点赞。 */
import type { FastifyPluginAsync } from 'fastify'
import type { Deps } from '../deps.js'
import { activeUser, cookieOptions, randomToken, requireUser, sha256 } from '../session.js'
import { parseSlug } from '../validation.js'

const VISITOR_COOKIE = 'visitor_id'
const VISITOR_COOKIE_SECONDS = 365 * 24 * 60 * 60

type SlugParams = { Params: { slug: string } }

export const articleRoutes =
  ({ config, db }: Deps): FastifyPluginAsync =>
  async app => {
    app.get<SlugParams>('/articles/:slug/stats', async request => {
      const slug = parseSlug(request.params.slug)
      const { rows } = await db.query<{ views: number; likes: number; liked: boolean }>(
        `SELECT (SELECT count(*) FROM article_views WHERE article_slug = $1)::int AS views,
                (SELECT count(*) FROM likes WHERE article_slug = $1)::int AS likes,
                EXISTS (SELECT 1 FROM likes WHERE article_slug = $1 AND user_id = $2) AS liked`,
        [slug, request.user?.id ?? null]
      )
      return { slug, ...rows[0] }
    })

    app.post<SlugParams>('/articles/:slug/views', async (request, reply) => {
      const slug = parseSlug(request.params.slug)
      // 同一浏览器每天只为同一篇文章计数一次。visitor_id 比 IP 更稳定；
      // 数据库里只保存它的哈希，不保存原始标识或 IP。
      let visitorId = request.cookies[VISITOR_COOKIE]
      if (!visitorId) {
        visitorId = randomToken(24)
        reply.setCookie(VISITOR_COOKIE, visitorId, cookieOptions(config, VISITOR_COOKIE_SECONDS))
      }
      const result = await db.query(
        'INSERT INTO article_views (article_slug, visitor_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [slug, sha256(visitorId).slice(0, 32)]
      )
      return { ok: true, counted: result.rowCount === 1 }
    })

    app.put<SlugParams>('/articles/:slug/like', { preHandler: requireUser }, async request => {
      const slug = parseSlug(request.params.slug)
      await db.query('INSERT INTO likes (article_slug, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        slug,
        activeUser(request).id
      ])
      return { ok: true }
    })

    app.delete<SlugParams>('/articles/:slug/like', { preHandler: requireUser }, async request => {
      const slug = parseSlug(request.params.slug)
      await db.query('DELETE FROM likes WHERE article_slug = $1 AND user_id = $2', [
        slug,
        activeUser(request).id
      ])
      return { ok: true }
    })
  }
