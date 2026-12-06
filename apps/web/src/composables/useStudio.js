/**
 * 写作台的状态与操作：当前编辑的文章、保存/发布/垃圾箱，以及文章里添加的图片。
 * 文章记录保存在 localStorage（见 useManagedArticles），图片保存在 IndexedDB（见 utils/imageStore），
 * 刷新页面后都还在；导出文章包时图片会一起打包。
 */
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import {
  createManagedArticle,
  exportStamp,
  isStaticRecord,
  managedArticleRecords as records,
  persistManagedArticles as persist,
  repositoryVersionOf,
  sameContent
} from './useManagedArticles.js'
import { localDate, slugify, SLUG_PATTERN } from '../utils/articleFile.js'
import { deleteImage, deleteImagesOf, loadImages, pruneImages, saveImage } from '../utils/imageStore.js'

export const emptyContent = () => ({
  title: '',
  slug: '',
  date: localDate(),
  type: '随笔',
  tags: [],
  series: '',
  summary: '',
  cover: '',
  coverPosition: 'center',
  body: ''
})

const clone = value => JSON.parse(JSON.stringify(value))
const nowIso = () => new Date().toISOString()
const untitled = record => record?.content?.title?.trim() || '无标题'
const publishedTime = record => record.createdAt || record.publishedAt || `${record.content.date}T00:00:00.000Z`
export const parseTags = text => [
  ...new Set(
    String(text || '')
      .split(/[,，、]/)
      .map(tag => tag.trim())
      .filter(Boolean)
  )
]

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 规范化图片文件名：去掉路径分隔符和空白，缺少扩展名时沿用原来的扩展名。 */
export function normalizeImageName(value, previous = '') {
  const extension = previous.includes('.') ? previous.slice(previous.lastIndexOf('.')) : ''
  let name = String(value || '')
    .trim()
    .replace(/[\\/]/g, '-')
    .replace(/\s+/g, '-')
  if (name && !/\.[a-z0-9]+$/i.test(name)) name += extension
  return name
}

