<template>
  <div class="studio">
    <header class="studio-bar">
      <div class="studio-bar__start">
        <button
          type="button"
          class="icon-btn"
          :aria-pressed="showList"
          aria-label="文章列表"
          title="文章列表"
          @click="togglePanel('list')"
        >
          <AppIcon name="sidebar" :size="17" />
        </button>
        <span class="doc-status" :class="`is-${docStatus.tone}`">{{ docStatus.label }}</span>
        <span class="save-state" role="status" :class="{ 'is-dirty': dirty }">{{ message || status }}</span>
      </div>

      <div v-show="!previewing" class="format-bar" role="toolbar" aria-label="格式">
        <template v-for="(group, index) in toolGroups" :key="index">
          <span v-if="index" class="format-bar__divider" aria-hidden="true"></span>
          <button
            v-for="tool in group"
            :key="tool.name"
            type="button"
            class="format-btn"
            :title="tool.shortcut ? `${tool.title}（${tool.shortcut}）` : tool.title"
            :aria-label="tool.title"
            @mousedown.prevent
            @click="runTool(tool)"
          >
            <AppIcon v-if="tool.icon" :name="tool.icon" :size="16" />
            <template v-else>{{ tool.label }}</template>
          </button>
        </template>
      </div>

      <div class="studio-bar__end">
        <button
          type="button"
          class="icon-btn"
          :aria-pressed="previewing"
          :aria-label="previewing ? '返回编辑' : '阅读视图'"
          :title="previewing ? '返回编辑（Ctrl+E）' : '阅读视图：查看发布后的效果（Ctrl+E）'"
          @click="togglePreview"
        >
          <AppIcon :name="previewing ? 'edit' : 'eye'" :size="17" />
        </button>
        <button
          type="button"
          class="icon-btn"
          :aria-pressed="showSettings"
          aria-label="文章设置"
          title="文章设置"
          @click="togglePanel('settings')"
        >
          <AppIcon name="sliders" :size="17" />
        </button>
        <span class="studio-bar__divider" aria-hidden="true"></span>
        <button type="button" class="bar-btn" title="新建文章" @click="create">
          <AppIcon name="plus" :size="14" />
          <span class="bar-btn__text">新建</span>
        </button>
        <button
          v-if="isDraft"
          type="button"
          class="bar-btn bar-btn--accent"
          title="在当前浏览器发布，之后可导出上线包"
          @click="publishNow"
        >
          本地发布
        </button>
        <button v-else type="button" class="bar-btn" :class="{ 'bar-btn--accent': dirty }" title="保存（Ctrl+S）" @click="saveNow">
          保存
        </button>
        <div ref="menuRoot" class="more">
          <button
            type="button"
            class="icon-btn"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            aria-label="更多操作"
            title="更多操作"
            @click="menuOpen = !menuOpen"
          >
            <AppIcon name="more" :size="17" />
          </button>
          <div v-if="menuOpen" class="more__menu" role="menu" @click="menuOpen = false">
            <button v-if="isDraft" type="button" role="menuitem" @click="saveNow">
              保存
              <kbd>Ctrl S</kbd>
            </button>
            <button v-else type="button" role="menuitem" @click="unpublish">撤回为草稿</button>
            <button v-if="canRevert" type="button" role="menuitem" @click="confirmRevert">恢复仓库版本</button>
            <span class="more__divider" aria-hidden="true"></span>
            <button type="button" role="menuitem" @click="copyMarkdown">
              <AppIcon name="copy" :size="14" />
              复制 Markdown
            </button>
            <button type="button" role="menuitem" :title="exportTitle" @click="exportPackage">
              <AppIcon name="download" :size="14" />
              {{ isDraft ? '导出草稿' : '导出上线包' }}
            </button>
          </div>
        </div>
      </div>
    </header>

    <div class="studio-body">
      <DraftList
        v-show="showList"
        class="studio-side studio-side--list"
        :records="visible"
        :trashed="trashed"
        :current-id="current?.id"
        @open="openRecord"
        @trash="confirmTrash"
        @restore="restore"
        @purge="confirmPurge"
        @empty-trash="confirmEmptyTrash"
        @preview="trashPreview = $event"
        @reorder="reorder"
      />

      <section class="studio-main">
        <div ref="scroller" class="studio-scroll">
          <article v-show="!previewing" class="studio-page">
            <input
              v-model="form.title"
              class="title-input"
              aria-label="标题"
              placeholder="无标题"
              autocomplete="off"
              @input="syncSlugFromTitle"
              @keydown.enter.prevent="editor?.focus()"
            />
            <button type="button" class="meta-line" title="打开文章设置" @click="openSettings">
              <TypeBadge :type="form.type" />
              <span>{{ formatDate(form.date) }}</span>
              <span v-if="form.series">系列 · {{ form.series }}</span>
              <span v-for="tag in previewTags" :key="tag" class="meta-line__tag"># {{ tag }}</span>
              <span v-if="!previewTags.length" class="meta-line__hint">添加标签</span>
            </button>
            <LiveEditor
              ref="editor"
              v-model="form.body"
              :document-id="current?.id"
              :resolve-image="resolveImage"
              :images-key="imagesKey"
              @files="onEditorFiles"
            />
          </article>

          <article v-if="previewing" class="studio-page preview-article">
            <div class="preview-meta">
              <TypeBadge :type="form.type" />
              <time>{{ formatDate(form.date) }}</time>
              <span>约 {{ stats.minutes }} 分钟 · {{ stats.words.toLocaleString('zh-CN') }} 字</span>
            </div>
            <h1 class="preview-title">{{ form.title || '无标题' }}</h1>
            <ArticleBody :html="rendered.html" />
            <ul v-if="previewTags.length" class="preview-tags">
              <li v-for="tag in previewTags" :key="tag" class="tag"># {{ tag }}</li>
            </ul>
          </article>
        </div>

        <footer class="studio-status">
          <span v-if="previewing" class="studio-status__mode">阅读视图</span>
          <span>{{ stats.words.toLocaleString('zh-CN') }} 字</span>
          <span>约 {{ stats.minutes }} 分钟</span>
        </footer>
      </section>

      <ArticleSettings
        v-show="showSettings"
        v-model:form="form"
        v-model:tags="tagsText"
        class="studio-side studio-side--settings"
        :images="images.body"
        :cover-file="images.cover"
        :slug-error="slugError"
        @close="showSettings = false"
        @slug-input="markSlugEdited"
        @add-images="addImages"
        @insert-image="insertImage"
        @rename-image="promptRenameImage"
        @remove-image="removeImage"
        @set-cover="setCover"
        @rename-cover="promptRenameCover"
        @clear-cover="clearCover"
      />

      <div v-if="narrow && (showList || showSettings)" class="studio-backdrop" aria-hidden="true" @click="closePanels"></div>
    </div>

    <input ref="imageInput" class="visually-hidden" type="file" accept="image/*" multiple tabindex="-1" @change="onPickImages" />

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
          <h1>{{ trashPreview.content.title || '无标题' }}</h1>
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
import LiveEditor from '../components/studio/LiveEditor.vue'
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
  prepareExport,
  markExported,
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

