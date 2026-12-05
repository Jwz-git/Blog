<template>
  <div class="studio">
    <header class="studio-bar">
      <div class="studio-bar__title">
        <p class="eyebrow">WRITING STUDIO</p>
        <strong>{{ form.title || '未命名文章' }}</strong>
      </div>

      <div class="studio-bar__panels" role="group" aria-label="面板">
        <button type="button" class="bar-btn" :aria-pressed="showList" @click="showList = !showList">文章列表</button>
        <button type="button" class="bar-btn" :aria-pressed="showSettings" @click="showSettings = !showSettings">
          文章设置
        </button>
      </div>

      <div class="studio-bar__actions">
        <span class="save-state" role="status" :class="{ 'is-dirty': dirty }">{{ message || status }}</span>
        <button v-if="canRevert" type="button" class="bar-btn" @click="confirmRevert">恢复仓库版本</button>
        <button type="button" class="bar-btn" :title="exportTitle" @click="copyMarkdown">
          <AppIcon name="copy" :size="14" />
          复制 Markdown
        </button>
        <button type="button" class="bar-btn" :title="exportTitle" @click="exportPackage">
          <AppIcon name="download" :size="14" />
          {{ current?.status === 'draft' ? '导出草稿' : '导出上线包' }}
        </button>
        <span class="studio-bar__divider" aria-hidden="true"></span>
        <button type="button" class="bar-btn" @click="create">
          <AppIcon name="plus" :size="14" />
          新建
        </button>
        <button type="button" class="bar-btn" title="保存（Ctrl+S）" @click="saveNow">保存</button>
        <button
          v-if="current?.status === 'draft'"
          type="button"
          class="bar-btn bar-btn--accent"
          title="在当前浏览器发布，之后可导出上线包"
          @click="publishNow"
        >
          本地发布
        </button>
        <button v-else type="button" class="bar-btn" @click="unpublish">撤回为草稿</button>
      </div>
    </header>

    <div class="studio-body" :class="{ 'no-list': !showList, 'no-settings': !showSettings }">
      <DraftList
        v-show="showList"
        class="studio-panel"
        :records="visible"
        :trashed="trashed"
        :current-id="current?.id"
        @open="open"
        @trash="confirmTrash"
        @restore="restore"
        @purge="confirmPurge"
        @empty-trash="confirmEmptyTrash"
        @preview="trashPreview = $event"
        @reorder="reorder"
      />

      <ArticleSettings
        v-show="showSettings"
        v-model:form="form"
        v-model:tags="tagsText"
        class="studio-panel"
        :images="images.body"
        :cover-file="images.cover"
        :slug-error="slugError"
        @title-input="syncSlugFromTitle"
        @slug-input="markSlugEdited"
        @add-images="addImages"
        @insert-image="insertImage"
        @rename-image="promptRenameImage"
        @remove-image="removeImage"
        @set-cover="setCover"
        @rename-cover="promptRenameCover"
        @clear-cover="clearCover"
      />

      <main class="studio-panel editor-panel">
        <div class="editor-tabs" role="tablist" aria-label="编辑与预览">
          <button type="button" role="tab" :aria-selected="tab === 'edit'" @click="tab = 'edit'">编辑</button>
          <button type="button" role="tab" :aria-selected="tab === 'preview'" @click="tab = 'preview'">预览</button>
          <span class="editor-tabs__stats">{{ stats.words.toLocaleString('zh-CN') }} 字 · 约 {{ stats.minutes }} 分钟</span>
        </div>
        <div class="editor-split">
          <MarkdownEditor
            ref="editor"
            v-model="form.body"
            :class="{ 'is-hidden-mobile': tab !== 'edit' }"
            @files="onEditorFiles"
          />
          <section class="preview-pane" :class="{ 'is-hidden-mobile': tab !== 'preview' }" aria-label="预览">
            <article class="preview-article">
              <div class="preview-meta">
                <TypeBadge :type="form.type" />
                <time>{{ formatDate(form.date) }}</time>
              </div>
              <h1>{{ form.title || '未命名文章' }}</h1>
              <ul v-if="previewTags.length" class="preview-tags">
                <li v-for="tag in previewTags" :key="tag" class="tag"># {{ tag }}</li>
              </ul>
              <ArticleBody :html="rendered.html" />
            </article>
          </section>
        </div>
      </main>
    </div>

    <Teleport to="body">
      <div
        v-if="trashPreview"
        class="trash-preview-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="已删除文章预览"
        @click="trashPreview = null"
        @keydown.esc="trashPreview = null"
      >
        <section class="trash-preview" @click.stop>
          <header>
            <div>
              <TypeBadge :type="trashPreview.content.type" />
              <time>{{ formatDate(trashPreview.content.date) }}</time>
            </div>
            <button ref="previewClose" type="button" aria-label="关闭预览" @click="trashPreview = null">
              <AppIcon name="close" :size="18" />
            </button>
          </header>
          <h1>{{ trashPreview.content.title || '未命名文章' }}</h1>
          <div class="article-content" v-html="trashPreviewHtml"></div>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { countWords, plainText, readingMinutes } from '@jwz/content/text'
