<template>
  <div ref="playerContainer" class="video-player-container"></div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import Player from 'xgplayer'
import FlvPlugin from 'xgplayer-flv'
import HlsPlugin from 'xgplayer-hls'

interface Props {
  url: string
  poster?: string
  autoplay?: boolean
  muted?: boolean
  controls?: boolean
  width?: number | string
  height?: number | string
}

const props = withDefaults(defineProps<Props>(), {
  poster: '',
  autoplay: true,
  muted: true,
  controls: true,
  width: '100%',
  height: '100%'
})

const playerContainer = ref<HTMLElement>()
let player: Player | null = null

// 检测视频格式
const detectFormat = (url: string): string => {
  const u = url.toLowerCase()
  if (u.includes('.flv') || u.startsWith('ws://') || u.startsWith('wss://') || u.includes('flv=')) return 'flv'
  if (u.includes('.m3u8') || u.includes('hls=')) return 'hls'
  if (/\.(mp4|webm|ogg|ogv|mov|avi|mkv)(\?.*)?$/i.test(url)) return 'mp4'
  return 'flv' // 默认使用 flv
}

// 初始化播放器
const initPlayer = () => {
  if (!playerContainer.value) return

  // 销毁旧播放器
  destroyPlayer()

  const format = detectFormat(props.url)
  console.log('[VideoPlayer] 格式:', format, 'URL:', props.url)

  const plugins: any[] = []
  let isLive = false

  if (format === 'flv') {
    plugins.push(FlvPlugin)
    isLive = true
  } else if (format === 'hls') {
    plugins.push(HlsPlugin)
  }

  const config: any = {
    el: playerContainer.value,
    url: props.url,
    width: props.width,
    height: props.height,
    autoplay: props.autoplay,
    muted: props.muted,
    playsinline: true,
    poster: props.poster,
    plugins: plugins,
    videoInit: true,
    isLive: isLive,
    closeVideoClick: true,
    closeVideoDblclick: true,
    controls: props.controls,
    lang: 'zh-cn'
  }

  // FLV 特殊配置
  if (format === 'flv') {
    config.flv = {
      targetLatency: 1,
      maxLatency: 2,
      disconnectTime: 0,
      fetchOptions: { mode: 'cors' }
    }
    config.mse = { liveBuffer: 0.2 }
  }

  // HLS 特殊配置
  if (format === 'hls') {
    config.hls = { fetchOptions: { mode: 'cors' } }
  }

  try {
    player = new Player(config)
    console.log('[VideoPlayer] 播放器初始化成功')
  } catch (error: any) {
    console.error('[VideoPlayer] 播放器初始化失败:', error)
    if (playerContainer.value) {
      playerContainer.value.innerHTML = `
        <div style="color:white;padding:20px;text-align:center;height:100%;display:flex;align-items:center;justify-content:center;background:#000;flex-direction:column;">
          <span>播放器初始化失败</span>
          <span style="font-size:12px;color:#aaa;margin-top:5px;">${error.message || error}</span>
        </div>
      `
    }
  }
}

// 销毁播放器
const destroyPlayer = () => {
  if (player) {
    try {
      player.destroy()
      console.log('[VideoPlayer] 播放器已销毁')
    } catch (error) {
      console.error('[VideoPlayer] 播放器销毁失败:', error)
    }
    player = null
  }
}

// 监听 URL 变化
watch(() => props.url, () => {
  if (props.url) {
    initPlayer()
  }
})

onMounted(() => {
  if (props.url) {
    // 延迟初始化，确保 DOM 已渲染
    setTimeout(() => {
      initPlayer()
    }, 100)
  }
})

onBeforeUnmount(() => {
  destroyPlayer()
})
</script>

<style lang="scss" scoped>
.video-player-container {
  width: 100%;
  height: 100%;
  background: #000;
  position: relative;
  overflow: hidden;

  :deep(.xgplayer) {
    width: 100% !important;
    height: 100% !important;
  }

  :deep(video) {
    width: 100%;
    height: 100%;
    object-fit: fill;
  }
}
</style>
