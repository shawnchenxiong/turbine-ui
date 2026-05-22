<template>
  <div class="page-wrapper">
    <TurbineHeader />

    <div class="process-overview">
    <!-- 主内容区域 -->
    <div class="content">
      <!-- 上方：水坝（视频播放器叠加在上面） -->
      <div class="scene-card large">
        <img src="/images/dam.png" class="scene-image" alt="水坝" />
        <div class="data-labels">
          <div class="data-item" style="left: 5%; top: 10%">
            <div class="data-content">
              <div class="label">液位</div>
              <div class="value">85.16 <span class="unit">m</span></div>
            </div>
          </div>
          <div class="data-item" style="left: 5%; bottom: 25%">
            <div class="data-content">
              <div class="label">流量</div>
              <div class="value">2260.80 <span class="unit">m³/h</span></div>
            </div>
          </div>
        </div>

        <!-- 视频播放器叠加在右上角 -->
        <div class="video-overlay">
          <VideoPlayer
            url="https://localhost:8889/live/whep"
            :autoplay="true"
            :muted="true"
            :controls="false"
          />
        </div>
      </div>

      <!-- 下方：光伏电站和风力发电机 -->
      <div class="bottom-row">
        <!-- 左下：光伏电站 -->
        <div class="scene-card small">
          <img src="/images/ev.png" class="scene-image" alt="光伏电站" />
          <div class="data-labels">
            <div class="data-item" style="left: 5%; top: 10%">
              <div class="data-content">
                <div class="label">辐照度</div>
                <div class="value">1361 <span class="unit">W/m²</span></div>
              </div>
            </div>
            <div class="data-item" style="left: 5%; bottom: 25%">
              <div class="data-content">
                <div class="label">组件温度</div>
                <div class="value">35.8 <span class="unit">℃</span></div>
              </div>
            </div>
          </div>
        </div>

        <!-- 右下：风力发电机 -->
        <div class="scene-card small" @click="navigateTo('/turbine-monitor')">
          <canvas ref="turbineCanvas" class="scene-canvas"></canvas>
          <div class="data-labels">
            <div class="data-item" style="left: 5%; top: 8%">
              <div class="data-content">
                <div class="label">风速</div>
                <div class="value">3.5 <span class="unit">m/s</span></div>
              </div>
            </div>
            <div class="data-item" style="left: 5%; top: 23%">
              <div class="data-content">
                <div class="label">风向</div>
                <div class="value">22.5 <span class="unit">N</span></div>
              </div>
            </div>
            <div class="data-item" style="left: 5%; bottom: 30%">
              <div class="data-content">
                <div class="label">主轴前轴承</div>
                <div class="value">0.05 <span class="unit">g</span></div>
              </div>
            </div>
            <div class="data-item" style="left: 5%; bottom: 15%">
              <div class="data-content">
                <div class="label">主轴后轴承</div>
                <div class="value">0.02 <span class="unit">g</span></div>
              </div>
            </div>
            <div class="data-item" style="right: 5%; bottom: 30%">
              <div class="data-content">
                <div class="label">发电机前轴承</div>
                <div class="value">0.02 <span class="unit">g</span></div>
              </div>
            </div>
            <div class="data-item" style="right: 5%; bottom: 15%">
              <div class="data-content">
                <div class="label">发电机轴承乙</div>
                <div class="value">0.03 <span class="unit">g</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import TurbineHeader from '@/pages/turbine-monitor/components/TurbineHeader.vue'
import VideoPlayer from './components/VideoPlayer.vue'

const router = useRouter()
const turbineCanvas = ref<HTMLCanvasElement>()

let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let renderer: THREE.WebGLRenderer | null = null
let turbineModel: THREE.Group | null = null
let animationId: number | null = null
let mixer: THREE.AnimationMixer | null = null
let clock: THREE.Clock | null = null

const navigateTo = (path: string) => {
  router.push(path)
}

