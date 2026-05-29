<template>
  <div class="pump-cards-overlay">
    <Transition
      v-for="facility in displayFacilities"
      :key="facility.id"
      name="card-pop"
    >
      <div
        v-show="cardsState[facility.id]?.visible && revealedStationIds.includes(facility.id)"
        :style="{
          left: `${cardsState[facility.id]?.x}px`,
          top: `${cardsState[facility.id]?.y}px`
        }"
        class="pump-data-card"
        :class="[`card-type-${facility.type}`]"
      >
        <!-- 背景光晕 -->
        <div class="card-glow"></div>

        <!-- 卡片内容 -->
        <div class="card-content">
          <!-- 头部：设施名称（附带旋转水泵模型） + 右侧小标签与关闭按钮 -->
          <div class="card-header">
            <div class="header-left">
              <!-- 仅泵站展示旋转的水泵动画，且与启停状态（isRunning）联动 -->
              <div
                v-if="facility.type === 'pump_station'"
                class="pump-model-spinner"
                :class="{ 'is-running': stationControls[facility.id]?.isRunning ?? true }"
                title="水泵运行监视器"
              >
                <svg viewBox="0 0 100 100" class="spinner-svg">
                  <!-- 科技感发光外圈 -->
                  <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(0, 212, 255, 0.15)" stroke-width="5" />
                  <circle cx="50" cy="50" r="44" fill="none" stroke="#00d4ff" stroke-width="5" stroke-dasharray="35 120" stroke-linecap="round" />
                  <!-- 旋转叶片 -->
                  <path d="M50 50 L50 18 A9 9 0 0 1 59 27 L50 50 Z" fill="#00d4ff" />
                  <path d="M50 50 L82 50 A9 9 0 0 1 73 59 L50 50 Z" fill="#00d4ff" />
                  <path d="M50 50 L50 82 A9 9 0 0 1 41 73 L50 50 Z" fill="#00d4ff" />
                  <path d="M50 50 L18 50 A9 9 0 0 1 27 41 L50 50 Z" fill="#00d4ff" />
                  <!-- 轴承中心点 -->
                  <circle cx="50" cy="50" r="8" fill="#ffffff" />
                </svg>
              </div>
              <span class="pump-name">{{ facility.name }}</span>
            </div>
            <div class="header-right">
              <span class="type-badge" :class="facility.type">{{ getTypeName(facility.type) }}</span>
              <button class="close-card-btn" title="收起卡片" @click.stop="closeCard(facility.id)">×</button>
            </div>
          </div>

          <!-- 数据体：显示该设施的关键指标 -->
          <div class="card-body">
            <div
              v-for="variable in facility.variables"
              :key="variable.key"
              class="metric-row"
              :style="{ '--row-color': variable.color }"
            >
              <span class="metric-name">{{ variable.name }}</span>
              <div class="metric-value-wrapper">
                <span class="metric-value">{{ formatNumber(stationData[facility.id]?.[variable.key]) }}</span>
                <span class="metric-unit">{{ variable.unit }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
/**
 * @fileoverview 三维设施悬浮数据卡片组件（支持全部设施类型）
 *
 * 在 Cesium 三维视口上方叠加自适应定位的 HTML 卡片，
 * 显示所有带 showDataCard 标记的设施的实时监测数据。
 * 通过监听 postRender 周期将 WGS84 地理坐标转换为屏幕像素坐标。
 *
 * 遵循 Google 编程规范，代码自带详细中文注释。
 */

import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useMapData } from '../composables/useMapData'
import type { FacilityConfig, FacilityType } from '../composables/useMapData'

// 接收外部传入的 Cesium Viewer 实例
const props = defineProps<{
  viewer: any
}>()

// 共享的实时遥测状态
const { facilities, stationData, revealedStationIds, stationControls } = useMapData()

/**
 * 手动关闭卡片，从已点亮列表中移除
 */
const closeCard = (id: string) => {
  revealedStationIds.value = revealedStationIds.value.filter((x: string) => x !== id)
}

// 只显示标记了 showDataCard 且有变量数据的设施
const displayFacilities = computed(() =>
  facilities.filter((f: FacilityConfig) => f.showDataCard && f.variables.length > 0)
)

// 每个卡片的像素坐标及可见性状态
interface CardState {
  x: number
  y: number
  visible: boolean
}
const cardsState = ref<Record<string, CardState>>({})

// 初始化所有设施的卡片状态
facilities.forEach((f: FacilityConfig) => {
  cardsState.value[f.id] = { x: 0, y: 0, visible: false }
})

let Cesium: any = null
let removePostRenderListener: (() => void) | null = null

// 回调中的局部复用对象，避免频繁分配导致 GC 压力
let cartographicScratch: any = null
let cartesianScratch: any = null
let windowPositionScratch: any = null
let cameraDifferenceScratch: any = null

