<template>
  <div class="map-page">
    <!-- 导航栏 -->
    <header class="map-nav">
      <div class="nav-left">
        <img src="/images/layout/logo.svg" alt="logo" class="nav-logo" />
        <img src="/images/layout/hewenhu_logo.png" alt="hewenhu" class="nav-title-logo" />
        <span class="nav-title">三维地图</span>
      </div>
      <div class="nav-right">
        <el-button type="primary" size="small" @click="goToSystem">
          进入系统
        </el-button>
      </div>
    </header>

    <!-- Cesium 容器 -->
    <div id="cesiumContainer" class="cesium-container"></div>

    <!-- 加载提示 -->
    <div v-if="loading" class="map-loading">
      <el-icon class="loading-icon is-loading" :size="32"><Loading /></el-icon>
      <span class="loading-text">{{ loadingText }}</span>
    </div>

    <!-- 左下角信息面板 -->
    <div class="info-panel">
      <div class="info-title">
        <span class="dot"></span>
        鹤问湖水质净化厂
      </div>
      <div class="info-item">
        <span class="label">一期工厂</span>
        <span class="status running">运行中</span>
      </div>
      <div class="info-hint">点击工厂标记进入系统</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { Loading } from '@element-plus/icons-vue'

const router = useRouter()
const loading = ref(true)
const loadingText = ref('正在初始化三维地图...')

let viewer: any = null
let clickHandler: any = null

const factoryLon = 115.932114
const factoryLat = 29.700722

/** 跳转到系统首页 */
const goToSystem = () => {
  router.push('/pv/dashboard')
}

