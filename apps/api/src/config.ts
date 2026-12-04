/**
 * 从环境变量读取 API 配置。地址统一去掉末尾的 /，逗号分隔的列表会去掉每项两端的空白。
 * 配置有误时直接抛错，让服务在启动阶段就失败，而不是等到请求时才出问题。
 */
export interface GitHubOAuth {
  clientId: string
  clientSecret: string
}

export interface Config {
  host: string
  port: number
  databaseUrl: string
  /** API 的公开地址，用来拼接 GitHub OAuth 回调地址；留空时无法登录 */
  apiPublicUrl: string
  /** 博客前端的公开地址；留空表示与 API 同域，登录后用相对路径跳回 */
  webPublicUrl: string
  /** 允许跨域调用 API 的来源。与 API 同域的请求总是允许，不必写在这里 */
  allowedOrigins: string[]
  /** 这些 GitHub 数字 ID 的用户登录后成为管理员 */
  adminGithubIds: Set<string>
  /** 未完整配置 GitHub OAuth（或缺少 API_PUBLIC_URL）时为 null */
  github: GitHubOAuth | null
  /** API 走 HTTPS 时，Cookie 加上 Secure */
  secureCookies: boolean
}

type Env = Record<string, string | undefined>

const list = (value = '') =>
  value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)

function publicUrl(name: string, value = '') {
  const text = value.trim().replace(/\/+$/, '')
  if (!text) return ''
  let url: URL
  try {
    url = new URL(text)
  } catch {
    throw new Error(`${name} 不是有效的网址：${value}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} 只能使用 http 或 https：${value}`)
  }
  return text
}

export const originOf = (url: string) => (url ? new URL(url).origin : '')

export function loadConfig(env: Env = process.env): Config {
  const apiPublicUrl = publicUrl('API_PUBLIC_URL', env.API_PUBLIC_URL)
  const webPublicUrl = publicUrl('WEB_PUBLIC_URL', env.WEB_PUBLIC_URL)
  const allowedOrigins = [
    ...new Set(
      [
        ...list(env.ALLOWED_ORIGINS).map(origin => originOf(publicUrl('ALLOWED_ORIGINS', origin))),
        originOf(webPublicUrl)
      ].filter(Boolean)
    )
  ]

  const port = Number(env.PORT || 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`PORT 无效：${env.PORT}`)

  const clientId = env.GITHUB_CLIENT_ID?.trim() || ''
  const clientSecret = env.GITHUB_CLIENT_SECRET?.trim() || ''

  return {
    host: env.HOST?.trim() || '0.0.0.0',
    port,
    databaseUrl: env.DATABASE_URL?.trim() || '',
    apiPublicUrl,
    webPublicUrl,
    allowedOrigins,
    adminGithubIds: new Set(list(env.ADMIN_GITHUB_IDS)),
    github: clientId && clientSecret && apiPublicUrl ? { clientId, clientSecret } : null,
    secureCookies: apiPublicUrl.startsWith('https://')
  }
}
