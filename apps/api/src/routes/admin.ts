/** 管理后台：数据概览、评论审核与用户封禁。所有操作都会写入 moderation_logs。 */
import type { FastifyPluginAsync } from 'fastify'
import type { Queryable } from '../db.js'
import type { Deps } from '../deps.js'
import { activeUser, requireAdmin } from '../session.js'
import { HttpError, parseCommentStatus, REMOVED_COMMENT_BODY, requireId } from '../validation.js'
import { commentSelect } from './comments.js'

type IdParams = { Params: { id: string } }

const log = (
  client: Queryable,
  adminId: string,
  action: string,
  targetType: 'comment' | 'user',
  targetId: string
) =>
  client.query(
    'INSERT INTO moderation_logs (admin_id, action, target_type, target_id) VALUES ($1, $2, $3, $4)',
    [adminId, action, targetType, targetId]
  )

export const adminRoutes =
  ({ db }: Deps): FastifyPluginAsync =>
  async app => {
    app.addHook('preHandler', requireAdmin)

    app.get('/admin/overview', async () => {
      const { rows } = await db.query(
        `SELECT (SELECT count(*) FROM users)::int AS users,
                (SELECT count(*) FROM comments WHERE status = 'visible')::int AS comments,
                (SELECT count(*) FROM likes)::int AS likes,
                (SELECT count(*) FROM article_views)::int AS views`
      )
      return rows[0]
    })

    app.get('/admin/comments', async () => {
      const { rows } = await db.query(`${commentSelect} ORDER BY c.created_at DESC, c.id DESC LIMIT 200`)
      return rows
    })

    app.get('/admin/users', async () => {
      const { rows } = await db.query(
        `SELECT id::text AS id, github_id::text AS "githubId", login, avatar_url AS "avatarUrl", role,
                banned_at AS "bannedAt", created_at AS "createdAt"
           FROM users ORDER BY created_at DESC, id DESC LIMIT 200`
      )
      return rows
    })

    app.patch<IdParams & { Body: { status?: unknown } | undefined }>(
      '/admin/comments/:id/moderation',
      async request => {
        const id = requireId(request.params.id)
        const status = parseCommentStatus(request.body?.status)
        const adminId = activeUser(request).id
        await db.transaction(async client => {
          const { rows } = await client.query<{ status: string; body: string }>(
            'SELECT status, body FROM comments WHERE id = $1 FOR UPDATE',
            [id]
          )
          const comment = rows[0]
          if (!comment) throw new HttpError(404, 'not_found')
          if (comment.status === status) return
          // 作者删除时正文已被清除，恢复出来也只剩占位内容
          if (comment.status === 'deleted' && comment.body === REMOVED_COMMENT_BODY) {
            throw new HttpError(409, 'comment_body_removed')
          }
          await client.query('UPDATE comments SET status = $1, updated_at = now() WHERE id = $2', [
            status,
            id
          ])
          await log(client, adminId, status, 'comment', id)
        })
        return { ok: true }
      }
    )

    // 彻底删除只针对已删除的评论；它的回复会保留下来，变成独立的评论
    app.delete<IdParams>('/admin/comments/:id', async request => {
      const id = requireId(request.params.id)
      const adminId = activeUser(request).id
      await db.transaction(async client => {
        const { rows } = await client.query<{ status: string }>(
          'SELECT status FROM comments WHERE id = $1 FOR UPDATE',
          [id]
        )
        if (!rows[0]) throw new HttpError(404, 'not_found')
        if (rows[0].status !== 'deleted') throw new HttpError(409, 'comment_must_be_deleted_first')
        await client.query('UPDATE comments SET parent_id = NULL WHERE parent_id = $1', [id])
        await client.query('DELETE FROM comments WHERE id = $1', [id])
        await log(client, adminId, 'permanent_delete', 'comment', id)
      })
      return { ok: true }
    })

    app.post<IdParams>('/admin/users/:id/ban', async request => {
      const id = requireId(request.params.id)
      const adminId = activeUser(request).id
      await db.transaction(async client => {
        const { rows } = await client.query<{ role: string; bannedAt: Date | null }>(
          'SELECT role, banned_at AS "bannedAt" FROM users WHERE id = $1 FOR UPDATE',
          [id]
        )
        const user = rows[0]
        if (!user) throw new HttpError(404, 'not_found')
        if (user.role === 'admin') throw new HttpError(403, 'cannot_ban_admin')
        if (user.bannedAt) return
        await client.query('UPDATE users SET banned_at = now(), updated_at = now() WHERE id = $1', [id])
        await log(client, adminId, 'ban', 'user', id)
      })
      return { ok: true }
    })

    app.delete<IdParams>('/admin/users/:id/ban', async request => {
      const id = requireId(request.params.id)
      const adminId = activeUser(request).id
      await db.transaction(async client => {
        const { rows } = await client.query<{ bannedAt: Date | null }>(
          'SELECT banned_at AS "bannedAt" FROM users WHERE id = $1 FOR UPDATE',
          [id]
        )
        if (!rows[0]) throw new HttpError(404, 'not_found')
        if (!rows[0].bannedAt) throw new HttpError(409, 'user_not_banned')
        await client.query('UPDATE users SET banned_at = NULL, updated_at = now() WHERE id = $1', [id])
        await log(client, adminId, 'unban', 'user', id)
      })
      return { ok: true }
    })
  }