/**
 * 获取设施类型的中文名称
 */
const getTypeName = (type: FacilityType): string => {
  const names: Record<string, string> = {
    treatment_plant: '污水厂',
    pump_station: '泵站',
    valve_well: '阀门井',
    gate_well: '闸门井',
    storage_tank: '调蓄池',
    interceptor: '截流',
    integrated_pump: '一体化',
    inspection_well: '检查井',
    other: '其他',
  }
  return names[type] || '设施'
}

/**
 * 格式化数值，保留两位小数
 */
const formatNumber = (val: number | undefined): string => {
  if (val === undefined || isNaN(val)) return '0.00'
  return val.toFixed(2)
}

/**
 * 每帧渲染更新卡片位置
 */
const updateCardsPosition = () => {
  if (
    !Cesium ||
    !props.viewer ||
    !cartographicScratch ||
    !cartesianScratch ||
    !windowPositionScratch ||
    !cameraDifferenceScratch
  ) {
    return
  }

  const scene = props.viewer.scene
  const camera = props.viewer.camera

  displayFacilities.value.forEach((facility: FacilityConfig) => {
    const state = cardsState.value[facility.id]
    if (!state) return

    // 1. 获取设施的绝对经纬度
    const lon = facility.lon
    const lat = facility.lat

    // 2. 利用 Cartographic 获取地形高度
    Cesium.Cartographic.fromDegrees(lon, lat, 0, cartographicScratch)
    const globeHeight = scene.globe.getHeight(cartographicScratch) || 0

    // 3. 卡片悬浮高度（结合全新的高耸 3D 轮廓底座：污水厂 100米，泵站 70米，使其高悬于直立立牌顶端之上）
    const modelHeight = facility.type === 'treatment_plant' ? 100.0 : 70.0
    const targetHeight = globeHeight + modelHeight + 48.0
    Cesium.Cartesian3.fromRadians(
      cartographicScratch.longitude,
      cartographicScratch.latitude,
      targetHeight,
      undefined,
      cartesianScratch
    )

    // 4. 背面裁切
    Cesium.Cartesian3.subtract(cartesianScratch, camera.position, cameraDifferenceScratch)
    const dotProduct = Cesium.Cartesian3.dot(camera.direction, cameraDifferenceScratch)
    if (dotProduct < 0) {
      state.visible = false
      return
    }

    // 5. 远距离隐藏
    const distance = Cesium.Cartesian3.distance(camera.position, cartesianScratch)
    if (distance > 12000.0) {
      state.visible = false
      return
    }

    // 6. 世界坐标 -> 屏幕坐标
    const screenPos = Cesium.SceneTransforms.worldToWindowCoordinates(
      scene,
      cartesianScratch,
      windowPositionScratch
    )

    if (screenPos) {
      state.x = screenPos.x
      state.y = screenPos.y
      state.visible = true
    } else {
      state.visible = false
    }
  })
}

/**
 * 监听并绑定 Cesium postRender 事件
 */
const bindRenderListener = () => {
  if (removePostRenderListener) {
    removePostRenderListener()
    removePostRenderListener = null
  }

  if (props.viewer) {
    props.viewer.scene.postRender.addEventListener(updateCardsPosition)
    removePostRenderListener = () => {
      if (props.viewer && props.viewer.scene) {
        props.viewer.scene.postRender.removeEventListener(updateCardsPosition)
      }
    }
  }
}

// 侦听 viewer 实例初始化并重新绑定
watch(() => props.viewer, (newViewer) => {
  if (newViewer && Cesium) {
    bindRenderListener()
  } else {
    if (removePostRenderListener) {
      removePostRenderListener()
      removePostRenderListener = null
    }
  }
}, { immediate: true })

onMounted(async () => {
  const mod: any = await import('cesium')
  const cesiumModule: any = (window as any).Cesium || mod.default || mod

  cartographicScratch = new cesiumModule.Cartographic()
  cartesianScratch = new cesiumModule.Cartesian3()
  windowPositionScratch = new cesiumModule.Cartesian2()
  cameraDifferenceScratch = new cesiumModule.Cartesian3()

  Cesium = cesiumModule
  bindRenderListener()
})

onUnmounted(() => {
  if (removePostRenderListener) {
    removePostRenderListener()
    removePostRenderListener = null
  }
})
</script>

<style scoped lang="scss">
/* 绝对定位层容器，穿透鼠标事件 */
.pump-cards-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 50;
  overflow: hidden;
}

