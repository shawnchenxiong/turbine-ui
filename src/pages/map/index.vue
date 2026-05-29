<template>
  <div class="digital-twin-page">
    <!-- Cesium 3D 场景 -->
    <div id="cesiumContainer" class="cesium-container"></div>

    <!-- 加载遮罩 -->
    <div v-if="loading" class="map-loading">
      <el-icon class="loading-icon is-loading" :size="32"><Loading /></el-icon>
      <span class="loading-text">{{ loadingText }}</span>
    </div>

    <!-- UI 叠加层 -->
    <DigitalTwinTopBar />
    <SystemStatusPanel />
    <WaterQualityGaugePanel />
    
    <!-- 泵头上方悬浮的数据卡片（跟着泵的位置移动） -->
    <PumpDataCards :viewer="viewer" />

    <!-- 双向 SCADA 数字孪生控制抽屉 -->
    <PumpScadaControl />

    <div class="bottom-charts" :class="{ 'is-collapsed': isChartsCollapsed }">
      <!-- 折叠把手（居中贴合在上方边缘，支持点击折叠/展开） -->
      <div class="toggle-handle" title="折叠/展开统计图表" @click="isChartsCollapsed = !isChartsCollapsed">
        <span class="chevron-icon" :class="{ 'collapsed': isChartsCollapsed }"></span>
        <span class="handle-text">运行统计</span>
      </div>
      <FlowTrendChart />
      <SludgeFlowChart />
    </div>

    <BottomNavBar />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { Loading } from '@element-plus/icons-vue'
import { useCesiumViewer } from './composables/useCesiumViewer'
import { useMapData } from './composables/useMapData'
import DigitalTwinTopBar from './components/DigitalTwinTopBar.vue'
import SystemStatusPanel from './components/SystemStatusPanel.vue'
import WaterQualityGaugePanel from './components/WaterQualityGaugePanel.vue'
import FlowTrendChart from './components/FlowTrendChart.vue'
import SludgeFlowChart from './components/SludgeFlowChart.vue'
import BottomNavBar from './components/BottomNavBar.vue'
import PumpDataCards from './components/PumpDataCards.vue'
import PumpScadaControl from './components/PumpScadaControl.vue'

/** 下方运行统计图表是否折叠 */
const isChartsCollapsed = ref(false)

const { isScadaDrawerOpen } = useMapData()

// 当右侧控制抽屉开启时，自动收起/折叠下方的运行统计面板；关闭抽屉时自动恢复展开
watch(isScadaDrawerOpen, (isOpen) => {
  isChartsCollapsed.value = isOpen
})

// 提取 Cesium Viewer 响应式引用，传递给悬浮卡片组件进行帧同步定位
const { loading, loadingText, viewer } = useCesiumViewer()
</script>

<style scoped lang="scss">
.digital-twin-page {
  width: 100vw;
  height: 100vh;
  position: relative;
  overflow: hidden;
  background: #060e1a;
}

.cesium-container {
  position: absolute;
  inset: 0;
  z-index: 0;
}

.map-loading {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  background: rgba(6, 14, 26, 0.92);
  z-index: 200;

  .loading-icon {
    color: #00d4ff;
  }

  .loading-text {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.7);
  }
}

.bottom-charts {
  position: absolute;
  bottom: 68px;
  left: 50%;
  transform: translate(-50%, 0);
  display: flex;
  gap: 16px;
  z-index: 60;
  width: 65%;
  max-width: 900px;
  transition: transform 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);

  &.is-collapsed {
    transform: translate(-50%, 195px);
  }
}

/* 下方统计图表折叠拉手 */
.bottom-charts .toggle-handle {
  position: absolute;
  top: -24px;
  left: 50%;
  transform: translateX(-50%);
  width: 84px;
  height: 24px;
  background: linear-gradient(180deg, rgba(8, 22, 48, 0.95) 0%, rgba(4, 10, 24, 0.98) 100%);
  border: 1px solid rgba(0, 212, 255, 0.35);
  border-bottom: none;
  border-radius: 6px 6px 0 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: #00d4ff;
  box-shadow: 0 -4px 10px rgba(0, 0, 0, 0.4);
  transition: all 0.3s ease;
  z-index: 10;
  pointer-events: auto;

  &:hover {
    background: rgba(0, 212, 255, 0.15);
    color: #ffffff;
    box-shadow: 0 -4px 15px rgba(0, 212, 255, 0.3);
  }

  .handle-text {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.5px;
    color: rgba(255, 255, 255, 0.85);
    text-shadow: 0 0 4px rgba(0, 212, 255, 0.5);
  }
}

.bottom-charts .chevron-icon {
  width: 6px;
  height: 6px;
  border-left: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(135deg); /* 指向上 */
  transition: transform 0.3s ease;

  &.collapsed {
    transform: rotate(-45deg); /* 指向下 */
  }
}
</style>
