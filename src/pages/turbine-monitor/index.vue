<template>
  <TurbineLayout>
    <template #header>
      <TurbineHeader />
    </template>

    <template #left-panels>
      <WidgetPanel04 />
      <WidgetPanel02 />
      <WidgetPanel03 />
    </template>

    <template #center>
      <div ref="containerRef" class="turbine-3d-container"></div>
    </template>

    <template #right-panels>
      <WidgetPanel07 :name="currentEquipment" />
      <WidgetPanel06 />
      <WidgetPanel01 />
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
import WidgetPanel01 from './components/WidgetPanel01.vue'
import WidgetPanel02 from './components/WidgetPanel02.vue'
import WidgetPanel03 from './components/WidgetPanel03.vue'
import WidgetPanel04 from './components/WidgetPanel04.vue'
import WidgetPanel06 from './components/WidgetPanel06.vue'
import WidgetPanel07 from './components/WidgetPanel07.vue'

const containerRef = ref<HTMLDivElement>()
const loading = ref(true)
const loadingProgress = ref(0)

const {
  current: currentEquipment,
  openingAnimation,
  eqDecomposeAnimation,
  eqComposeAnimation,
  startWarning,
  stopWarning,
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
})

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
