<template>
  <div ref="playerContainer" class="video-player-container"></div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'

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
let video: HTMLVideoElement | null = null
let peerConnection: RTCPeerConnection | null = null
let restartTimeout: ReturnType<typeof setTimeout> | null = null
let stallTimeout: ReturnType<typeof setTimeout> | null = null
let isReconnecting = false
const retryPause = 2000

/**
 * 触发自动重新连接逻辑
 * 清理现有连接实例，并在设定的延迟时间后重新发起信令连接
 */
const scheduleReconnect = () => {
  if (isReconnecting) return
  isReconnecting = true
  console.warn('[VideoPlayer] 触发自动重连机制，清理旧实例并重新发起 WebRTC 握手...')

  destroy()

  // 必须重新将 isReconnecting 设为 true，因为 destroy 会将其重置
  isReconnecting = true

  restartTimeout = setTimeout(() => {
    isReconnecting = false
    startWebRTC()
  }, retryPause)
}

/**
 * 处理视频播放卡顿与数据等待事件
 * 若视频流在播放中卡顿或停滞超过 6 秒，视为异常断流，执行自动重连
 */
const handleVideoStalled = () => {
  if (stallTimeout) clearTimeout(stallTimeout)
  stallTimeout = setTimeout(() => {
    console.warn('[VideoPlayer] 检测到视频流卡顿超过 6 秒，尝试重连...')
    scheduleReconnect()
  }, 6000)
}

/**
 * 视频正常播放时的处理
 * 重置卡顿超时计数器
 */
const handleVideoPlaying = () => {
  if (stallTimeout) {
    clearTimeout(stallTimeout)
    stallTimeout = null
  }
}

/**
 * 启动 WebRTC 播放流程 (WHEP 信令交互)
 */
const startWebRTC = () => {
  if (!playerContainer.value) return
  playerContainer.value.innerHTML = ''

  // 1. 创建原生 video 播放元素并进行配置
  video = document.createElement('video')
  video.autoplay = props.autoplay
  video.playsInline = true
  video.muted = props.muted
  video.controls = props.controls
  video.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback')
  video.disablePictureInPicture = true
  video.poster = props.poster
  video.style.width = '100%'
  video.style.height = '100%'
  video.style.objectFit = 'fill'
  video.style.background = '#000'
  video.style.pointerEvents = 'none'

  // 绑定事件监听以检测流卡顿与恢复
  video.addEventListener('waiting', handleVideoStalled)
  video.addEventListener('stalled', handleVideoStalled)
  video.addEventListener('playing', handleVideoPlaying)

  playerContainer.value.appendChild(video)

  const whepUrl = props.url

  // 2. 初始化 RTCPeerConnection
  const pc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
  })
  peerConnection = pc

  // 设定仅接收音视频轨道
  pc.addTransceiver('video', { direction: 'recvonly' })
  pc.addTransceiver('audio', { direction: 'recvonly' })

  // 监听 WebRTC 连接状态，连接中断时调度重连
  pc.onconnectionstatechange = () => {
    console.log('[VideoPlayer] WebRTC 连接状态变更:', pc.connectionState)
    if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
      console.warn('[VideoPlayer] WebRTC 连接中断，正在安排重连...')
      scheduleReconnect()
    }
  }

  // 监听 ICE 传输连接状态，传输层断开时调度重连
  pc.oniceconnectionstatechange = () => {
    console.log('[VideoPlayer] ICE 连接状态变更:', pc.iceConnectionState)
    if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
      console.warn('[VideoPlayer] ICE 传输层断开，正在安排重连...')
      scheduleReconnect()
    }
  }

  // 当远端媒体轨道到达时，绑定 to video 元素上
  pc.ontrack = (event) => {
    if (event.streams && event.streams[0] && video) {
      video.srcObject = event.streams[0]

      // 监听媒体轨道的静音/中断事件
      event.streams[0].getVideoTracks().forEach((track) => {
        track.onmute = () => {
          console.warn('[VideoPlayer] 视频轨道被静音/中断，准备重连...')
          scheduleReconnect()
        }
        track.onended = () => {
          console.warn('[VideoPlayer] 视频轨道已结束，准备重连...')
          scheduleReconnect()
        }
      })
    }
  }

  // 3. 信令握手：创建 Offer、收集 ICE、发送 POST 请求交互 SDP
  pc.createOffer()
    .then((offer) => pc.setLocalDescription(offer))
    .then(() => waitForIceGathering(pc, 2000))
    .then(() => {
      return fetch(whepUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/sdp' },
        body: pc.localDescription!.sdp,
      })
    })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`WHEP 信令服务返回错误 ${response.status}`)
      }
      return response.text()
    })
    .then((sdpAnswer) => {
      return pc.setRemoteDescription(new RTCSessionDescription({
        type: 'answer',
        sdp: sdpAnswer,
      }))
    })
    .then(() => {
      console.log('[VideoPlayer] WebRTC 成功建立会话并播放视频流')
    })
    .catch((err) => {
      console.error('[VideoPlayer] WebRTC 信令连接失败:', err.message || err)
      // 若建立连接失败，启动定时器重试
      restartTimeout = setTimeout(startWebRTC, retryPause)
    })
}

/**
 * 辅助函数：等待 ICE 候选者收集完成，以生成完整的 SDP
 */
function waitForIceGathering(pc: RTCPeerConnection, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve()
    let done = false
    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === 'complete' && !done) {
        done = true
        resolve()
      }
    }
    setTimeout(() => {
      if (!done) {
        done = true
        resolve()
      }
    }, timeoutMs)
  })
}

/**
 * 彻底销毁当前播放器实例与连接，释放网络及内存资源
 */
const destroy = () => {
  if (restartTimeout) {
    clearTimeout(restartTimeout)
    restartTimeout = null
  }
  if (stallTimeout) {
    clearTimeout(stallTimeout)
    stallTimeout = null
  }
  if (peerConnection) {
    try {
      peerConnection.close()
    } catch (e) {
      console.error('[VideoPlayer] 关闭 PeerConnection 异常:', e)
    }
    peerConnection = null
  }
  if (video) {
    try {
      video.removeEventListener('waiting', handleVideoStalled)
      video.removeEventListener('stalled', handleVideoStalled)
      video.removeEventListener('playing', handleVideoPlaying)
      video.pause()
      video.srcObject = null
    } catch (e) {
      console.error('[VideoPlayer] 清理 Video 状态异常:', e)
    }
    video = null
  }
  if (playerContainer.value) {
    playerContainer.value.innerHTML = ''
  }
  isReconnecting = false
}

// 监听视频地址属性变更，动态重启播放器
watch(() => props.url, () => {
  if (props.url) startWebRTC()
})

onMounted(() => {
  if (props.url) setTimeout(startWebRTC, 100)
})

onBeforeUnmount(() => {
  destroy()
})
</script>

<style lang="scss" scoped>
.video-player-container {
  width: 100%;
  height: 100%;
  background: #000;
  position: relative;
  overflow: hidden;

  :deep(video) {
    width: 100%;
    height: 100%;
    object-fit: fill;
  }
}
</style>
