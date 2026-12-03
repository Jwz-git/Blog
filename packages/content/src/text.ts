/**
 * 与运行环境无关的文本工具：构建脚本和浏览器（写作台）共用，保证字数、摘要的计算方式一致。
 */
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" }

/** Markdown → 纯文本，用于摘要、全文搜索和字数统计。 */
export function plainText(markdown: string): string {
  return String(markdown)
    .replace(/\r\n?/g, '\n')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:emsp|ensp|nbsp|thinsp);/gi, ' ')
    .replace(/&(?:amp|lt|gt|quot|apos);/gi, entity => ENTITIES[entity.toLowerCase()] || ' ')
    .replace(/&#(?:x[0-9a-f]+|\d+);/gi, ' ')
    .replace(/[#>*_~|=-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 字数：去掉空白后的字符数（中文按字计）。 */
export const countWords = (text: string): number => text.replace(/\s/g, '').length

/** 按每分钟 400 字估算阅读时长，至少 1 分钟。 */
export const readingMinutes = (words: number): number => Math.max(1, Math.ceil(words / 400))

/** 截取摘要，超出长度时以省略号结尾。 */
export const excerpt = (text: string, length = 140): string =>
  text.length > length ? `${text.slice(0, length).trimEnd()}…` : text