onMounted(async () => {
  const Cesium = await import('cesium')

  // 设置 Cesium Ion Token
  const cesiumToken = import.meta.env.VITE_CESIUM_TOKEN
  if (cesiumToken) {
    Cesium.Ion.defaultAccessToken = cesiumToken
  } else {
    console.warn('[Map] VITE_CESIUM_TOKEN 未配置，3D 地形和建筑可能无法加载')
  }

  loadingText.value = '正在创建三维场景...'

  // ========== 创建 Viewer（带地形）==========
  const viewerOptions: any = {
    animation: false,
    timeline: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    creditContainer: document.createElement('div'),
    baseLayer: false, // 不使用默认底图，后面手动添加
  }

  try {
    const terrainProvider = await Cesium.CesiumTerrainProvider.fromIonAssetId(1, {
      requestVertexNormals: true,
      requestWaterMask: true,
    })
    viewerOptions.terrainProvider = terrainProvider
  } catch {
    console.warn('[Map] Cesium Ion 地形加载失败，使用默认地形')
  }

  viewer = new Cesium.Viewer('cesiumContainer', viewerOptions)

  // 启用深度检测
  viewer.scene.globe.depthTestAgainstTerrain = true

  // ========== 影像图层 ==========
  // ArcGIS 卫星影像（可靠、无需 API key、有国内高清影像）
  const arcgisProvider = new Cesium.UrlTemplateImageryProvider({
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maximumLevel: 19,
  })
  viewer.imageryLayers.addImageryProvider(arcgisProvider)

  // 天地图中文标注叠加（如果 key 可用）
  const tk = import.meta.env.VITE_TIANDITU_TK
  if (tk && tk !== 'your_tianditu_key_here') {
    try {
      const cvaProvider = new Cesium.UrlTemplateImageryProvider({
        url: `https://t{s}.tianditu.gov.cn/cva_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=cva&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILECOL={x}&TILEROW={y}&TILEMATRIX={z}&tk=${tk}`,
        subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
        maximumLevel: 18,
      })
      viewer.imageryLayers.addImageryProvider(cvaProvider)
    } catch (e) {
      console.warn('[Map] 天地图标注加载失败:', e)
    }
  }

  // ========== 场景风格 — DEM 高程渲染效果 ==========
  viewer.scene.backgroundColor = new Cesium.Color(0.02, 0.06, 0.12, 1.0)

  // 启用光照 — 产生阴影渲染效果
  viewer.scene.globe.enableLighting = true

  // 地形夸张系数（增强地形起伏感）
  viewer.scene.verticalExaggeration = 1.5

  // 雾效
  viewer.scene.fog.enabled = true
  viewer.scene.fog.density = 0.0002

  // 大气效果
  viewer.scene.skyAtmosphere.show = true
  viewer.scene.globe.showGroundAtmosphere = true

  // 地球填充色（无影像区域底色）
  viewer.scene.globe.baseColor = new Cesium.Color(0.15, 0.05, 0.05, 1.0)

  // ========== 加载 OSM 3D 建筑 ==========
  loadingText.value = '正在加载建筑物数据...'
  try {
    const osmBuildingsTileset = await Cesium.createOsmBuildingsAsync()
    osmBuildingsTileset.style = new Cesium.Cesium3DTileStyle({
      color: {
        conditions: [
          ["${feature['cesium#estimatedHeight']} >= 80", "color('#e91e63')"],
          ["${feature['cesium#estimatedHeight']} >= 50", "color('#ff5722')"],
          ["${feature['cesium#estimatedHeight']} >= 30", "color('#ff9800')"],
          ["${feature['cesium#estimatedHeight']} >= 20", "color('#ffc107')"],
          ["${feature['cesium#estimatedHeight']} >= 10", "color('#4fc3f7')"],
          ["true", "color('#29b6f6')"],
        ],
      },
      show: true,
    })
    viewer.scene.primitives.add(osmBuildingsTileset)
  } catch (e) {
    console.warn('[Map] OSM 建筑加载失败:', e)
  }

  // ========== 加载江西省边界 ==========
  loadingText.value = '正在加载边界数据...'
  try {
    const provinceData = await Cesium.GeoJsonDataSource.load('/province/360000.json', {
      stroke: new Cesium.Color(0, 0.83, 1, 0.4),
      strokeWidth: 2,
      fill: new Cesium.Color(0, 0.3, 0.5, 0.08),
      clampToGround: true,
    })
    viewer.dataSources.add(provinceData)
  } catch (e) {
    console.warn('[Map] 加载江西省边界失败:', e)
  }

  // 九江市边界（高亮）
  try {
    const cityData = await Cesium.GeoJsonDataSource.load('/city/360400.json', {
      stroke: new Cesium.Color(0, 0.83, 1, 0.7),
      strokeWidth: 3,
      fill: new Cesium.Color(0, 0.5, 0.7, 0.15),
      clampToGround: true,
    })
    viewer.dataSources.add(cityData)
  } catch (e) {
    console.warn('[Map] 加载九江市边界失败:', e)
  }

  // ========== 鹤问湖一期工厂标记 ==========
  loadingText.value = '正在渲染工厂标记...'

  const factoryEntity = viewer.entities.add({
    name: '鹤问湖一期工厂',
    position: Cesium.Cartesian3.fromDegrees(factoryLon, factoryLat),
    point: {
      pixelSize: 20,
      color: Cesium.Color.fromCssColorString('#fbbf24'),
      outlineColor: Cesium.Color.WHITE,
      outlineWidth: 3,
      heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      scaleByDistance: new Cesium.NearFarScalar(500, 2.0, 20000, 0.5),
    },
    label: {
      text: '鹤问湖一期工厂',
      font: 'bold 16px sans-serif',
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 3,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -28),
      heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      scaleByDistance: new Cesium.NearFarScalar(500, 1.0, 20000, 0.5),
    },
  })

  // 工厂核心建筑群
  const factoryBuildings = [
    { dLon: 0, dLat: 0, w: 200, d: 150, h: 120, color: '#1e88e5' },
    { dLon: 0.002, dLat: 0.001, w: 160, d: 120, h: 80, color: '#00acc1' },
    { dLon: -0.0015, dLat: 0.001, r: 60, h: 30, color: '#7e57c2' },
    { dLon: -0.0015, dLat: 0.002, r: 60, h: 30, color: '#7e57c2' },
    { dLon: 0.0015, dLat: -0.001, w: 180, d: 60, h: 25, color: '#26a69a' },
    { dLon: 0.003, dLat: 0, w: 100, d: 80, h: 60, color: '#ef5350' },
    { dLon: -0.002, dLat: -0.001, w: 80, d: 60, h: 50, color: '#ffa726' },
    { dLon: 0.002, dLat: -0.0015, w: 60, d: 40, h: 90, color: '#42a5f5' },
    { dLon: -0.003, dLat: 0, w: 50, d: 40, h: 40, color: '#ec407a' },
    { dLon: 0.001, dLat: 0.0025, w: 70, d: 50, h: 45, color: '#66bb6a' },
  ]

  factoryBuildings.forEach((b) => {
    if (b.r) {
      viewer.entities.add({
        name: '工厂建筑',
        position: Cesium.Cartesian3.fromDegrees(factoryLon + b.dLon, factoryLat + b.dLat, (b.h || 30) / 2),
        cylinder: {
          length: b.h || 30,
          topRadius: (b as any).r,
          bottomRadius: (b as any).r,
          material: Cesium.Color.fromCssColorString(b.color).withAlpha(0.85),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString(b.color),
        },
      })
    } else {
      viewer.entities.add({
        name: '工厂建筑',
        position: Cesium.Cartesian3.fromDegrees(factoryLon + b.dLon, factoryLat + b.dLat, (b.h || 50) / 2),
        box: {
          dimensions: new Cesium.Cartesian3(b.w || 100, b.d || 80, b.h || 50),
          material: Cesium.Color.fromCssColorString(b.color).withAlpha(0.85),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString(b.color),
        },
      })
    }
  })

  // ========== 相机飞行 — 斜上方俯视（约 35°）展现 DEM 立体效果 ==========
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(factoryLon, factoryLat - 0.05, 5000),
    orientation: {
      heading: Cesium.Math.toRadians(10),
      pitch: Cesium.Math.toRadians(-35),
      roll: 0,
    },
    duration: 2.5,
  })

  // ========== 点击事件 ==========
  clickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas)
  clickHandler.setInputAction((click: any) => {
    const picked = viewer.scene.pick(click.position)
    if (Cesium.defined(picked)) {
      const entity = picked.id
      if (entity && (entity === factoryEntity || entity.name === '鹤问湖一期工厂' || entity.name === '工厂建筑')) {
        router.push('/pv/dashboard')
      }
    }
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK)

  loading.value = false
})

