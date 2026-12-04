<template>
  <section
    ref="root"
    class="music-player"
    :class="{ 'is-expanded': expanded, 'is-playing': playing, 'is-dragging': dragging, 'is-collapsed': collapsed }"
    :style="{ right: `${position.x}px`, bottom: `${position.y}px` }"
    aria-label="音乐播放器"
  >
    <Transition name="panel">
      <div v-if="expanded && !collapsed" id="music-player-panel" class="player-panel">
        <div class="player-row">
          <span class="player-time">{{ formatTime(currentTime) }}</span>
          <input
            class="player-range"
            type="range"
            min="0"
            :max="duration || 0"
            step="0.1"
            :value="currentTime"
            :disabled="!duration"
            :style="{ '--fill': `${progress}%` }"
            aria-label="播放进度"
            :aria-valuetext="`${formatTime(currentTime)} / ${formatTime(duration)}`"
            @input="seek"
          />
          <span class="player-time">{{ formatTime(duration) }}</span>
        </div>

        <div class="player-row">
          <button type="button" class="player-btn" :aria-label="muted ? '取消静音' : '静音'" @click="toggleMute">
            <AppIcon :name="muted || volume === 0 ? 'volume-off' : 'volume'" :size="15" />
          </button>
          <input
            class="player-range"
            type="range"
            min="0"
            max="1"
            step="0.01"
            :value="muted ? 0 : volume"
            :style="{ '--fill': `${(muted ? 0 : volume) * 100}%` }"
            aria-label="音量"
            :aria-valuetext="`${Math.round((muted ? 0 : volume) * 100)}%`"
            @input="setVolume"
          />
        </div>

        <p v-if="error" class="player-error" role="status">{{ error }}</p>

        <ol class="player-list" aria-label="播放列表">
          <li v-for="(song, index) in songs" :key="song.url">
            <button
              type="button"
              :class="{ 'is-current': index === currentIndex }"
              :aria-current="index === currentIndex ? 'true' : undefined"
              @click="playAt(index)"
            >
              <span class="player-list__index">{{ String(index + 1).padStart(2, '0') }}</span>
              <span class="player-list__title">{{ song.title }}</span>
              <span class="player-list__artist">{{ song.artist }}</span>
            </button>
          </li>
        </ol>
      </div>
    </Transition>

    <Transition name="dock" mode="out-in">
      <button
        v-if="collapsed"
        key="disc"
        type="button"
        class="player-disc"
        :aria-label="`展开播放器，当前歌曲：${current.title}`"
        title="点击展开，按住可拖动"
        @pointerdown="onPointerDown"
        @click="onDiscClick"
      >
        <span class="player-disc__vinyl" aria-hidden="true"></span>
      </button>

      <div v-else key="bar" class="player-bar">
        <button
          type="button"
          class="player-handle"
          :aria-expanded="expanded"
          aria-controls="music-player-panel"
          :aria-label="`${expanded ? '收起' : '展开'}播放面板，当前歌曲：${current.title}`"
          title="点击展开，按住可拖动"
          @pointerdown="onPointerDown"
          @click="onHandleClick"
        >
          <span class="player-eq" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="player-meta">
            <span class="player-title">{{ current.title }}</span>
            <span class="player-artist">{{ current.artist || '未知歌手' }}</span>
          </span>
        </button>

        <div class="player-controls">
          <button type="button" class="player-btn" aria-label="上一首" @click="step(-1)">
            <AppIcon name="skip-back" :size="15" />
          </button>
          <button type="button" class="player-btn player-btn--play" :aria-label="playing ? '暂停' : '播放'" @click="togglePlay">
            <AppIcon :name="playing ? 'pause' : 'play'" :size="16" />
          </button>
          <button type="button" class="player-btn" aria-label="下一首" @click="step(1)">
            <AppIcon name="skip-forward" :size="15" />
          </button>
          <button type="button" class="player-btn player-btn--fold" aria-label="收起播放器" title="收起" @click="collapse">
            <AppIcon name="minus" :size="15" />
          </button>
        </div>
      </div>
    </Transition>

    <audio
      ref="audio"
      :src="current.url"
      preload="none"
      @play="onPlay"
      @pause="playing = false"
      @timeupdate="currentTime = audio.currentTime"
      @durationchange="duration = Number.isFinite(audio.duration) ? audio.duration : 0"
      @ended="step(1)"
      @error="onError"
    ></audio>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { songs } from '../data/music.js'

