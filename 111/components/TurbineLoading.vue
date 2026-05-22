<template>
  <div class="layout-loading animate animate__slideInDown" v-if="isLoading">
    <div class="loading-gif"></div>
    <div class="loading-tip">模型正在加载中 {{ progress }}% ...</div>
  </div>
</template>
<script setup lang="ts">
interface PropsType {
  progress: number
}
const props = defineProps<PropsType>()
const isLoading = computed(() => props.progress < 100)
</script>
<script lang="ts">
import { computed } from 'vue'
export default {
  name: 'TurbineLoading',
}
</script>
<style lang="scss" scoped>
.layout-loading {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 99999;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: #000;
  .loading-gif {
    width: 1000px;
    height: 250px;
    background-image: url('@/pages/turbine-monitor/assets/images/loading.gif');
    background-repeat: no-repeat;
    background-size: 100% 100%;
  }
  .loading-tip {
    color: #5fb9c7;
    font-size: 18px;
  }
}
</style>
