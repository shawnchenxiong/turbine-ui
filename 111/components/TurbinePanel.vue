<template>
  <div class="layout-panel animate animate__bounceIn">
    <div class="panel-header">
      <div class="panel-header-title">{{ title }}</div>
    </div>
    <div class="panel-body">
      <slot></slot>
    </div>
  </div>
</template>
<script setup lang="ts">
interface PropsType {
  title?: string | number
}
const props = defineProps<PropsType>()
</script>
<style lang="scss" scoped>
.layout-panel {
  position: relative;
  height: 100%;
  color: #fff;
  background-image: url('@/pages/turbine-monitor/assets/images/panel_body_bg.png');
  background-repeat: no-repeat;
  background-size: 100% 100%;
  .panel-header {
    display: flex;
    align-items: center;
    height: 45px;
    font-family: DouyuFont;
    background-image: url('@/pages/turbine-monitor/assets/images/panel_title_bg.png');
    background-repeat: no-repeat;
    background-size: 100% 100%;
    .panel-header-title {
      position: relative;
      top: -8px;
      left: 70px;
      font-size: 14px;
    }
  }
  .panel-body {
    box-sizing: border-box;
    height: calc(100% - 45px);
    padding: 0 8px 8px;
    overflow: hidden;
  }
}
</style>