/* ---------- 面板：宽屏时并排显示并记住开关，窄屏时作为抽屉覆盖在编辑区上 ---------- */
const PANELS_KEY = 'studio-panels'
const savedPanels = () => {
  try {
    return JSON.parse(localStorage.getItem(PANELS_KEY)) || {}
  } catch {
    return {}
  }
}
const narrowQuery = matchMedia('(max-width: 960px)')
const narrow = ref(narrowQuery.matches)
const showList = ref(!narrow.value && (savedPanels().list ?? true))
const showSettings = ref(!narrow.value && (savedPanels().settings ?? false))

watch([showList, showSettings], ([list, settings]) => {
  if (!narrow.value) localStorage.setItem(PANELS_KEY, JSON.stringify({ list, settings }))
})

function togglePanel(panel) {
  const target = panel === 'list' ? showList : showSettings
  target.value = !target.value
  // 窄屏一次只打开一个抽屉
  if (narrow.value && target.value) (panel === 'list' ? showSettings : showList).value = false
}

function openSettings() {
  if (!showSettings.value) togglePanel('settings')
}

function closePanels() {
  showList.value = false
  showSettings.value = false
}

const onNarrowChange = event => {
  narrow.value = event.matches
  if (event.matches) {
    closePanels()
    return
  }
  const saved = savedPanels()
  showList.value = saved.list ?? true
  showSettings.value = saved.settings ?? false
}

/* ---------- 状态提示 ---------- */
const isDraft = computed(() => current.value?.status === 'draft')
const docStatus = computed(() => {
  if (isDraft.value) return { label: '草稿', tone: 'draft' }
  if (current.value?.modified) return { label: '本地修改', tone: 'modified' }
  return { label: '已发布', tone: 'published' }
})

