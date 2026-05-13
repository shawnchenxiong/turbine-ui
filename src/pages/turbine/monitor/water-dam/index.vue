<template>
  <div class="page-wrapper">
    <TurbineHeader />

    <div class="water-dam-container">
    <div class="loading-overlay" v-if="loading">
      <div class="loading-content">
        <div class="loading-spinner"></div>
        <div class="loading-text">正在加载水坝模型...</div>
        <div class="loading-progress">{{ loadingProgress }}%</div>
      </div>
    </div>

    <div class="error-overlay" v-if="error">
      <div class="error-content">
        <div class="error-icon">⚠️</div>
        <div class="error-title">模型加载失败</div>
        <div class="error-message">{{ error }}</div>
        <div class="error-solution">
          <h4>解决方案：</h4>
          <ol>
            <li>确认文件 public/models/dam_during_winter.glb 存在</li>
            <li>检查文件路径是否正确</li>
            <li>查看浏览器控制台获取详细错误信息</li>
          </ol>
        </div>
        <button class="retry-btn" @click="loadModel">重试加载</button>
      </div>
    </div>

    <div ref="containerRef" class="model-container"></div>

    <div class="controls-panel">
      <button @click="resetCamera" class="control-btn">
        <i class="fa fa-refresh"></i> 重置视角
      </button>
      <button @click="toggleAutoRotate" class="control-btn">
        <i class="fa fa-rotate-right"></i> {{ autoRotate ? '停止旋转' : '自动旋转' }}
      </button>
      <button @click="toggleWireframe" class="control-btn">
        <i class="fa fa-cube"></i> {{ wireframe ? '实体模式' : '线框模式' }}
      </button>
    </div>

    <div class="info-panel">
      <div class="info-item">
        <span class="info-label">模型名称：</span>
        <span class="info-value">冬季水坝</span>
      </div>
      <div class="info-item">
        <span class="info-label">文件大小：</span>
        <span class="info-value">dam_during_winter.glb</span>
      </div>
    </div>
  </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import TurbineHeader from '@/pages/turbine-monitor/components/TurbineHeader.vue'

const containerRef = ref<HTMLDivElement>()
const loading = ref(true)
const loadingProgress = ref(0)
const error = ref('')
const autoRotate = ref(false)
const wireframe = ref(false)

let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let controls: OrbitControls
let animationId: number
let model: THREE.Group

const initScene = () => {
  if (!containerRef.value) return

  // 创建场景
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0a1929) // 深色背景
  scene.fog = new THREE.Fog(0x0a1929, 100, 2000) // 添加雾效

  // 创建相机
  const width = containerRef.value.clientWidth
  const height = containerRef.value.clientHeight
  camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 10000)
  camera.position.set(200, 150, 200)

  // 创建渲染器
  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(width, height)
  renderer.setPixelRatio(window.devicePixelRatio)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  containerRef.value.appendChild(renderer.domElement)

  // 添加控制器
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.05
  controls.enableZoom = true // 明确启用缩放
  controls.zoomSpeed = 1.0 // 设置缩放速度
  controls.minDistance = 1 // 降低最小距离，允许更近距离观察
  controls.maxDistance = 3000 // 增加最大距离，允许更远距离观察
  controls.maxPolarAngle = Math.PI / 2 // 限制不能看到地面下方

  // 添加光源
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
  scene.add(ambientLight)

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
  directionalLight.position.set(200, 300, 200)
  directionalLight.castShadow = true
  directionalLight.shadow.camera.left = -500
  directionalLight.shadow.camera.right = 500
  directionalLight.shadow.camera.top = 500
  directionalLight.shadow.camera.bottom = -500
  directionalLight.shadow.mapSize.width = 2048
  directionalLight.shadow.mapSize.height = 2048
  scene.add(directionalLight)

  // 添加半球光（模拟天空和地面反射）
  const hemisphereLight = new THREE.HemisphereLight(0x87ceeb, 0x4a6fa5, 0.4)
  scene.add(hemisphereLight)

  // 添加水面效果（简单的平面）
  const waterGeometry = new THREE.PlaneGeometry(2000, 2000)
  const waterMaterial = new THREE.MeshStandardMaterial({
    color: 0x1e90ff,
    transparent: true,
    opacity: 0.6,
    roughness: 0.1,
    metalness: 0.8,
  })
  const water = new THREE.Mesh(waterGeometry, waterMaterial)
  water.rotation.x = -Math.PI / 2
  water.position.y = 0
  water.receiveShadow = true
  scene.add(water)

  // 添加网格地面辅助
  const gridHelper = new THREE.GridHelper(1000, 50, 0x888888, 0x444444)
  gridHelper.position.y = 0.1
  scene.add(gridHelper)

  // 窗口大小调整
  window.addEventListener('resize', handleResize)

  // 开始动画循环
  animate()
}

const loadModel = async () => {
  loading.value = true
  loadingProgress.value = 0
  error.value = ''

  try {
    // 加载水坝 GLB 模型
    const glbPath = '/models/dam_during_winter.glb'
    const gltfLoader = new GLTFLoader()

    const gltf = await new Promise<any>((resolve, reject) => {
      gltfLoader.load(
        glbPath,
        resolve,
        (progress) => {
          if (progress.total > 0) {
            loadingProgress.value = Math.round((progress.loaded / progress.total) * 100)
          }
        },
        reject
      )
    })

    model = gltf.scene

    // 启用阴影
    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })

    // 计算模型边界并调整位置
    const box = new THREE.Box3().setFromObject(model)
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())

    console.log('模型尺寸:', size)
    console.log('模型中心:', center)

    // 将模型居中并放在水面上
    model.position.x = -center.x
    model.position.z = -center.z
    model.position.y = -box.min.y // 让模型底部在y=0平面上

    // 调整相机位置以适应模型大小
    const maxDim = Math.max(size.x, size.y, size.z)
    const fov = camera.fov * (Math.PI / 180)
    let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2))
    cameraZ *= 1.8 // 留一些边距

    camera.position.set(cameraZ * 0.8, cameraZ * 0.6, cameraZ * 0.8)
    camera.lookAt(0, size.y / 2, 0)
    controls.target.set(0, size.y / 2, 0)

    scene.add(model)
    loading.value = false

    console.log('水坝模型加载成功')

  } catch (err: any) {
    console.error('模型加载失败:', err)
    error.value = err.message || '模型加载失败，请检查文件路径是否正确'
    loading.value = false
  }
}

