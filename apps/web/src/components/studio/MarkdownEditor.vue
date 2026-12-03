<template>
  <div class="markdown-editor">
    <div class="format-bar" role="toolbar" aria-label="格式工具">
      <template v-for="group in toolGroups" :key="group[0].title">
        <button
          v-for="tool in group"
          :key="tool.title"
          type="button"
          class="format-bar__btn"
          :title="tool.shortcut ? `${tool.title}（${tool.shortcut}）` : tool.title"
          @click="apply(tool)"
        >
          {{ tool.label }}
        </button>
        <span class="format-bar__divider" aria-hidden="true"></span>
      </template>
      <button type="button" class="format-bar__btn" title="撤销（Ctrl+Z）" @click="command('undo')">
        <AppIcon name="undo" :size="15" />
      </button>
      <button type="button" class="format-bar__btn" title="重做（Ctrl+Shift+Z）" @click="command('redo')">
        <AppIcon name="redo" :size="15" />
      </button>
    </div>
    <textarea
      ref="textarea"
      :value="modelValue"
      spellcheck="false"
      aria-label="正文（Markdown）"
      placeholder="从这里开始写作，支持 Markdown。可以直接把图片拖进来或粘贴截图。"
      @input="emit('update:modelValue', $event.target.value)"
      @keydown="onKeydown"
      @paste="onPaste"
      @dragover.prevent
      @drop="onDrop"
    ></textarea>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import AppIcon from '../AppIcon.vue'

defineProps({ modelValue: { type: String, required: true } })
const emit = defineEmits(['update:modelValue', 'files'])

const textarea = ref(null)

const toolGroups = [
  [
    { label: 'H2', title: '二级标题', line: '## ' },
    { label: 'H3', title: '三级标题', line: '### ' }
  ],
  [
    { label: 'B', title: '粗体', before: '**', after: '**', placeholder: '粗体', key: 'b', shortcut: 'Ctrl+B' },
    { label: 'I', title: '斜体', before: '*', after: '*', placeholder: '斜体', key: 'i', shortcut: 'Ctrl+I' },
    { label: 'S', title: '删除线', before: '~~', after: '~~', placeholder: '删除线' },
    { label: '`', title: '行内代码', before: '`', after: '`', placeholder: 'code' }
  ],
  [
    { label: '❝', title: '引用', line: '> ' },
    { label: '•', title: '无序列表', line: '- ' },
    { label: '1.', title: '有序列表', line: '1. ' },
    { label: '☑', title: '任务列表', line: '- [ ] ' }
  ],
  [
    { label: '🔗', title: '链接', before: '[', after: '](https://)', placeholder: '链接文字', key: 'k', shortcut: 'Ctrl+K' },
    { label: '</>', title: '代码块', block: '```js\n', after: '\n```', placeholder: '// 代码' },
    { label: '▦', title: '表格', block: '| 列一 | 列二 |\n| --- | --- |\n| 内容 | 内容 |', after: '' },
    { label: '—', title: '分隔线', block: '---', after: '' }
  ]
]
const shortcuts = new Map(toolGroups.flat().filter(tool => tool.key).map(tool => [tool.key, tool]))

/**
 * 用 execCommand('insertText') 修改文本，这样格式操作也能被 Ctrl+Z 撤销；
 * 浏览器不支持时退回到 setRangeText。
 */
function replaceRange(start, end, text, selectStart, selectEnd) {
  const element = textarea.value
  element.focus()
  element.setSelectionRange(start, end)
  if (!document.execCommand?.('insertText', false, text)) {
    element.setRangeText(text, start, end, 'end')
    element.dispatchEvent(new Event('input', { bubbles: true }))
  }
  element.setSelectionRange(selectStart, selectEnd)
}

function wrap({ before, after = '', placeholder = '' }) {
  const { selectionStart: start, selectionEnd: end, value } = textarea.value
  const selected = value.slice(start, end) || placeholder
  replaceRange(start, end, before + selected + after, start + before.length, start + before.length + selected.length)
}

