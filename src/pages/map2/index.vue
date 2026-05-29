<template>
  <div class="tech-twin-page">
    <!-- Cesium 3D 视口容器 -->
    <div id="cesiumContainer2" class="cesium-container"></div>

    <!-- 科技感加载遮罩 -->
    <Transition name="fade">
      <div v-if="loading" class="map-loading">
        <div class="loader-content">
          <div class="glowing-ring"></div>
          <el-icon class="loading-icon is-loading" :size="48"><Loading /></el-icon>
          <span class="loading-text">{{ loadingText }}</span>
          
          <!-- 科技感模型加载进度条 -->
          <div class="progress-bar-container">
            <div class="progress-bar-fill" :style="{ width: loadingProgress + '%' }"></div>
          </div>
          <span class="progress-percent">{{ Math.round(loadingProgress) }}%</span>
        </div>
      </div>
    </Transition>

    <!-- 顶部科技感操作栏 -->
    <div class="top-action-bar">
      <div class="logo-area">
        <span class="pulse-dot"></span>
        <h1 class="page-title">三维城市建筑群数字底座</h1>
        <span class="sub-title">SYSTEM PLATFORM</span>
      </div>

      <div class="action-buttons">
        <button class="tech-btn hover-glow" @click="flyToHome">
          <el-icon class="btn-icon"><RefreshRight /></el-icon>
          <span>复位视角</span>
        </button>
        <button
          class="tech-btn hover-glow"
          :disabled="!highlightedBuildingId"
          @click="clearHighlight"
        >
          <el-icon class="btn-icon"><Delete /></el-icon>
          <span>清除高亮</span>
        </button>
        <button class="tech-btn highlight-btn hover-glow" @click="navigateToOriginalMap">
          <el-icon class="btn-icon"><Back /></el-icon>
          <span>返回数字孪生</span>
        </button>
      </div>
    </div>

    <!-- 左侧浮动要素属性玻璃态面板 -->
    <div class="info-panel glassmorphism">
      <div class="panel-header">
        <el-icon class="header-icon"><InfoFilled /></el-icon>
        <h2>要素属性看板</h2>
      </div>

      <div class="panel-divider"></div>

      <!-- 选中建筑或模型时的详情展示 -->
      <div v-if="highlightedBuildingId" class="building-details">
        <div class="detail-item">
          <span class="label">建筑标识 (OSM ID / 厂区键)</span>
          <span class="value cyan-text font-mono">{{ highlightedBuildingId }}</span>
        </div>

        <div class="detail-item">
          <span class="label">建筑要素名称</span>
          <span class="value highlight-text">{{ highlightedBuildingName || '未命名建筑要素' }}</span>
        </div>

        <div class="detail-item">
          <div class="height-label-row">
            <span class="label">估算建筑高度</span>
            <span class="value yellow-text font-mono">{{ highlightedBuildingHeight }} m</span>
          </div>
          <!-- 高度进度条展示，丰富视觉交互 -->
          <div class="height-bar-container">
            <div
              class="height-bar-fill"
              :style="{ width: Math.min(100, (highlightedBuildingHeight / 150) * 100) + '%' }"
            ></div>
          </div>
          <div class="height-scale">
            <span>0m</span>
            <span>75m</span>
            <span>150m+</span>
          </div>
        </div>

        <!-- 科技感修饰边框卡片 -->
        <div class="aesthetic-card">
          <div class="corner top-left"></div>
          <div class="corner top-right"></div>
          <div class="corner bottom-left"></div>
          <div class="corner bottom-right"></div>
          <h3>科技图层状态</h3>
          <p>
            已成功拾取要素。选取不同的建筑物或精细厂区模型时，系统将动态触发高亮叠加滤镜，并同步展示要素空间属性。
          </p>
        </div>
      </div>

      <!-- 未选中任何要素时的引导占位界面 -->
      <div v-else class="empty-state">
        <div class="scanner-container">
          <div class="scan-grid"></div>
          <div class="scan-line"></div>
        </div>
        <p class="instruction-text">
          在地图上点击任一 3D 建筑物要素或真实的污水厂 3D 实景模型，即可高亮选中并在当前看板和全息面板查看属性与图层蓝图。
        </p>
      </div>
    </div>

    <!-- 右侧浮动全息模型旋转玻璃态面板 -->
    <Transition name="slide-right">
      <div v-if="selectedPlantModelUrl" class="right-preview-panel glassmorphism">
        <div class="panel-header">
          <el-icon class="header-icon"><Cpu /></el-icon>
          <h2>厂区全息解析</h2>
        </div>

        <div class="panel-divider"></div>

        <!-- WebGL 全息画布 -->
        <div class="three-canvas-container">
          <canvas id="threeModelCanvas" class="three-canvas"></canvas>
          <div class="hologram-grid-floor"></div>
          <div class="hologram-scan-line"></div>
        </div>

        <div class="model-info-box">
          <h3 class="highlight-text">{{ highlightedBuildingName }}</h3>
          <p class="desc-text">
            系统已成功挂载该厂区的三维 BIM 精细模型。当前处于全息解析模式，使用 WebGL 渲染管线对 GLB 文件进行透明线框化解构与 360° 自动旋转，以展现处理池与反应罐的立体工艺结构。
          </p>
        </div>
      </div>
    </Transition>

    <!-- 右下方图层图例面板 -->
    <div :class="['legend-panel', 'glassmorphism', { 'shifted-up': isScadaDrawerOpen }]">
      <div class="legend-title">图层图例</div>
      <div class="legend-item">
        <span class="legend-color level5"></span>
        <span class="legend-label">超高层建筑 (>=100m)</span>
      </div>
      <div class="legend-item">
        <span class="legend-color level4"></span>
        <span class="legend-label">高层建筑 (>=60m)</span>
      </div>
      <div class="legend-item">
        <span class="legend-color level3"></span>
        <span class="legend-label">中高层建筑 (>=30m)</span>
      </div>
      <div class="legend-item">
        <span class="legend-color level2"></span>
        <span class="legend-label">多层建筑 (>=15m)</span>
      </div>
      <div class="legend-item">
        <span class="legend-color level1"></span>
        <span class="legend-label">矮层/裙楼 (&lt;15m)</span>
      </div>
      <div class="legend-item">
        <span class="legend-color highlight-building"></span>
        <span class="legend-label">当前选中高亮</span>
      </div>
    </div>

    <!-- 底部 SCADA 交互式控制面板 -->
    <ScadaControlBottom />
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { watch, nextTick, onUnmounted } from 'vue'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Loading, RefreshRight, Delete, Back, InfoFilled, Cpu } from '@element-plus/icons-vue'
import { useCesiumBlueViewer } from './composables/useCesiumBlueViewer'
import ScadaControlBottom from './components/ScadaControlBottom.vue'
import { useMapData } from '@/pages/map/composables/useMapData'

