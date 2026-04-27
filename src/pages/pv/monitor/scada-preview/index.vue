<template>
  <!--
    SCADA 组态预览的路由壳组件。
    
    实际的 iframe 渲染已提升至 MainLayout 层级（router-view 外部），
    确保 iframe DOM 永不因路由切换而脱离/重挂载，实现浏览器标签级的瞬间切换。
    
    本组件仅作为路由目标存在，负责：
    1. 监听路由参数变化，驱动 scadaIframeStore 激活/添加 iframe
    2. 缓存池已满时弹出用户确认对话框
    3. 离开 SCADA 路由时通知 store 标记为非活跃
  -->
  <div class="scada-preview-shell"></div>
</template>

<script setup lang="ts">
import { watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { useScadaIframeStore } from '@/stores/scadaIframe'
import { useTagsViewStore } from '@/stores/tagsView'

defineOptions({
  name: 'PvMonitorScadaPreview'
})

/** SCADA 组态预览路由的名称集合 */
const SCADA_ROUTE_NAMES = new Set(['PvMonitorScadaPreview', 'EsMonitorScadaPreview'])

const route = useRoute()
const router = useRouter()
const scadaStore = useScadaIframeStore()
const tagsViewStore = useTagsViewStore()

// ==================== 判断当前路由是否为 SCADA 路由 ====================
const isScadaRoute = (r: any) => SCADA_ROUTE_NAMES.has(r.name as string)

// ==================== 路由参数提取 ====================
const extractRouteParams = (r: any) => ({
  deviceId: r.params.id ? r.params.id.toString() : '',
  templeteId: r.query.templeteId ? r.query.templeteId.toString() : '',
  title: r.query.title ? decodeURIComponent(r.query.title.toString()) : '工艺流程组态',
})

// ==================== 核心：路由变化时激活 iframe ====================
/**
 * 处理 SCADA 路由激活：
 * - 已缓存 → 瞬间切换（v-show）
 * - 未缓存 + 有空位 → 直接添加
 * - 未缓存 + 缓存已满 → 弹出确认对话框，用户选择是否关闭最早的组态
 */
const handleScadaActivation = async (r: any) => {
  if (!isScadaRoute(r)) return

  const { deviceId, templeteId, title } = extractRouteParams(r)
  if (!deviceId) return

  // 已缓存 → 直接激活（瞬间切换）
  if (scadaStore.hasIframe(deviceId)) {
    scadaStore.activateIframe(deviceId, templeteId, title)
    return
  }

  // 缓存已满 → 弹出确认对话框
  if (scadaStore.isFull) {
    const oldest = scadaStore.getOldestIframe()
    const oldestName = oldest?.title || '最早打开的组态'

    try {
      await ElMessageBox.confirm(
        `已打开 ${scadaStore.MAX_CACHED} 个组态页面（上限），是否关闭「${oldestName}」以打开新页面？`,
        '组态缓存已满',
        {
          confirmButtonText: '关闭并打开',
          cancelButtonText: '取消',
          type: 'warning',
          customClass: 'scada-evict-confirm',
        }
      )
      // 用户确认：淘汰最早的 iframe，同时关闭对应标签
      if (oldest) {
        // 查找并关闭对应的标签页
        const tagToClose = tagsViewStore.visitedViews.find(
          v => v.path.includes(`/monitor/scada/${oldest.id}`)
        )
        if (tagToClose) {
          tagsViewStore.delView(tagToClose)
        }
        scadaStore.removeIframe(oldest.id)
      }
    } catch {
      // 用户取消：回退路由
      console.log('[ScadaPreview] 用户取消打开新组态，回退路由')
      router.back()
      return
    }
  }

  // 添加新 iframe 并激活
  scadaStore.activateIframe(deviceId, templeteId, title)
}

// ==================== 路由监听 ====================
/**
 * 监听路由变化，自动激活或离开 SCADA 组态。
 * 使用 fullPath 监听以同时捕获 params 和 query 的变化。
 */
watch(
  () => route.fullPath,
  () => {
    if (isScadaRoute(route)) {
      handleScadaActivation(route)
    } else {
      // 离开 SCADA 路由 → 标记非活跃（iframe 保留在后台）
      scadaStore.deactivate()
    }
  },
  { immediate: true }
)

// ==================== 标签关闭事件同步 ====================
/**
 * 订阅标签关闭事件。当用户关闭 SCADA 标签时，
 * 同步销毁对应的 iframe 以释放资源。
 */
const unsubscribeTagClose = tagsViewStore.onTagClose((closedView) => {
  const match = closedView.path.match(/\/monitor\/scada\/([^/?]+)/)
  if (match) {
    scadaStore.removeIframe(match[1])
  }
})

// ==================== 生命周期清理 ====================
onBeforeUnmount(() => {
  unsubscribeTagClose()
})
</script>

<style scoped>
/* 壳组件无可见内容，占位为零 */
.scada-preview-shell {
  display: none;
}
</style>


