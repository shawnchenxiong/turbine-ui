<template>
  <div class="es-dashboard">
    <!-- 左侧面板 -->
    <div class="panel left-panel">
      <div class="left-section overview"><ProjectOverviewCard /></div>
      <div class="left-section inlet"><InletWaterCard /></div>
      <div class="left-section chemical"><ChemicalConsumptionCard /></div>
    </div>

    <!-- 中间面板 -->
    <div class="center-panel">
      <!-- 上方：鸟瞰图 -->
      <div class="center-top">
        <img src="/images/bigscreen.jpg" alt="鸟瞰图" class="birdview-img" />
      </div>
      <!-- 下方：趋势图 -->
      <div class="center-bottom">
        <InOutTrendChart />
      </div>
    </div>

    <!-- 右侧面板 -->
    <div class="panel right-panel">
      <OutletWaterCard />
      <OutletQualityCard />
      <PollutantRemovalCard />
    </div>

  </div>
</template>

<script setup lang="ts">
import ProjectOverviewCard from './components/ProjectOverviewCard.vue'
import InletWaterCard from './components/InletWaterCard.vue'
import ChemicalConsumptionCard from './components/ChemicalConsumptionCard.vue'
import OutletWaterCard from './components/OutletWaterCard.vue'
import OutletQualityCard from './components/OutletQualityCard.vue'
import PollutantRemovalCard from './components/PollutantRemovalCard.vue'
import InOutTrendChart from './components/InOutTrendChart.vue'
</script>

<style scoped lang="scss">
.es-dashboard {
  position: relative;
  display: flex;
  height: 100%;
  background: #000;
  overflow: hidden;
}

.panel {
  /* 缩放适配：从固定 420px 改为弹性宽度 */
  width: clamp(300px, 21.875vw, 420px);
  padding: 10px 10px;
  box-sizing: border-box;
  height: 100%;
  overflow: hidden;
  z-index: 10;
  flex-shrink: 0;
  background: linear-gradient(180deg, rgba(5, 20, 40, 0.3) 0%, rgba(5, 20, 40, 0.6) 100%);
}

.left-panel {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.left-section {
  overflow: hidden;
}

.left-section.overview {
  flex-shrink: 0;
}

.left-section.inlet {
  flex: 1;
  min-height: 0;

  :deep(.inlet-water-card) {
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  :deep(.quality-table) {
    flex: 1;
  }
}

.left-section.chemical {
  flex-shrink: 0;
}

.center-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #0a1628;
}

.center-top {
  flex: 1;
  overflow: hidden;
  position: relative;
}

.birdview-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.center-bottom {
  height: clamp(200px, 24vh, 280px); /* 缩放适配：弹性高度 */
  flex-shrink: 0;
}

.right-panel {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  height: 100%;
}

@media (max-width: 768px) {
  .es-dashboard {
    flex-direction: column;
    height: auto;
    min-height: 100vh;
  }

  .panel {
    width: 100% !important;
    overflow-y: visible;
  }

  .center-panel {
    height: 500px;
    flex: none;
  }

  .center-bottom {
    height: 260px;
  }
}
</style>