/** 给选中的每一行加上前缀（标题、引用、列表）。 */
function prefixLines(prefix) {
  const { selectionStart, selectionEnd, value } = textarea.value
  const start = value.lastIndexOf('\n', selectionStart - 1) + 1
  const lineEnd = value.indexOf('\n', selectionEnd)
  const end = lineEnd === -1 ? value.length : lineEnd
  const lines = value.slice(start, end).split('\n')
  const text = lines.map((line, index) => (prefix === '1. ' ? `${index + 1}. ` : prefix) + line).join('\n')
  replaceRange(start, end, text, start + text.length, start + text.length)
}

/** 插入独立成段的内容（代码块、表格、分隔线），前后自动补空行。 */
function insertBlock({ block, after = '', placeholder = '' }) {
  const { selectionStart: start, selectionEnd: end, value } = textarea.value
  const selected = value.slice(start, end) || placeholder
  const lead = start === 0 || value.slice(0, start).endsWith('\n\n') ? '' : value[start - 1] === '\n' ? '\n' : '\n\n'
  const text = `${lead}${block}${selected}${after}\n\n`
  const cursor = start + lead.length + block.length
  replaceRange(start, end, text, cursor, cursor + selected.length)
}

function apply(tool) {
  if (tool.line) prefixLines(tool.line)
  else if (tool.block) insertBlock(tool)
  else wrap(tool)
}

function command(name) {
  textarea.value.focus()
  document.execCommand(name)
}

function onKeydown(event) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
  const tool = shortcuts.get(event.key.toLowerCase())
  if (!tool) return
  event.preventDefault()
  apply(tool)
}

const imageFiles = list => [...(list || [])].filter(file => file.type.startsWith('image/'))

function onPaste(event) {
  const files = imageFiles(event.clipboardData?.files)
  if (!files.length) return
  event.preventDefault()
  emit('files', files)
}

function onDrop(event) {
  const files = imageFiles(event.dataTransfer?.files)
  if (!files.length) return
  event.preventDefault()
  // 把光标移到松手的位置附近：浏览器不提供精确位置，这里保持当前光标
  emit('files', files)
}

/** 在光标处插入一段 Markdown（例如图片引用）。 */
function insertAtCursor(text) {
  const { selectionStart: start, selectionEnd: end, value } = textarea.value
  const lead = start === 0 || value[start - 1] === '\n' ? '' : '\n'
  const content = `${lead}${text}\n`
  replaceRange(start, end, content, start + content.length, start + content.length)
}

defineExpose({ insertAtCursor, focus: () => textarea.value?.focus() })
</script>

<style scoped>
.markdown-editor {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.format-bar {
  display: flex;
  flex: 0 0 auto;
  gap: 2px;
  align-items: center;
  padding: 6px 10px;
  overflow-x: auto;
  border-bottom: 1px solid var(--border-subtle);
  scrollbar-width: none;
}

.format-bar::-webkit-scrollbar {
  display: none;
}

.format-bar__btn {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  min-width: 30px;
  height: 30px;
  padding: 0 7px;
  font: 600 0.74rem var(--font-mono);
  color: var(--text-secondary);
  border-radius: var(--radius-sm);
  transition:
    color var(--transition-fast),
    background-color var(--transition-fast);
}

.format-bar__btn:hover {
  color: var(--accent);
  background: var(--accent-muted);
}

.format-bar__divider {
  flex: 0 0 auto;
  width: 1px;
  height: 18px;
  margin: 0 6px;
  background: var(--border-subtle);
}

textarea {
  flex: 1;
  width: 100%;
  min-height: 0;
  padding: 20px 22px 40px;
  font: 14px/1.8 var(--font-mono);
  color: var(--text-primary);
  resize: none;
  background: transparent;
  border: 0;
  outline: none;
  tab-size: 2;
}

textarea::placeholder {
  color: var(--text-muted);
}
</style>
