<template>
  <!-- 可拖拽的浮动告警通知气泡 -->
  <div
    v-if="systemStore.isAlarmBellVisible"
    class="floating-alarm-bell"
    :style="{ left: position.x + 'px', top: position.y + 'px' }"
    @mousedown="handleMouseDown"
    @contextmenu.prevent="handleContextMenu"
  >
    <!-- 铃铛按钮 -->
    <el-badge :value="totalBadgeCount" :max="99" :hidden="totalBadgeCount === 0" class="bell-badge">
      <el-button
        :icon="Bell"
        circle
        @click.stop="togglePopover"
        class="bell-button"
        size="large"
        title="点击展开/收起，右键可最小化隐藏到右上角"
      />
    </el-badge>

    <!-- 告警/消息弹窗 -->
    <Transition name="alarm-fade">
      <div v-if="systemStore.showAlarmPopover" class="alarm-popover" @mousedown.stop @contextmenu.prevent="handleContextMenu">
        <div class="popover-header">
          <div class="header-tabs">
            <span
              class="tab-item"
              :class="{ active: activeTab === 'alarm' }"
              @click="activeTab = 'alarm'"
            >
              告警
              <span v-if="unconfirmedCount > 0" class="tab-count">({{ unconfirmedCount }})</span>
            </span>
            <span
              class="tab-item"
              :class="{ active: activeTab === 'message' }"
              @click="activeTab = 'message'"
            >
              消息
              <span v-if="unreadMsgCount > 0" class="tab-count">({{ unreadMsgCount }})</span>
            </span>
          </div>
          <div class="header-actions">
            <el-button text @click="handleGoToPage" class="goto-list-btn" size="small">
              {{ activeTab === 'alarm' ? '告警列表' : '消息中心' }}
            </el-button>
            <el-button v-if="activeTab === 'alarm'" text @click="handleClearAll" class="clear-btn" size="small" title="清空视图">
              <el-icon><Delete /></el-icon>
            </el-button>
            <el-button text @click="systemStore.hideAlarmNotification()" class="close-btn" size="small" title="最小化隐藏到右上角铃铛">
              <el-icon><Close /></el-icon>
            </el-button>
          </div>
        </div>

        <div class="popover-content">
          <!-- 告警列表 -->
          <template v-if="activeTab === 'alarm'">
            <el-scrollbar
              v-if="alarmList.length > 0"
              max-height="300px"
              @scroll="handleScroll"
              ref="scrollbarRef"
            >
              <div
                v-for="alarm in alarmList"
                :key="alarm.id"
                class="alarm-item"
                @click="handleAlarmClick(alarm)"
              >
                <div class="alarm-badge" :class="`alarm-level-${getAlarmLevelNumber(alarm.logLevel)}`">
                  {{ getLevelText(alarm.logLevel) }}
                </div>
                <div class="alarm-content">
                  <div
                    class="alarm-title"
                    :title="alarm.operationalInformation && alarm.operationalInformation.length > 30 ? alarm.operationalInformation : ''"
                  >
                    <el-badge is-dot :hidden="alarm.isConfirm === 1" class="unread-dot" />
                    {{ alarm.operationalInformation || alarm.content }}
                  </div>
                  <div
                    class="alarm-desc"
                    :title="alarm.suggest && alarm.suggest.length > 50 ? alarm.suggest : ''"
                  >
                    {{ alarm.suggest || alarm.source }}
                  </div>
                </div>
                <div class="alarm-time">{{ alarm.time }}</div>
              </div>
              <div v-if="loading" class="loading-more">
                <el-icon class="is-loading"><Loading /></el-icon>
                <span>加载中...</span>
              </div>
              <div v-else-if="hasMore && alarmList.length > 0" class="loading-more">
                <span>加载更多数据...</span>
              </div>
              <div v-else-if="alarmList.length > 0 && !hasMore" class="no-more">
                <span>没有更多了</span>
              </div>
            </el-scrollbar>
            <el-empty v-else description="暂无告警" :image-size="80" />
          </template>

          <!-- 消息列表 -->
          <template v-if="activeTab === 'message'">
            <el-scrollbar max-height="300px" v-loading="messageLoading">
              <div v-if="messageList.length > 0">
                <div
                  v-for="msg in messageList"
                  :key="msg.id"
                  class="msg-item"
                  @click="handleMsgClick(msg)"
                >
                  <div class="msg-content">
                    <div class="msg-title">
                      {{ msg.titile }}
                    </div>
                    <div class="msg-meta">
                      <span class="msg-type-tag">
                        <el-tag
                          :type="msg.msgCategory === '1' ? '' : msg.msgCategory === '2' ? 'info' : 'danger'"
                          size="small"
                        >{{ msg.msgCategory === '1' ? '通知' : msg.msgCategory === '2' ? '系统' : '告警' }}</el-tag>
                      </span>
                      <span class="msg-time">{{ msg.sendTime }}</span>
                      <el-tag
                        v-if="msg.priority === 'H'"
                        type="danger"
                        size="small"
                        class="msg-priority-tag"
                      >紧急</el-tag>
                      <el-tag
                        v-else-if="msg.priority === 'M'"
                        type="warning"
                        size="small"
                        class="msg-priority-tag"
                      >重要</el-tag>
                    </div>
                  </div>
                </div>
              </div>
              <el-empty v-else description="暂无消息" :image-size="80" />
            </el-scrollbar>
          </template>
        </div>
      </div>
    </Transition>

    <!-- 右键选项菜单弹窗 -->
    <Transition name="alarm-fade">
      <div
        v-if="showContextMenu"
        class="alarm-context-menu"
        @mousedown.stop
        @click.stop
      >
        <div class="context-menu-title">
          <span>通知选项</span>
          <el-icon class="close-icon cp" @click="showContextMenu = false"><Close /></el-icon>
        </div>
        <div class="context-menu-item close-item" @click="handleConfirmClose">
          <el-icon><Close /></el-icon>
          <span>关闭并隐藏气泡</span>
        </div>
        <div class="context-menu-item" @click="handleGoToPage">
          <el-icon><View /></el-icon>
          <span>查看告警中心</span>
        </div>
        <div class="context-menu-item cancel-item" @click="showContextMenu = false">
          <span>取消</span>
        </div>
      </div>
    </Transition>

  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Bell, Delete, Loading, Close, View } from '@element-plus/icons-vue'