// 绑定全局 SCADA 抽屉开启状态与模型缓存读取工具
const { isScadaDrawerOpen, getModelUrl } = useMapData()

// 初始化路由
const router = useRouter()

// 调用 map2 专用的地图控制 Composable
const {
  loading,
  loadingText,
  loadingProgress,
  highlightedBuildingId,
  highlightedBuildingName,
  highlightedBuildingHeight,
  selectedPlantModelUrl,
  clearHighlight,
  flyToHome,
} = useCesiumBlueViewer()

// === Three.js 全息渲染变量引用 ===
let threeScene: THREE.Scene | null = null
let threeCamera: THREE.PerspectiveCamera | null = null
let threeRenderer: THREE.WebGLRenderer | null = null
let currentThreeModel: THREE.Object3D | null = null
let animationFrameId: number | null = null

/**
 * 初始化右侧 Three.js 旋转全息模型渲染器
 * @param modelUrl 模型 GLB 静态托管地址
 */
const initThree = (modelUrl: string) => {
  const canvas = document.getElementById('threeModelCanvas') as HTMLCanvasElement
  if (!canvas) return

  const container = canvas.parentElement
  if (!container) return

  // 考虑到容器可能在滑入过渡动画期间 clientWidth/clientHeight 为 0
  // 这里设置默认的兜底尺寸，使其能够正确初始化渲染而不出现黑屏或零宽高报错
  let width = container.clientWidth
  let height = container.clientHeight
  if (width === 0) width = 272
  if (height === 0) height = 220

  // 1. 创建场景与相机
  threeScene = new THREE.Scene()
  threeCamera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000)
  threeCamera.position.set(0, 35, 60)

  // 2. 创建抗锯齿和透明背景的渲染器
  threeRenderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    alpha: true // 允许透底，与玻璃态面板完美融合
  })
  threeRenderer.setSize(width, height)
  threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

  // 3. 添加基础光源确保线框和阴影层次清晰
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
  threeScene.add(ambientLight)

  const dirLight1 = new THREE.DirectionalLight(0x00f0ff, 1.5) // 明亮科技青色定向光
  dirLight1.position.set(10, 20, 15)
  threeScene.add(dirLight1)

  const dirLight2 = new THREE.DirectionalLight(0x0088cc, 1.0) // 深蓝辅助定向光
  dirLight2.position.set(-10, -10, 10)
  threeScene.add(dirLight2)

  // 4. 使用 GLTFLoader 异步载入模型并解构为半透明蓝色线框样式（读取缓存 Blob）
  const loader = new GLTFLoader()
  loader.load(
    getModelUrl(modelUrl),
    (gltf) => {
      if (!threeScene) return

      currentThreeModel = gltf.scene

      // 遍历模型的网格，全部替换为蓝色科技感透明线框材质
      currentThreeModel.traverse((child: any) => {
        if (child.isMesh) {
          child.material = new THREE.MeshPhongMaterial({
            color: 0x00f0ff,        // 亮青色面
            emissive: 0x004488,     // 蓝色自发光
            transparent: true,
            opacity: 0.45,          // 半透明效果
            wireframe: true,        // 开启线框模式，呈现全息图感
            side: THREE.DoubleSide
          })
        }
      })

      // 将模型中心对齐到世界坐标原点 (0, 0, 0)
      const box = new THREE.Box3().setFromObject(currentThreeModel)
      const center = new THREE.Vector3()
      box.getCenter(center)
      currentThreeModel.position.sub(center)

      // 缩放模型以完美充满画布空间
      const size = new THREE.Vector3()
      box.getSize(size)
      const maxDim = Math.max(size.x, size.y, size.z)
      const scaleFactor = 30.0 / maxDim
      currentThreeModel.scale.set(scaleFactor, scaleFactor, scaleFactor)

      threeScene.add(currentThreeModel)
      threeCamera!.lookAt(0, 0, 0)
    },
    undefined,
    (error) => {
      console.error('[Three.js] 全息模型加载失败:', error)
    }
  )

  // 5. 360° 旋转渲染循环
  const animate = () => {
    if (!threeScene || !threeCamera || !threeRenderer) return
    animationFrameId = requestAnimationFrame(animate)

    if (currentThreeModel) {
      currentThreeModel.rotation.y += 0.008 // 绕 Y 轴徐徐自转
    }

    threeRenderer.render(threeScene, threeCamera)
  }

  animate()
}

