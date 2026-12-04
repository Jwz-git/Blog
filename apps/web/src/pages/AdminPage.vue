<template>
  <div class="page">
    <div class="container admin">
      <PageHeader eyebrow="VPS · CONTROL PANEL" title="管理后台" description="查看互动数据，管理评论与用户。" />

      <p v-if="loading" class="admin-state">正在加载服务端数据…</p>
      <div v-else-if="loadError" class="admin-state is-error">
        <p>{{ loadError }}</p>
        <button type="button" class="btn btn--small" @click="reload">重试</button>
      </div>
      <p v-else-if="currentUser?.role !== 'admin'" class="admin-state">此页面仅对管理员开放。</p>

      <template v-else>
        <p v-if="notice" class="admin-notice" :class="{ 'is-error': notice.error }" role="status">{{ notice.text }}</p>

        <section class="stats" aria-label="数据概览">
          <article v-for="item in statItems" :key="item.key" class="stats__item">
            <strong>{{ item.value.toLocaleString('zh-CN') }}</strong>
            <span>{{ item.label }}</span>
          </article>
        </section>

        <section class="admin-section" aria-labelledby="comments-title">
          <header class="admin-section__head">
            <h2 id="comments-title">评论管理</h2>
            <div class="filters" role="group" aria-label="按状态筛选">
              <button
                v-for="option in statusFilters"
                :key="option.value"
                type="button"
                class="chip"
                :aria-pressed="statusFilter === option.value"
                @click="statusFilter = option.value"
              >
                {{ option.label }}<span class="chip__count">{{ countByStatus(option.value) }}</span>
              </button>
            </div>
          </header>

          <p v-if="!filteredComments.length" class="admin-empty">没有符合条件的评论。</p>
          <div v-else class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">用户</th>
                  <th scope="col">内容</th>
                  <th scope="col">文章</th>
                  <th scope="col">时间</th>
                  <th scope="col">状态</th>
                  <th scope="col"><span class="visually-hidden">操作</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in filteredComments" :key="item.id">
                  <td class="cell-user">
                    <span class="cell-user__inner">
                      <img v-if="item.author.avatarUrl" :src="item.author.avatarUrl" alt="" loading="lazy" />
                      <span>{{ item.author.login }}</span>
                    </span>
                  </td>
                  <td class="cell-body" :class="{ 'is-removed': isRemoved(item) }">{{ bodyText(item) }}</td>
                  <td class="cell-article">
                    <RouterLink :to="`/articles/${item.articleSlug}`">{{ articleTitle(item.articleSlug) }}</RouterLink>
                  </td>
                  <td class="cell-time">
                    <time :datetime="item.createdAt" :title="exactTime(item.createdAt)">{{ relativeTime(item.createdAt) }}</time>
                  </td>
                  <td>
                    <span class="status" :class="`status--${item.status}`">{{ statusLabels[item.status] || item.status }}</span>
                  </td>
                  <td class="cell-actions">
                    <button
                      v-if="item.status !== 'visible' && !isRemoved(item)"
                      type="button"
                      :disabled="busy === item.id"
                      @click="moderate(item, 'visible')"
                    >
                      恢复显示
                    </button>
                    <button v-if="item.status === 'visible'" type="button" :disabled="busy === item.id" @click="moderate(item, 'hidden')">
                      隐藏
                    </button>
                    <button
                      v-if="item.status !== 'deleted'"
                      type="button"
                      class="is-danger"
                      :disabled="busy === item.id"
                      @click="moderate(item, 'deleted')"
                    >
                      删除
                    </button>
                    <button v-else type="button" class="is-danger" :disabled="busy === item.id" @click="destroy(item)">
                      彻底删除
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="admin-hint">
            「删除」后读者将看不到这条评论，之后仍可恢复；作者自己删除的评论内容已清除，只能彻底删除。「彻底删除」会从数据库中移除且无法恢复，它的回复会保留为独立评论。最多显示最近
            200 条。
          </p>
        </section>

        <section class="admin-section" aria-labelledby="users-title">
          <header class="admin-section__head">
            <h2 id="users-title">用户管理</h2>
            <span class="admin-section__meta">共 {{ users.length }} 位用户</span>
          </header>
          <ul class="users">
            <li v-for="user in users" :key="user.id" class="user" :class="{ 'is-banned': user.bannedAt }">
              <img v-if="user.avatarUrl" :src="user.avatarUrl" alt="" loading="lazy" />
              <div class="user__info">
                <strong>
                  {{ user.login }}
                  <span v-if="user.role === 'admin'" class="user__role">管理员</span>
                </strong>
                <small>
                  {{ formatJoin(user.createdAt) }} 加入
                  <template v-if="user.bannedAt"> · {{ relativeTime(user.bannedAt) }} 被封禁</template>
                </small>
              </div>
              <button
                v-if="user.bannedAt"
                type="button"
                class="btn btn--small"
                :disabled="busy === user.id"
                @click="unban(user)"
              >
                解除封禁
              </button>
              <button
                v-else-if="user.role !== 'admin'"
                type="button"
                class="btn btn--small btn--danger"
                :disabled="busy === user.id"
                @click="ban(user)"
              >
                封禁
              </button>
            </li>
          </ul>
        </section>
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import PageHeader from '../components/PageHeader.vue'
import { currentUser, loadSession } from '../composables/useSession.js'
import { publishedArticles } from '../composables/useManagedArticles.js'
import { apiRequest, errorMessage } from '../utils/api.js'
import { exactTime, relativeTime } from '../utils/format.js'