const POSITION_KEY = 'music-player-position'
const VOLUME_KEY = 'music-player-volume'
const COLLAPSED_KEY = 'music-player-collapsed'
const DRAG_THRESHOLD = 6
const EDGE = 8

const readJson = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 存储不可用时忽略
  }
}

const root = ref(null)
const audio = ref(null)
const expanded = ref(false)
const playing = ref(false)
const currentIndex = ref(0)
const currentTime = ref(0)
const duration = ref(0)
const volume = ref(Math.min(1, Math.max(0, Number(readJson(VOLUME_KEY, 0.25)) || 0)))
const muted = ref(false)
const error = ref('')
const position = ref({ x: 20, y: 20 })
const dragging = ref(false)
// 收起成一张唱片：手机屏幕上默认收起，避免挡住正文；之后记住用户的选择
const collapsed = ref(Boolean(readJson(COLLAPSED_KEY, window.matchMedia?.('(max-width: 640px)').matches ?? false)))

const current = computed(() => songs[currentIndex.value])
const progress = computed(() => (duration.value ? (currentTime.value / duration.value) * 100 : 0))

/* ---------- 播放控制 ---------- */
async function play() {
  error.value = ''
  try {
    await audio.value.play()
  } catch (reason) {
    // 切歌时上一次 play() 被新的 load() 打断属于正常情况
    if (reason?.name !== 'AbortError') error.value = '这首歌暂时无法播放，换一首试试吧。'
  }
}

const togglePlay = () => (audio.value.paused ? play() : audio.value.pause())

async function playAt(index) {
  currentIndex.value = (index + songs.length) % songs.length
  currentTime.value = 0
  duration.value = 0
  await nextTick()
  audio.value.load()
  await play()
}

const step = delta => playAt(currentIndex.value + delta)

const seek = event => {
  audio.value.currentTime = Number(event.target.value)
}

const toggleMute = () => {
  // 音量为 0 时取消静音，恢复到默认音量
  if (muted.value && volume.value === 0) volume.value = 0.25
  muted.value = !muted.value
}

const setVolume = event => {
  volume.value = Number(event.target.value)
  muted.value = volume.value === 0
}

const onPlay = () => {
  playing.value = true
  updateMediaSession()
}

const onError = () => {
  if (!audio.value?.getAttribute('src')) return
  playing.value = false
  error.value = '音频加载失败，请检查网络后重试。'
}

const formatTime = seconds => {
  if (!seconds || !Number.isFinite(seconds)) return '0:00'
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

watch([volume, muted], () => {
  if (audio.value) audio.value.volume = muted.value ? 0 : volume.value
})
watch(volume, value => writeJson(VOLUME_KEY, value))

/* ---------- 系统媒体控制（锁屏、耳机按键） ---------- */
function updateMediaSession() {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
  navigator.mediaSession.metadata = new MediaMetadata({
    title: current.value.title,
    artist: current.value.artist,
    album: "Jwz's Blog"
  })
}

function registerMediaActions() {
  if (!('mediaSession' in navigator)) return
  const actions = {
    play,
    pause: () => audio.value.pause(),
    previoustrack: () => step(-1),
    nexttrack: () => step(1)
  }
  for (const [action, handler] of Object.entries(actions)) {
    try {
      navigator.mediaSession.setActionHandler(action, handler)
    } catch {
      // 浏览器不支持该操作
    }
  }
}

/* ---------- 拖动：只有左侧歌曲信息区可以拖，按钮保持正常点击 ---------- */
let drag = null
let suppressClickUntil = 0

const clamp = ({ x, y }) => {
  const element = root.value
  const width = element?.offsetWidth || 290
  const height = element?.offsetHeight || 56
  return {
    x: Math.round(Math.min(Math.max(EDGE, x), Math.max(EDGE, window.innerWidth - width - EDGE))),
    y: Math.round(Math.min(Math.max(EDGE, y), Math.max(EDGE, window.innerHeight - height - EDGE)))
  }
}

const keepInViewport = () => (position.value = clamp(position.value))

function onPointerDown(event) {
  if (event.button !== 0) return
  const handle = event.currentTarget
  drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, origin: { ...position.value }, moved: false }
  handle.setPointerCapture(event.pointerId)
  handle.addEventListener('pointermove', onPointerMove)
  handle.addEventListener('pointerup', onPointerEnd)
  handle.addEventListener('pointercancel', onPointerEnd)
}

function onPointerMove(event) {
  if (!drag || event.pointerId !== drag.id) return
  const dx = event.clientX - drag.startX
  const dy = event.clientY - drag.startY
  if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
  drag.moved = true
  dragging.value = true
  position.value = clamp({ x: drag.origin.x - dx, y: drag.origin.y - dy })
}

