/** 读者评论：列表、发表、编辑和删除。 */
import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import type { Deps } from '../deps.js'
import { activeUser, requireUser } from '../session.js'
import {
  HttpError,
  parseCommentBody,
  parseParentId,
  parseSlug,
  REMOVED_COMMENT_BODY,
  requireId
} from '../validation.js'

export const commentSelect = `
  SELECT c.id::text AS id, c.article_slug AS "articleSlug", c.body, c.status, c.parent_id::text AS "parentId",
         c.created_at AS "createdAt", c.updated_at AS "updatedAt",
         json_build_object('id', u.id::text, 'login', u.login, 'avatarUrl', u.avatar_url, 'role', u.role) AS author
    FROM comments c JOIN users u ON u.id = c.user_id`

/** 按登录用户限流；用户在 preHandler 阶段才识别出来，所以限流也放在这个阶段。 */
const perUserLimit = (max: number) => ({
  rateLimit: {
    max,
    timeWindow: '1 minute',
    hook: 'preHandler' as const,
    keyGenerator: (request: FastifyRequest) => (request.user ? `user:${request.user.id}` : request.ip)
  }
})

type CommentBody = { body?: unknown; parentId?: unknown } | undefined

export const commentRoutes =
  ({ db }: Deps): FastifyPluginAsync =>
  async app => {
    app.get<{ Params: { slug: string } }>('/articles/:slug/comments', async request => {
      const slug = parseSlug(request.params.slug)
      const { rows } = await db.query(
        `${commentSelect} WHERE c.article_slug = $1 AND c.status = 'visible' ORDER BY c.created_at, c.id`,
        [slug]
      )
      return rows
    })

    app.post<{ Params: { slug: string }; Body: CommentBody }>(
      '/articles/:slug/comments',
      { preHandler: requireUser, config: perUserLimit(5) },
      async (request, reply) => {
        const slug = parseSlug(request.params.slug)
        const body = parseCommentBody(request.body?.body)
        const parentId = parseParentId(request.body?.parentId)
        if (parentId) {
          const parent = await db.query(
            `SELECT 1 FROM comments WHERE id = $1 AND article_slug = $2 AND status = 'visible'`,
            [parentId, slug]
          )
          if (!parent.rowCount) throw new HttpError(400, 'invalid_parent_comment')
        }
        const { rows } = await db.query<{ id: string }>(
          'INSERT INTO comments (article_slug, user_id, parent_id, body) VALUES ($1, $2, $3, $4) RETURNING id::text AS id',
          [slug, activeUser(request).id, parentId, body]
        )
        return reply.code(201).send({ id: rows[0].id })
      }
    )

    // 只能编辑自己仍在显示的评论
    app.patch<{ Params: { id: string }; Body: CommentBody }>(
      '/comments/:id',
      { preHandler: requireUser, config: perUserLimit(20) },
      async request => {
        const id = requireId(request.params.id)
        const body = parseCommentBody(request.body?.body)
        const result = await db.query(
          `UPDATE comments SET body = $1, updated_at = now() WHERE id = $2 AND user_id = $3 AND status = 'visible'`,
          [body, id, activeUser(request).id]
        )
        if (!result.rowCount) throw new HttpError(404, 'not_found')
        return { ok: true }
      }
    )

    // 作者可以删除自己的评论，管理员可以删除任何评论；删除后正文会被清除。
    // 管理员删除别人的评论时记一条审核日志。
    app.delete<{ Params: { id: string } }>('/comments/:id', { preHandler: requireUser }, async request => {
      const id = requireId(request.params.id)
      const user = activeUser(request)
      const { rows } = await db.query<{ changed: number }>(
        `WITH changed AS (
           UPDATE comments SET status = 'deleted', body = $4, updated_at = now()
            WHERE id = $1 AND (user_id = $2 OR $3)
            RETURNING id, user_id
         ), logged AS (
           INSERT INTO moderation_logs (admin_id, action, target_type, target_id)
           SELECT $2, 'deleted', 'comment', id::text FROM changed WHERE user_id <> $2
         )
         SELECT count(*)::int AS changed FROM changed`,
        [id, user.id, user.role === 'admin', REMOVED_COMMENT_BODY]
      )
      if (!rows[0].changed) throw new HttpError(404, 'not_found')
      return { ok: true }
    })
  }