const animate = () => {
  animationId = requestAnimationFrame(animate)

  if (autoRotate.value && model) {
    model.rotation.y += 0.003
  }

  controls.update()
  renderer.render(scene, camera)
}

const handleResize = () => {
  if (!containerRef.value) return

  const width = containerRef.value.clientWidth
  const height = containerRef.value.clientHeight

  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setSize(width, height)
}

const resetCamera = () => {
  if (model) {
    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3())
    const maxDim = Math.max(size.x, size.y, size.z)
    const fov = camera.fov * (Math.PI / 180)
    let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2))
    cameraZ *= 1.8

    camera.position.set(cameraZ * 0.8, cameraZ * 0.6, cameraZ * 0.8)
    camera.lookAt(0, size.y / 2, 0)
    controls.target.set(0, size.y / 2, 0)
  } else {
    camera.position.set(200, 150, 200)
    camera.lookAt(0, 0, 0)
    controls.target.set(0, 0, 0)
  }
  controls.update()
}

const toggleAutoRotate = () => {
  autoRotate.value = !autoRotate.value
}

const toggleWireframe = () => {
  wireframe.value = !wireframe.value
  if (model) {
    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (Array.isArray(child.material)) {
          child.material.forEach(mat => mat.wireframe = wireframe.value)
        } else {
          child.material.wireframe = wireframe.value
        }
      }
    })
  }
}

onMounted(() => {
  initScene()
  loadModel()
})

onBeforeUnmount(() => {
  if (animationId) {
    cancelAnimationFrame(animationId)
  }
  window.removeEventListener('resize', handleResize)
  if (renderer) {
    renderer.dispose()
  }
})
</script>

<style lang="scss" scoped>
.page-wrapper {
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #0a1929;
}

.water-dam-container {
  position: relative;
  flex: 1;
  width: 100%;
  overflow: hidden;
  background: #0a1929;
}

.model-container {
  width: 100%;
  height: 100%;
  position: relative;

  :deep(canvas) {
    outline: none;
    touch-action: none;
  }
}

.loading-overlay,
.error-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.8);
  backdrop-filter: blur(10px);
  z-index: 1000;
}

.loading-content,
.error-content {
  text-align: center;
  color: white;
  padding: 40px;
  max-width: 600px;
}

.loading-spinner {
  width: 60px;
  height: 60px;
  border: 4px solid rgba(255, 255, 255, 0.3);
  border-top-color: #00d4ff;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 20px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.loading-text {
  font-size: 20px;
  font-weight: 500;
  margin-bottom: 10px;
}

.loading-progress {
  font-size: 24px;
  font-weight: 600;
  color: #00d4ff;
  margin-top: 10px;
}

.error-icon {
  font-size: 60px;
  margin-bottom: 20px;
}

.error-title {
  font-size: 24px;
  font-weight: 600;
  margin-bottom: 15px;
  color: #ff6b6b;
}

.error-message {
  font-size: 16px;
  margin-bottom: 20px;
  color: rgba(255, 255, 255, 0.9);
}

.error-solution {
  text-align: left;
  background: rgba(255, 255, 255, 0.1);
  padding: 20px;
  border-radius: 8px;
  margin-bottom: 20px;

  h4 {
    color: #00d4ff;
    margin-bottom: 10px;
  }

  ol {
    margin-left: 20px;

    li {
      margin-bottom: 8px;
      line-height: 1.6;
    }
  }
}

.retry-btn {
  padding: 12px 30px;
  background: linear-gradient(135deg, #00d4ff, #0099cc);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 16px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 212, 255, 0.4);
  }

  &:active {
    transform: translateY(0);
  }
}

.controls-panel {
  position: absolute;
  bottom: 30px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 15px;
  z-index: 100;
  pointer-events: none; // 让面板本身不阻挡事件

  .control-btn {
    pointer-events: auto; // 但按钮可以接收事件
  }
}

.control-btn {
  padding: 12px 24px;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(10px);
  color: white;
  border: 1px solid rgba(0, 212, 255, 0.5);
  border-radius: 8px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.3s;
  display: flex;
  align-items: center;
  gap: 8px;

  i {
    font-size: 16px;
  }

  &:hover {
    background: rgba(0, 212, 255, 0.2);
    border-color: #00d4ff;
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 212, 255, 0.3);
  }

  &:active {
    transform: translateY(0);
  }
}

.info-panel {
  position: absolute;
  top: 20px;
  right: 20px;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(10px);
  padding: 20px;
  border-radius: 8px;
  border: 1px solid rgba(0, 212, 255, 0.3);
  z-index: 100;
  pointer-events: auto; // 信息面板可以接收事件
}

.info-item {
  display: flex;
  margin-bottom: 10px;
  color: white;
  font-size: 14px;

  &:last-child {
    margin-bottom: 0;
  }

  .info-label {
    color: rgba(255, 255, 255, 0.7);
    margin-right: 8px;
  }

  .info-value {
    color: #00d4ff;
    font-weight: 500;
  }
}
</style>
