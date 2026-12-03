import { assetUrl } from '../utils/assets.js'

/** 音乐播放器的歌单。音频文件放在 apps/web/public/music 下，按顺序循环播放。 */
export const songs = [
  { title: '发如雪', artist: '周杰伦', file: '发如雪-周杰伦.mp3' },
  { title: '蝴蝶', artist: '陶喆', file: '蝴蝶-陶喆.mp3' },
  { title: 'Cruel Summer', artist: 'Taylor Swift', file: 'Cruel Summer-Taylor Swift.mp3' },
  { title: '愿与愁', artist: '林俊杰', file: '愿与愁-林俊杰.mp3' },
  { title: '乌鸦', artist: '许嵩', file: '乌鸦-许嵩.mp3' },
  { title: '改变自己', artist: '王力宏', file: '改变自己-王力宏.mp3' },
  { title: '春风吹', artist: '方大同', file: '春风吹-方大同.mp3' },
  { title: '孤高曼波', artist: '', file: '孤高曼波.mp3' }
].map(song => ({ ...song, url: assetUrl(`/music/${encodeURIComponent(song.file)}`) }))
