/** 2026-02-28 → 2026.02.28 */
export const formatDate = date => String(date || '').replaceAll('-', '.')

/** 文章的阅读信息，例如「约 2 分钟 · 591 字」。 */
export const readingInfo = article => {
  const parts = []
  if (article?.readingMinutes) parts.push(`约 ${article.readingMinutes} 分钟`)
  if (article?.words) parts.push(`${article.words.toLocaleString('zh-CN')} 字`)
  return parts.join(' · ')
}

const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long', timeStyle: 'short' })
const monthDayFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
})
const fullDateFormatter = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' })

/** 完整的本地时间，用于 title 提示。 */
export const exactTime = value => dateTimeFormatter.format(new Date(value))

/** 相对时间：刚刚 / 5 分钟前 / 3 小时前 / 2 月 3 日 14:00 / 2025/2/3 */
export const relativeTime = (value, now = Date.now()) => {
  const date = new Date(value)
  const seconds = Math.max(0, Math.floor((now - date.getTime()) / 1000))
  if (seconds < 60) return '刚刚'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} 小时前`
  if (seconds < 86400 * 7) return `${Math.floor(seconds / 86400)} 天前`
  if (date.getFullYear() === new Date(now).getFullYear()) return monthDayFormatter.format(date)
  return fullDateFormatter.format(date)
}

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 把文本按搜索词切分成片段，用于高亮匹配部分（不使用 v-html，避免注入）。 */
export function splitHighlight(text, terms = []) {
  const value = String(text ?? '')
  const needles = [...new Set(terms.filter(Boolean))].sort((a, b) => b.length - a.length)
  if (!needles.length || !value) return [{ text: value, match: false }]
  const parts = []
  let last = 0
  for (const found of value.matchAll(new RegExp(needles.map(escapeRegExp).join('|'), 'gi'))) {
    if (found.index > last) parts.push({ text: value.slice(last, found.index), match: false })
    parts.push({ text: found[0], match: true })
    last = found.index + found[0].length
  }
  if (last < value.length) parts.push({ text: value.slice(last), match: false })
  return parts
}