// 初始化风力发电机缩略图
const initTurbineThumbnail = () => {
  if (!turbineCanvas.value) {
    console.error('[ProcessOverview] Canvas 元素未找到')
    return
  }

  const canvas = turbineCanvas.value
  const width = canvas.clientWidth
  const height = canvas.clientHeight

  console.log('[ProcessOverview] Canvas 尺寸:', width, 'x', height)

  if (width === 0 || height === 0) {
    console.error('[ProcessOverview] Canvas 尺寸为 0，延迟初始化')
    setTimeout(initTurbineThumbnail, 100)
    return
  }

  // 创建场景
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0a1929)

  // 创建相机 - 调整视角使模型更大更居中，提高视角以显示扇叶
  camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 2000)
  camera.position.set(0, 110, 120)
  camera.lookAt(0, 80, 0)

  // 创建渲染器
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setSize(width, height)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

  console.log('[ProcessOverview] Three.js 渲染器已创建')

  // 添加光源
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.0)
  scene.add(ambientLight)

  const directionalLight1 = new THREE.DirectionalLight(0xffffff, 1.0)
  directionalLight1.position.set(50, 50, 50)
  scene.add(directionalLight1)

  const directionalLight2 = new THREE.DirectionalLight(0xffffff, 0.5)
  directionalLight2.position.set(-50, 50, -50)
  scene.add(directionalLight2)

  // 添加网格辅助线（调试用）
  const gridHelper = new THREE.GridHelper(100, 20, 0x00d4ff, 0x004466)
  scene.add(gridHelper)

  // 加载风力发电机模型（使用 skeleton 作为缩略图）
  const loader = new GLTFLoader()

  // 配置 DRACOLoader
  const dracoLoader = new DRACOLoader()
  dracoLoader.setDecoderPath('/draco/')
  loader.setDRACOLoader(dracoLoader)

  loader.load(
    '/turbine/models/skeleton.glb',
    (gltf) => {
      console.log('[ProcessOverview] 风力发电机模型加载成功')
      turbineModel = gltf.scene

      // 计算模型的包围盒
      const box = new THREE.Box3().setFromObject(gltf.scene)
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      console.log('[ProcessOverview] 模型尺寸:', size)
      console.log('[ProcessOverview] 模型中心:', center)

      // 根据模型尺寸自动缩放 - 调整到 300 单位（增大模型）
      const maxDim = Math.max(size.x, size.y, size.z)
      const scale = 400 / maxDim

      turbineModel.scale.set(scale, scale, scale)

      // 将模型居中显示在地面上，确保 x 轴居中
      turbineModel.position.set(
        0,
        -box.min.y * scale,
        0
      )

      // 将模型外壳材质改为白色
      turbineModel.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          console.log('[ProcessOverview] 发现网格:', child.name, '材质类型:', child.material)

          // 创建新的白色材质替换原材质
          const whiteMaterial = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            metalness: 0.3,
            roughness: 0.5
          })

          if (Array.isArray(child.material)) {
            child.material = child.material.map(() => whiteMaterial.clone())
          } else {
            child.material = whiteMaterial
          }
        }
      })

      console.log('[ProcessOverview] 应用缩放:', scale)
      console.log('[ProcessOverview] 模型位置:', turbineModel.position)
      console.log('[ProcessOverview] 模型材质已替换为白色')

      // 播放模型自带的扇叶旋转动画
      if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(turbineModel)
        const clip = gltf.animations[0]
        const action = mixer.clipAction(clip)
        action.play()
        clock = new THREE.Clock()
        console.log('[ProcessOverview] 扇叶旋转动画已启动，动画名称:', clip.name)
      } else {
        console.log('[ProcessOverview] 模型无内置动画')
      }

      scene?.add(turbineModel)
    },
    (progress) => {
      console.log('[ProcessOverview] 模型加载中:', Math.round((progress.loaded / progress.total) * 100) + '%')
    },
    (error) => {
      console.error('[ProcessOverview] 加载风力发电机模型失败:', error)
    }
  )

  // 动画循环
  const animate = () => {
    animationId = requestAnimationFrame(animate)

    // 更新动画混合器
    if (mixer && clock) {
      mixer.update(clock.getDelta())
    }

    renderer?.render(scene!, camera!)
  }

  animate()
  console.log('[ProcessOverview] 动画循环已启动')
}

