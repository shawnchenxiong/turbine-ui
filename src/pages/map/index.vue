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

    <div class="bottom-charts">
      <FlowTrendChart />
      <SludgeFlowChart />
    </div>

    <BottomNavBar />
  </div>
</template>

<script setup lang="ts">
import { Loading } from '@element-plus/icons-vue'
import { useCesiumViewer } from './composables/useCesiumViewer'
import DigitalTwinTopBar from './components/DigitalTwinTopBar.vue'
import SystemStatusPanel from './components/SystemStatusPanel.vue'
import WaterQualityGaugePanel from './components/WaterQualityGaugePanel.vue'
import FlowTrendChart from './components/FlowTrendChart.vue'
import SludgeFlowChart from './components/SludgeFlowChart.vue'
import BottomNavBar from './components/BottomNavBar.vue'
import PumpDataCards from './components/PumpDataCards.vue'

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
  transform: translateX(-50%);
  display: flex;
  gap: 16px;
  z-index: 60;
  width: 65%;
  max-width: 900px;
}
</style>
