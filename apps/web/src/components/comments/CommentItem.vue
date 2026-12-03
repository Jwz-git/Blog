<template>
  <li :id="`comment-${comment.id}`" class="comment" :class="{ 'is-reply': depth > 0 }">
    <img v-if="comment.author.avatarUrl" class="comment__avatar" :src="comment.author.avatarUrl" alt="" loading="lazy" />
    <span v-else class="comment__avatar comment__avatar--initial" aria-hidden="true">{{ initial }}</span>

    <div class="comment__main">
      <div class="comment__head">
        <strong class="comment__author">{{ comment.author.login }}</strong>
        <span v-if="comment.author.role === 'admin'" class="comment__badge">博主</span>
        <span v-if="parent" class="comment__target">回复 @{{ parent.author.login }}</span>
        <span v-else-if="comment.parentId" class="comment__target">回复了一条已删除的评论</span>
      </div>

      <form v-if="editing" class="comment__edit" @submit.prevent="emit('save')">
        <label class="visually-hidden" :for="`edit-${comment.id}`">编辑评论</label>
        <textarea
          :id="`edit-${comment.id}`"
          ref="editor"
          :value="draft"
          maxlength="2000"
          rows="3"
          @input="emit('update:draft', $event.target.value)"
          @keydown.enter.ctrl.prevent="emit('save')"
          @keydown.enter.meta.prevent="emit('save')"
          @keydown.esc.prevent="emit('cancel')"
        ></textarea>
        <div class="comment__actions">
          <button type="submit" class="btn btn--accent btn--small" :disabled="saving || !draft.trim()">
            {{ saving ? '保存中…' : '保存' }}
          </button>
          <button type="button" class="btn btn--ghost btn--small" :disabled="saving" @click="emit('cancel')">取消</button>
        </div>
      </form>
      <p v-else class="comment__body">{{ comment.body }}</p>

      <div class="comment__footer">
        <span class="comment__time">
          <time :datetime="comment.createdAt" :title="exactTime(comment.createdAt)">{{ relativeTime(comment.createdAt) }}</time>
          <span v-if="edited" :title="`编辑于 ${exactTime(comment.updatedAt)}`">· 已编辑</span>
        </span>
        <span v-if="!editing && (canReply || canEdit || canDelete)" class="comment__actions">
          <button v-if="canReply" type="button" @click="emit('reply')">回复</button>
          <button v-if="canEdit" type="button" @click="emit('edit')">编辑</button>
          <button v-if="canDelete" type="button" class="is-danger" @click="emit('remove')">删除</button>
        </span>
      </div>
    </div>
  </li>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { exactTime, relativeTime } from '../../utils/format.js'

const props = defineProps({
  comment: { type: Object, required: true },
  parent: { type: Object, default: null },
  depth: { type: Number, default: 0 },
  canReply: { type: Boolean, default: false },
  canEdit: { type: Boolean, default: false },
  canDelete: { type: Boolean, default: false },
  editing: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  draft: { type: String, default: '' }
})
const emit = defineEmits(['reply', 'edit', 'cancel', 'save', 'remove', 'update:draft'])

const editor = ref(null)
const initial = computed(() => props.comment.author.login?.slice(0, 1).toUpperCase() || '?')
const edited = computed(() => new Date(props.comment.updatedAt) - new Date(props.comment.createdAt) > 1000)

watch(
  () => props.editing,
  async editing => {
    if (!editing) return
    await nextTick()
    editor.value?.focus()
  }
)
</script>

<style scoped>
.comment {
  display: flex;
  gap: 14px;
  padding: 20px 0;
  border-bottom: 1px solid var(--border-subtle);
}

.comment.is-reply {
  margin-left: 50px;
  padding-left: 16px;
  border-left: 2px solid var(--border-subtle);
}

.comment__avatar {
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  object-fit: cover;
  border-radius: 50%;
}

.comment__avatar--initial {
  display: grid;
  place-items: center;
  font: 600 0.85rem var(--font-mono);
  color: var(--accent);
  background: var(--accent-muted);
}

.comment__main {
  flex: 1;
  min-width: 0;
}

.comment__head {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  align-items: center;
}

.comment__author {
  font-size: 0.9rem;
  color: var(--text-primary);
}

.comment__badge {
  padding: 0 6px;
  font-size: 0.68rem;
  line-height: 1.6;
  color: var(--accent);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-xs);
}

.comment__target {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.comment__body {
  margin: 8px 0 10px;
  font-size: 0.92rem;
  line-height: 1.75;
  color: var(--text-secondary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.comment__edit {
  margin: 10px 0;
}

.comment__edit textarea {
  display: block;
  width: 100%;
  min-height: 84px;
  margin-bottom: 10px;
  padding: 10px 12px;
  line-height: 1.7;
  resize: vertical;
  background: var(--bg-surface);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-sm);
}

.comment__edit textarea:focus {
  border-color: var(--accent-border);
  outline: none;
}

.comment__footer {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  align-items: center;
  justify-content: space-between;
}

.comment__time {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.comment__actions {
  display: flex;
  gap: 4px;
}

.comment__footer .comment__actions button {
  padding: 2px 8px;
  font-size: 0.76rem;
  color: var(--text-muted);
  border-radius: var(--radius-xs);
}

.comment__footer .comment__actions button:hover {
  color: var(--accent);
  background: var(--accent-muted);
}

.comment__footer .comment__actions button.is-danger:hover {
  color: var(--danger);
  background: var(--danger-muted);
}

@media (width <= 640px) {
  .comment.is-reply {
    margin-left: 18px;
    padding-left: 12px;
  }

  .comment__avatar {
    width: 32px;
    height: 32px;
  }
}
</style>