/**
 * 销毁并清除 Three.js 内存占用，防止泄露
 */
const cleanThree = () => {
  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId)
    animationFrameId = null
  }
  if (currentThreeModel && threeScene) {
    threeScene.remove(currentThreeModel)
    currentThreeModel = null
  }
  if (threeRenderer) {
    threeRenderer.dispose()
    threeRenderer = null
  }
  threeScene = null
  threeCamera = null
}

// 监听污水厂选中的模型静态地址变化，动态加载或清空全息视图
watch(selectedPlantModelUrl, (newUrl) => {
  cleanThree()
  if (newUrl) {
    nextTick(() => {
      initThree(newUrl)
    })
  }
})

// 组件卸载时释放所有 WebGL 上下文
onUnmounted(() => {
  cleanThree()
})

/**
 * 导航回原版数字孪生页面 (/map)
 */
const navigateToOriginalMap = () => {
  router.push('/map')
}
</script>

<style scoped lang="scss">
/* 页面主背景与全屏定位 */
.tech-twin-page {
  width: 100vw;
  height: 100vh;
  position: relative;
  overflow: hidden;
  background: #02060e;
  font-family:
    'Inter',
    'Outfit',
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    Roboto,
    sans-serif;
  color: #e2e8f0;
}

/* Cesium 视口定位 */
.cesium-container {
  position: absolute;
  inset: 0;
  z-index: 0;
}

