<template>
  <div class="main-layout">
    <LayoutHeader />
    <div class="main-content">
      <!--
        正常路由内容区域。
        当 SCADA 组态路由激活时隐藏此区域，显示下方的 iframe 缓存池。
        v-show 只切换 CSS display，不影响 keep-alive 缓存。
      -->
      <div class="router-content" v-show="!scadaStore.isScadaRouteActive">
        <router-view v-slot="{ Component, route }">
          <keep-alive :max="20">
            <component :is="Component" :key="getRouteKey(route)" />
          </keep-alive>
        </router-view>
      </div>

      <!--
        SCADA 组态 iframe 缓存池。
        始终挂载在 DOM 中，永远不会因路由切换而 detach/reattach，
        确保 iframe 不会被浏览器重新加载，实现浏览器标签级的瞬间切换体验。
      -->
      <div class="scada-iframe-pool" v-show="scadaStore.isScadaRouteActive">
        <template v-for="iframe in scadaStore.iframeList" :key="iframe.id">
          <iframe
            v-show="iframe.id === scadaStore.currentDeviceId"
            :src="iframe.src"
            frameborder="0"
            width="100%"
            height="100%"
          ></iframe>
        </template>
        <div v-show="!scadaStore.iframeList.length" class="loading-state">
          <el-empty description="组态加载中..." />
        </div>
      </div>
    </div>
    <!-- 浮动告警铃铛 -->
    <AlarmNotification />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import type { RouteLocationNormalized } from 'vue-router'
import LayoutHeader from '@/components/layout/LayoutHeader.vue';
import AlarmNotification from '@/components/common/AlarmNotification.vue';
import { useScadaIframeStore } from '@/stores/scadaIframe'

const route = useRoute()
const scadaStore = useScadaIframeStore()

/** SCADA 组态预览路由的名称集合 */
const SCADA_ROUTE_NAMES = new Set(['PvMonitorScadaPreview', 'EsMonitorScadaPreview'])

/**
 * 生成 keep-alive 缓存 key。
 * - SCADA 预览路由：使用固定 key（组件内部通过 store 管理多 iframe）
 * - 其他路由：使用 fullPath 确保不同页面独立缓存
 */
const getRouteKey = (r: RouteLocationNormalized): string => {
  if (SCADA_ROUTE_NAMES.has(r.name as string)) return 'ScadaPreviewShell'
  return r.fullPath
}
</script>

<style scoped>
.main-layout {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: url('/images/layout/background.png') no-repeat center center;
  background-size: cover;
  background-attachment: fixed;
  overflow: hidden;
}

.main-content {
  flex: 1;
  min-height: 0; /* 确保 flex 子元素可以正确收缩 */
  overflow-y: auto;
  overflow-x: hidden;
  position: relative;
}

/* 正常路由内容 */
.router-content {
  width: 100%;
  height: 100%;
}

/* SCADA iframe 缓存池 */
.scada-iframe-pool {
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: #000;
}

.scada-iframe-pool iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: none;
}

.scada-iframe-pool .loading-state {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #fff;
}

/* 自定义滚动条 */
.main-content::-webkit-scrollbar {
  width: 8px;
}

.main-content::-webkit-scrollbar-track {
  background: rgba(10, 22, 40, 0.5);
}

.main-content::-webkit-scrollbar-thumb {
  background: rgba(0, 212, 255, 0.3);
  border-radius: 4px;
}

.main-content::-webkit-scrollbar-thumb:hover {
  background: rgba(0, 212, 255, 0.5);
}
</style>

