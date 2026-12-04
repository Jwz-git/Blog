/** 请求参数的校验与清理。校验失败时抛出 HttpError，由统一的错误处理返回 { error: code }。 */

export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string
  ) {
    super(code)
    this.name = 'HttpError'
  }
}

/** 与 packages/content 中的 slug 规则一致（tests/api.test.js 会核对两者）。 */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SLUG_MAX_LENGTH = 100

export const COMMENT_MAX_LENGTH = 2000
/** 作者删除评论时，正文会被替换成这个占位内容 */
export const REMOVED_COMMENT_BODY = '[deleted]'

export const COMMENT_STATUSES = ['visible', 'hidden', 'deleted'] as const
export type CommentStatus = (typeof COMMENT_STATUSES)[number]

export function parseSlug(value: unknown): string {
  if (typeof value !== 'string' || value.length > SLUG_MAX_LENGTH || !SLUG_PATTERN.test(value)) {
    throw new HttpError(400, 'invalid_slug')
  }
  return value
}

/** 数据库 id 是 BIGINT。返回规范的十进制字符串；不是正整数时返回 null。 */
export function parseId(value: unknown): string | null {
  const text = typeof value === 'number' ? String(value) : value
  return typeof text === 'string' && /^[1-9]\d{0,17}$/.test(text) ? text : null
}

/** 路径里的 id 不合法时，按「内容不存在」处理。 */
export function requireId(value: unknown): string {
  const id = parseId(value)
  if (!id) throw new HttpError(404, 'not_found')
  return id
}

/** 评论按纯文本保存和展示：统一换行符，去掉控制字符（保留换行和制表符）和首尾空白。 */
export function parseCommentBody(value: unknown): string {
  const body =
    typeof value === 'string'
      ? value
          .replace(/\r\n?/g, '\n')
          .replace(/[^\P{Cc}\n\t]/gu, '')
          .trim()
      : ''
  if (!body || body.length > COMMENT_MAX_LENGTH) throw new HttpError(400, 'invalid_comment')
  return body
}

/** 回复的父评论 id：没有时返回 null，格式不对时视为父评论不存在。 */
export function parseParentId(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null
  const id = parseId(value)
  if (!id) throw new HttpError(400, 'invalid_parent_comment')
  return id
}

export function parseCommentStatus(value: unknown): CommentStatus {
  const status = COMMENT_STATUSES.find(item => item === value)
  if (!status) throw new HttpError(400, 'invalid_status')
  return status
}

/**
 * 登录完成后要跳回的站内路径。只接受以 / 开头、解析后仍在本站的路径，
 * 挡住 //evil.com、/\evil.com、/<Tab>/evil.com 这类开放重定向；其他情况一律回到首页。
 */
export function safeRedirectPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.length > 2000) return '/'
  const base = 'http://redirect.invalid'
  try {
    const url = new URL(value, base)
    return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : '/'
  } catch {
    return '/'
  }
}
