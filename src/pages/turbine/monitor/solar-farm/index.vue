<template>
  <div class="page-wrapper">
    <TurbineHeader />

    <div class="solar-farm-container">
      <div class="loading-overlay" v-if="loading">
        <div class="loading-content">
          <div class="loading-spinner"></div>
          <div class="loading-text">正在加载光伏电站模型...</div>
          <div class="loading-tip">加载 solar_farm_with_emissive.glb 模型文件</div>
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
              <li>确认文件 public/models/solar_farm_with_emissive.glb 存在</li>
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
const error = ref('')
const autoRotate = ref(false)

let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let renderer: THREE.WebGLRenderer
let controls: OrbitControls
let animationId: number

const initScene = () => {
  if (!containerRef.value) return

  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0a1929)

  const width = containerRef.value.clientWidth
  const height = containerRef.value.clientHeight
  camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 10000)
  camera.position.set(100, 100, 100)

  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(width, height)
  renderer.setPixelRatio(window.devicePixelRatio)
  renderer.shadowMap.enabled = true
  containerRef.value.appendChild(renderer.domElement)

  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.05
  controls.minDistance = 10
  controls.maxDistance = 1000

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.6)
  scene.add(ambientLight)

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
  directionalLight.position.set(100, 200, 100)
  directionalLight.castShadow = true
  scene.add(directionalLight)

  const groundGeometry = new THREE.PlaneGeometry(500, 500)
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x2d5016,
    roughness: 0.8,
    metalness: 0.2
  })
  const ground = new THREE.Mesh(groundGeometry, groundMaterial)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  const gridHelper = new THREE.GridHelper(500, 50, 0x4a7c2c, 0x3a6c1c)
  gridHelper.position.y = 0.1
  scene.add(gridHelper)

  const axesHelper = new THREE.AxesHelper(50)
  scene.add(axesHelper)

  window.addEventListener('resize', handleResize)

  animate()
}

const loadModel = async () => {
  loading.value = true
  error.value = ''

  try {
    const glbPath = '/models/solar_farm_with_emissive.glb'
    const gltfLoader = new GLTFLoader()

    const gltf = await new Promise<any>((resolve, reject) => {
      gltfLoader.load(
        glbPath,
        resolve,
        (progress) => {
          console.log('加载进度:', (progress.loaded / progress.total * 100).toFixed(2) + '%')
        },
        reject
      )
    })

    const model = gltf.scene

    const box = new THREE.Box3().setFromObject(model)
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())

    model.position.x = -center.x
    model.position.z = -center.z
    model.position.y = -box.min.y

    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })

    const maxDim = Math.max(size.x, size.y, size.z)
    const fov = camera.fov * (Math.PI / 180)
    let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2))
    cameraZ *= 1.5

    camera.position.set(cameraZ, cameraZ * 0.8, cameraZ)
    camera.lookAt(0, 0, 0)
    controls.target.set(0, 0, 0)

    scene.add(model)
    loading.value = false

    console.log('光伏板模型加载成功')

  } catch (err: any) {
    console.error('模型加载失败:', err)
    error.value = err.message || '模型加载失败，请检查文件路径是否正确'
    loading.value = false
  }
}

const animate = () => {
  animationId = requestAnimationFrame(animate)

  if (autoRotate.value && scene.children.length > 3) {
    scene.children.forEach(child => {
      if (child.type === 'Group' || child.type === 'Scene') {
        child.rotation.y += 0.005
      }
    })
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
  camera.position.set(100, 100, 100)
  camera.lookAt(0, 0, 0)
  controls.target.set(0, 0, 0)
  controls.update()
}

const toggleAutoRotate = () => {
  autoRotate.value = !autoRotate.value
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

.solar-farm-container {
  position: relative;
  flex: 1;
  width: 100%;
  overflow: hidden;
  background: #0a1929;
}

.model-container {
  width: 100%;
  height: 100%;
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

.loading-tip {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.7);
  margin-top: 20px;
  padding: 15px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  border-left: 3px solid #00d4ff;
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

  a {
    color: #00d4ff;
    text-decoration: underline;

    &:hover {
      color: #00b8e6;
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
</style>