const loading = ref(true)
const loadError = ref('')
const overview = ref({})
const comments = ref([])
const users = ref([])
const busy = ref('')
const notice = ref(null)
const statusFilter = ref('all')

const statLabels = { users: '注册用户', comments: '可见评论', likes: '累计点赞', views: '阅读次数' }
const statusLabels = { visible: '显示中', hidden: '已隐藏', deleted: '已删除' }
const moderationMessages = { visible: '评论已恢复显示', hidden: '评论已隐藏', deleted: '评论已删除，读者将看不到它' }
const statusFilters = [
  { value: 'all', label: '全部' },
  { value: 'visible', label: '显示中' },
  { value: 'hidden', label: '已隐藏' },
  { value: 'deleted', label: '已删除' }
]

const statItems = computed(() =>
  Object.entries(statLabels).map(([key, label]) => ({ key, label, value: Number(overview.value[key] || 0) }))
)
const countByStatus = status =>
  status === 'all' ? comments.value.length : comments.value.filter(item => item.status === status).length
const filteredComments = computed(() =>
  statusFilter.value === 'all' ? comments.value : comments.value.filter(item => item.status === statusFilter.value)
)

const titles = computed(() => new Map(publishedArticles.value.map(article => [article.slug, article.title])))
const articleTitle = slug => titles.value.get(slug) || slug
const formatJoin = value => new Date(value).toLocaleDateString('zh-CN')
// 作者删除评论时，服务端会把正文替换成 [deleted]
const isRemoved = item => item.status === 'deleted' && item.body === '[deleted]'
const bodyText = item => (isRemoved(item) ? '作者已删除，内容已清除' : item.body)

let noticeTimer = 0
function flash(text, error = false) {
  notice.value = { text, error }
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = null), 3000)
}

async function reload() {
  loading.value = true
  loadError.value = ''
  try {
    await loadSession(true)
    if (currentUser.value?.role !== 'admin') return
    ;[overview.value, comments.value, users.value] = await Promise.all([
      apiRequest('/admin/overview'),
      apiRequest('/admin/comments'),
      apiRequest('/admin/users')
    ])
  } catch (error) {
    loadError.value = errorMessage(error, '数据加载失败')
  } finally {
    loading.value = false
  }
}

/** 执行一次管理操作：期间禁用对应按钮，完成后给出提示。 */
async function run(id, action, success) {
  busy.value = id
  try {
    await action()
    flash(success)
  } catch (error) {
    flash(errorMessage(error), true)
  } finally {
    busy.value = ''
  }
}

const moderate = (item, status) =>
  run(
    item.id,
    async () => {
      await apiRequest(`/admin/comments/${item.id}/moderation`, { method: 'PATCH', body: { status } })
      if ((item.status === 'visible') !== (status === 'visible')) {
        overview.value = { ...overview.value, comments: overview.value.comments + (status === 'visible' ? 1 : -1) }
      }
      item.status = status
    },
    moderationMessages[status]
  )

function destroy(item) {
  if (!confirm(`彻底删除 ${item.author.login} 的这条评论？此操作无法恢复。`)) return
  run(
    item.id,
    async () => {
      await apiRequest(`/admin/comments/${item.id}`, { method: 'DELETE' })
      comments.value = comments.value.filter(comment => comment.id !== item.id)
    },
    '评论已彻底删除'
  )
}

function ban(user) {
  if (!confirm(`封禁 ${user.login}？封禁后对方将无法评论和点赞。`)) return
  run(
    user.id,
    async () => {
      await apiRequest(`/admin/users/${user.id}/ban`, { method: 'POST' })
      user.bannedAt = new Date().toISOString()
    },
    `已封禁 ${user.login}`
  )
}