import AppIcon from '../components/AppIcon.vue'
import TypeBadge from '../components/TypeBadge.vue'
import ArticleBody from '../components/article/ArticleBody.vue'
import DraftList from '../components/studio/DraftList.vue'
import ArticleSettings from '../components/studio/ArticleSettings.vue'
import MarkdownEditor from '../components/studio/MarkdownEditor.vue'
import { parseTags, useStudio } from '../composables/useStudio.js'
import { useMarkdown } from '../composables/useMarkdown.js'
import { isStaticRecord } from '../composables/useManagedArticles.js'
import { articleSource, downloadArticlePackage } from '../utils/articleFile.js'
import { copyText } from '../utils/clipboard.js'
import { formatDate } from '../utils/format.js'
import { renderMarkdown } from '../utils/markdown.js'

const {
  visible,
  trashed,
  current,
  form,
  tagsText,
  content,
  dirty,
  status,
  slugError,
  canRevert,
  images,
  imageFiles,
  syncSlugFromTitle,
  markSlugEdited,
  save,
  open,
  create,
  publish,
  unpublish,
  revertToRepository,
  commitBeforeLeave,
  trash,
  restore,
  purge,
  emptyTrash,
  reorder,
  addImages,
  renameImage,
  removeImage,
  setCover,
  renameCover,
  clearCover,
  resolveImage
} = useStudio()

/* ---------- 面板与提示 ---------- */
const PANELS_KEY = 'studio-panels'
const savedPanels = (() => {
  try {
    return JSON.parse(localStorage.getItem(PANELS_KEY)) || {}
  } catch {
    return {}
  }
})()
const showList = ref(savedPanels.list ?? true)
const showSettings = ref(savedPanels.settings ?? true)
watch([showList, showSettings], ([list, settings]) => localStorage.setItem(PANELS_KEY, JSON.stringify({ list, settings })))

const tab = ref('edit')
const editor = ref(null)
const message = ref('')
let messageTimer = 0
const flash = text => {
  message.value = text
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => (message.value = ''), 2400)
}

/* ---------- 预览 ---------- */
const rendered = useMarkdown(() => form.body, {
  resolveImage,
  // 本地图片读取完成或改名后，预览里的图片地址需要更新
  refreshOn: () => imageFiles.value.map(item => `${item.name}:${item.url}`).join('|')
})
const previewTags = computed(() => parseTags(tagsText.value))
const stats = computed(() => {
  const words = countWords(plainText(form.body))
  return { words, minutes: readingMinutes(words) }
})

const trashPreview = ref(null)
const previewClose = ref(null)
const trashPreviewHtml = computed(() => (trashPreview.value ? renderMarkdown(trashPreview.value.content.body).html : ''))
watch(trashPreview, async value => {
  if (!value) return
  await nextTick()
  previewClose.value?.focus()
})

/* ---------- 保存、发布与导出 ---------- */
const saveNow = () => save()
const exportTitle = computed(() =>
  current.value?.status === 'draft'
    ? '草稿会被生产构建跳过，先本地发布即可导出上线包'
    : '上线需要将文章和引用的图片一并提交到仓库'
)

