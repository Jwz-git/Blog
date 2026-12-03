import { apiBase } from '../config/server.js'

const messages = {
  authentication_required: '请先登录',
  user_banned: '你的账号已被限制互动',
  admin_required: '需要管理员权限',
  invalid_origin: '请求来源未通过校验，请刷新页面后重试',
  invalid_comment: '评论内容不能为空，且不超过 2000 字',
  invalid_parent_comment: '要回复的评论已不存在',
  invalid_slug: '文章地址无效',
  invalid_status: '无效的评论状态',
  not_found: '内容不存在或已被删除',
  comment_must_be_deleted_first: '请先删除评论，再执行彻底删除',
  cannot_ban_admin: '不能封禁管理员',
  user_not_banned: '该用户未被封禁',
  github_oauth_not_configured: '登录服务暂未配置'
}

export class ApiError extends Error {
  constructor(status, code) {
    super(code || `HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

/** 把接口错误转成可以直接展示给用户的中文提示。 */
export function errorMessage(error, fallback = '操作失败，请稍后重试') {
  if (!(error instanceof ApiError)) return '网络异常，请检查连接后重试'
  if (messages[error.code]) return messages[error.code]
  if (error.status === 429) return '操作太频繁了，请稍后再试'
  if (error.status === 401) return messages.authentication_required
  if (error.status >= 500) return '服务暂时不可用，请稍后重试'
  return fallback
}

/**
 * 调用 /api/v1 下的接口。只有带 body 的请求才发送 JSON 头，
 * 避免服务端把空的 DELETE 请求当成格式错误的 JSON。
 */
export async function apiRequest(path, { method = 'GET', body } = {}) {
  const init = { method, credentials: 'include', headers: {} }
  if (body !== undefined) {
    init.headers['content-type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  const response = await fetch(`${apiBase}${path}`, init)
  const text = await response.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }
  if (!response.ok) {
    // 业务错误码放在 error 字段；兼容旧版服务端把错误码放在 message 字段的情况
    const code = [data?.error, data?.message].find(value => messages[value]) || data?.error
    throw new ApiError(response.status, code)
  }
  return data
}

/** GitHub 登录地址；登录完成后回到 returnTo 指向的页面。 */
export const loginUrl = (returnTo = '/') => `${apiBase}/auth/github?redirect=${encodeURIComponent(returnTo)}`