/* 玻璃态通用样式定义 (Glassmorphism) */
.glassmorphism {
  background: rgba(4, 12, 28, 0.65);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(0, 212, 255, 0.2);
  box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.6);
}

/* 顶栏科技感面板 */
.top-action-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 72px;
  background: linear-gradient(
    180deg,
    rgba(2, 6, 15, 0.9) 0%,
    rgba(2, 6, 15, 0.5) 70%,
    transparent 100%
  );
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 28px;
  pointer-events: auto;
}

.logo-area {
  display: flex;
  align-items: center;
  gap: 12px;

  .pulse-dot {
    width: 10px;
    height: 10px;
    background-color: #00f0ff;
    border-radius: 50%;
    box-shadow:
      0 0 10px #00f0ff,
      0 0 20px #00f0ff;
    animation: pulse 2s infinite;
  }

  .page-title {
    font-size: 20px;
    font-weight: 700;
    letter-spacing: 1px;
    background: linear-gradient(90deg, #ffffff 0%, #a5f3fc 50%, #00f0ff 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    margin: 0;
  }

  .sub-title {
    font-size: 10px;
    font-weight: 800;
    color: rgba(0, 240, 255, 0.6);
    border: 1px solid rgba(0, 240, 255, 0.3);
    padding: 2px 6px;
    border-radius: 4px;
    letter-spacing: 0.5px;
  }
}

.action-buttons {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* 科技感按钮通用样式 */
.tech-btn {
  background: rgba(0, 240, 255, 0.05);
  border: 1px solid rgba(0, 240, 255, 0.3);
  color: #a5f3fc;
  padding: 8px 16px;
  font-size: 13px;
  font-weight: 600;
  border-radius: 6px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  letter-spacing: 0.5px;

  .btn-icon {
    font-size: 14px;
  }

  &:hover:not(:disabled) {
    background: rgba(0, 240, 255, 0.15);
    border-color: #00f0ff;
    color: #ffffff;
    box-shadow: 0 0 15px rgba(0, 240, 255, 0.35);
  }

  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
    border-color: rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.3);
  }

  &.highlight-btn {
    background: rgba(0, 240, 255, 0.12);
    border-color: rgba(0, 240, 255, 0.6);
    color: #ffffff;

    &:hover {
      background: rgba(0, 240, 255, 0.25);
      box-shadow: 0 0 20px rgba(0, 240, 255, 0.5);
    }
  }
}

/* 左侧要素属性面板 */
.info-panel {
  position: absolute;
  top: 92px;
  left: 24px;
  width: 340px;
  max-height: calc(100vh - 124px);
  border-radius: 12px;
  z-index: 40;
  padding: 24px;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 10px;

  .header-icon {
    color: #00f0ff;
    font-size: 18px;
    filter: drop-shadow(0 0 5px rgba(0, 240, 255, 0.4));
  }

  h2 {
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 0.5px;
    color: #ffffff;
    margin: 0;
  }
}

.panel-divider {
  height: 1px;
  background: linear-gradient(90deg, rgba(0, 212, 255, 0.4) 0%, rgba(0, 212, 255, 0.05) 100%);
  margin: 16px 0 20px 0;
}

/* 要素属性详情样式 */
.building-details {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 6px;

  .label {
    font-size: 11px;
    font-weight: 500;
    color: rgba(255, 255, 255, 0.45);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .value {
    font-size: 14px;
    font-weight: 600;
  }

  .cyan-text {
    color: #00f0ff;
    text-shadow: 0 0 4px rgba(0, 240, 255, 0.35);
  }

  .highlight-text {
    color: #ffffff;
  }

  .yellow-text {
    color: #ffd54a;
    text-shadow: 0 0 4px rgba(255, 213, 74, 0.35);
  }

  .font-mono {
    font-family: 'Courier New', Courier, monospace;
    letter-spacing: 0.5px;
  }
}

/* 高度指示进度条 */
.height-label-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.height-bar-container {
  height: 6px;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 3px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.04);
}

.height-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, #1d6fe0 0%, #ffd54a 100%);
  box-shadow: 0 0 8px rgba(255, 213, 74, 0.5);
  border-radius: 3px;
  transition: width 0.6s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.height-scale {
  display: flex;
  justify-content: space-between;
  font-size: 9px;
  color: rgba(255, 255, 255, 0.3);
  font-weight: 500;
}