import request from '@/utils/request'
import { getMessageList, getMessageStatistics, markMessageAsRead } from '@/api/common/messageCenterApi'
import type { Message } from '@/api/types/message-center'
import { useSystemStore } from '@/stores/system'
import { useScadaIframeStore } from '@/stores/scadaIframe'

const router = useRouter()
const route = useRoute()
const systemStore = useSystemStore()
const scadaStore = useScadaIframeStore()

const showContextMenu = ref(false)

// 告警数据类型
interface DeviceLogItem {
  id: string
  sn: string
  time: string
  source: string
  type: string
  operationalInformation: string
  content: string
  logLevel: number
  suggest: string
  categorize: string
  isConfirm?: number
}

// 状态
const showPopover = ref(false)
const activeTab = ref<'alarm' | 'message'>('alarm')
const alarmList = ref<DeviceLogItem[]>([])
const totalCount = ref(0)
const unconfirmedCount = ref(0)
let refreshTimer: number | null = null

// 消息列表（复用消息中心同一接口）
const messageList = ref<Message[]>([])
const messageTotal = ref(0)
const messageLoading = ref(false)

const unreadMsgCount = computed(() =>
  messageList.value.filter(m => m.readFlag === '0' || m.readFlag === 0).length
)

const totalBadgeCount = computed(() => unconfirmedCount.value + unreadMsgCount.value)

// 分页相关
const currentPage = ref(1)
const pageSize = ref(10)
const hasMore = ref(false)
const loading = ref(false)

// 告警轮询退避机制：连续失败时逐步增大轮询间隔，成功后恢复
let consecutiveFailCount = 0
const BASE_REFRESH_INTERVAL = 30000 // 基础轮询间隔 30 秒
const MAX_REFRESH_INTERVAL = 300000 // 最大退避间隔 5 分钟

// 分页自适应策略相关
// 是否为前端分页（当后端未进行正确的分页，一次性返回大量数据时开启）
const isClientSidePagination = ref(false)
// 缓存的完整未确认告警列表（在前端分页模式下使用）
const allAlarmsCache = ref<DeviceLogItem[]>([])

