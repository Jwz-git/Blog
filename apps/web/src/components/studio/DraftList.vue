<template>
  <aside class="draft-panel" aria-label="文章列表">
    <header class="draft-panel__head">
      <div>
        <p class="eyebrow">LIBRARY</p>
        <h2>文章</h2>
      </div>
      <span class="draft-panel__count">{{ drafts.length }} 草稿 · {{ published.length }} 已发布</span>
    </header>

    <div class="draft-list">
      <p v-if="drafts.length" class="draft-group">草稿 <small>拖动 ⠿ 调整顺序</small></p>
      <div
        v-for="item in drafts"
        :key="item.id"
        class="draft-item"
        :class="{ 'is-active': item.id === currentId, 'is-dragging': item.id === draggedId }"
        @dragover.prevent
        @drop="drop(item)"
      >
        <span class="drag-handle" title="拖动排序" aria-hidden="true" draggable="true" @dragstart="draggedId = item.id" @dragend="draggedId = ''">⠿</span>
        <button class="draft-open" type="button" :aria-current="item.id === currentId ? 'true' : undefined" @click="emit('open', item)">
          <strong>{{ titleOf(item) }}</strong>
          <span><i>草稿</i>{{ relativeTime(item.updatedAt) }}</span>
        </button>
        <button class="draft-delete" type="button" :aria-label="`删除文章：${titleOf(item)}`" title="移入垃圾箱" @click="emit('trash', item)">
          <AppIcon name="trash" :size="14" />
        </button>
      </div>

      <p v-if="published.length" class="draft-group">已发布</p>
      <div
        v-for="item in published"
        :key="item.id"
        class="draft-item published"
        :class="{ 'is-active': item.id === currentId }"
      >
        <button class="draft-open" type="button" :aria-current="item.id === currentId ? 'true' : undefined" @click="emit('open', item)">
          <strong>{{ titleOf(item) }}</strong>
          <span>
            <i>{{ item.modified ? '本地修改' : '已发布' }}</i>
            {{ item.content.date }}
          </span>
        </button>
        <button class="draft-delete" type="button" :aria-label="`删除文章：${titleOf(item)}`" title="移入垃圾箱" @click="emit('trash', item)">
          <AppIcon name="trash" :size="14" />
        </button>
      </div>

      <p v-if="!drafts.length && !published.length" class="draft-empty">还没有文章，点击「新建」开始写作。</p>
    </div>

    <button class="trash-toggle" type="button" :aria-expanded="trashOpen" @click="trashOpen = !trashOpen">
      <AppIcon name="trash" :size="14" />
      <span>垃圾箱</span>
      <b>{{ trashed.length }}</b>
      <AppIcon class="trash-toggle__chevron" name="chevron-down" :size="14" />
    </button>

    <div v-if="trashOpen" class="trash-box">
      <div class="trash-head">
        <strong>已删除的文章</strong>
        <button v-if="trashed.length" type="button" @click="requestEmptyTrash">清空垃圾箱</button>
      </div>
      <ul v-if="trashed.length" class="trash-list">
        <li v-for="item in trashed" :key="item.id" class="trash-item">
          <div>
            <strong>{{ titleOf(item) }}</strong>
            <span>删除于 {{ relativeTime(item.deletedAt) }}</span>
          </div>
          <div class="trash-actions">
            <button type="button" @click="emit('preview', item)">预览</button>
            <button type="button" @click="emit('restore', item)">恢复</button>
            <button class="is-danger" type="button" :aria-label="`永久删除：${titleOf(item)}`" @click="emit('purge', item)">删除</button>
          </div>
        </li>
      </ul>
      <p v-else class="trash-empty">垃圾箱是空的</p>
    </div>
  </aside>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import AppIcon from '../AppIcon.vue'
import { relativeTime } from '../../utils/format.js'

const props = defineProps({
  records: { type: Array, required: true },
  trashed: { type: Array, required: true },
  currentId: { type: String, default: '' }
})
const emit = defineEmits(['open', 'trash', 'restore', 'purge', 'empty-trash', 'preview', 'reorder'])

const trashOpen = ref(false)
const draggedId = ref('')
const drafts = computed(() => props.records.filter(item => item.status === 'draft'))
const published = computed(() => props.records.filter(item => item.status === 'published'))
const titleOf = item => item.content.title?.trim() || '未命名文章'

// 确认清空后收起垃圾箱
async function requestEmptyTrash() {
  emit('empty-trash')
  await nextTick()
  if (!props.trashed.length) trashOpen.value = false
}

function drop(target) {
  if (draggedId.value && draggedId.value !== target.id) emit('reorder', draggedId.value, target.id)
  draggedId.value = ''
}
</script>

