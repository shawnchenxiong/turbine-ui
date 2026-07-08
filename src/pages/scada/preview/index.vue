<template>
  <div class="scada-preview-root">
    <!-- 仅在 initOptions 且包含有效的 deviceId 时才挂载编辑器，彻底规避路由解析未完成时的冷启动白屏问题 -->
    <SJEditor
      v-if="initOptions && initOptions.deviceId"
      :init-options="initOptions"
      :preview-mode="true"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import SJEditor from '@/components/editor/index.vue'

// 获取当前路由实例
const route = useRoute()

// 辅助函数：从 window.location 中同步提取参数，彻底解决 Vue Router 异步初始化竞态导致的首帧空参问题
const getParamsFromUrl = () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const params: Record<string, any> = {
    chromeless: true, // 启用无边框运行态模式
  }

  try {
    if (typeof window !== 'undefined') {
      // 1. 解析 search 段 (?deviceId=...)
      const searchParams = new URLSearchParams(window.location.search)
      searchParams.forEach((val, key) => {
        params[key] = val
      })

      // 2. 解析 hash 中的 query 段 (#/scada/preview?deviceId=...)
      const hashSplit = window.location.hash.split('?')
      if (hashSplit.length > 1) {
        const hashParams = new URLSearchParams(hashSplit[1])
        hashParams.forEach((val, key) => {
          params[key] = val
        })
      }
    }
  } catch (e) {
    console.warn('[SCADA Preview] 同步解析 URL 参数异常:', e)
  }

  return params
}

// 初始状态：同步解析 URL 参数。如果包含 deviceId，立即可用于首帧渲染挂载！
const initialParams = getParamsFromUrl()
console.log('[SCADA Preview] 同步初始参数解析结果:', initialParams)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const initOptions = ref<any>(initialParams.deviceId ? initialParams : null)

// 响应式备用方案：深入监听路由 query 的变更，确保单页应用内切换或热更新时参数同步
watch(
  () => route.query,
  (newQuery) => {
    if (newQuery && newQuery.deviceId) {
      console.log('[SCADA Preview] 侦听到路由 Query 变化，更新配置:', newQuery.deviceId)
      initOptions.value = Object.assign(
        {
          chromeless: true,
        },
        newQuery
      )
    }
  },
  { deep: true, immediate: true }
)

// ==================== 运行态画布锁定：禁止滚轮平移画布 ====================
// 即便开启了 fit=contain（关闭了滚动条），编辑器的滚轮处理器仍会通过
// graph.view.setTranslate 平移画布。大屏运行态需彻底锁定裸滚轮，避免误触导致画面错位。
const blockCanvasWheel = (e: WheelEvent) => {
  if (e.ctrlKey) return // 保留 Ctrl+滚轮缩放功能
  e.preventDefault()
  e.stopPropagation()
}

onMounted(() => {
  window.addEventListener('wheel', blockCanvasWheel, { capture: true, passive: false })
})

onBeforeUnmount(() => {
  window.removeEventListener('wheel', blockCanvasWheel, { capture: true })
})
</script>

<style>
@import '/static/rcscada/common.css';
@import '/static/rcscada/grapheditor.css';
@import '/static/rcscada/mystyle.css';
@import '/static/rcscada/animation.css';
@import '/static/rcscada/datav.css';

/* 抵消主应用全局样式对 SCADA 渲染的干扰，设置背景透明防止次像素缝隙产生白边 */
html,
body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  background-color: transparent !important;
  overflow: hidden;
}

.scada-preview-root {
  padding: 0;
  margin: 0;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background-color: transparent !important;
}

/* 恢复 SCADA 画布内 SVG/DOM 元素被全局 reset 影响的样式 */
.scada-preview-root svg {
  box-sizing: content-box;
}

.scada-preview-root svg * {
  box-sizing: content-box;
}

/* 抵消 UnoCSS/Tailwind reset 对 SVG 的 border-width 覆盖 */
.scada-preview-root svg,
.scada-preview-root svg * {
  border-width: initial;
  border-style: initial;
}

/* 抵消 global.css 中 * { margin:0; padding:0 } 对 SCADA 形状的影响 */
.scada-preview-root .geEditor {
  margin: 0;
  padding: 0;
}

/* 抵消 mxGraph 图纸容器的默认白色背景，使边缘空余区域显示为底色 */
.scada-preview-root .geDiagramContainer {
  background-color: transparent !important;
}
</style>