// 拖拽相关
const position = ref({ x: 0, y: 0 })
const isDragging = ref(false)
const dragStart = ref({ x: 0, y: 0 })

// 滚动条引用
const scrollbarRef = ref<any>(null)

// 移动端检测
const isMobile = ref(false)

const checkIsMobile = () => {
  isMobile.value = window.innerWidth <= 768
}

let resizeTimer: number | null = null

// 处理滚动事件
const handleScroll = (scrollInfo: { scrollTop: number; scrollLeft: number }) => {
  const scrollbarWrap = scrollbarRef.value?.wrapRef
  if (!scrollbarWrap) return

  const { scrollTop, scrollHeight, clientHeight } = scrollbarWrap

  if (scrollTop + clientHeight >= scrollHeight - 10 && hasMore.value && !loading.value) {
    loadMore()
  }
}

const getLevelText = (level: number | string): string => {
  const levelNum = typeof level === 'string' ? parseInt(level) : level
  if (levelNum === 1) return '紧急'
  if (levelNum === 2) return '严重'
  return '一般'
}

const getAlarmLevelNumber = (level: number | string): number => {
  const levelNum = typeof level === 'string' ? parseInt(level) : level
  if (levelNum === 1) return 3
  if (levelNum === 2) return 2
  return 1
}

const togglePopover = () => {
  if (!isDragging.value) {
    systemStore.toggleAlarmPopover()
    if (systemStore.showAlarmPopover && alarmList.value.length === 0) {
      resetPagination()
      loadAlarmData()
    }
    if (systemStore.showAlarmPopover && messageList.value.length === 0) {
      loadNotificationData()
    }
  }
}

const resetPagination = () => {
  currentPage.value = 1
  hasMore.value = true
  alarmList.value = []
}

// 获取当前系统前缀 (pv 或 es)
const currentPrefix = computed(() => {
  const path = route.path
  if (path.startsWith('/es')) return '/es'
  return '/pv'
})

// 告警点击
const handleAlarmClick = (alarm: DeviceLogItem) => {
  systemStore.showAlarmPopover = false
  if (alarm.isConfirm === 0) {
    router.push(`${currentPrefix.value}/diagnosis/alarm-realtime`)
  } else {
    router.push(`${currentPrefix.value}/diagnosis/alarm-history`)
  }
}

// 消息点击 -> 标记已读 + 跳转消息中心
const handleMsgClick = async (msg: Message) => {
  systemStore.showAlarmPopover = false
  try {
    await markMessageAsRead(msg.id)
  } catch (e) {
    // 标记失败不影响跳转
  }
  router.push(`${currentPrefix.value}/system/message-center`)
  loadNotificationData()
}

// 前往告警列表或消息中心
const handleGoToPage = () => {
  systemStore.showAlarmPopover = false
  if (activeTab.value === 'alarm') {
    router.push(`${currentPrefix.value}/diagnosis/alarm-history`)
  } else {
    router.push(`${currentPrefix.value}/system/message-center`)
  }
}

const handleClearAll = () => {
  alarmList.value = []
  systemStore.showAlarmPopover = false
}

const loadMore = async () => {
  if (loading.value || !hasMore.value) return

  loading.value = true
  currentPage.value++

  try {
    await loadAlarmData()
  } finally {
    loading.value = false
  }
}

/**
 * 加载告警数据
 */
