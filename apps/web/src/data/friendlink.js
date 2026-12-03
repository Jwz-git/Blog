import { assetUrl } from '../utils/assets.js'

/** 友链列表。头像放在 apps/web/public/image 下，也可以直接填写外部图片地址。 */
export const friendLinks = [
  {
    name: "ℱluorine's Blog",
    url: 'https://lemoon1206.github.io',
    description: '技术笔记 | 学习感悟 | 心得分享',
    avatar: assetUrl('/image/ℱluorine.jpg')
  },
  {
    name: "Away's Blog",
    url: 'https://awayfield.top/#/',
    description: '后端开发 | 交互设计 | 技术漫谈',
    avatar: assetUrl('/image/Away.jpg')
  },
  {
    name: "Reyar's Blog",
    url: 'https://reyar.top/',
    description: '音乐制作 | 游戏开发 | 学习记录',
    avatar: assetUrl('/image/Reyar.webp')
  }
]