const unban = user =>
  run(
    user.id,
    async () => {
      await apiRequest(`/admin/users/${user.id}/ban`, { method: 'DELETE' })
      user.bannedAt = null
    },
    `已解除 ${user.login} 的封禁`
  )

onMounted(reload)
onUnmounted(() => clearTimeout(noticeTimer))
</script>

<style scoped>
.admin-state {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 24px;
  color: var(--text-secondary);
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.admin-state p {
  margin: 0;
}

.admin-state.is-error {
  color: var(--danger);
}

.admin-notice {
  position: sticky;
  top: calc(var(--nav-height) + 12px);
  z-index: 5;
  margin-bottom: 16px;
  padding: 10px 16px;
  font-size: 0.86rem;
  color: var(--success);
  background: var(--bg-elevated);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-sm);
}

.admin-notice.is-error {
  color: var(--danger);
}

.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.stats__item {
  display: grid;
  gap: 4px;
  padding: 20px 22px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.stats__item strong {
  font: 600 2rem/1.1 var(--font-serif);
  color: var(--accent);
}

.stats__item span {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.admin-section {
  margin-top: 48px;
}

.admin-section__head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 20px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.admin-section__head h2 {
  font-size: 1.35rem;
}

.admin-section__meta {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.admin-empty {
  padding: 28px;
  font-size: 0.88rem;
  color: var(--text-muted);
  text-align: center;
  border: 1px dashed var(--border-primary);
  border-radius: var(--radius-md);
}

.admin-hint {
  margin: 10px 0 0;
  font-size: 0.76rem;
  color: var(--text-muted);
}

.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

table {
  width: 100%;
  font-size: 0.82rem;
  background: var(--bg-surface);
  border-collapse: collapse;
}

th,
td {
  padding: 12px 14px;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid var(--border-subtle);
}

th {
  font-size: 0.74rem;
  font-weight: 500;
  color: var(--text-muted);
  white-space: nowrap;
  background: var(--bg-elevated);
}

tbody tr:last-child td {
  border-bottom: 0;
}

/* 单元格本身保持 table-cell，否则边框和行高会与同一行的其他单元格错开 */
.cell-user {
  white-space: nowrap;
}

.cell-user__inner {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}

.cell-user img {
  width: 26px;
  height: 26px;
  border-radius: 50%;
}

.cell-body {
  min-width: 240px;
  max-width: 460px;
  color: var(--text-secondary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.cell-body.is-removed {
  font-style: italic;
  color: var(--text-muted);
  white-space: normal;
}

.cell-article {
  min-width: 120px;
}

.cell-article a {
  color: var(--text-secondary);
  text-decoration: underline;
  text-decoration-color: var(--border-primary);
  text-underline-offset: 3px;
}

.cell-time {
  color: var(--text-muted);
  white-space: nowrap;
}

.status {
  padding: 1px 8px;
  font-size: 0.72rem;
  white-space: nowrap;
  border-radius: var(--radius-pill);
}

.status--visible {
  color: var(--success);
  background: color-mix(in srgb, var(--success) 14%, transparent);
}

.status--hidden {
  color: var(--text-muted);
  background: var(--bg-elevated);
}

.status--deleted {
  color: var(--danger);
  background: var(--danger-muted);
}

.cell-actions {
  white-space: nowrap;
}

.cell-actions button {
  margin: 0 2px 4px 0;
  padding: 3px 9px;
  font-size: 0.74rem;
  color: var(--text-secondary);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-xs);
}

.cell-actions button:hover:not(:disabled) {
  color: var(--accent);
  border-color: var(--accent-border);
}

.cell-actions .is-danger:hover:not(:disabled) {
  color: var(--danger);
  border-color: var(--danger);
}

.users {
  display: grid;
  gap: 8px;
}

.user {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 12px 14px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
}

.user.is-banned {
  border-style: dashed;
}

.user img {
  width: 36px;
  height: 36px;
  border-radius: 50%;
}

.user.is-banned img {
  filter: grayscale(1);
  opacity: 0.6;
}

.user__info {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
}

.user__info strong {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 0.9rem;
  font-weight: 500;
}

.user__role {
  padding: 0 6px;
  font-size: 0.68rem;
  font-weight: 400;
  color: var(--accent);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-xs);
}

.user__info small {
  font-size: 0.74rem;
  color: var(--text-muted);
}

@media (width <= 760px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
