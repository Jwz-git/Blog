import { createRouter, createWebHistory } from 'vue-router'
import { serverFeaturesEnabled } from './config/server.js'
import { loadSession } from './composables/useSession.js'

/** 写作台与管理后台只在 VPS 部署中存在。 */
const serverRoutes = serverFeaturesEnabled
  ? [
      {
        path: '/write',
        name: 'Write',
        component: () => import('./pages/WritePage.vue'),
        meta: { title: '写作', requiresAdmin: true, noindex: true, fullWidth: true }
      },
      {
        path: '/admin',
        name: 'Admin',
        component: () => import('./pages/AdminPage.vue'),
        meta: { title: '管理后台', requiresAdmin: true, noindex: true }
      }
    ]
  : []

const routes = [
  {
    path: '/',
    name: 'Home',
    component: () => import('./pages/HomePage.vue'),
    meta: { fullTitle: "Jwz's Blog · 技术笔记与生活随笔" }
  },
  {
    path: '/articles',
    name: 'ArticleList',
    component: () => import('./pages/ArticleListPage.vue'),
    meta: { title: '文章', description: '全部文章：按分类、年份和标签筛选，或直接搜索标题与正文。' }
  },
  {
    path: '/articles/:slug',
    name: 'ArticleDetail',
    component: () => import('./pages/ArticleDetailPage.vue'),
    props: true
  },
  {
    path: '/friendlink',
    name: 'FriendLink',
    component: () => import('./pages/FriendLinksPage.vue'),
    meta: { title: '友链', description: '朋友们的博客，以及交换友链的方式。' }
  },
  {
    path: '/about',
    name: 'About',
    component: () => import('./pages/AboutPage.vue'),
    meta: { title: '关于', description: '关于 Jwz，以及这个博客的来历。' }
  },
  ...serverRoutes,
  // 兼容旧链接：标签、分类、系列页统一跳转到带筛选条件的文章列表
  { path: '/tags/:value', redirect: to => ({ path: '/articles', query: { tag: to.params.value } }) },
  { path: '/categories/:value', redirect: to => ({ path: '/articles', query: { type: to.params.value } }) },
  { path: '/series/:value', redirect: to => ({ path: '/articles', query: { series: to.params.value } }) },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('./pages/NotFoundPage.vue'),
    meta: { title: '页面未找到', noindex: true }
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 80, behavior: 'smooth' }
    // 同一页面内只改查询参数（搜索、筛选、翻页）时保持当前位置
    if (to.path === from.path) return false
    return { top: 0 }
  }
})

router.beforeEach(async to => {
  if (!to.meta.requiresAdmin) return true
  if (import.meta.env.DEV) return true
  const user = await loadSession()
  return user?.role === 'admin' ? true : { name: 'Home' }
})

export default router
