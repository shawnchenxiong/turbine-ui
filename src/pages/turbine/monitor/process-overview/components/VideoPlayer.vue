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
const retryPause = 2000

const startWebRTC = () => {
  if (!playerContainer.value) return
  playerContainer.value.innerHTML = ''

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
  playerContainer.value.appendChild(video)

  const whepUrl = props.url

  const pc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
  })
  peerConnection = pc

  pc.addTransceiver('video', { direction: 'recvonly' })
  pc.addTransceiver('audio', { direction: 'recvonly' })

  pc.ontrack = (event) => {
    if (event.streams && event.streams[0] && video) {
      video.srcObject = event.streams[0]
    }
  }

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
        throw new Error(`WHEP ${response.status}`)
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
      console.log('[VideoPlayer] WebRTC 连接成功')
    })
    .catch((err) => {
      console.error('[VideoPlayer] WebRTC 连接失败:', err.message || err)
      restartTimeout = setTimeout(startWebRTC, retryPause)
    })
}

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
    setTimeout(() => { if (!done) { done = true; resolve() } }, timeoutMs)
  })
}

const destroy = () => {
  if (restartTimeout) {
    clearTimeout(restartTimeout)
    restartTimeout = null
  }
  if (peerConnection) {
    peerConnection.close()
    peerConnection = null
  }
  if (video) {
    video.pause()
    video.srcObject = null
    video = null
  }
  if (playerContainer.value) {
    playerContainer.value.innerHTML = ''
  }
}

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