/* 装饰性科技卡片 */
.aesthetic-card {
  position: relative;
  background: rgba(29, 111, 224, 0.08);
  border: 1px dashed rgba(0, 212, 255, 0.3);
  padding: 16px;
  border-radius: 6px;
  margin-top: 10px;

  h3 {
    font-size: 12px;
    font-weight: 700;
    color: #00f0ff;
    margin: 0 0 6px 0;
    letter-spacing: 0.5px;
  }

  p {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.7);
    line-height: 1.6;
    margin: 0;
  }

  .corner {
    position: absolute;
    width: 6px;
    height: 6px;
    border-color: #00f0ff;
    border-style: solid;
    border-width: 0;
  }

  .top-left {
    top: -1px;
    left: -1px;
    border-top-width: 2px;
    border-left-width: 2px;
  }
  .top-right {
    top: -1px;
    right: -1px;
    border-top-width: 2px;
    border-right-width: 2px;
  }
  .bottom-left {
    bottom: -1px;
    left: -1px;
    border-bottom-width: 2px;
    border-left-width: 2px;
  }
  .bottom-right {
    bottom: -1px;
    right: -1px;
    border-bottom-width: 2px;
    border-right-width: 2px;
  }
}

/* 要素面板未选择建筑时的占位状态 */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 30px 10px;
  gap: 20px;
}

/* 雷达/网格扫描特效 */
.scanner-container {
  position: relative;
  width: 80px;
  height: 80px;
  border: 1px solid rgba(0, 240, 255, 0.25);
  border-radius: 50%;
  overflow: hidden;
  background: rgba(0, 240, 255, 0.02);

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(circle, transparent 35%, rgba(0, 240, 255, 0.08) 100%);
  }
}

.scan-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(0, 240, 255, 0.08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0, 240, 255, 0.08) 1px, transparent 1px);
  background-size: 8px 8px;
}

.scan-line {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent 10%, #00f0ff 50%, transparent 90%);
  box-shadow: 0 0 8px #00f0ff;
  animation: scan 2.5s ease-in-out infinite;
}

.instruction-text {
  font-size: 12.5px;
  color: rgba(255, 255, 255, 0.45);
  text-align: center;
  line-height: 1.6;
  margin: 0;
}

/* 右侧浮动全息模型旋转玻璃态面板 */
.right-preview-panel {
  position: absolute;
  top: 92px;
  right: 24px;
  width: 320px;
  max-height: calc(100vh - 124px);
  border-radius: 12px;
  z-index: 40;
  padding: 24px;
  display: flex;
  flex-direction: column;
}

.three-canvas-container {
  position: relative;
  width: 100%;
  height: 220px;
  background: rgba(0, 0, 0, 0.45);
  border: 1px solid rgba(0, 240, 255, 0.18);
  border-radius: 8px;
  overflow: hidden;
  margin-bottom: 16px;
}

.three-canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.hologram-grid-floor {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 30px;
  background-image: linear-gradient(rgba(0, 240, 255, 0.15) 1px, transparent 1px);
  background-size: 100% 6px;
  transform: perspective(60px) rotateX(60deg);
  transform-origin: bottom;
  opacity: 0.8;
  pointer-events: none;
}

.hologram-scan-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, #00f0ff, transparent);
  box-shadow: 0 0 10px #00f0ff;
  opacity: 0.65;
  animation: hologram-scan 3.5s linear infinite;
  pointer-events: none;
}

@keyframes hologram-scan {
  0% {
    top: 0%;
  }
  100% {
    top: 100%;
  }
}

.model-info-box {
  display: flex;
  flex-direction: column;
  gap: 8px;

  h3 {
    font-size: 15px;
    font-weight: 700;
    margin: 0;
  }

  .desc-text {
    font-size: 11.5px;
    color: rgba(255, 255, 255, 0.7);
    line-height: 1.6;
    margin: 0;
  }
}

/* 右下方图层图例面板 */
.legend-panel {
  position: absolute;
  bottom: 24px;
  right: 24px;
  border-radius: 8px;
  padding: 16px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 170px;
  transition: bottom 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);

  &.shifted-up {
    bottom: 310px; /* 向上偏移以避让底部的 SCADA 控制面板 */
  }
}

