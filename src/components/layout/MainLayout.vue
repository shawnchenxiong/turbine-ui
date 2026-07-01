<template>
  <div class="main-layout" :style="layoutStyle">
    <transition name="header-slide">
      <LayoutHeader v-show="!scadaStore.isHeaderCollapsed" />
    </transition>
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

    <!-- 顶部布局折叠/展开浮动按钮 (仅在 SCADA 路由激活时显示) -->
    <div 
      v-if="scadaStore.isScadaRouteActive" 
      class="scada-layout-toggle-btn"
      :class="{ 'is-collapsed': scadaStore.isHeaderCollapsed }"
      @click="scadaStore.toggleHeaderCollapse"
      :title="scadaStore.isHeaderCollapsed ? '展开导航栏' : '收起导航栏'"
    >
      <el-icon>
        <ArrowUp v-if="!scadaStore.isHeaderCollapsed" />
        <ArrowDown v-else />
      </el-icon>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useRoute } from 'vue-router'
import type { RouteLocationNormalized } from 'vue-router'
import LayoutHeader from '@/components/layout/LayoutHeader.vue';
import AlarmNotification from '@/components/common/AlarmNotification.vue';
import { useScadaIframeStore } from '@/stores/scadaIframe'
import { ArrowUp, ArrowDown } from '@element-plus/icons-vue'

const route = useRoute()
const scadaStore = useScadaIframeStore()

const viewportWidth = ref(window.innerWidth)
const viewportHeight = ref(window.innerHeight)

const handleResize = () => {
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
}

onMounted(() => {
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
})

/**
 * 动态计算大屏自适应缩放样式。
 * 当处于组态路由激活状态时，根据当前浏览器视口与设计分辨率（1920*1080，折叠时为1920*965）的比例，
 * 对整个页面应用 CSS transform 等比缩放，彻底消除滚动条与留白边。
 */
const layoutStyle = computed(() => {
  if (!scadaStore.isScadaRouteActive) {
    return {}
  }
  const designWidth = 1920
  const designHeight = scadaStore.isHeaderCollapsed ? 965 : 1080
  const scaleX = viewportWidth.value / designWidth
  const scaleY = viewportHeight.value / designHeight
  return {
    width: `${designWidth}px`,
    height: `${designHeight}px`,
    transform: `scale(${scaleX}, ${scaleY})`,
    transformOrigin: '0 0',
    position: 'fixed',
    left: '0',
    top: '0',
    overflow: 'hidden'
  }
})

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
  background-color: transparent !important;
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

/* 导航栏收缩/展开动画 */
.header-slide-enter-active,
.header-slide-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  max-height: 115px; /* header-top(62px) + child-menu/TagsView(53px) */
  opacity: 1;
  overflow: hidden;
}

.header-slide-enter-from,
.header-slide-leave-to {
  max-height: 0;
  opacity: 0;
}

/* SCADA 全屏悬浮切换按钮 */
.scada-layout-toggle-btn {
  position: fixed;
  top: 15px;
  right: 20px;
  width: 32px;
  height: 32px;
  background: rgba(10, 24, 45, 0.7);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(0, 212, 255, 0.4);
  border-radius: 4px;
  color: #00d4ff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 10000;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);

  &:hover {
    background: rgba(0, 212, 255, 0.2);
    border-color: #00eaff;
    box-shadow: 0 0 10px rgba(0, 212, 255, 0.5);
    color: #fff;
    transform: translateY(-2px);
  }

  &:active {
    transform: translateY(0);
  }

  &.is-collapsed {
    background: rgba(0, 212, 255, 0.1);
    animation: pulse-glow 2s infinite;
  }
}

@keyframes pulse-glow {
  0% {
    box-shadow: 0 0 5px rgba(0, 212, 255, 0.3);
  }
  50% {
    box-shadow: 0 0 15px rgba(0, 212, 255, 0.6);
  }
  100% {
    box-shadow: 0 0 5px rgba(0, 212, 255, 0.3);
  }
}
</style>