/* 数据卡片 - 精致科技风 */
.pump-data-card {
  position: absolute;
  pointer-events: auto;
  width: 175px;
  background: linear-gradient(135deg, rgba(8, 18, 38, 0.92) 0%, rgba(4, 10, 24, 0.96) 100%);
  border: 1px solid rgba(0, 212, 255, 0.35);
  border-radius: 6px;
  padding: 8px 10px;
  box-shadow:
    0 4px 18px rgba(0, 0, 0, 0.6),
    0 0 12px rgba(0, 212, 255, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  user-select: none;
  backdrop-filter: blur(8px);
  transform: translate(-50%, -100%) translateY(-10px);
  transition: transform 0.2s ease, box-shadow 0.2s ease;

  &:hover {
    transform: translate(-50%, -100%) translateY(-13px);
    box-shadow:
      0 6px 24px rgba(0, 0, 0, 0.7),
      0 0 20px rgba(0, 212, 255, 0.2),
      inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }

  /* 污水厂卡片加宽 */
  &.card-type-treatment_plant {
    width: 195px;
    border-color: rgba(0, 240, 255, 0.45);
  }

  /* 底部小三角 */
  &::after {
    content: '';
    position: absolute;
    bottom: -6px;
    left: 50%;
    transform: translateX(-50%);
    width: 0;
    height: 0;
    border-left: 6px solid transparent;
    border-right: 6px solid transparent;
    border-top: 6px solid rgba(0, 212, 255, 0.7);
  }

  .card-glow {
    position: absolute;
    inset: 0;
    border-radius: 6px;
    pointer-events: none;
    opacity: 0.06;
    background: radial-gradient(circle at center, #00d4ff, transparent 80%);
    transition: opacity 0.3s ease;
  }

  &:hover .card-glow {
    opacity: 0.12;
  }
}

.card-content {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

/* 卡片标题排版 */
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px dashed rgba(255, 255, 255, 0.12);
  padding-bottom: 4px;

  .pump-name {
    font-size: 12px;
    font-weight: 700;
    color: #ffffff;
    letter-spacing: 0.5px;
    text-shadow: 0 0 6px rgba(0, 212, 255, 0.3);
  }
}

/* 设施类型标签 */
.type-badge {
  font-size: 9px;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 3px;
  letter-spacing: 0.3px;

  &.treatment_plant {
    color: #00f0ff;
    background: rgba(0, 240, 255, 0.12);
    border: 1px solid rgba(0, 240, 255, 0.3);
  }

  &.pump_station {
    color: #00d4ff;
    background: rgba(0, 212, 255, 0.1);
    border: 1px solid rgba(0, 212, 255, 0.25);
  }
}

/* 连接状态呼吸灯 */
.status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;

  &.connected {
    background-color: #00ff88;
    box-shadow: 0 0 4px #00ff88;
  }
}

/* 数据行 */
.metric-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 1px 0;

  .metric-name {
    font-size: 10px;
    color: rgba(255, 255, 255, 0.5);
    white-space: nowrap;
  }
}

/* 核心数值展示 */
.metric-value-wrapper {
  display: flex;
  align-items: baseline;
  gap: 3px;

  .metric-value {
    font-size: 13px;
    font-weight: 700;
    font-family: 'DM Mono', 'Courier New', Courier, monospace;
    color: var(--row-color, #00f0ff);
    text-shadow: 0 0 6px color-mix(in srgb, var(--row-color, #00f0ff) 25%, transparent);
  }

  .metric-unit {
    font-size: 9px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.3);
  }
}

/* 头部左侧容器（对齐旋转图标与名字） */
.header-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

/* 旋转水泵模型监视器 */
.pump-model-spinner {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;

  .spinner-svg {
    width: 100%;
    height: 100%;
    filter: drop-shadow(0 0 3px rgba(0, 212, 255, 0.8));
    transform-origin: center;
  }

  /* 与启停状态联动，如果是运行状态，则扇叶一直快速旋转 */
  &.is-running .spinner-svg {
    animation: pump-spin 1.8s linear infinite;
  }
}

@keyframes pump-spin {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

/* 头部右侧容器 */
.header-right {
  display: flex;
  align-items: center;
  gap: 5px;
}

/* 关闭按钮样式 */
.close-card-btn {
  background: transparent;
  border: none;
  color: rgba(255, 255, 255, 0.45);
  font-size: 14px;
  font-weight: bold;
  cursor: pointer;
  padding: 0 2px;
  line-height: 1;
  transition: color 0.2s, transform 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    color: #00d4ff;
    transform: scale(1.2);
    text-shadow: 0 0 4px rgba(0, 212, 255, 0.5);
  }
}

/* 科技感弹性弹出过渡动画 */
.card-pop-enter-active {
  transition: transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s ease;
}
.card-pop-leave-active {
  transition: transform 0.25s ease-in, opacity 0.25s ease;
}

.card-pop-enter-from,
.card-pop-leave-to {
  opacity: 0;
  // 保持 translate(-50%, -100%) 以免破坏 Cesium 定位基线，利用 scale 和向下的 translateY 产生弹出效果
  transform: translate(-50%, -100%) translateY(20px) scale(0.6) !important;
}
</style>
