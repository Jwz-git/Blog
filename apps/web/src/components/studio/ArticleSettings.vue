<template>
  <aside class="meta-panel" aria-labelledby="meta-panel-title">
    <header class="meta-panel__header">
      <strong id="meta-panel-title">文章设置</strong>
      <button type="button" class="meta-panel__close" aria-label="关闭文章设置" title="关闭" @click="emit('close')">
        <AppIcon name="close" :size="16" />
      </button>
    </header>

    <label class="field">
      <span>Slug <small>文章地址 /articles/&lt;slug&gt;</small></span>
      <input
        v-model.trim="form.slug"
        placeholder="例如 my-first-post"
        :aria-invalid="Boolean(slugError)"
        aria-describedby="slug-hint"
        @input="emit('slug-input')"
      />
      <small id="slug-hint" class="field__hint" :class="{ 'is-error': slugError }">
        {{ slugError || '英文标题会自动生成，中文标题建议手动填写' }}
      </small>
    </label>

    <div class="field-row">
      <label class="field">
        <span>日期</span>
        <input v-model="form.date" type="date" />
      </label>
      <label class="field">
        <span>分类</span>
        <select v-model="form.type">
          <option v-for="type in articleTypes" :key="type" :value="type">{{ type }}</option>
        </select>
      </label>
    </div>

    <label class="field">
      <span>标签</span>
      <input v-model="tagsText" placeholder="用逗号分隔，例如：Vue, 笔记" />
    </label>

    <label class="field">
      <span>系列 <small>可选</small></span>
      <input v-model="form.series" placeholder="同一系列的文章会互相推荐" />
    </label>

    <label class="field">
      <span>摘要 <small>{{ form.summary.length }} 字</small></span>
      <textarea v-model="form.summary" rows="4" placeholder="留空时自动截取正文开头"></textarea>
    </label>

    <section class="image-section" aria-labelledby="cover-title">
      <div class="section-heading">
        <strong id="cover-title">封面</strong>
        <small>显示在文章列表和首页</small>
      </div>
      <label class="cover-drop">
        <input type="file" accept="image/*" @change="onCoverChange" />
        <img v-if="coverPreview" :src="coverPreview" alt="封面预览" />
        <span v-else class="cover-drop__empty">
          <AppIcon name="plus" :size="18" />
          选择封面图片
        </span>
      </label>
      <div v-if="form.cover" class="cover-file">
        <span :title="form.cover">{{ form.cover.split('/').pop() }}</span>
        <button type="button" @click="emit('rename-cover')">重命名</button>
        <button type="button" class="is-danger" @click="emit('clear-cover')">移除</button>
      </div>
    </section>

    <section class="image-section" aria-labelledby="images-title">
      <div class="section-heading">
        <strong id="images-title">正文图片</strong>
        <small>点击缩略图插入到光标处</small>
      </div>
      <label class="image-picker">
        <input type="file" accept="image/*" multiple @change="onImagesChange" />
        <AppIcon name="plus" :size="15" />
        添加图片
      </label>
      <ul v-if="images.length" class="image-list">
        <li v-for="image in images" :key="image.id" class="image-item">
          <button class="image-insert" type="button" :title="`插入 ${image.name}`" @click="emit('insert-image', image)">
            <img :src="image.url" :alt="image.name" />
          </button>
          <div class="image-info">
            <span :title="image.name">{{ image.name }}</span>
            <div class="image-actions">
              <button type="button" :aria-label="`重命名图片：${image.name}`" @click="emit('rename-image', image)">重命名</button>
              <button
                type="button"
                class="is-danger"
                :aria-label="`删除图片：${image.name}`"
                title="删除图片，并移除正文中的引用"
                @click="emit('remove-image', image)"
              >
                删除
              </button>
            </div>
          </div>
        </li>
      </ul>
      <p class="image-note">图片保存在当前浏览器里，刷新后仍在；导出文章包时会一起打包到 apps/web/public/image。</p>
    </section>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import AppIcon from '../AppIcon.vue'
import { articleTypes } from '../../config/articleTypes.js'
import { assetUrl } from '../../utils/assets.js'

const props = defineProps({
  images: { type: Array, required: true },
  coverFile: { type: Object, default: null },
  slugError: { type: String, default: '' }
})
const form = defineModel('form', { type: Object, required: true })
const tagsText = defineModel('tags', { type: String, required: true })
const emit = defineEmits([
  'close',
  'slug-input',
  'add-images',
  'insert-image',
  'rename-image',
  'remove-image',
  'set-cover',
  'rename-cover',
  'clear-cover'
])

