<template>
  <section id="comments" v-reveal class="comments" aria-labelledby="comments-title">
    <h2 id="comments-title" class="comments__title">
      评论
      <span v-if="comments.length" class="comments__count">{{ comments.length }}</span>
    </h2>

    <p v-if="sessionLoading" class="comments__state">正在确认登录状态…</p>
    <div v-else-if="!currentUser" class="comments__login">
      <p>使用 GitHub 账号登录后即可参与讨论，评论会显示你的 GitHub 头像和用户名。</p>
      <a class="btn btn--primary" :href="loginHref">
        <AppIcon name="github" :size="16" />
        使用 GitHub 登录
      </a>
    </div>

    <form v-else class="comment-form" @submit.prevent="submit">
      <div v-if="replyTo" class="comment-form__reply">
        <span>
          回复 <strong>@{{ replyTo.author.login }}</strong>
        </span>
        <button type="button" @click="replyTo = null">取消回复</button>
      </div>
      <label class="visually-hidden" for="comment-input">
        {{ replyTo ? `回复 @${replyTo.author.login}` : '写评论' }}
      </label>
      <textarea
        id="comment-input"
        ref="input"
        v-model="draft"
        maxlength="2000"
        rows="4"
        :placeholder="replyTo ? `回复 @${replyTo.author.login}…` : '说点什么吧，友善的交流更让人开心～'"
        @keydown.enter.ctrl.prevent="submit"
        @keydown.enter.meta.prevent="submit"
      ></textarea>
      <div class="comment-form__footer">
        <span class="comment-form__hint">纯文本，Ctrl / ⌘ + Enter 发送</span>
        <span class="comment-form__counter" :class="{ 'is-near': draft.length > 1800 }">{{ draft.length }} / 2000</span>
        <button type="submit" class="btn btn--accent" :disabled="!draft.trim() || submitting">
          {{ submitting ? '发送中…' : replyTo ? '发布回复' : '发布评论' }}
        </button>
      </div>
      <p v-if="formError" class="comments__error" role="alert">{{ formError }}</p>
    </form>

    <p v-if="loading" class="comments__state">正在加载评论…</p>
    <p v-else-if="loadError" class="comments__state">
      评论加载失败。
      <button type="button" class="comments__retry" @click="load">重试</button>
    </p>
    <p v-else-if="!threads.length" class="comments__state">还没有评论，来留下第一条吧。</p>
    <ol v-else class="comment-list">
      <CommentItem
        v-for="item in threads"
        :key="item.comment.id"
        v-model:draft="editDraft"
        :comment="item.comment"
        :parent="item.parent"
        :depth="item.depth"
        :can-reply="Boolean(currentUser)"
        :can-edit="item.comment.author.id === currentUser?.id"
        :can-delete="item.comment.author.id === currentUser?.id || currentUser?.role === 'admin'"
        :editing="editingId === item.comment.id"
        :saving="savingEdit"
        @reply="startReply(item.comment)"
        @edit="startEdit(item.comment)"
        @cancel="editingId = ''"
        @save="saveEdit(item.comment)"
        @remove="remove(item.comment)"
      />
    </ol>
    <p v-if="listError" class="comments__error" role="alert">{{ listError }}</p>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from '../AppIcon.vue'
import CommentItem from './CommentItem.vue'
import { currentUser, sessionLoading } from '../../composables/useSession.js'
import { apiRequest, errorMessage, loginUrl } from '../../utils/api.js'

const props = defineProps({ slug: { type: String, required: true } })

const route = useRoute()
const input = ref(null)
const comments = ref([])
const loading = ref(false)
const loadError = ref(false)
const draft = ref('')
const replyTo = ref(null)
const submitting = ref(false)
const formError = ref('')
const editingId = ref('')
const editDraft = ref('')
const savingEdit = ref(false)
const listError = ref('')

const loginHref = computed(() => loginUrl(`${route.path}#comments`))
const commentsPath = computed(() => `/articles/${encodeURIComponent(props.slug)}/comments`)