onUnmounted(() => {
  if (clickHandler) {
    clickHandler.destroy()
    clickHandler = null
  }
  if (viewer) {
    viewer.destroy()
    viewer = null
  }
})
</script>

<style scoped lang="scss">
.map-page {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #060e1a;
  position: relative;
}

.map-nav {
  height: 56px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  background: linear-gradient(180deg, rgba(8, 20, 40, 0.98) 0%, rgba(6, 14, 26, 0.95) 100%);
  border-bottom: 1px solid rgba(0, 212, 255, 0.2);
  z-index: 100;

  .nav-left {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .nav-logo {
    width: 32px;
    height: 32px;
    object-fit: contain;
  }

  .nav-title-logo {
    height: 1.4em;
    width: auto;
    object-fit: contain;
  }

  .nav-title {
    font-size: 15px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.85);
    padding-left: 12px;
    border-left: 1px solid rgba(0, 212, 255, 0.3);
  }

  .nav-right {
    display: flex;
    align-items: center;
    gap: 12px;
  }
}

.cesium-container {
  flex: 1;
  min-height: 0;
  position: relative;
}

.map-loading {
  position: absolute;
  top: 56px;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  background: rgba(6, 14, 26, 0.9);
  z-index: 50;

  .loading-icon {
    color: #00d4ff;
  }

  .loading-text {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.7);
  }
}

.info-panel {
  position: absolute;
  bottom: 24px;
  left: 20px;
  z-index: 60;
  background: rgba(6, 14, 26, 0.92);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 8px;
  padding: 14px 18px;
  min-width: 200px;
  backdrop-filter: blur(8px);

  .info-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 600;
    color: #00d4ff;
    margin-bottom: 10px;

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #fbbf24;
      box-shadow: 0 0 8px rgba(251, 191, 36, 0.6);
      animation: pulse 2s infinite;
    }
  }

  .info-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 0;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.8);

    .label { font-weight: 500; }

    .status {
      font-size: 11px;
      padding: 2px 8px;
      border-radius: 10px;
      font-weight: 600;

      &.running {
        color: #4caf50;
        background: rgba(76, 175, 80, 0.15);
      }
    }
  }

  .info-hint {
    margin-top: 8px;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.45);
    text-align: center;
  }
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}
</style>