function onPointerEnd(event) {
  const handle = event.currentTarget
  handle.removeEventListener('pointermove', onPointerMove)
  handle.removeEventListener('pointerup', onPointerEnd)
  handle.removeEventListener('pointercancel', onPointerEnd)
  if (drag?.moved) {
    // 拖动结束后浏览器仍会派发一次 click，忽略它以免误触展开
    suppressClickUntil = performance.now() + 350
    writeJson(POSITION_KEY, position.value)
  }
  drag = null
  dragging.value = false
}

function onHandleClick() {
  if (performance.now() < suppressClickUntil) return
  expanded.value = !expanded.value
}

function onDiscClick() {
  if (performance.now() < suppressClickUntil) return
  collapsed.value = false
}

function collapse() {
  expanded.value = false
  collapsed.value = true
}

watch(collapsed, value => writeJson(COLLAPSED_KEY, value))
// 展开、收起后尺寸变化，重新确认播放器仍在窗口内（等过渡动画换上新元素后再量）
watch([expanded, collapsed], () => setTimeout(keepInViewport, 260))

onMounted(() => {
  audio.value.volume = volume.value
  const saved = readJson(POSITION_KEY, null)
  if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) position.value = clamp(saved)
  registerMediaActions()
  window.addEventListener('resize', keepInViewport, { passive: true })
})

onUnmounted(() => {
  window.removeEventListener('resize', keepInViewport)
  audio.value?.pause()
})
</script>

<style scoped>
.music-player {
  position: fixed;
  z-index: var(--z-player);
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
  width: 314px;
  max-width: calc(100vw - 16px);
}

.music-player.is-collapsed {
  width: auto;
}

.player-bar,
.player-panel {
  width: 100%;
}

/* 收起状态：一张唱片，播放时缓慢旋转 */
.player-disc {
  position: relative;
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  cursor: grab;
  user-select: none;
  background: var(--surface-glass);
  border: 1px solid var(--border-primary);
  border-radius: 50%;
  box-shadow: var(--shadow-md);
  backdrop-filter: blur(18px);
  touch-action: none;
  transition:
    border-color var(--transition-normal),
    transform 0.4s var(--ease-out-expo);
}

.player-disc:hover {
  border-color: var(--accent-border);
  transform: scale(1.06);
}

.is-dragging .player-disc {
  cursor: grabbing;
}

.player-disc__vinyl {
  position: absolute;
  inset: 5px;
  background:
    radial-gradient(circle, var(--bg-primary) 0 2px, transparent 2.5px),
    radial-gradient(circle, transparent 0 7px, #0b0a08 7.5px),
    var(--accent-gradient);
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 6%);
  animation: vinyl-spin 5s linear infinite paused;
}