/** 把扁平的评论列表整理成「父评论 + 其回复」的顺序，回复统一缩进一层。 */
const threads = computed(() => {
  const byId = new Map(comments.value.map(comment => [comment.id, comment]))
  const children = new Map()
  const roots = []
  for (const comment of comments.value) {
    if (comment.parentId && byId.has(comment.parentId)) {
      children.set(comment.parentId, [...(children.get(comment.parentId) || []), comment])
    } else {
      roots.push(comment)
    }
  }
  const result = []
  const append = (comment, depth) => {
    result.push({ comment, depth, parent: comment.parentId ? byId.get(comment.parentId) || null : null })
    for (const child of children.get(comment.id) || []) append(child, depth + 1)
  }
  roots.forEach(comment => append(comment, 0))
  return result
})

async function load() {
  loading.value = true
  loadError.value = false
  try {
    comments.value = (await apiRequest(commentsPath.value)) || []
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

async function submit() {
  const body = draft.value.trim()
  if (!body || submitting.value) return
  submitting.value = true
  formError.value = ''
  try {
    await apiRequest(commentsPath.value, { method: 'POST', body: { body, parentId: replyTo.value?.id || null } })
    draft.value = ''
    replyTo.value = null
    await load()
  } catch (reason) {
    formError.value = errorMessage(reason, '评论发布失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

async function startReply(comment) {
  replyTo.value = comment
  formError.value = ''
  await nextTick()
  input.value?.focus({ preventScroll: true })
  input.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function startEdit(comment) {
  editingId.value = comment.id
  editDraft.value = comment.body
  listError.value = ''
}

async function saveEdit(comment) {
  const body = editDraft.value.trim()
  if (!body || savingEdit.value) return
  savingEdit.value = true
  listError.value = ''
  try {
    await apiRequest(`/comments/${comment.id}`, { method: 'PATCH', body: { body } })
    comments.value = comments.value.map(item =>
      item.id === comment.id ? { ...item, body, updatedAt: new Date().toISOString() } : item
    )
    editingId.value = ''
  } catch (reason) {
    listError.value = errorMessage(reason, '保存失败，请稍后重试')
  } finally {
    savingEdit.value = false
  }
}

async function remove(comment) {
  if (!confirm('确定删除这条评论吗？删除后无法恢复。')) return
  listError.value = ''
  try {
    await apiRequest(`/comments/${comment.id}`, { method: 'DELETE' })
    if (replyTo.value?.id === comment.id) replyTo.value = null
    await load()
  } catch (reason) {
    listError.value = errorMessage(reason, '删除失败，请稍后重试')
  }
}

watch(
  () => props.slug,
  () => {
    draft.value = ''
    replyTo.value = null
    editingId.value = ''
    load()
  },
  { immediate: true }
)
</script>

<style scoped>
.comments__title {
  display: flex;
  gap: 10px;
  align-items: baseline;
  margin-bottom: 20px;
  font-size: 1.4rem;
}

.comments__count {
  font: 0.8rem var(--font-mono);
  color: var(--text-muted);
}

.comments__login {
  display: flex;
  flex-wrap: wrap;
  gap: 14px 24px;
  align-items: center;
  justify-content: space-between;
  padding: 20px 22px;
  background: var(--bg-surface);
  border: 1px dashed var(--border-primary);
  border-radius: var(--radius-md);
}

.comments__login p {
  max-width: 460px;
  margin: 0;
  font-size: 0.88rem;
}

.comment-form textarea {
  display: block;
  width: 100%;
  min-height: 112px;
  padding: 14px 16px;
  line-height: 1.7;
  resize: vertical;
  background: var(--bg-surface);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  transition: border-color var(--transition-fast);
}

.comment-form textarea:focus {
  border-color: var(--accent-border);
  outline: none;
}

.comment-form__reply {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  padding: 8px 12px;
  font-size: 0.84rem;
  color: var(--text-secondary);
  background: var(--accent-muted);
  border-radius: var(--radius-sm);
}

.comment-form__reply strong {
  color: var(--accent);
}

.comment-form__reply button {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.comment-form__reply button:hover {
  color: var(--text-primary);
}

.comment-form__footer {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  margin-top: 10px;
}

.comment-form__hint {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.comment-form__counter {
  margin-left: auto;
  font: 0.74rem var(--font-mono);
  color: var(--text-muted);
}

.comment-form__counter.is-near {
  color: var(--danger);
}

.comments__state {
  padding: 28px 0;
  font-size: 0.9rem;
  color: var(--text-muted);
}

.comments__retry {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.comments__error {
  margin: 10px 0 0;
  font-size: 0.84rem;
  color: var(--danger);
}

.comment-list {
  margin-top: 12px;
}
</style>
