import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../apps/api/src/app.ts'
import { loadConfig } from '../apps/api/src/config.ts'
import {
  HttpError,
  parseCommentBody,
  parseCommentStatus,
  parseId,
  parseParentId,
  parseSlug,
  safeRedirectPath,
  SLUG_PATTERN
} from '../apps/api/src/validation.ts'
import { SLUG_PATTERN as CONTENT_SLUG_PATTERN } from '../packages/content/src/articles.ts'
import { SLUG_PATTERN as STUDIO_SLUG_PATTERN } from '../apps/web/src/utils/articleFile.js'

const SITE = 'https://blog.example.com'
const productionEnv = {
  API_PUBLIC_URL: SITE,
  WEB_PUBLIC_URL: SITE,
  ALLOWED_ORIGINS: SITE,
  GITHUB_CLIENT_ID: 'client-id',
  GITHUB_CLIENT_SECRET: 'client-secret'
}

/** 这些测试不应该访问数据库；一旦访问就让请求以 500 失败。 */
const offlineDb = {
  query: async () => {
    throw new Error('database is not available in this test')
  },
  transaction: async () => {
    throw new Error('database is not available in this test')
  },
  close: async () => {}
}

const errorCode = fn => {
  try {
    fn()
  } catch (error) {
    if (error instanceof HttpError) return `${error.statusCode} ${error.code}`
    throw error
  }
  return 'no error'
}

const cookieHeader = cookies =>
  cookies.map(cookie => `${cookie.name}=${encodeURIComponent(cookie.value)}`).join('; ')

describe('API validation', () => {
  it('uses the same slug rule as the content pipeline and the writing studio', () => {
    expect(SLUG_PATTERN.source).toBe(CONTENT_SLUG_PATTERN.source)
    expect(SLUG_PATTERN.source).toBe(STUDIO_SLUG_PATTERN.source)
    expect(parseSlug('cmake-notes')).toBe('cmake-notes')
    expect(errorCode(() => parseSlug('Bad_Slug'))).toBe('400 invalid_slug')
    expect(errorCode(() => parseSlug('a'.repeat(101)))).toBe('400 invalid_slug')
    expect(errorCode(() => parseSlug(undefined))).toBe('400 invalid_slug')
  })

  it('accepts only positive integer ids that fit in BIGINT', () => {
    expect(parseId('12')).toBe('12')
    expect(parseId(12)).toBe('12')
    for (const value of ['0', '012', 'abc', '1e3', '-1', '9'.repeat(19), 1.5, null])
      expect(parseId(value)).toBeNull()
    expect(parseParentId(null)).toBeNull()
    expect(parseParentId('')).toBeNull()
    expect(parseParentId('5')).toBe('5')
    expect(errorCode(() => parseParentId('abc'))).toBe('400 invalid_parent_comment')
  })

  it('keeps comments as plain text and enforces the length limit', () => {
    expect(parseCommentBody('  第一行\r\n第二行\u0000\u0007 ')).toBe('第一行\n第二行')
    expect(parseCommentBody('vector<int> 和 a < b')).toBe('vector<int> 和 a < b')
    expect(parseCommentBody('a\tb')).toBe('a\tb')
    expect(parseCommentBody('字'.repeat(2000))).toHaveLength(2000)
    for (const value of ['', '   ', '字'.repeat(2001), 42, undefined]) {
      expect(errorCode(() => parseCommentBody(value))).toBe('400 invalid_comment')
    }
  })

  it('validates moderation statuses', () => {
    expect(parseCommentStatus('hidden')).toBe('hidden')
    expect(errorCode(() => parseCommentStatus('spam'))).toBe('400 invalid_status')
  })

  it('only redirects to paths on this site after login', () => {
    expect(safeRedirectPath('/articles/a?q=1#comments')).toBe('/articles/a?q=1#comments')
    expect(safeRedirectPath('/articles/中文')).toBe('/articles/%E4%B8%AD%E6%96%87')
    for (const value of [
      '//evil.com',
      '/\\evil.com',
      '/\t/evil.com',
      'https://evil.com',
      'articles',
      '',
      undefined,
      42
    ]) {
      expect(safeRedirectPath(value)).toBe('/')
    }
  })
})

describe('API configuration', () => {
  it('normalizes addresses and lists', () => {
    const config = loadConfig({
      ...productionEnv,
      API_PUBLIC_URL: `${SITE}/`,
      ALLOWED_ORIGINS: ` ${SITE}/ , https://other.example.com `,
      ADMIN_GITHUB_IDS: ' 1, 2 ,,3 '
    })
    expect(config.apiPublicUrl).toBe(SITE)
    expect(config.allowedOrigins).toEqual([SITE, 'https://other.example.com'])
    expect([...config.adminGithubIds]).toEqual(['1', '2', '3'])
    expect(config.github).toEqual({ clientId: 'client-id', clientSecret: 'client-secret' })
    expect(config.secureCookies).toBe(true)
    expect(config.port).toBe(3000)
  })

  it('disables login without a public API address and rejects invalid values', () => {
    expect(loadConfig({ ...productionEnv, API_PUBLIC_URL: '' }).github).toBeNull()
    expect(() => loadConfig({ API_PUBLIC_URL: 'not a url' })).toThrow('API_PUBLIC_URL')
    expect(() => loadConfig({ WEB_PUBLIC_URL: 'ftp://example.com' })).toThrow('WEB_PUBLIC_URL')
    expect(() => loadConfig({ PORT: '70000' })).toThrow('PORT')
  })
})