const loadAlarmData = async () => {
  // 如果是前端分页模式且仅是加载更多页，则直接从缓存获取并追加，无需发送网络请求
  if (currentPage.value > 1 && isClientSidePagination.value) {
    const start = (currentPage.value - 1) * pageSize.value
    const end = currentPage.value * pageSize.value
    const nextPageList = allAlarmsCache.value.slice(start, end)
    alarmList.value = [...alarmList.value, ...nextPageList]
    hasMore.value = alarmList.value.length < totalCount.value
    return
  }

  try {
    // 构造请求参数，传入多种可能的分页参数名，最大程度争取后端分页支持
    const raw: any = await request.get('/api/operation-logs/alarmList', {
      params: {
        page: currentPage.value,
        pageNo: currentPage.value,
        pageNum: currentPage.value,
        pageSize: pageSize.value,
        _t: new Date().getTime()
      },
      timeout: 30000 // 告警接口独立超时 30 秒，内网穿透场景可能较慢
    })

    const unconfirmRaw: any = await request.get('/api/operation-logs/alarmList', {
      params: {
        page: 1,
        pageNo: 1,
        pageNum: 1,
        pageSize: 1,
        isConfirm: 0,
        _t: new Date().getTime()
      },
      timeout: 30000 // 告警接口独立超时 30 秒
    })

    let list: DeviceLogItem[] = []
    let total = 0

    if (raw) {
      if (raw.code === 200) {
        if (raw.data && Array.isArray(raw.data.records)) {
          list = raw.data.records
          total = raw.data.total
        } else if (Array.isArray(raw.data)) {
          list = raw.data
          total = raw.total || list.length
        } else if (raw.result && Array.isArray(raw.result.data)) {
          list = raw.result.data
          total = raw.result.total || list.length
        } else if (raw.result && Array.isArray(raw.result.records)) {
          list = raw.result.records
          total = raw.result.total || list.length
        }
      } else if (Array.isArray(raw)) {
        list = raw
        total = raw.length
      }
    }

    let unconfirmedTot = 0
    if (unconfirmRaw) {
      if (unconfirmRaw.code === 200) {
        if (unconfirmRaw.data && Array.isArray(unconfirmRaw.data.records)) {
          unconfirmedTot = unconfirmRaw.data.total
        } else if (Array.isArray(unconfirmRaw.data)) {
          unconfirmedTot = unconfirmRaw.data.length
        } else if (unconfirmRaw.result && Array.isArray(unconfirmRaw.result.data)) {
          unconfirmedTot = unconfirmRaw.result.total
        } else if (unconfirmRaw.result && Array.isArray(unconfirmRaw.result.records)) {
          unconfirmedTot = unconfirmRaw.result.total
        } else if (unconfirmRaw.data?.total !== undefined) {
          unconfirmedTot = unconfirmRaw.data.total
        } else if (unconfirmRaw.result?.total !== undefined) {
          unconfirmedTot = unconfirmRaw.result.total
        } else if (unconfirmRaw.total !== undefined) {
          unconfirmedTot = unconfirmRaw.total
        }
      } else if (Array.isArray(unconfirmRaw)) {
        unconfirmedTot = unconfirmRaw.length
      }
    }

    // 自适应判定：若返回的数据长度大于单页大小，说明后端未做真正的分页过滤，返回了全量数据
    if (list.length > pageSize.value) {
      isClientSidePagination.value = true
      allAlarmsCache.value = list
      totalCount.value = list.length
      
      // 前端进行裁剪分页
      alarmList.value = list.slice(0, pageSize.value)
    } else {
      isClientSidePagination.value = false
      allAlarmsCache.value = []
      
      if (currentPage.value === 1) {
        alarmList.value = list
      } else {
        alarmList.value = [...alarmList.value, ...list]
      }
      totalCount.value = total
    }

    unconfirmedCount.value = unconfirmedTot
    hasMore.value = alarmList.value.length < totalCount.value

    // 请求成功，重置连续失败计数并恢复正常轮询间隔
    if (consecutiveFailCount > 0) {
      consecutiveFailCount = 0
      restartAutoRefresh()
    }
  } catch (error) {
    console.error('获取告警数据失败', error)
    // 连续失败时增大轮询间隔，避免不断请求不可达的后端
    consecutiveFailCount++
    if (consecutiveFailCount >= 2) {
      restartAutoRefresh()
    }
  }
}

/**
 * 加载消息数据（复用消息中心同一接口 /api/operation-logs/messageCenter）
 */
const loadNotificationData = async () => {
  try {
    messageLoading.value = true
    const response = await getMessageList({ pageNum: 1, pageSize: 20 })
    messageList.value = response.list
    messageTotal.value = response.total
  } catch (error) {
    console.error('获取消息通知失败', error)
  } finally {
    messageLoading.value = false
  }
}

const getRefreshInterval = () => {
  if (consecutiveFailCount <= 1) return BASE_REFRESH_INTERVAL
  // 指数退避：30s -> 60s -> 120s -> 240s -> 300s(上限)
  const interval = BASE_REFRESH_INTERVAL * Math.pow(2, consecutiveFailCount - 1)
  return Math.min(interval, MAX_REFRESH_INTERVAL)
}