// 清理资源
const cleanup = () => {
  if (animationId !== null) {
    cancelAnimationFrame(animationId)
  }

  if (renderer) {
    renderer.dispose()
  }

  if (scene) {
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry?.dispose()
        if (Array.isArray(object.material)) {
          object.material.forEach((material) => material.dispose())
        } else {
          object.material?.dispose()
        }
      }
    })
  }
}

onMounted(() => {
  setTimeout(() => {
    initTurbineThumbnail()
  }, 100)
})

onBeforeUnmount(() => {
  cleanup()
})
</script>

<style lang="scss" scoped>
.page-wrapper {
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: linear-gradient(135deg, #0a1929 0%, #1a2332 100%);
}

.process-overview {
  flex: 1;
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.content {
  flex: 1;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.video-overlay {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 30%;
  height: 70%;
  border: 2px solid rgba(0, 212, 255, 0.5);
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.6);
  background: #000;
  z-index: 20;
  pointer-events: auto;
}

.scene-card {
  position: relative;
  border-radius: 8px;
  overflow: hidden;
  /* 只对 transform 做过渡 - 性能最好 */
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(0, 212, 255, 0.3);
  cursor: pointer;
  /* 启用硬件加速 */
  will-change: transform;
  transform: translateZ(0);

  &:hover {
    transform: translateY(-5px) translateZ(0);
    box-shadow: 0 8px 30px rgba(0, 212, 255, 0.5);
    border-color: #00d4ff;
  }

  &.large {
    flex: 1;
    min-height: 0;
  }

  &.small {
    flex: 1;
    min-height: 0;
  }
}

.scene-canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: block;
}

.scene-image {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.data-labels {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
  z-index: 10;
}

.data-group {
  position: absolute;
}

.connection-wrapper {
  position: absolute;
  width: 100%;
  height: 100%;
  pointer-events: none;

  &.right {
    .arrow-line {
      &::after {
        left: 0;
        right: auto;
        border-left: none;
        border-right: 6px solid #00d4ff;
      }
    }
  }
}

.arrow-dot {
  position: absolute;
  width: 10px;
  height: 10px;
  background: #00d4ff;
  border-radius: 50%;
  box-shadow: 0 0 10px rgba(0, 212, 255, 0.8);
  z-index: 2;
}

.arrow-line {
  position: absolute;
  height: 2px;
  background: #00d4ff;
  z-index: 1;

  &::after {
    content: '';
    position: absolute;
    right: 0;
    top: 50%;
    width: 0;
    height: 0;
    border-left: 6px solid #00d4ff;
    border-top: 4px solid transparent;
    border-bottom: 4px solid transparent;
    transform: translateY(-50%);
  }
}

.data-item {
  position: absolute;
  background: linear-gradient(135deg, rgba(0, 50, 80, 0.95) 0%, rgba(0, 30, 50, 0.95) 100%);
  /* 移除 backdrop-filter - 这是性能杀手 */
  border-radius: 4px;
  border-left: 3px solid #00d4ff;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
  /* 移除 clip-path - 改用简单的 border-radius */
  /* clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 0 100%); */
  /* 启用硬件加速 */
  transform: translateZ(0);
  will-change: auto;

  .data-content {
    padding: 6px 12px;
  }

  .label {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.8);
    margin-bottom: 2px;
    white-space: nowrap;
  }

  .value {
    font-size: 18px;
    font-weight: 700;
    color: #00ff88;
    white-space: nowrap;

    .unit {
      font-size: 13px;
      font-weight: 400;
      color: rgba(255, 255, 255, 0.9);
      margin-left: 4px;
    }
  }
}

.bottom-row {
  flex: 0.85;
  display: flex;
  gap: 8px;
  min-height: 0;
}
</style>