// 新选的封面用本地预览；仓库里已有的封面直接用站点地址
const coverPreview = computed(() => props.coverFile?.url || (form.value.cover ? assetUrl(form.value.cover) : ''))

const onCoverChange = event => {
  const file = event.target.files?.[0]
  if (file) emit('set-cover', file)
  event.target.value = ''
}

const onImagesChange = event => {
  if (event.target.files?.length) emit('add-images', [...event.target.files])
  event.target.value = ''
}
</script>

<style scoped>
.meta-panel {
  min-width: 0;
  min-height: 0;
  padding: 0 18px 24px;
  overflow-x: hidden;
  overflow-y: auto;
}

.meta-panel__header {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 -18px 14px;
  padding: 10px 10px 10px 18px;
  font-size: 0.84rem;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
}

.meta-panel__close {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  color: var(--text-muted);
  border-radius: var(--radius-sm);
}

.meta-panel__close:hover {
  color: var(--text-primary);
  background: var(--bg-surface-hover);
}

.field {
  display: grid;
  gap: 6px;
  margin-bottom: 14px;
  font-size: 0.78rem;
  color: var(--text-secondary);
}

.field small {
  font-size: 0.68rem;
  color: var(--text-muted);
}

.field__hint {
  line-height: 1.5;
}

.field__hint.is-error {
  color: var(--danger) !important;
}

.field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

input,
select,
textarea {
  width: 100%;
  padding: 8px 10px;
  font-size: 0.86rem;
  color: var(--text-primary);
  background: var(--bg-primary);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  outline: none;
  transition: border-color var(--transition-fast);
}

input:focus,
select:focus,
textarea:focus {
  border-color: var(--accent-border);
}

input[aria-invalid='true'] {
  border-color: var(--danger);
}

textarea {
  resize: vertical;
}

.image-section {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border-subtle);
}

.section-heading {
  display: flex;
  gap: 8px;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 0.84rem;
}

.section-heading small {
  font-size: 0.68rem;
  color: var(--text-muted);
}

.cover-drop {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 120px;
  overflow: hidden;
  cursor: pointer;
  border: 1px dashed var(--border-primary);
  border-radius: var(--radius-sm);
  transition: border-color var(--transition-fast);
}

.cover-drop:hover,
.cover-drop:focus-within {
  border-color: var(--accent-border);
}

.cover-drop input,
.image-picker input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.cover-drop img {
  width: 100%;
  height: 140px;
  object-fit: cover;
}

.cover-drop__empty {
  display: grid;
  gap: 6px;
  justify-items: center;
  font-size: 0.78rem;
  color: var(--text-muted);
}

.cover-file {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-top: 8px;
  font: 0.7rem var(--font-mono);
  color: var(--text-muted);
}

.cover-file span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cover-file button,
.image-actions button {
  flex: 0 0 auto;
  padding: 3px 8px;
  font-size: 0.68rem;
  color: var(--text-secondary);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-xs);
}

.cover-file button:hover,
.image-actions button:hover {
  color: var(--accent);
  border-color: var(--accent-border);
}

.cover-file .is-danger:hover,
.image-actions .is-danger:hover {
  color: var(--danger);
  border-color: var(--danger);
}

.image-picker {
  position: relative;
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  padding: 9px;
  font-size: 0.8rem;
  color: var(--text-secondary);
  cursor: pointer;
  background: var(--bg-surface);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-sm);
}

.image-picker:hover,
.image-picker:focus-within {
  color: var(--accent);
  border-color: var(--accent-border);
}

.image-list {
  display: grid;
  gap: 8px;
  margin-top: 10px;
}

.image-item {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr);
  gap: 10px;
  padding: 6px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
}

.image-insert {
  width: 76px;
  height: 60px;
  overflow: hidden;
  background: var(--bg-primary);
  border-radius: var(--radius-xs);
}

.image-insert img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--transition-fast);
}

.image-insert:hover img {
  transform: scale(1.05);
}

.image-info {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
  padding: 2px 0;
}

.image-info > span {
  overflow: hidden;
  font: 0.68rem var(--font-mono);
  color: var(--text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.image-actions {
  display: flex;
  gap: 4px;
}

.image-note {
  margin: 10px 0 0;
  font-size: 0.68rem;
  line-height: 1.6;
  color: var(--text-muted);
}
</style>