const startAutoRefresh = () => {
  refreshTimer = window.setInterval(() => {
    if (!systemStore.showAlarmPopover) {
      resetPagination()
      loadAlarmData()
      loadNotificationData()
    }
  }, getRefreshInterval())
}

/** 重启定时器（用于退避间隔变更后刷新计时器） */
const restartAutoRefresh = () => {
  stopAutoRefresh()
  startAutoRefresh()
}

const stopAutoRefresh = () => {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
}

// 获取当前大屏设计高度 (1080 或 965)
const getDesignHeight = () => {
  return scadaStore.isHeaderCollapsed ? 965 : 1080
}

const dragStartMouse = ref({ x: 0, y: 0 })
const dragStartPos = ref({ x: 0, y: 0 })

const handleResize = () => {
  if (resizeTimer) clearTimeout(resizeTimer)
  resizeTimer = window.setTimeout(() => {
    checkIsMobile()
    const buttonSize = 50
    const designHeight = getDesignHeight()
    const maxX = 1920 - buttonSize - 10
    const maxY = designHeight - buttonSize - 10

    position.value = {
      x: Math.min(Math.max(10, position.value.x), maxX),
      y: Math.min(Math.max(10, position.value.y), maxY)
    }
  }, 100)
}

// 默认定位在页面右下角
const initPosition = () => {
  const buttonSize = 50
  const margin = 30
  const designHeight = getDesignHeight()
  position.value = {
    x: 1920 - buttonSize - margin,
    y: designHeight - buttonSize - margin
  }
}

// 右键点击弹出/收起右键快捷选项菜单
const handleContextMenu = (e: MouseEvent) => {
  e.preventDefault()
  e.stopPropagation()
  showContextMenu.value = !showContextMenu.value
}

// 确认关闭/最小化隐藏气泡
const handleConfirmClose = () => {
  showContextMenu.value = false
  systemStore.hideAlarmNotification()
}

// 点击空白区域自动收起右键菜单
const handleOutsideClick = (e: MouseEvent) => {
  if (e && e.button !== 0) return
  showContextMenu.value = false
}

// 拖拽处理（解算大屏 transform scale 坐标系）
const handleMouseDown = (e: MouseEvent) => {
  if (e.button === 2) {
    // 右键交由 @contextmenu.prevent="handleContextMenu" 统一处理，避免重复触发 toggle
    return
  }
  isDragging.value = false
  dragStartMouse.value = { x: e.clientX, y: e.clientY }
  dragStartPos.value = { x: position.value.x, y: position.value.y }

  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('mouseup', handleMouseUp)
}

const handleMouseMove = (e: MouseEvent) => {
  isDragging.value = true
  systemStore.showAlarmPopover = false
  showContextMenu.value = false

  const scale = window.innerWidth / 1920
  const currentLayoutHeight = window.innerHeight / scale

  const deltaX = (e.clientX - dragStartMouse.value.x) / scale
  const deltaY = (e.clientY - dragStartMouse.value.y) / scale

  const newX = dragStartPos.value.x + deltaX
  const newY = dragStartPos.value.y + deltaY

  const buttonSize = 50
  const maxX = 1920 - buttonSize - 10
  const maxY = currentLayoutHeight - buttonSize - 10

  position.value = {
    x: Math.max(10, Math.min(newX, maxX)),
    y: Math.max(10, Math.min(newY, maxY))
  }
}

const handleMouseUp = () => {
  document.removeEventListener('mousemove', handleMouseMove)
  document.removeEventListener('mouseup', handleMouseUp)

  setTimeout(() => {
    isDragging.value = false
  }, 100)
}

// 切换到消息 tab 时加载数据
watch(activeTab, (val) => {
  if (val === 'message' && messageList.value.length === 0) {
    loadNotificationData()
  }
})

// 实时同步未读数到全局 systemStore
watch(totalBadgeCount, (val) => {
  systemStore.unreadAlarmCount = val
}, { immediate: true })

onMounted(() => {
  checkIsMobile()
  initPosition()
  resetPagination()
  loadAlarmData()
  loadNotificationData()
  startAutoRefresh()

  window.addEventListener('resize', handleResize)
  window.addEventListener('click', handleOutsideClick)
})

