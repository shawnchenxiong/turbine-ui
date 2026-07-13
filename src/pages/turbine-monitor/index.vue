<template>
  <TurbineLayout>
    <template #header>
      <TurbineHeader />
    </template>

    <template #left-panels>
      <WidgetTrendChart />
      <TurbineIOPanel />
    </template>

    <template #center>
      <div ref="containerRef" class="turbine-3d-container"></div>
    </template>

    <template #right-panels>
      <WidgetCommandHistory />
      <WidgetPanel06 />
      <WidgetPanel04 />
    </template>

    <template #footer>
      <TurbineFooter />
    </template>

    <TurbineLoading v-if="loading" :progress="loadingProgress" />
  </TurbineLayout>
</template>

<script setup lang="ts">
import { ref, onMounted, provide } from 'vue'
import { useTurbine } from '@/composables/turbine/useTurbine'
import TurbineLayout from './components/TurbineLayout.vue'
import TurbineHeader from './components/TurbineHeader.vue'
import TurbineFooter from './components/TurbineFooter.vue'
import TurbineLoading from './components/TurbineLoading.vue'
import TurbineIOPanel from './components/TurbineIOPanel.vue'
import WidgetPanel04 from './components/WidgetPanel04.vue'
import WidgetPanel06 from './components/WidgetPanel06.vue'
import WidgetCommandHistory from './components/WidgetCommandHistory.vue'
import WidgetTrendChart from './components/WidgetTrendChart.vue'

const containerRef = ref<HTMLDivElement>()
const loading = ref(true)
const loadingProgress = ref(0)

const {
  current: currentEquipment,
  warningPart,
  selectEquipment,
  openingAnimation,
  eqDecomposeAnimation,
  eqComposeAnimation,
  startWarning,
  stopWarning,
  showExternalShell,
  showInternalStructure,
} = useTurbine(containerRef, (progress) => {
  loadingProgress.value = progress
  if (progress >= 100) {
    setTimeout(() => {
      loading.value = false
    }, 500)
  }
})

// 提供事件给子组件
provide('events', {
  openingAnimation,
  eqDecomposeAnimation,
  eqComposeAnimation,
  startWarning,
  stopWarning,
  showExternalShell,
  showInternalStructure,
})

// 提供当前告警部件给右侧部件菜单（联动高亮）
provide('warningPart', warningPart)

// 提供部件选中能力与当前选中部件给右侧部件菜单
provide('selectEquipment', selectEquipment)
provide('currentEquipment', currentEquipment)

onMounted(() => {
  // 自动播放开场动画
  setTimeout(() => {
    openingAnimation()
  }, 1000)
})
</script>

<style lang="scss" scoped>
.turbine-3d-container {
  width: 100%;
  height: 100%;
  position: relative;
}
</style>
