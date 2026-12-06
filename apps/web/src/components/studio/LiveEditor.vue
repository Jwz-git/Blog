<template>
  <div ref="host" class="live-editor"></div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createEditor } from '../../editor/index.js'

const props = defineProps({
  modelValue: { type: String, required: true },
  /** 当前文章的 id：变化时换成新文档并清空撤销记录 */
  documentId: { type: String, default: '' },
  /** 把 /image/xxx 换成写作台本地图片的地址 */
  resolveImage: { type: Function, default: null },
  /** 本地图片列表的指纹：图片读取完成或改名后变化，用来刷新预览里的图片 */
  imagesKey: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue', 'files'])

const host = ref(null)
let editor = null
let lastValue = props.modelValue

const resolver = () => (props.resolveImage ? src => props.resolveImage(src) : null)

onMounted(() => {
  editor = createEditor({
    parent: host.value,
    doc: props.modelValue,
    resolveImage: resolver(),
    onChange: value => {
      lastValue = value
      emit('update:modelValue', value)
    },
    onFiles: files => emit('files', files)
  })
})

watch(
  () => [props.documentId, props.modelValue],
  ([id, value], [previousId]) => {
    if (!editor) return
    if (id !== previousId) editor.reset(value)
    else if (value !== lastValue) editor.replace(value)
    lastValue = value
  }
)

watch(
  () => props.imagesKey,
  () => editor?.setResolveImage(resolver())
)

onBeforeUnmount(() => editor?.destroy())

defineExpose({
  format: name => editor?.format(name),
  insertLines: text => editor?.insertLines(text),
  focus: () => editor?.focus()
})
</script>