.legend-title {
  font-size: 12px;
  font-weight: 700;
  color: #ffffff;
  letter-spacing: 0.5px;
  margin-bottom: 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  padding-bottom: 6px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 10px;

  .legend-color {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    border: 1px solid rgba(255, 255, 255, 0.15);

    &.level5 {
      background-color: #7ad2ff;
      box-shadow: 0 0 4px rgba(122, 210, 255, 0.4);
    }
    &.level4 {
      background-color: #3aa9ff;
    }
    &.level3 {
      background-color: #2589f5;
    }
    &.level2 {
      background-color: #1d6fe0;
    }
    &.level1 {
      background-color: #1559c2;
    }
    &.highlight-building {
      background-color: #ffd54a;
      box-shadow: 0 0 6px #ffd54a;
    }
  }

  .legend-label {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.7);
  }
}

/* 科技感通用加载遮罩 */
.map-loading {
  position: absolute;
  inset: 0;
  background: rgba(2, 6, 14, 0.95);
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;

  .loader-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 24px;
    position: relative;
  }

  .loading-icon {
    color: #00f0ff;
    filter: drop-shadow(0 0 10px rgba(0, 240, 255, 0.4));
  }

  .loading-text {
    font-size: 14px;
    font-weight: 600;
    color: rgba(0, 240, 255, 0.85);
    letter-spacing: 1px;
    text-shadow: 0 0 6px rgba(0, 240, 255, 0.4);
  }

  /* 科技感进度条容器 */
  .progress-bar-container {
    width: 280px;
    height: 4px;
    background: rgba(255, 255, 255, 0.08);
    border-radius: 2px;
    overflow: hidden;
    margin-top: 8px;
    border: 1px solid rgba(0, 240, 255, 0.15);
  }

  /* 进度条填充 */
  .progress-bar-fill {
    height: 100%;
    background: linear-gradient(90deg, #0088cc 0%, #00f0ff 100%);
    box-shadow: 0 0 8px rgba(0, 240, 255, 0.6);
    border-radius: 2px;
    transition: width 0.2s ease-out;
  }

  /* 百分比数字 */
  .progress-percent {
    font-size: 13px;
    font-weight: 700;
    color: #00f0ff;
    font-family: 'Courier New', Courier, monospace;
    text-shadow: 0 0 6px rgba(0, 240, 255, 0.4);
    letter-spacing: 0.5px;
    margin-top: -12px;
  }

  /* 外圈科技环发光背景 */
  .glowing-ring {
    position: absolute;
    width: 90px;
    height: 90px;
    border: 1px dashed rgba(0, 240, 255, 0.2);
    border-radius: 50%;
    animation: rotate 8s linear infinite;
    top: -21px;
  }
}

/* ============================================================
 * 关键帧动画 & 过渡动效
 * ============================================================ */

/* 呼吸点动画 */
@keyframes pulse {
  0% {
    transform: scale(0.95);
    box-shadow: 0 0 0 0 rgba(0, 240, 255, 0.7);
  }
  70% {
    transform: scale(1);
    box-shadow: 0 0 0 8px rgba(0, 240, 255, 0);
  }
  100% {
    transform: scale(0.95);
    box-shadow: 0 0 0 0 rgba(0, 240, 255, 0);
  }
}

/* 网格扫描上下扫线动画 */
@keyframes scan {
  0% {
    top: 0%;
    opacity: 0;
  }
  10% {
    opacity: 1;
  }
  90% {
    opacity: 1;
  }
  100% {
    top: 100%;
    opacity: 0;
  }
}

/* 科技环旋转动画 */
@keyframes rotate {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

/* 过渡：淡入淡出 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.5s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* 过渡：向左滑动入场 */
.slide-left-enter-active,
.slide-left-leave-active {
  transition: all 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);
}
.slide-left-enter-from,
.slide-left-leave-to {
  opacity: 0;
  transform: translateX(-30px);
}

/* 过渡：向右滑动入场 */
.slide-right-enter-active,
.slide-right-leave-active {
  transition: all 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);
}
.slide-right-enter-from,
.slide-right-leave-to {
  opacity: 0;
  transform: translateX(30px);
}
</style>