const message = ref('')
let messageTimer = 0
const flash = text => {
  message.value = text
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => (message.value = ''), 2400)
}

/* ---------- 编辑器与格式工具 ---------- */
const editor = ref(null)
const scroller = ref(null)
const imageInput = ref(null)

const toolGroups = [
  [
    { name: 'h2', label: 'H2', title: '二级标题' },
    { name: 'h3', label: 'H3', title: '三级标题' }
  ],
  [
    { name: 'bold', icon: 'bold', title: '粗体', shortcut: 'Ctrl+B' },
    { name: 'italic', icon: 'italic', title: '斜体', shortcut: 'Ctrl+I' },
    { name: 'strike', icon: 'strike', title: '删除线', shortcut: 'Ctrl+Shift+X' },
    { name: 'code', icon: 'code', title: '行内代码', shortcut: 'Ctrl+`' }
  ],
  [
    { name: 'quote', icon: 'quote', title: '引用' },
    { name: 'bullet', icon: 'list', title: '无序列表' },
    { name: 'ordered', icon: 'list-ordered', title: '有序列表' },
    { name: 'task', icon: 'check-square', title: '任务列表' }
  ],
  [
    { name: 'link', icon: 'link', title: '链接', shortcut: 'Ctrl+K' },
    { name: 'image', icon: 'image', title: '插入图片' },
    { name: 'codeBlock', icon: 'code-block', title: '代码块' },
    { name: 'table', icon: 'table', title: '表格' },
    { name: 'rule', icon: 'minus', title: '分隔线' }
  ],
  [
    { name: 'undo', icon: 'undo', title: '撤销', shortcut: 'Ctrl+Z' },
    { name: 'redo', icon: 'redo', title: '重做', shortcut: 'Ctrl+Shift+Z' }
  ]
]

function runTool(tool) {
  if (tool.name === 'image') imageInput.value?.click()
  else editor.value?.format(tool.name)
}

/* ---------- 阅读视图 ---------- */
const previewing = ref(false)
const imagesKey = computed(() => imageFiles.value.map(item => `${item.name}:${item.url}`).join('|'))
// 只在阅读视图里渲染整篇文章，编辑时不做多余的工作
const rendered = useMarkdown(() => (previewing.value ? form.body : ''), { resolveImage, refreshOn: () => imagesKey.value })
const previewTags = computed(() => parseTags(tagsText.value))
const stats = computed(() => {
  const words = countWords(plainText(form.body))
  return { words, minutes: readingMinutes(words) }
})

async function togglePreview() {
  previewing.value = !previewing.value
  await nextTick()
  if (!previewing.value) editor.value?.focus()
}

const trashPreview = ref(null)
const previewClose = ref(null)
const trashPreviewHtml = computed(() => (trashPreview.value ? renderMarkdown(trashPreview.value.content.body).html : ''))
watch(trashPreview, async value => {
  if (!value) return
  await nextTick()
  previewClose.value?.focus()
})

/* ---------- 切换文章 ---------- */
function openRecord(record) {
  open(record)
  if (narrow.value) showList.value = false
}

// 换了一篇文章：回到编辑视图和页面顶部
watch(
  () => current.value?.id,
  () => {
    previewing.value = false
    scroller.value?.scrollTo({ top: 0 })
  }
)

/* ---------- 保存、发布与导出 ---------- */
const saveNow = () => save()
const exportTitle = computed(() =>
  isDraft.value ? '草稿会被生产构建跳过，先本地发布即可导出上线包' : '上线需要将文章和引用的图片一并提交到仓库'
)

function publishNow() {
  const problem = publish()
  if (problem) {
    openSettings()
    alert(problem)
  }
}

function confirmRevert() {
  if (confirm('放弃本地修改，恢复为仓库中的版本？')) revertToRepository()
}

/** 导出前先检查并保存；有问题时打开文章设置并提示。 */
function readyToExport() {
  const problem = prepareExport()
  if (!problem) return true
  openSettings()
  alert(problem)
  return false
}

async function copyMarkdown() {
  if (!readyToExport()) return
  const copied = await copyText(articleSource(current.value, current.value.content))
  if (copied) markExported()
  flash(copied ? 'Markdown 已复制' : '复制失败')
}

