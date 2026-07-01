import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useUserStore } from './user'
import { useTenantStore } from './tenant'

/**
 * SCADA 组态 iframe 缓存条目。
 * 每个条目代表一个正在后台运行的组态预览 iframe。
 */
export interface CachedIframe {
  /** 设备 ID（唯一标识） */
  id: string
  /** iframe 的完整 URL */
  src: string
  /** 组态名称，用于标签显示和关闭确认提示 */
  title: string
}

/** 最大同时缓存的 iframe 数量（后台运行的页面上限） */
export const MAX_CACHED_IFRAMES = 5

/**
 * SCADA 组态 iframe 缓存管理 Store。
 *
 * 核心设计：
 * - iframe 渲染在 MainLayout 层级（router-view 外部），确保永不脱离 DOM
 * - 使用 LRU 访问顺序队列管理淘汰策略
 * - 最多同时缓存 MAX_CACHED_IFRAMES 个 iframe
 * - 超出上限时弹出确认对话框，由用户决定是否关闭最早的组态
 */
export const useScadaIframeStore = defineStore('scadaIframe', () => {
  // ==================== 响应式状态 ====================
  /** iframe 缓存列表 */
  const iframeList = ref<CachedIframe[]>([])

  /** 当前激活显示的设备 ID */
  const currentDeviceId = ref('')

  /** 当前路由是否为 SCADA 组态预览路由 */
  const isScadaRouteActive = ref(false)

  /** 顶部导航栏是否已折叠隐藏（组态全屏模式） */
  const isHeaderCollapsed = ref(false)

  /**
   * LRU 访问顺序队列：数组末尾为最近访问的 deviceId。
   * 当缓存数量超过上限时，队列头部（最久未访问）的 iframe 将被淘汰候选。
   */
  const accessOrder = ref<string[]>([])

  // ==================== 计算属性 ====================
  /** 当前缓存的 iframe 数量 */
  const iframeCount = computed(() => iframeList.value.length)

  /** 缓存是否已满 */
  const isFull = computed(() => iframeList.value.length >= MAX_CACHED_IFRAMES)

  // ==================== iframe URL 生成 ====================
  /**
   * 根据路由参数生成 SCADA 预览 iframe 的完整 URL。
   * 包含 token、tenantId 以及后端 API/WS 地址等必要参数。
   */
  function generateIframeSrc(deviceId: string, templeteId: string): string {
    if (!deviceId) return ''

    const userStore = useUserStore()
    const tenantStore = useTenantStore()

    const apiUrl = import.meta.env.VITE_APP_API_URL
    const wsUrl = import.meta.env.VITE_APP_WS_API_URL
    const token = localStorage.getItem('token') || userStore.token || ''
    const tenantId = tenantStore.currentTenantId || localStorage.getItem('tenant_id') || '1'

    // fit=contain：运行时以 contain 模式等比缩放。在 1920*965 视口下（可能因滚动条或浏览器边框导致宽/高略小于设计值）保证画布完整展示，不出现任何截断，且彻底关闭滚动条。
    let url = `${window.location.origin}${window.location.pathname}#/scada/preview?deviceId=${deviceId}&fit=contain`
    if (templeteId) url += `&templeteId=${templeteId}`
    url += `&tt=${token}&tenantId=${tenantId}`
    if (apiUrl) url += `&api_url=${encodeURIComponent(apiUrl)}`
    if (wsUrl) url += `&ws_url=${encodeURIComponent(wsUrl)}`

    return url
  }

  // ==================== LRU 访问顺序管理 ====================
  /**
   * 更新 LRU 访问顺序：将指定 deviceId 移至队列末尾（标记为最近访问）。
   */
  function touchAccessOrder(deviceId: string) {
    const idx = accessOrder.value.indexOf(deviceId)
    if (idx > -1) accessOrder.value.splice(idx, 1)
    accessOrder.value.push(deviceId)
  }

  // ==================== 核心方法 ====================
  /**
   * 检查指定 deviceId 是否已在缓存池中。
   */
  function hasIframe(deviceId: string): boolean {
    return iframeList.value.some(item => item.id === deviceId)
  }

  /**
   * 获取最早打开（LRU 队列头部）的 iframe 信息。
   * 用于在缓存满时向用户展示即将关闭的组态名称。
   */
  function getOldestIframe(): CachedIframe | null {
    if (accessOrder.value.length === 0) return null
    // 找到最早访问的、且不是当前显示的
    const oldestId = accessOrder.value.find(id => id !== currentDeviceId.value)
      || accessOrder.value[0]
    return iframeList.value.find(item => item.id === oldestId) || null
  }

  /**
   * 激活指定的 SCADA 组态 iframe。
   * - 如果已缓存，仅切换显示（瞬间切换）
   * - 如果未缓存，添加到缓存池
   *
   * @returns 是否成功激活（缓存满且用户取消时返回 false）
   */
  function activateIframe(
    deviceId: string,
    templeteId: string,
    title: string,
  ): boolean {
    if (!deviceId) return false

    isScadaRouteActive.value = true
    currentDeviceId.value = deviceId
    touchAccessOrder(deviceId)

    // 已缓存 → 瞬间切换，无需加载
    if (hasIframe(deviceId)) {
      console.log(`[ScadaIframe] 瞬间切换到已缓存的组态: ${title} (${deviceId})`)
      return true
    }

    // 新增 iframe 到缓存池
    console.log(`[ScadaIframe] 新增组态: ${title} (${deviceId})，当前缓存数: ${iframeCount.value + 1}`)
    iframeList.value.push({
      id: deviceId,
      src: generateIframeSrc(deviceId, templeteId),
      title: title || '未命名组态',
    })

    return true
  }

  /**
   * 强制淘汰最早打开的 iframe（LRU 队列头部）。
   * 由 UI 层在确认对话框之后调用。
   */
  function evictOldest(): CachedIframe | null {
    const oldest = getOldestIframe()
    if (!oldest) return null
    removeIframe(oldest.id)
    return oldest
  }

  /**
   * 切换顶部导航栏的折叠/显示状态。
   */
  function toggleHeaderCollapse() {
    isHeaderCollapsed.value = !isHeaderCollapsed.value
  }

  /**
   * 离开 SCADA 路由时调用。
   * 仅标记 isScadaRouteActive = false，iframe 缓存保留在 DOM 中继续运行。
   * 同时重置折叠状态，确保切换至其他路由时导航栏处于展开状态。
   */
  function deactivate() {
    isScadaRouteActive.value = false
    isHeaderCollapsed.value = false
    // 注意：不清除 currentDeviceId 和 iframeList，
    // 以便用户返回时能瞬间恢复显示
  }

  /**
   * 从缓存池中移除指定 deviceId 的 iframe 并销毁。
   */
  function removeIframe(deviceId: string) {
    const idx = iframeList.value.findIndex(item => item.id === deviceId)
    if (idx > -1) {
      console.log(`[ScadaIframe] 移除组态 iframe: ${iframeList.value[idx].title} (${deviceId})`)
      iframeList.value.splice(idx, 1)
    }
    const orderIdx = accessOrder.value.indexOf(deviceId)
    if (orderIdx > -1) accessOrder.value.splice(orderIdx, 1)
  }

  /**
   * 清空所有缓存的 iframe。
   */
  function clearAll() {
    iframeList.value = []
    accessOrder.value = []
    currentDeviceId.value = ''
    isScadaRouteActive.value = false
  }

  return {
    // 状态
    iframeList,
    currentDeviceId,
    isScadaRouteActive,
    isHeaderCollapsed,
    // 计算属性
    iframeCount,
    isFull,
    // 方法
    hasIframe,
    getOldestIframe,
    activateIframe,
    evictOldest,
    toggleHeaderCollapse,
    deactivate,
    removeIframe,
    clearAll,
    generateIframeSrc,
    MAX_CACHED: MAX_CACHED_IFRAMES,
  }
})
