import { assetUrl } from '../utils/assets.js'

/** 站点的基础信息：页面标题、SEO、页脚与友链页的「本站信息」都从这里读取。 */
export const site = {
  name: "Jwz's Blog",
  author: 'Jwz',
  description: 'Jwz 的个人博客，记录编程学习中的技术笔记，也写写生活里的随笔。',
  tagline: '技术笔记与生活随笔',
  since: 2025,
  avatar: '/image/avatar.jpg',
  repository: 'https://github.com/Jwz-git/Blog'
}

/** 社交主页，按展示顺序排列；icon 对应 AppIcon 中的图标名。 */
export const socialLinks = [
  { label: 'GitHub', icon: 'github', url: 'https://github.com/Jwz-git' },
  { label: 'bilibili', icon: 'bilibili', url: 'https://space.bilibili.com/454733262' }
]

export const pageTitle = title => (title ? `${title} · ${site.name}` : site.name)

/**
 * 站点的绝对地址（以 / 结尾）。
 * 构建时可通过 VITE_SITE_URL 指定；否则使用当前访问的域名加上部署子路径。
 */
export const siteUrl = () => {
  const configured = import.meta.env.VITE_SITE_URL
  const base = configured || `${location.origin}${import.meta.env.BASE_URL}`
  return base.endsWith('/') ? base : `${base}/`
}

export const absoluteUrl = path => new URL(String(path).replace(/^\//, ''), siteUrl()).href

export const rssUrl = assetUrl('/rss.xml')
