<template>
  <div class="layout">
    <slot name="header" />
    <slot name="footer" />
    <div class="layout-main">
      <div class="main-left">
        <slot name="left-panels" />
      </div>
      <div class="main-right">
        <slot name="right-panels" />
      </div>
      <div class="main-middle">
        <slot name="center" />
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
// 布局容器组件，使用插槽来组织内容
</script>
<style lang="scss">
/* 全局样式，确保宽度生效 */
.layout .layout-main .main-left {
  width: 220px !important;
  max-width: 220px !important;
}
.layout .layout-main .main-right {
  width: 263px !important;
  max-width: 263px !important;
}
</style>
<style lang="scss" scoped>
.layout {
  width: 100%;
  height: 100%;
  font-family: SarasaMonoSC;
  background-color: #000;
  .layout-main {
    position: relative;
    width: 100%;
    height: calc(100% - 80px);
    background-color: #05326a;
    background-image: url('@/pages/turbine-monitor/assets/images/grid_bg_01.png');
    background-repeat: repeat;
    .main-left {
      position: absolute;
      top: 10px;
      left: 10px;
      z-index: 999;
      box-sizing: border-box;
      display: grid;
      grid-template-rows: repeat(3, calc((100% - 30px) / 3));
      grid-gap: 15px;
      width: 300px !important;
      height: calc(100% - 20px);
    }
    .main-right {
      position: absolute;
      top: 10px;
      right: 10px;
      z-index: 1000;
      box-sizing: border-box;
      display: grid;
      grid-template-rows: repeat(3, calc((100% - 30px) / 3));
      grid-gap: 15px;
      width: 350px !important;
      height: calc(100% - 20px);
    }
    .main-middle {
      position: absolute;
      top: 0;
      left: 0;
      z-index: 2;
      width: 100%;
      height: 100%;
      &::before {
        position: absolute;
        top: 0;
        left: 0;
        z-index: 2;
        z-index: 99;
        width: 100%;
        height: 100%;
        pointer-events: none;
        content: '';
        background-image: radial-gradient(circle, transparent 30%, #000 70%);
      }
    }
  }
}
</style>