onUnmounted(() => {
  stopAutoRefresh()
  document.removeEventListener('mousemove', handleMouseMove)
  document.removeEventListener('mouseup', handleMouseUp)
  window.removeEventListener('resize', handleResize)
  window.removeEventListener('click', handleOutsideClick)

  if (resizeTimer) {
    clearTimeout(resizeTimer)
    resizeTimer = null
  }
})
</script>

<style scoped lang="scss">
.floating-alarm-bell {
  position: fixed;
  z-index: 9999;
  cursor: move;
  user-select: none;

  .bell-badge {
    :deep(.el-badge__content) {
      background-color: #ff4444;
      border: 2px solid rgba(10, 24, 45, 0.9);
    }
  }

  .bell-button {
    width: 50px;
    height: 50px;
    background: linear-gradient(135deg, rgba(0, 212, 255, 0.2), rgba(0, 150, 255, 0.2));
    backdrop-filter: blur(10px);
    border: 2px solid rgba(0, 212, 255, 0.4);
    color: #00d4ff;
    font-size: 20px;
    box-shadow: 0 4px 20px rgba(0, 212, 255, 0.3);
    transition: all 0.3s;

    &:hover {
      background: linear-gradient(135deg, rgba(0, 212, 255, 0.3), rgba(0, 150, 255, 0.3));
      border-color: #00d4ff;
      box-shadow: 0 6px 30px rgba(0, 212, 255, 0.5);
      transform: scale(1.03);
    }

    &:active {
      transform: scale(0.95);
    }
  }

  .alarm-popover {
    position: absolute;
    bottom: calc(100% + 12px);
    right: 0;
    width: 500px;
    max-height: 400px;
    background: rgba(10, 24, 45, 0.98);
    backdrop-filter: blur(15px);
    border: 1px solid rgba(0, 212, 255, 0.4);
    border-radius: 10px;
    box-shadow: 0 7px 28px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(0, 212, 255, 0.2);
    overflow: hidden;
    cursor: default;

    @media (max-width: 768px) {
      right: -15px;
    }

    @media (max-width: 480px) {
      width: 320px;
      right: -30px;
    }

    .popover-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 18px;
      border-bottom: 1px solid rgba(0, 212, 255, 0.3);
      background: rgba(0, 20, 40, 0.8);

      .header-tabs {
        display: flex;
        gap: 16px;
      }

      .tab-item {
        font-size: 14px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.5);
        cursor: pointer;
        padding-bottom: 4px;
        border-bottom: 2px solid transparent;
        transition: all 0.2s;

        &:hover {
          color: rgba(255, 255, 255, 0.8);
        }

        &.active {
          color: #00d4ff;
          border-bottom-color: #00d4ff;
        }

        .tab-count {
          font-size: 12px;
          color: #ff4444;
          margin-left: 2px;
        }
      }

      .header-actions {
        display: flex;
        gap: 8px;
        align-items: center;
      }

      .goto-list-btn {
        color: #00d4ff;
        font-size: 12px;

        &:hover {
          color: #00f0ff;
        }

        @media (max-width: 480px) {
          font-size: 11px;
          padding: 4px 7px;
        }
      }

      .clear-btn {
        color: rgba(255, 255, 255, 0.6);

        &:hover {
          color: #00d4ff;
        }

        @media (max-width: 480px) {
          padding: 4px;

          .el-icon {
            font-size: 13px;
          }
        }
      }
    }

    .popover-content {
      max-height: 320px;
      overflow: hidden;

      .alarm-item {
        display: grid;
        grid-template-columns: 48px 1fr 115px;
        gap: 14px;
        align-items: center;
        padding: 13px 18px;
        border-bottom: 1px solid rgba(0, 212, 255, 0.1);
        cursor: pointer;
        transition: all 0.3s;

        &:hover {
          background: rgba(0, 212, 255, 0.08);
        }

        &:last-child {
          border-bottom: none;
        }

        @media (max-width: 480px) {
          grid-template-columns: 40px 1fr 90px;
          gap: 10px;
          padding: 11px 14px;
        }

        .alarm-badge {
          flex-shrink: 0;
          width: 44px;
          height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 7px;
          font-size: 11px;
          font-weight: 600;

          @media (max-width: 480px) {
            width: 36px;
            height: 36px;
            font-size: 10px;
            border-radius: 6px;
          }

          &.alarm-level-1 {
            background: rgba(0, 150, 255, 0.2);
            color: #0096ff;
            border: 1px solid rgba(0, 150, 255, 0.3);
          }

          &.alarm-level-2 {
            background: rgba(255, 184, 0, 0.2);
            color: #ffb800;
            border: 1px solid rgba(255, 184, 0, 0.3);
          }

          &.alarm-level-3 {
            background: rgba(255, 68, 68, 0.2);
            color: #ff4444;
            border: 1px solid rgba(255, 68, 68, 0.3);
          }
        }

        .alarm-content {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 6px;

          .alarm-title {
            font-size: 14px;
            font-weight: 500;
            color: rgba(255, 255, 255, 0.95);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;

            @media (max-width: 480px) {
              font-size: 13px;
            }
          }

          .alarm-desc {
            font-size: 12px;
            color: rgba(255, 255, 255, 0.6);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;

            @media (max-width: 480px) {
              font-size: 11px;
            }
          }
        }

        .alarm-time {
          flex-shrink: 0;
          font-size: 11px;
          color: rgba(0, 212, 255, 0.9);
          text-align: right;
          white-space: nowrap;

          @media (max-width: 480px) {
            font-size: 10px;
          }
        }
      }

      // 消息列表项样式
      .msg-item {
        display: flex;
        align-items: center;
        padding: 12px 18px;
        border-bottom: 1px solid rgba(0, 212, 255, 0.1);
        cursor: pointer;
        transition: all 0.3s;

        &:hover {
          background: rgba(0, 212, 255, 0.08);
        }

        &:last-child {
          border-bottom: none;
        }

        .msg-content {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 4px;

          .msg-title {
            font-size: 14px;
            font-weight: 500;
            color: rgba(255, 255, 255, 0.95);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .msg-meta {
            display: flex;
            align-items: center;
            gap: 8px;

            .msg-time {
              font-size: 11px;
              color: rgba(0, 212, 255, 0.8);
            }

            .msg-priority-tag {
              transform: scale(0.85);
            }
          }
        }
      }

      .loading-more, .no-more {
        display: flex;
        justify-content: center;
        align-items: center;
        padding: 12px;
        font-size: 12px;
        color: rgba(255, 255, 255, 0.6);

        .el-icon {
          margin-right: 5px;
        }
      }
    }

  }

  .alarm-context-menu {
    position: absolute;
    bottom: calc(100% + 10px);
    right: 0;
    width: 160px;
    background: rgba(10, 24, 45, 0.95);
    backdrop-filter: blur(12px);
    border: 1px solid rgba(0, 212, 255, 0.4);
    border-radius: 8px;
    padding: 8px 0;
    box-shadow: 0 8px 25px rgba(0, 0, 0, 0.6);
    z-index: 10000;

    .context-menu-title {
      padding: 4px 12px 8px;
      font-size: 12px;
      color: rgba(255, 255, 255, 0.5);
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;

      .close-icon:hover {
        color: #ff4444;
      }
    }

    .context-menu-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      font-size: 13px;
      color: rgba(255, 255, 255, 0.9);
      cursor: pointer;
      transition: all 0.2s;

      &:hover {
        background: rgba(0, 212, 255, 0.15);
        color: #00d4ff;
      }

      &.close-item {
        color: #ff4444;

        &:hover {
          background: rgba(255, 68, 68, 0.15);
          color: #ff6666;
        }
      }

      &.cancel-item {
        justify-content: center;
        color: rgba(255, 255, 255, 0.5);
        font-size: 12px;
        border-top: 1px solid rgba(255, 255, 255, 0.05);
        margin-top: 4px;
        padding-top: 6px;

        &:hover {
          color: #fff;
          background: transparent;
        }
      }
    }
  }
}

// 动画
.alarm-fade-enter-active,
.alarm-fade-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.alarm-fade-enter-from {
  opacity: 0;
  transform: translateY(10px) scale(0.95);
}

.alarm-fade-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.95);
}

.unread-dot {
  margin-right: 6px;
  transform: translateY(-2px);
  :deep(.el-badge__content) {
    background-color: #ff4444;
  }
}
</style>