function publishNow() {
  const problem = publish()
  if (problem) {
    showSettings.value = true
    alert(problem)
  }
}

function confirmRevert() {
  if (confirm('放弃本地修改，恢复为仓库中的版本？')) revertToRepository()
}

async function copyMarkdown() {
  const copied = await copyText(articleSource(current.value, content.value))
  flash(copied ? 'Markdown 已复制' : '复制失败')
}

async function exportPackage() {
  if (!form.title.trim()) {
    alert('请先填写标题再导出')
    return
  }
  try {
    const { images: count } = await downloadArticlePackage(current.value, content.value, imageFiles.value)
    flash(count ? `已导出（含 ${count} 张图片）` : '已导出')
  } catch (error) {
    console.error(error)
    flash('导出失败')
  }
}

/* ---------- 垃圾箱 ---------- */
const titleOf = record => record.content.title?.trim() || '未命名文章'

function confirmTrash(record) {
  if (confirm(`把《${titleOf(record)}》移入垃圾箱？之后可以在垃圾箱中恢复。`)) trash(record)
}

const purgeWarning = records =>
  records.some(isStaticRecord) ? '\n\n其中包含仓库中的文章：这里只会在当前浏览器中隐藏它，真正删除需要移除 content/articles 中的文件。' : ''

function confirmPurge(record) {
  if (confirm(`永久删除《${titleOf(record)}》？此操作无法撤销。${purgeWarning([record])}`)) purge(record)
}

function confirmEmptyTrash() {
  if (confirm(`永久删除垃圾箱中的 ${trashed.value.length} 篇文章？此操作无法撤销。${purgeWarning(trashed.value)}`)) {
    emptyTrash()
  }
}

/* ---------- 图片 ---------- */
const imageMarkdown = image => `![${image.name.replace(/\.[^.]+$/, '')}](/image/${image.name})`
const insertImage = image => editor.value?.insertAtCursor(imageMarkdown(image))

function onEditorFiles(files) {
  for (const image of addImages(files)) insertImage(image)
}

function promptRenameImage(image) {
  const problem = renameImage(image, prompt('输入新的图片文件名', image.name))
  if (problem) alert(problem)
}

function promptRenameCover() {
  const problem = renameCover(prompt('输入新的封面文件名', form.cover.split('/').pop()))
  if (problem) alert(problem)
}

/* ---------- 快捷键与离开提醒 ---------- */
function onKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
    event.preventDefault()
    save()
  }
}

onBeforeRouteLeave(() => {
  commitBeforeLeave()
  return true
})

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  clearTimeout(messageTimer)
})

// 切换文章时回到编辑页签
watch(
  () => current.value?.id,
  () => (tab.value = 'edit')
)

</script>

<style scoped>
.studio {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - var(--nav-height));
  min-height: 560px;
  padding: 0 clamp(12px, 2vw, 24px) 16px;
}

/* 顶部工具栏 */
.studio-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  padding: 12px 0;
}

.studio-bar__title {
  display: grid;
  flex: 1 1 200px;
  gap: 4px;
  min-width: 0;
}

.studio-bar__title strong {
  overflow: hidden;
  font: 600 1rem var(--font-serif);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.studio-bar__panels,
.studio-bar__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.studio-bar__divider {
  width: 1px;
  height: 20px;
  margin: 0 4px;
  background: var(--border-subtle);
}

.bar-btn {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  min-height: 34px;
  padding: 6px 12px;
  font-size: 0.8rem;
  color: var(--text-secondary);
  white-space: nowrap;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  transition:
    color var(--transition-fast),
    border-color var(--transition-fast),
    background-color var(--transition-fast);
}

.bar-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-primary);
}

.bar-btn[aria-pressed='true'] {
  color: var(--accent);
  background: var(--accent-muted);
  border-color: var(--accent-border);
}

.bar-btn--accent {
  color: var(--accent-contrast);
  background: var(--accent);
  border-color: var(--accent);
}

.bar-btn--accent:hover {
  color: var(--accent-contrast);
  background: var(--accent-hover);
  border-color: var(--accent-hover);
}

.save-state {
  min-width: 72px;
  margin-right: 4px;
  font: 0.72rem var(--font-mono);
  color: var(--text-muted);
  text-align: right;
}