describe('API without a database', () => {
  let app
  let fetchResponses = []
  const fakeFetch = async () => fetchResponses.shift() ?? new Response('{}', { status: 500 })

  beforeAll(async () => {
    app = await buildApp({ config: loadConfig(productionEnv), db: offlineDb, fetch: fakeFetch })
  })
  afterAll(() => app.close())

  const inject = (method, url, headers = {}, payload) =>
    app.inject({ method, url: `/api/v1${url}`, headers: { host: 'blog.example.com', ...headers }, payload })

  it('rejects writes from other websites with a machine-readable error', async () => {
    const response = await inject('POST', '/articles/cmake-notes/views', { origin: 'https://evil.example' })
    expect(response.statusCode).toBe(403)
    expect(response.json()).toEqual({ error: 'invalid_origin' })
  })

  it('accepts same-origin and allowed origins, then checks the login', async () => {
    for (const origin of [SITE, 'http://blog.example.com']) {
      const response = await inject('PUT', '/articles/cmake-notes/like', { origin })
      expect(response.statusCode).toBe(401)
      expect(response.json()).toEqual({ error: 'authentication_required' })
    }
  })

  it('validates slugs before touching the database', async () => {
    const response = await inject('GET', '/articles/Not_A_Slug/comments')
    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'invalid_slug' })
  })

  it('answers unknown routes, broken JSON and internal errors without leaking details', async () => {
    expect((await inject('GET', '/nothing-here')).json()).toEqual({ error: 'not_found' })

    const broken = await inject(
      'POST',
      '/articles/cmake-notes/comments',
      { 'content-type': 'application/json' },
      '{'
    )
    expect(broken.statusCode).toBe(400)
    expect(broken.json()).toEqual({ error: 'invalid_request' })

    const failed = await inject('GET', '/articles/cmake-notes/stats')
    expect(failed.statusCode).toBe(500)
    expect(failed.json()).toEqual({ error: 'internal_error' })

    const health = await inject('GET', '/health')
    expect(health.statusCode).toBe(503)
  })

  it('starts GitHub login with a state cookie and a safe return path', async () => {
    const response = await inject('GET', `/auth/github?redirect=${encodeURIComponent('//evil.com/steal')}`)
    expect(response.statusCode).toBe(302)
    const location = new URL(response.headers.location)
    expect(location.origin + location.pathname).toBe('https://github.com/login/oauth/authorize')
    expect(location.searchParams.get('redirect_uri')).toBe(`${SITE}/api/v1/auth/github/callback`)

    const cookies = Object.fromEntries(response.cookies.map(cookie => [cookie.name, cookie]))
    expect(cookies.oauth_state.value).toBe(location.searchParams.get('state'))
    expect(cookies.oauth_redirect.value).toBe('/')
    expect(cookies.oauth_state).toMatchObject({ httpOnly: true, secure: true, path: '/api/v1/auth/github' })
  })

  it('sends visitors back with a hint when login fails or is cancelled', async () => {
    const start = await inject('GET', `/auth/github?redirect=${encodeURIComponent('/articles/a#comments')}`)
    const cookie = cookieHeader(start.cookies)
    const state = new URL(start.headers.location).searchParams.get('state')

    const mismatch = await inject('GET', '/auth/github/callback?code=1&state=wrong', { cookie })
    expect(mismatch.headers.location).toBe(`${SITE}/articles/a?login=failed#comments`)

    const cancelled = await inject('GET', `/auth/github/callback?error=access_denied&state=${state}`, {
      cookie
    })
    expect(cancelled.headers.location).toBe(`${SITE}/articles/a#comments`)

    fetchResponses = [new Response(JSON.stringify({ error: 'bad_verification_code' }), { status: 200 })]
    const rejected = await inject('GET', `/auth/github/callback?code=1&state=${state}`, { cookie })
    expect(rejected.headers.location).toBe(`${SITE}/articles/a?login=failed#comments`)
  })

  it('tells visitors when GitHub login is not configured', async () => {
    const local = await buildApp({ config: loadConfig({}), db: offlineDb })
    const response = await local.inject({ method: 'GET', url: '/api/v1/auth/github?redirect=/about' })
    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/about?login=unavailable')
    await local.close()
  })
})