async function exportPackage() {
  if (!readyToExport()) return
  try {
    const { images: count } = await downloadArticlePackage(current.value, current.value.content, imageFiles.value)
    markExported()
    flash(count ? `已导出（含 ${count} 张图片）` : '已导出')
  } catch (error) {
    console.error(error)
    flash('导出失败')
  }
}

/* ---------- 更多操作菜单 ---------- */
const menuOpen = ref(false)
const menuRoot = ref(null)
const onPointerDown = event => {
  if (menuOpen.value && !menuRoot.value?.contains(event.target)) menuOpen.value = false
}

/* ---------- 垃圾箱 ---------- */
const titleOf = record => record.content.title?.trim() || '无标题'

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
const insertImage = image => editor.value?.insertLines(imageMarkdown(image))

function insertImages(files) {
  const added = addImages(files)
  if (added.length) editor.value?.insertLines(added.map(imageMarkdown).join('\n'))
}

const onEditorFiles = files => insertImages(files)

function onPickImages(event) {
  if (event.target.files?.length) insertImages([...event.target.files])
  event.target.value = ''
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
  // 编辑器已经处理过的按键（例如 macOS 上 Ctrl+E 移到行尾）不再重复响应
  if (event.defaultPrevented) return
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
    if (event.key === 'Escape' && menuOpen.value) menuOpen.value = false
    return
  }
  const key = event.key.toLowerCase()
  if (key === 's') {
    event.preventDefault()
    save()
  } else if (key === 'e') {
    event.preventDefault()
    togglePreview()
  }
}

onBeforeRouteLeave(() => {
  commitBeforeLeave()
  return true
})

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('pointerdown', onPointerDown)
  narrowQuery.addEventListener('change', onNarrowChange)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('pointerdown', onPointerDown)
  narrowQuery.removeEventListener('change', onNarrowChange)
  clearTimeout(messageTimer)
})
</script>

<style scoped>
.studio {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - var(--nav-height));
  min-height: 480px;
  background: var(--bg-primary);
  border-top: 1px solid var(--border-subtle);
}

/* ---------- 顶部工具栏 ---------- */
.studio-bar {
  display: flex;
  flex: 0 0 auto;
  gap: 12px;
  align-items: center;
  min-height: 50px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--border-subtle);
}

.studio-bar__start,
.studio-bar__end {
  display: flex;
  flex: 1 1 0;
  gap: 6px;
  align-items: center;
  min-width: max-content;
}

.studio-bar__start {
  min-width: 0;
}

.studio-bar__end {
  justify-content: flex-end;
}

.studio-bar__divider,
.format-bar__divider {
  flex: 0 0 auto;
  width: 1px;
  height: 18px;
  margin: 0 6px;
  background: var(--border-subtle);
}

.icon-btn {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 34px;
  height: 34px;
  color: var(--text-secondary);
  border-radius: var(--radius-sm);
  transition:
    color var(--transition-fast),
    background-color var(--transition-fast);
}

.icon-btn:hover {
  color: var(--text-primary);
  background: var(--bg-surface-hover);
}

.icon-btn[aria-pressed='true'] {
  color: var(--accent);
  background: var(--accent-muted);
}

.doc-status {
  flex: 0 0 auto;
  margin-left: 4px;
  padding: 1px 8px;
  font-size: 0.72rem;
  line-height: 1.7;
  color: var(--text-muted);
  background: var(--bg-elevated);
  border-radius: var(--radius-xs);
}

.doc-status.is-draft {
  color: var(--accent);
  background: var(--accent-muted);
}

.doc-status.is-modified {
  color: var(--accent-cool);
  background: var(--accent-cool-muted);
}