<style scoped>
.draft-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 16px 10px 10px;
}

.draft-panel__head {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  align-items: flex-end;
  justify-content: space-between;
  padding: 0 6px 14px;
  border-bottom: 1px solid var(--border-subtle);
}

.draft-panel__head h2 {
  margin-top: 6px;
  font-size: 1.15rem;
}

.draft-panel__count {
  font: 0.66rem var(--font-mono);
  color: var(--text-muted);
}

.draft-list {
  flex: 1;
  min-height: 0;
  padding-top: 6px;
  overflow-y: auto;
}

.draft-group {
  margin: 12px 8px 6px;
  font: 500 0.66rem var(--font-mono);
  color: var(--text-muted);
  letter-spacing: 0.1em;
}

.draft-group small {
  margin-left: 6px;
  font-size: 0.62rem;
  letter-spacing: 0;
  opacity: 0.8;
}

.draft-item {
  position: relative;
  margin-bottom: 2px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  transition:
    background-color var(--transition-fast),
    border-color var(--transition-fast);
}

.draft-item:hover {
  background: var(--bg-surface-hover);
}

.draft-item.is-active {
  background: var(--accent-muted);
  border-color: var(--accent-border);
}

.draft-item.is-dragging {
  opacity: 0.5;
}

.drag-handle {
  position: absolute;
  top: 50%;
  left: 6px;
  z-index: 1;
  padding: 4px 2px;
  font-size: 0.8rem;
  color: var(--text-muted);
  cursor: grab;
  user-select: none;
  transform: translateY(-50%);
}

.draft-open {
  display: grid;
  gap: 4px;
  width: 100%;
  padding: 10px 34px 10px 24px;
  text-align: left;
}

.draft-item.published .draft-open {
  padding-left: 10px;
}

.draft-open strong {
  overflow: hidden;
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.draft-open span {
  display: flex;
  gap: 6px;
  align-items: center;
  font: 0.64rem var(--font-mono);
  color: var(--text-muted);
}

.draft-open i {
  padding: 0 5px;
  font-style: normal;
  color: var(--accent);
  background: var(--accent-muted);
  border-radius: var(--radius-xs);
}

.draft-item.published .draft-open i {
  color: var(--text-muted);
  background: var(--bg-elevated);
}

.draft-delete {
  position: absolute;
  top: 50%;
  right: 6px;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  color: var(--text-muted);
  border-radius: var(--radius-sm);
  opacity: 0;
  transform: translateY(-50%);
  transition: opacity var(--transition-fast);
}

.draft-item:hover .draft-delete,
.draft-item.is-active .draft-delete,
.draft-delete:focus-visible {
  opacity: 1;
}

.draft-delete:hover {
  color: var(--danger);
  background: var(--danger-muted);
}

.draft-empty,
.trash-empty {
  padding: 16px 8px;
  font-size: 0.76rem;
  color: var(--text-muted);
}

.trash-toggle {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
  margin-top: 8px;
  padding: 10px 8px 4px;
  font-size: 0.78rem;
  color: var(--text-muted);
  border-top: 1px solid var(--border-subtle);
}

.trash-toggle:hover {
  color: var(--text-primary);
}

.trash-toggle b {
  display: grid;
  place-items: center;
  min-width: 20px;
  height: 20px;
  font: 0.64rem var(--font-mono);
  background: var(--bg-elevated);
  border-radius: var(--radius-pill);
}

.trash-toggle__chevron {
  margin-left: auto;
  transition: transform var(--transition-fast);
}

.trash-toggle[aria-expanded='true'] .trash-toggle__chevron {
  transform: rotate(180deg);
}

.trash-box {
  margin-top: 8px;
  padding: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
}

.trash-head {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 0.74rem;
}

.trash-head button {
  font-size: 0.7rem;
  color: var(--danger);
}

.trash-list {
  display: grid;
  gap: 6px;
  max-height: 240px;
  overflow-y: auto;
}

.trash-item {
  display: grid;
  gap: 6px;
  padding: 8px;
  background: var(--bg-surface);
  border-radius: var(--radius-xs);
}

.trash-item > div:first-child {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.trash-item strong {
  overflow: hidden;
  font-size: 0.76rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trash-item span {
  font: 0.62rem var(--font-mono);
  color: var(--text-muted);
}

.trash-actions {
  display: flex;
  gap: 4px;
}

.trash-actions button {
  padding: 2px 8px;
  font-size: 0.7rem;
  color: var(--accent);
  border-radius: var(--radius-xs);
}

.trash-actions button:hover {
  background: var(--accent-muted);
}

.trash-actions .is-danger {
  margin-left: auto;
  color: var(--danger);
}

.trash-actions .is-danger:hover {
  background: var(--danger-muted);
}
</style>