/* 唱片纹路 */
.player-disc__vinyl::after {
  position: absolute;
  inset: 0;
  content: '';
  background: repeating-radial-gradient(circle, transparent 0 2px, rgb(255 255 255 / 5%) 2.5px 3px);
  border-radius: 50%;
  -webkit-mask: radial-gradient(circle, transparent 0 8px, #000 8.5px);
  mask: radial-gradient(circle, transparent 0 8px, #000 8.5px);
}

/* 高光画在不旋转的外层，转动时反光位置保持不变 */
.player-disc::after {
  position: absolute;
  inset: 5px;
  pointer-events: none;
  content: '';
  background: linear-gradient(135deg, rgb(255 255 255 / 16%), transparent 42%);
  border-radius: 50%;
}

.is-playing .player-disc__vinyl {
  animation-play-state: running;
}

@keyframes vinyl-spin {
  to {
    transform: rotate(360deg);
  }
}

.dock-enter-active,
.dock-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.25s var(--ease-out-expo);
  transform-origin: right bottom;
}

.dock-enter-from,
.dock-leave-to {
  opacity: 0;
  transform: scale(0.88);
}

.player-bar {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 8px 6px 6px;
  background: var(--surface-glass);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
  backdrop-filter: blur(18px);
  transition: border-color var(--transition-normal);
}

.music-player:hover .player-bar,
.is-expanded .player-bar {
  border-color: var(--hover-border);
}

.is-dragging .player-bar {
  box-shadow: var(--shadow-lg);
}

/* 歌曲信息：点击展开，按住拖动 */
.player-handle {
  display: flex;
  flex: 1;
  gap: 10px;
  align-items: center;
  min-width: 0;
  padding: 6px 8px;
  text-align: left;
  cursor: grab;
  user-select: none;
  border-radius: var(--radius-md);
  touch-action: none;
}

.is-dragging .player-handle {
  cursor: grabbing;
}

.player-handle:hover {
  background: var(--bg-surface-hover);
}

.player-meta {
  display: grid;
  min-width: 0;
  line-height: 1.35;
}

.player-title,
.player-artist {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.player-title {
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--text-primary);
}

.player-artist {
  font-size: 0.7rem;
  color: var(--text-muted);
}

/* 跳动的音量条，暂停时静止 */
.player-eq {
  display: flex;
  flex: 0 0 auto;
  gap: 2px;
  align-items: flex-end;
  width: 14px;
  height: 14px;
}

.player-eq i {
  flex: 1;
  height: 35%;
  background: var(--accent);
  border-radius: 1px;
  opacity: 0.75;
}

.player-eq i:nth-child(2) {
  height: 70%;
}

.is-playing .player-eq i {
  animation: equalize 0.9s ease-in-out infinite alternate;
}

.is-playing .player-eq i:nth-child(2) {
  animation-delay: -0.3s;
}

.is-playing .player-eq i:nth-child(3) {
  animation-delay: -0.6s;
}

@keyframes equalize {
  from {
    height: 20%;
  }

  to {
    height: 100%;
  }
}

.player-controls {
  display: flex;
  flex: 0 0 auto;
  gap: 2px;
  align-items: center;
}

.player-btn {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 32px;
  height: 32px;
  color: var(--text-secondary);
  border-radius: 50%;
  transition:
    color var(--transition-fast),
    background-color var(--transition-fast);
}

.player-btn:hover {
  color: var(--text-primary);
  background: var(--bg-elevated);
}

.player-btn--play {
  width: 36px;
  height: 36px;
  color: var(--accent);
  background: var(--accent-muted);
}

.player-btn--play:hover {
  color: var(--accent-hover);
  background: var(--accent-muted);
}

.player-btn--fold {
  width: 28px;
  color: var(--text-muted);
}

/* 展开面板 */
.player-panel {
  display: grid;
  gap: 10px;
  padding: 14px;
  background: var(--bg-surface);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
}

.player-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.player-time {
  min-width: 34px;
  font: 0.68rem var(--font-mono);
  color: var(--text-muted);
  text-align: center;
}

.player-range {
  --fill: 0%;

  flex: 1;
  height: 18px;
  cursor: pointer;
  background: transparent;
  appearance: none;
}

.player-range:disabled {
  cursor: default;
  opacity: 0.5;
}

.player-range::-webkit-slider-runnable-track {
  height: 4px;
  background: linear-gradient(to right, var(--accent) var(--fill), var(--border-primary) var(--fill));
  border-radius: 2px;
}

.player-range::-moz-range-track {
  height: 4px;
  background: linear-gradient(to right, var(--accent) var(--fill), var(--border-primary) var(--fill));
  border-radius: 2px;
}

.player-range::-webkit-slider-thumb {
  width: 12px;
  height: 12px;
  margin-top: -4px;
  background: var(--accent);
  border: 2px solid var(--bg-surface);
  border-radius: 50%;
  appearance: none;
}

.player-range::-moz-range-thumb {
  width: 10px;
  height: 10px;
  background: var(--accent);
  border: 2px solid var(--bg-surface);
  border-radius: 50%;
}

.player-error {
  margin: 0;
  font-size: 0.75rem;
  color: var(--danger);
}

.player-list {
  max-height: min(240px, 40vh);
  margin: 0 -6px;
  padding-top: 8px;
  overflow-y: auto;
  border-top: 1px solid var(--border-subtle);
}

.player-list button {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  gap: 8px;
  align-items: baseline;
  width: 100%;
  padding: 7px 8px;
  font-size: 0.8rem;
  color: var(--text-secondary);
  text-align: left;
  border-radius: var(--radius-sm);
}

.player-list button:hover {
  color: var(--text-primary);
  background: var(--bg-surface-hover);
}

.player-list button.is-current {
  color: var(--accent);
}

.player-list__index {
  font: 0.66rem var(--font-mono);
  color: var(--text-muted);
}

.player-list__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.player-list__artist {
  font-size: 0.7rem;
  color: var(--text-muted);
}

.panel-enter-active,
.panel-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s var(--ease-out);
}

.panel-enter-from,
.panel-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (width <= 480px) {
  .music-player {
    width: 286px;
  }

  .music-player.is-collapsed {
    width: auto;
  }
}
</style>