.save-state.is-dirty {
  color: var(--accent);
}

/* 三栏布局 */
.studio-body {
  display: grid;
  flex: 1;
  grid-template-columns: 236px 288px minmax(0, 1fr);
  gap: 12px;
  min-height: 0;
}

.studio-body.no-list {
  grid-template-columns: 288px minmax(0, 1fr);
}

.studio-body.no-settings {
  grid-template-columns: 236px minmax(0, 1fr);
}

.studio-body.no-list.no-settings {
  grid-template-columns: minmax(0, 1fr);
}

.studio-panel {
  min-height: 0;
  background: var(--surface-glass-soft);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.editor-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.editor-tabs {
  display: flex;
  flex: 0 0 auto;
  gap: 4px;
  align-items: center;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border-subtle);
}

/* 宽屏同时显示编辑与预览，不需要切换 */
.editor-tabs button {
  display: none;
  padding: 5px 12px;
  font-size: 0.82rem;
  color: var(--text-muted);
  border-radius: var(--radius-sm);
}

.editor-tabs button[aria-selected='true'] {
  color: var(--accent);
  background: var(--accent-muted);
}

.editor-tabs__stats {
  margin-left: auto;
  font: 0.7rem var(--font-mono);
  color: var(--text-muted);
}

.editor-split {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  min-height: 0;
}

.editor-split > .markdown-editor {
  border-right: 1px solid var(--border-subtle);
}

.preview-pane {
  min-width: 0;
  padding: 28px clamp(20px, 3vw, 40px) 60px;
  overflow-y: auto;
}

.preview-article {
  max-width: 720px;
  margin: 0 auto;
}

.preview-meta {
  display: flex;
  gap: 12px;
  align-items: center;
  font: 0.72rem var(--font-mono);
  color: var(--text-muted);
}

.preview-article > h1 {
  margin: 14px 0 12px;
  font-size: 2rem;
  overflow-wrap: anywhere;
}

.preview-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 28px;
}

/* 已删除文章预览 */
.trash-preview-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--overlay);
  backdrop-filter: blur(8px);
}

.trash-preview {
  width: min(820px, 100%);
  max-height: 88dvh;
  padding: 30px 40px;
  overflow-y: auto;
  background: var(--bg-primary);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
}

.trash-preview > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.trash-preview > header > div {
  display: flex;
  gap: 10px;
  align-items: center;
  font: 0.72rem var(--font-mono);
  color: var(--text-muted);
}

.trash-preview > header button {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  background: var(--bg-surface);
  border-radius: 50%;
}

.trash-preview > h1 {
  margin-bottom: 20px;
  font-size: clamp(1.7rem, 4vw, 2.3rem);
}

@media (width <= 1280px) {
  .studio-body {
    grid-template-columns: 220px 264px minmax(0, 1fr);
  }

  .studio-body.no-list {
    grid-template-columns: 264px minmax(0, 1fr);
  }

  .studio-body.no-settings {
    grid-template-columns: 220px minmax(0, 1fr);
  }
}

/* 窄屏：面板依次堆叠，编辑与预览切换显示 */
@media (width <= 960px) {
  .studio {
    height: auto;
  }

  .studio-body,
  .studio-body.no-list,
  .studio-body.no-settings {
    grid-template-columns: minmax(0, 1fr);
  }

  .studio-panel:not(.editor-panel) {
    max-height: 420px;
  }

  .editor-panel {
    height: 78dvh;
    min-height: 480px;
  }

  .editor-tabs button {
    display: block;
  }

  .editor-split {
    grid-template-columns: minmax(0, 1fr);
  }

  .editor-split > .markdown-editor {
    border-right: 0;
  }

  .is-hidden-mobile {
    display: none;
  }

  .studio-bar__actions {
    width: 100%;
  }

  .save-state {
    margin-right: auto;
    text-align: left;
  }
}

@media (width <= 520px) {
  .studio-bar__divider {
    display: none;
  }

  .trash-preview-backdrop {
    padding: 10px;
  }

  .trash-preview {
    padding: 22px 18px;
  }
}
</style>
