/**
 * 连接真实 PostgreSQL 的接口测试。设置 TEST_DATABASE_URL 后才会运行，例如：
 *   docker run -d --rm --name blog-test-db -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:16-alpine
 *   TEST_DATABASE_URL=postgres://postgres:test@127.0.0.1:55432/postgres npm test
 * 测试在一个临时 schema 里建表，结束后删除，不会碰到库里已有的数据。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../apps/api/src/app.ts'
import { loadConfig } from '../apps/api/src/config.ts'
import { createDatabase } from '../apps/api/src/db.ts'
import { runMigrations } from '../apps/api/src/migrations.ts'
import { sha256 } from '../apps/api/src/session.ts'

const databaseUrl = process.env.TEST_DATABASE_URL
const SITE = 'https://blog.example.com'
const ADMIN_GITHUB_ID = 4242

describe.skipIf(!databaseUrl)('API with PostgreSQL', () => {
  const schema = `api_test_${process.pid}_${Date.now()}`
  let db
  let app
  let githubProfile = null
  const fakeFetch = async url =>
    String(url).includes('access_token')
      ? new Response(JSON.stringify({ access_token: 'gh-token' }), { status: 200 })
      : new Response(JSON.stringify(githubProfile), { status: 200 })

  let nextGithubId = 1
  async function createUser(login, role = 'user') {
    const { rows } = await db.query(
      `INSERT INTO users (github_id, login, avatar_url, role) VALUES ($1, $2, '', $3) RETURNING id::text AS id`,
      [nextGithubId++, login, role]
    )
    const token = `session-${login}`
    await db.query(
      `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')`,
      [sha256(token), rows[0].id]
    )
    return { id: rows[0].id, login, cookie: `jwz_session=${token}` }
  }

  const api = (method, url, { user, body, cookie } = {}) =>
    app.inject({
      method,
      url: `/api/v1${url}`,
      headers: { origin: SITE, ...(user || cookie ? { cookie: cookie ?? user.cookie } : {}) },
      ...(body === undefined ? {} : { payload: body })
    })

  const post = async (user, body, slug = 'cmake-notes') => {
    const response = await api('POST', `/articles/${slug}/comments`, { user, body })
    expect(response.statusCode, response.body).toBe(201)
    return response.json().id
  }

  const commentRow = async id =>
    (await db.query('SELECT status, body, parent_id::text AS "parentId" FROM comments WHERE id = $1', [id]))
      .rows[0]

  let admin, alice, bob

  beforeAll(async () => {
    const url = new URL(databaseUrl)
    url.searchParams.set('options', `-c search_path=${schema}`)
    db = createDatabase(url.toString())
    await db.query(`CREATE SCHEMA ${schema}`)
    expect(await runMigrations(db)).toEqual(['001_initial.sql'])

    const config = loadConfig({
      API_PUBLIC_URL: SITE,
      WEB_PUBLIC_URL: SITE,
      GITHUB_CLIENT_ID: 'client-id',
      GITHUB_CLIENT_SECRET: 'client-secret',
      ADMIN_GITHUB_IDS: String(ADMIN_GITHUB_ID)
    })
    app = await buildApp({ config, db, fetch: fakeFetch, rateLimitMax: 10_000 })
    nextGithubId = 100
    admin = await createUser('admin', 'admin')
    alice = await createUser('alice')
    bob = await createUser('bob')
  })

  afterAll(async () => {
    await app?.close()
    await db?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
    await db?.close()
  })

  it('records applied migrations and skips them next time', async () => {
    expect(await runMigrations(db)).toEqual([])
    expect((await api('GET', '/health')).json()).toEqual({ status: 'ok' })
  })

  it('identifies the signed-in user from the session cookie', async () => {
    expect((await api('GET', '/me')).json()).toBeNull()
    expect((await api('GET', '/me', { user: alice })).json()).toEqual({
      id: alice.id,
      login: 'alice',
      avatarUrl: '',
      role: 'user'
    })
    expect((await api('GET', '/me', { cookie: 'jwz_session=unknown' })).json()).toBeNull()

    const logout = await api('POST', '/auth/logout', { user: bob })
    expect(logout.statusCode).toBe(200)
    expect((await api('GET', '/me', { user: bob })).json()).toBeNull()
    bob = await createUser('bob-again')
  })

  it('signs in with GitHub, grants the admin role and returns to the original page', async () => {
    githubProfile = { id: ADMIN_GITHUB_ID, login: 'octo', avatar_url: 'https://avatars.example.com/octo' }
    const start = await api(
      'GET',
      `/auth/github?redirect=${encodeURIComponent('/articles/cmake-notes#comments')}`
    )
    const state = new URL(start.headers.location).searchParams.get('state')
    const cookie = start.cookies.map(item => `${item.name}=${encodeURIComponent(item.value)}`).join('; ')

    const callback = await api('GET', `/auth/github/callback?code=ok&state=${state}`, { cookie })
    expect(callback.statusCode).toBe(302)
    expect(callback.headers.location).toBe(`${SITE}/articles/cmake-notes#comments`)
    const session = callback.cookies.find(item => item.name === 'jwz_session')
    expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' })

    const me = (await api('GET', '/me', { cookie: `jwz_session=${session.value}` })).json()
    expect(me).toMatchObject({ login: 'octo', role: 'admin', avatarUrl: 'https://avatars.example.com/octo' })
  })

  it('counts likes and daily views per visitor', async () => {
    expect((await api('PUT', '/articles/cmake-notes/like', { user: alice })).statusCode).toBe(200)
    await api('PUT', '/articles/cmake-notes/like', { user: alice })
    let stats = (await api('GET', '/articles/cmake-notes/stats', { user: alice })).json()
    expect(stats).toEqual({ slug: 'cmake-notes', views: 0, likes: 1, liked: true })

    const first = await api('POST', '/articles/cmake-notes/views')
    expect(first.json()).toEqual({ ok: true, counted: true })
    const visitor = first.cookies.find(item => item.name === 'visitor_id')
    const again = await api('POST', '/articles/cmake-notes/views', { cookie: `visitor_id=${visitor.value}` })
    expect(again.json()).toEqual({ ok: true, counted: false })

    await api('DELETE', '/articles/cmake-notes/like', { user: alice })
    stats = (await api('GET', '/articles/cmake-notes/stats')).json()
    expect(stats).toEqual({ slug: 'cmake-notes', views: 1, likes: 0, liked: false })
  })

  it('creates comments and replies with validation', async () => {
    expect((await api('POST', '/articles/cmake-notes/comments', { body: { body: 'hi' } })).statusCode).toBe(
      401
    )

    const invalid = await api('POST', '/articles/cmake-notes/comments', {
      user: alice,
      body: { body: '   ' }
    })
    expect(invalid.statusCode).toBe(400)
    expect(invalid.json()).toEqual({ error: 'invalid_comment' })

    const rootId = await post(alice, { body: '模板写成 vector<int>\r\n就好' })
    const replyId = await post(bob, { body: '同感', parentId: rootId })

    for (const parentId of ['999999', 'abc']) {
      const response = await api('POST', '/articles/cmake-notes/comments', {
        user: bob,
        body: { body: 'x', parentId }
      })
      expect(response.json()).toEqual({ error: 'invalid_parent_comment' })
    }
    const otherArticle = await api('POST', '/articles/some-thoughts/comments', {
      user: bob,
      body: { body: 'x', parentId: rootId }
    })
    expect(otherArticle.json()).toEqual({ error: 'invalid_parent_comment' })

    const list = (await api('GET', '/articles/cmake-notes/comments')).json()
    expect(list.map(item => [item.id, item.parentId, item.body])).toEqual([
      [rootId, null, '模板写成 vector<int>\n就好'],
      [replyId, rootId, '同感']
    ])
    expect(list[1].author).toEqual({ id: bob.id, login: bob.login, avatarUrl: '', role: 'user' })
  })

  it('lets authors edit and delete only their own comments', async () => {
    const id = await post(alice, { body: '原文' })
    expect((await api('PATCH', `/comments/${id}`, { user: bob, body: { body: '改掉' } })).statusCode).toBe(
      404
    )
    expect((await api('PATCH', `/comments/${id}`, { user: alice, body: { body: '' } })).json()).toEqual({
      error: 'invalid_comment'
    })
    expect((await api('PATCH', '/comments/abc', { user: alice, body: { body: '改掉' } })).json()).toEqual({
      error: 'not_found'
    })
    expect(
      (await api('PATCH', `/comments/${id}`, { user: alice, body: { body: '修改后' } })).statusCode
    ).toBe(200)
    expect((await commentRow(id)).body).toBe('修改后')

    expect((await api('DELETE', `/comments/${id}`, { user: bob })).statusCode).toBe(404)
    expect((await api('DELETE', `/comments/${id}`, { user: alice })).statusCode).toBe(200)
    expect(await commentRow(id)).toMatchObject({ status: 'deleted', body: '[deleted]' })
    const visible = (await api('GET', '/articles/cmake-notes/comments')).json()
    expect(visible.some(item => item.id === id)).toBe(false)
  })

  it('limits how fast one user can post comments', async () => {
    const writer = await createUser('fast-writer')
    for (let index = 0; index < 5; index += 1)
      await post(writer, { body: `第 ${index + 1} 条` }, 'some-thoughts')
    const limited = await api('POST', '/articles/some-thoughts/comments', {
      user: writer,
      body: { body: '第 6 条' }
    })
    expect(limited.statusCode).toBe(429)
    expect(limited.json()).toEqual({ error: 'rate_limited' })
    // 其他用户不受影响
    await post(await createUser('patient-writer'), { body: '我还能发' }, 'some-thoughts')
  })

  it('restricts the admin API to administrators', async () => {
    const response = await api('GET', '/admin/overview', { user: alice })
    expect(response.statusCode).toBe(403)
    expect(response.json()).toEqual({ error: 'admin_required' })
    const overview = (await api('GET', '/admin/overview', { user: admin })).json()
    expect(Object.keys(overview)).toEqual(['users', 'comments', 'likes', 'views'])
    expect((await api('GET', '/admin/users', { user: admin })).json().length).toBeGreaterThanOrEqual(4)
  })

  it('moderates comments and logs every change', async () => {
    const author = await createUser('moderated-author')
    const id = await post(author, { body: '待审核' })
    const moderate = (status, commentId = id) =>
      api('PATCH', `/admin/comments/${commentId}/moderation`, { user: admin, body: { status } })

    expect((await moderate('hidden')).statusCode).toBe(200)
    expect((await api('GET', '/articles/cmake-notes/comments')).json().some(item => item.id === id)).toBe(
      false
    )
    expect((await moderate('spam')).json()).toEqual({ error: 'invalid_status' })
    expect((await moderate('hidden', '999999')).json()).toEqual({ error: 'not_found' })
    expect((await moderate('visible')).statusCode).toBe(200)

    const removedByAuthor = await post(author, { body: '我要删掉' })
    await api('DELETE', `/comments/${removedByAuthor}`, { user: author })
    const restore = await moderate('visible', removedByAuthor)
    expect(restore.statusCode).toBe(409)
    expect(restore.json()).toEqual({ error: 'comment_body_removed' })

    const logs = await db.query(
      `SELECT action FROM moderation_logs WHERE target_type = 'comment' AND target_id = $1 ORDER BY id`,
      [id]
    )
    expect(logs.rows.map(row => row.action)).toEqual(['hidden', 'visible'])
  })

  it('permanently deletes only deleted comments and keeps their replies', async () => {
    const parentId = await post(await createUser('parent-author'), { body: '父评论' })
    const childId = await post(await createUser('child-author'), { body: '子评论', parentId })

    const early = await api('DELETE', `/admin/comments/${parentId}`, { user: admin })
    expect(early.statusCode).toBe(409)
    expect(early.json()).toEqual({ error: 'comment_must_be_deleted_first' })
    // 失败的删除不能顺带改动回复
    expect((await commentRow(childId)).parentId).toBe(parentId)

    await api('PATCH', `/admin/comments/${parentId}/moderation`, { user: admin, body: { status: 'deleted' } })
    expect((await api('DELETE', `/admin/comments/${parentId}`, { user: admin })).statusCode).toBe(200)
    expect(await commentRow(parentId)).toBeUndefined()
    expect(await commentRow(childId)).toMatchObject({ status: 'visible', parentId: null })
    expect((await api('DELETE', `/admin/comments/${parentId}`, { user: admin })).statusCode).toBe(404)
  })

  it('logs when an administrator deletes somebody else’s comment', async () => {
    const id = await post(await createUser('rude-author'), { body: '不合适的内容' })
    expect((await api('DELETE', `/comments/${id}`, { user: admin })).statusCode).toBe(200)
    const logs = await db.query(`SELECT action FROM moderation_logs WHERE target_id = $1`, [id])
    expect(logs.rows).toEqual([{ action: 'deleted' }])
  })

  it('bans and unbans users but never administrators', async () => {
    const troll = await createUser('troll')
    const ban = id => api('POST', `/admin/users/${id}/ban`, { user: admin })
    const unban = id => api('DELETE', `/admin/users/${id}/ban`, { user: admin })

    const banAdmin = await ban(admin.id)
    expect(banAdmin.statusCode).toBe(403)
    expect(banAdmin.json()).toEqual({ error: 'cannot_ban_admin' })
    expect((await ban('999999')).json()).toEqual({ error: 'not_found' })

    expect((await ban(troll.id)).statusCode).toBe(200)
    const blocked = await api('POST', '/articles/cmake-notes/comments', {
      user: troll,
      body: { body: '还想说话' }
    })
    expect(blocked.statusCode).toBe(403)
    expect(blocked.json()).toEqual({ error: 'user_banned' })

    expect((await unban(troll.id)).statusCode).toBe(200)
    expect((await unban(troll.id)).json()).toEqual({ error: 'user_not_banned' })
    await post(troll, { body: '我会好好说话' })
  })
})