export function useStudio() {
  /* ---------- 列表 ---------- */
  const visible = computed(() =>
    records.value
      .filter(record => record.status === 'draft' || record.status === 'published')
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'draft' ? -1 : 1
        if (a.status === 'draft') return (a.draftOrder ?? 0) - (b.draftOrder ?? 0)
        return publishedTime(b).localeCompare(publishedTime(a))
      })
  )
  const trashed = computed(() =>
    records.value
      .filter(record => record.status === 'trash')
      .sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''))
  )

  /* ---------- 当前文章 ---------- */
  const currentId = ref('')
  const current = computed(() => records.value.find(record => record.id === currentId.value) || null)
  const form = reactive({ ...emptyContent(), tags: undefined })
  const tagsText = ref('')
  // 标签在表单里以文本形式编辑，保存时再拆分成数组
  const content = computed(() => ({ ...form, tags: parseTags(tagsText.value) }))
  const dirty = computed(() => Boolean(current.value) && !sameContent(content.value, current.value.content))
  const notice = ref('')
  let autoSlug = true

  function load(record) {
    const { tags, ...rest } = { ...emptyContent(), ...clone(record.content) }
    currentId.value = record.id
    Object.assign(form, rest)
    tagsText.value = (tags || []).join(', ')
    autoSlug = !form.slug
    notice.value = ''
    ensureImages(record.id)
  }

  /** 标题变化时同步生成 slug，直到用户手动修改过 slug。 */
  const syncSlugFromTitle = () => autoSlug && (form.slug = slugify(form.title))
  const markSlugEdited = () => (autoSlug = !form.slug)
  const fallbackSlug = () => `post-${form.date.replaceAll('-', '')}-${Math.random().toString(36).slice(2, 6)}`
  const ensureSlug = () => form.slug || (form.slug = slugify(form.title) || fallbackSlug())

  const slugConflict = computed(
    () =>
      (form.slug &&
        records.value.find(
          record =>
            record.id !== currentId.value &&
            ['draft', 'published'].includes(record.status) &&
            record.content.slug === form.slug
        )) ||
      null
  )
  const slugError = computed(() => {
    if (form.slug && !SLUG_PATTERN.test(form.slug)) return '只能使用小写字母、数字和连字符，例如 my-first-post'
    if (slugConflict.value) return `与《${untitled(slugConflict.value)}》重复`
    return ''
  })

  /* ---------- 保存与发布 ---------- */
  function save({ auto = false } = {}) {
    const record = current.value
    if (!record) return
    ensureSlug()
    if (dirty.value) {
      record.content = clone(content.value)
      record.updatedAt = nowIso()
      if (isStaticRecord(record)) record.modified = true
      persist()
    }
    notice.value = auto ? '已自动保存' : '已保存'
  }

  /** 离开当前文章前：草稿直接保存；已发布的文章有修改时询问是否保存。 */
  function commitBeforeLeave() {
    if (!current.value || !dirty.value) return
    const keep =
      current.value.status === 'draft' || confirm(`《${form.title || '无标题'}》有未保存的修改，是否保存？\n选择「取消」将放弃这些修改。`)
    if (keep) save()
  }

  function open(record) {
    if (!record || record.id === currentId.value) return
    commitBeforeLeave()
    load(record)
  }

  function create() {
    // 当前已经是空白草稿时直接复用，避免堆积空草稿
    if (current.value?.status === 'draft' && !form.title.trim() && !form.body.trim()) return
    commitBeforeLeave()
    load(createManagedArticle(emptyContent()))
  }

  /** 发布前的检查，返回错误提示；没有问题时返回空字符串。 */
  function validate() {
    if (!form.title.trim()) return '请先填写标题'
    ensureSlug()
    if (slugError.value) return `Slug ${slugError.value}`
    return ''
  }

  function publish() {
    const problem = validate()
    if (problem) return problem
    save()
    const record = current.value
    const time = nowIso()
    Object.assign(record, { status: 'published', createdAt: time, publishedAt: time, updatedAt: time })
    record.content.date = localDate()
    form.date = record.content.date
    persist()
    notice.value = '已在当前浏览器发布'
    return ''
  }

  /** 导出（或复制 Markdown）之前：检查标题和 slug，并保存当前修改，导出的就是保存下来的这一版。 */
  function prepareExport() {
    const problem = validate()
    if (problem) return problem
    save()
    return ''
  }

  /** 记下导出的版本。文章放进仓库、重新部署以后，本地这份据此交给仓库版本，不会出现两篇。 */
  function markExported() {
    const record = current.value
    if (!record) return
    record.exported = exportStamp(record)
    persist()
  }

  function unpublish() {
    const record = current.value
    if (record?.status !== 'published') return
    save()
    Object.assign(record, { status: 'draft', draftOrder: -Date.now(), updatedAt: nowIso() })
    if (isStaticRecord(record)) record.modified = true
    persist()
    notice.value = '已撤回为草稿'
  }

  const canRevert = computed(() => Boolean(current.value?.modified && repositoryVersionOf(current.value)))

  /** 丢弃本地修改，恢复为仓库中的版本。 */
  function revertToRepository() {
    const record = current.value
    const original = record && repositoryVersionOf(record)
    if (!original) return
    Object.assign(record, { status: 'published', content: original.content, updatedAt: original.updatedAt })
    delete record.modified
    persist()
    load(record)
    notice.value = '已恢复为仓库版本'
  }

  /* ---------- 垃圾箱 ---------- */
  function trash(record) {
    const wasCurrent = record.id === currentId.value
    if (wasCurrent && dirty.value) save()
    Object.assign(record, { previousStatus: record.status, status: 'trash', deletedAt: nowIso() })
    if (isStaticRecord(record)) record.modified = true
    persist()
    if (wasCurrent) load(visible.value[0] || createManagedArticle(emptyContent()))
  }

  function restore(record) {
    record.status = record.previousStatus === 'published' ? 'published' : 'draft'
    delete record.previousStatus
    delete record.deletedAt
    persist()
  }

  /** 永久删除。仓库中的文章无法从这里真正删除，只会在当前浏览器中隐藏。 */
  function purge(record) {
    if (isStaticRecord(record)) Object.assign(record, { status: 'removed', modified: true })
    else records.value = records.value.filter(item => item.id !== record.id)
    persist()
    dropImages(record.id)
  }

  function emptyTrash() {
    for (const record of [...trashed.value]) purge(record)
  }

  function reorder(fromId, toId) {
    const drafts = visible.value.filter(record => record.status === 'draft')
    const from = drafts.findIndex(record => record.id === fromId)
    const to = drafts.findIndex(record => record.id === toId)
    if (from < 0 || to < 0 || from === to) return
    drafts.splice(to, 0, drafts.splice(from, 1)[0])
    drafts.forEach((record, index) => (record.draftOrder = index))
    persist()
  }

  /* ---------- 图片（按文章分别保存在浏览器本地） ---------- */
  const imageStore = reactive({})
  const images = computed(() => imageStore[currentId.value] || { body: [], cover: null })
  const imageFiles = computed(() => [...images.value.body, ...(images.value.cover ? [images.value.cover] : [])])

  const newImageId = () =>
    globalThis.crypto?.randomUUID?.() || `image-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  const imageItem = (file, name, kind, id = newImageId(), addedAt = Date.now()) => ({
    id,
    kind,
    name,
    file,
    addedAt,
    url: URL.createObjectURL(file)
  })
  const storeImage = (recordId, item) =>
    saveImage({ id: item.id, recordId, kind: item.kind, name: item.name, blob: item.file, addedAt: item.addedAt })
  const revokeBucket = bucket => {
    bucket.body.forEach(item => URL.revokeObjectURL(item.url))
    if (bucket.cover) URL.revokeObjectURL(bucket.cover.url)
  }

  /** 第一次打开某篇文章时读取它保存过的图片；读取期间新添加的图片排在后面。 */
  function ensureImages(id) {
    if (imageStore[id]) return
    imageStore[id] = { body: [], cover: null }
    loadImages(id).then(entries => {
      const bucket = imageStore[id]
      if (!bucket) return
      entries.sort((a, b) => a.addedAt - b.addedAt)
      const known = new Set(bucket.body.map(item => item.id))
      const stored = entries
        .filter(entry => entry.kind === 'body' && !known.has(entry.id))
        .map(entry => imageItem(entry.blob, entry.name, 'body', entry.id, entry.addedAt))
      bucket.body = [...stored, ...bucket.body]
      // 每篇文章只保留最新的一张封面
      const covers = entries.filter(entry => entry.kind === 'cover')
      const latest = covers.at(-1)
      if (!bucket.cover && latest) bucket.cover = imageItem(latest.blob, latest.name, 'cover', latest.id, latest.addedAt)
      for (const entry of covers) if (entry.id !== bucket.cover?.id) deleteImage(entry.id)
    })
  }

  function dropImages(id) {
    if (imageStore[id]) revokeBucket(imageStore[id])
    delete imageStore[id]
    deleteImagesOf(id)
  }

  const nameTaken = (name, except) => imageFiles.value.some(item => item !== except && item.name === name)
  function uniqueName(name, except) {
    if (!nameTaken(name, except)) return name
    const dot = name.lastIndexOf('.')
    const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
    let index = 2
    while (nameTaken(`${stem}-${index}${extension}`, except)) index += 1
    return `${stem}-${index}${extension}`
  }

  const replaceReferences = (from, to) => {
    const pattern = new RegExp(`/image/${escapeRegExp(from)}(?=[)\\s"'])`, 'g')
    form.body = form.body.replace(pattern, `/image/${to}`)
  }

  function addImages(fileList) {
    const added = []
    for (const file of fileList) {
      if (!file.type?.startsWith('image/')) continue
      // 粘贴的截图通常叫 image.png，换成带时间的名字
      const base = /^image\.\w+$/i.test(file.name)
        ? `paste-${Date.now()}${file.name.slice(file.name.lastIndexOf('.'))}`
        : normalizeImageName(file.name)
      const item = imageItem(file, uniqueName(base), 'body')
      images.value.body.push(item)
      storeImage(currentId.value, item)
      added.push(item)
    }
    return added
  }

  function renameImage(item, value) {
    const name = normalizeImageName(value, item.name)
    if (!name || name === item.name) return ''
    if (nameTaken(name, item)) return '已经有同名的图片了'
    replaceReferences(item.name, name)
    if (form.cover === `/image/${item.name}`) form.cover = `/image/${name}`
    item.name = name
    storeImage(currentId.value, item)
    return ''
  }

  function removeImage(item) {
    const pattern = new RegExp(`\\n?!\\[[^\\]]*\\]\\(/image/${escapeRegExp(item.name)}\\)\\n?`, 'g')
    form.body = form.body.replace(pattern, '\n').replace(/\n{3,}/g, '\n\n')
    URL.revokeObjectURL(item.url)
    images.value.body = images.value.body.filter(image => image.id !== item.id)
    deleteImage(item.id)
  }

  function discardCover() {
    const cover = images.value.cover
    if (!cover) return
    URL.revokeObjectURL(cover.url)
    deleteImage(cover.id)
    images.value.cover = null
  }

  function setCover(file) {
    if (!file?.type?.startsWith('image/')) return
    discardCover()
    images.value.cover = imageItem(file, uniqueName(normalizeImageName(file.name)), 'cover')
    storeImage(currentId.value, images.value.cover)
    form.cover = `/image/${images.value.cover.name}`
  }

  function renameCover(value) {
    const previous = form.cover.split('/').pop()
    const name = normalizeImageName(value, previous)
    if (!name || name === previous) return ''
    if (nameTaken(name, images.value.cover)) return '已经有同名的图片了'
    if (images.value.cover) {
      images.value.cover.name = name
      storeImage(currentId.value, images.value.cover)
    }
    form.cover = `/image/${name}`
    return ''
  }

  function clearCover() {
    discardCover()
    form.cover = ''
  }

  /** 预览时把 /image/xxx 换成本地暂存图片的地址。 */
  function resolveImage(src) {
    let path = src
    try {
      path = decodeURI(src)
    } catch {
      // 保持原样
    }
    return imageFiles.value.find(item => `/image/${item.name}` === path)?.url
  }

  /* ---------- 自动保存与离开提醒 ---------- */
  let autosaveTimer = 0
  watch(content, () => {
    clearTimeout(autosaveTimer)
    if (dirty.value && current.value?.status === 'draft') autosaveTimer = setTimeout(() => save({ auto: true }), 1200)
  })

  const status = computed(() => {
    if (dirty.value) return current.value?.status === 'draft' ? '正在编辑…' : '有未保存的修改'
    return notice.value
  })

  const beforeUnload = event => {
    if (!dirty.value) return
    event.preventDefault()
    event.returnValue = ''
  }
  window.addEventListener('beforeunload', beforeUnload)

  onUnmounted(() => {
    clearTimeout(autosaveTimer)
    window.removeEventListener('beforeunload', beforeUnload)
    Object.values(imageStore).forEach(revokeBucket)
  })

  // 清理已经不存在的文章留下的图片
  pruneImages(new Set(records.value.filter(record => record.status !== 'removed').map(record => record.id)))
  // 打开最近的草稿；没有草稿时打开最新发表的文章
  load(visible.value.find(record => record.status === 'draft') || visible.value[0] || createManagedArticle(emptyContent()))

  return {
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
  }
}