.save-state {
  min-width: 0;
  overflow: hidden;
  font-size: 0.75rem;
  color: var(--text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.save-state.is-dirty {
  color: var(--accent);
}

.format-bar {
  display: flex;
  flex: 0 1 auto;
  gap: 1px;
  align-items: center;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.format-bar::-webkit-scrollbar {
  display: none;
}

.format-btn {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  min-width: 30px;
  height: 30px;
  padding: 0 6px;
  font: 600 0.74rem var(--font-mono);
  color: var(--text-secondary);
  border-radius: var(--radius-sm);
  transition:
    color var(--transition-fast),
    background-color var(--transition-fast);
}

.format-btn:hover {
  color: var(--accent);
  background: var(--accent-muted);
}

.bar-btn {
  display: inline-flex;
  flex: 0 0 auto;
  gap: 6px;
  align-items: center;
  height: 32px;
  padding: 0 12px;
  font-size: 0.8rem;
  color: var(--text-secondary);
  white-space: nowrap;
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

.bar-btn--accent,
.bar-btn--accent:hover {
  color: var(--accent-contrast);
  background: var(--accent);
  border-color: var(--accent);
}

.bar-btn--accent:hover {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
}

/* 更多操作 */
.more {
  position: relative;
}

.more__menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  display: grid;
  min-width: 190px;
  padding: 6px;
  background: var(--bg-surface);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
}

.more__menu button {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 10px;
  font-size: 0.84rem;
  color: var(--text-secondary);
  text-align: left;
  border-radius: var(--radius-sm);
}

.more__menu button:hover {
  color: var(--text-primary);
  background: var(--bg-surface-hover);
}

.more__menu kbd {
  margin-left: auto;
  font: 0.68rem var(--font-mono);
  color: var(--text-muted);
}

.more__divider {
  height: 1px;
  margin: 5px 4px;
  background: var(--border-subtle);
}

/* ---------- 主体 ---------- */
.studio-body {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
}

.studio-side {
  flex: 0 0 auto;
  min-height: 0;
  background: var(--bg-surface);
}

.studio-side--list {
  width: 260px;
  border-right: 1px solid var(--border-subtle);
}

.studio-side--settings {
  width: 312px;
  border-left: 1px solid var(--border-subtle);
}

.studio-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.studio-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.studio-page {
  max-width: 780px;
  margin: 0 auto;
  padding: clamp(28px, 7vh, 72px) clamp(20px, 4vw, 48px) 0;
}

.title-input {
  width: 100%;
  padding: 0;
  font: 700 clamp(1.75rem, 3vw, 2.35rem) / 1.3 var(--font-serif);
  color: var(--text-primary);
  letter-spacing: -0.02em;
  background: none;
  border: 0;
  outline: none;
}

.title-input::placeholder {
  color: var(--text-muted);
  opacity: 0.55;
}

.meta-line {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  align-items: center;
  margin: 14px 0 30px;
  font-size: 0.8rem;
  color: var(--text-muted);
  text-align: left;
  border-radius: var(--radius-xs);
  transition: color var(--transition-fast);
}

.meta-line:hover {
  color: var(--text-secondary);
}

.meta-line__hint {
  border-bottom: 1px dashed currentcolor;
}

.studio-status {
  display: flex;
  flex: 0 0 auto;
  gap: 16px;
  justify-content: flex-end;
  padding: 5px 16px;
  font: 0.7rem var(--font-mono);
  color: var(--text-muted);
  border-top: 1px solid var(--border-subtle);
}

.studio-status__mode {
  margin-right: auto;
  color: var(--accent);
}

/* 阅读视图：与文章页相同的排版 */
.preview-article {
  max-width: 760px;
  padding-bottom: 96px;
}

.preview-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  align-items: center;
  font-size: 0.82rem;
  color: var(--text-muted);
}

.preview-title {
  margin: 16px 0 36px;
  font-size: clamp(1.9rem, 3.4vw, 2.5rem);
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.preview-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 48px;
}

/* ---------- 已删除文章预览 ---------- */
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
  font-size: 0.78rem;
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

/* ---------- 窄屏：面板变成抽屉，格式工具换到第二行 ---------- */
@media (width <= 1180px) {
  .studio-bar {
    flex-wrap: wrap;
    row-gap: 4px;
  }

  .format-bar {
    flex-basis: 100%;
    order: 3;
    margin: 0 -10px;
    padding: 4px 10px 0;
    border-top: 1px solid var(--border-subtle);
  }
}

@media (width <= 960px) {
  .studio-side {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 3;
    box-shadow: var(--shadow-lg);
  }

  .studio-side--list {
    left: 0;
    width: min(300px, 86vw);
  }

  .studio-side--settings {
    right: 0;
    width: min(340px, 90vw);
  }

  .studio-backdrop {
    position: absolute;
    inset: 0;
    z-index: 2;
    background: var(--overlay);
  }
}

@media (width <= 560px) {
  .bar-btn__text,
  .save-state {
    display: none;
  }

  .studio-bar__divider {
    margin: 0 2px;
  }

  .trash-preview-backdrop {
    padding: 10px;
  }

  .trash-preview {
    padding: 22px 18px;
  }
}
</style>
