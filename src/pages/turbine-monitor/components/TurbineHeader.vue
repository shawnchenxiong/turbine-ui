<template>
  <header class="layout-header">
    <!-- 顶部导航栏 -->
    <div class="header-top">
      <div class="header-content">
        <!-- Logo & 系统标题 -->
        <div class="sys-info">
          <!-- PC端Logo系统切换下拉菜单 -->
          <div v-if="!isMobile" class="logo-dropdown-wrapper">
            <el-dropdown
              :teleported="false"
              trigger="hover"
              class="logo-system-dropdown"
              popper-class="new-dropdown-popper"
              placement="bottom-end"
              :show-timeout="100"
              :hide-timeout="200"
              :hide-on-click="false"
              @command="handleSystemSwitch"
            >
              <button class="logo-btn">
                <img src="/images/layout/logo.svg" alt="logo" class="logo-icon" />
              </button>
              <template #dropdown>
                <el-dropdown-menu class="new-dropdown-menu">
                  <div class="drop-menu-top"></div>
                  <div class="drop-menu-center">
                    <el-dropdown-item command="pv" :class="{ 'is-active': false }">
                      <div class="el-dropdown-item-inner">
                        <span class="menu-name">鹤问湖一期工厂</span>
                      </div>
                    </el-dropdown-item>
                    <el-dropdown-item command="es" :class="{ 'is-active': false }">
                      <div class="el-dropdown-item-inner">
                        <span class="menu-name">鹤问湖二期工厂</span>
                      </div>
                    </el-dropdown-item>
                    <!-- 暂时屏蔽多能互补场景演示下拉选项，根据业务需求进行控制 -->
                    <el-dropdown-item v-if="false" command="turbine" :class="{ 'is-active': true }">
                      <div class="el-dropdown-item-inner">
                        <span class="menu-name">多能互补场景演示</span>
                      </div>
                    </el-dropdown-item>
                  </div>
                  <div class="drop-menu-bottom"></div>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>

          <!-- 移动端Logo系统切换下拉菜单 -->
          <div v-if="isMobile" class="mobile-logo-dropdown-wrapper">
            <el-dropdown
              :teleported="false"
              trigger="click"
              class="mobile-logo-system-dropdown"
              popper-class="new-dropdown-popper"
              :show-timeout="50"
              :hide-timeout="200"
              :hide-on-click="true"
              placement="bottom-end"
              @command="handleSystemSwitch"
            >
              <button class="mobile-logo-btn">
                <img src="/images/layout/logo.svg" alt="logo" class="logo-icon" />
              </button>
              <template #dropdown>
                <el-dropdown-menu class="new-dropdown-menu">
                  <div class="drop-menu-top"></div>
                  <div class="drop-menu-center">
                    <el-dropdown-item command="pv" :class="{ 'is-active': false }">
                      <div class="el-dropdown-item-inner">
                        <span class="menu-name">鹤问湖一期工厂</span>
                      </div>
                    </el-dropdown-item>
                    <el-dropdown-item command="es" :class="{ 'is-active': false }">
                      <div class="el-dropdown-item-inner">
                        <span class="menu-name">鹤问湖二期工厂</span>
                      </div>
                    </el-dropdown-item>
                    <!-- 暂时屏蔽多能互补场景演示下拉选项（移动端） -->
                    <el-dropdown-item v-if="false" command="turbine" :class="{ 'is-active': true }">
                      <div class="el-dropdown-item-inner">
                        <span class="menu-name">多能互补场景演示</span>
                      </div>
                    </el-dropdown-item>
                  </div>
                  <div class="drop-menu-bottom"></div>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>

          <div
            class="system-title"
            :class="{ 'mobile-title': isMobile }"
            style="display: flex; align-items: center; gap: 12px"
          >
            <img
              src="/images/layout/hewenhu_logo.png"
              alt="logo"
              style="height: 1.5em; width: auto; object-fit: contain; display: block"
            />
            {{ getSystemTitle() }}
          </div>
        </div>

        <!-- 移动端汉堡菜单按钮 -->
        <div v-if="isMobile" class="mobile-menu-toggle" @click="toggleMobileMenu">
          <el-icon :size="24" class="menu-icon">
            <MenuIcon v-if="!mobileMenuVisible" />
            <Close v-else />
          </el-icon>
        </div>

        <!-- 桌面端一级菜单 -->
        <div v-show="!isMobile" class="menu-content">
          <div class="menu-wrapper">
            <div class="new-menu-list">
              <div v-for="menu in menuList" :key="menu.id" class="new-menu cp">
                <el-dropdown
                  :teleported="false"
                  trigger="hover"
                  class="menu-el-dropdown"
                  popper-class="new-dropdown-popper"
                  :show-timeout="50"
                  :hide-timeout="300"
                  :hide-on-click="false"
                  @command="handleCommand"
                >
                  <div
                    class="new-menu-item el-dropdown-selfdefine"
                    :class="{ active: activeMenu === menu.id }"
                    @click="handleMenuClick(menu)"
                  >
                    {{ menu.name }}
                  </div>
                  <template v-if="menu.children && menu.children.length > 0" #dropdown>
                    <el-dropdown-menu class="new-dropdown-menu">
                      <div class="drop-menu-top"></div>
                      <div class="drop-menu-center">
                        <el-dropdown-item
                          v-for="child in menu.children"
                          :key="child.id"
                          :command="child.path"
                          :class="{ 'is-active': isActivePath(child.path) }"
                          @click="handleCommand(child.path)"
                        >
                          <div class="el-dropdown-item-inner">
                            <span class="menu-name" :title="child.name">{{ child.name }}</span>
                          </div>
                        </el-dropdown-item>
                      </div>
                      <div class="drop-menu-bottom"></div>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>
            </div>
          </div>
        </div>

        <!-- 右侧工具栏 -->
        <div class="top-opt-content">
          <el-tooltip content="数据总览" placement="bottom" :show-after="500">
            <div class="opt-item-div cp" @click="goHome">
              <el-icon class="toolbar-icon home-icon" :size="18">
                <HomeFilled />
              </el-icon>
            </div>
          </el-tooltip>
          <!-- 消息中心 -->
          <el-tooltip content="消息中心" placement="bottom" :show-after="500">
            <div class="opt-item-div cp message-center-btn" @click="handleMessageCenterClick">
              <el-badge :value="unreadMessageCount" :hidden="unreadMessageCount === 0" :max="99">
                <el-icon class="message-icon" :size="18">
                  <Message />
                </el-icon>
              </el-badge>
            </div>
          </el-tooltip>
          <!-- 暂时屏蔽右上角系统设置齿轮图标 -->
          <!-- <el-tooltip content="系统设置" placement="bottom" :show-after="500">
            <div class="opt-item-div cp" @click="handleSystemSettingsClick">
              <el-icon class="toolbar-icon setting-icon" :size="18">
                <Setting />
              </el-icon>
            </div>
          </el-tooltip> -->
          <el-tooltip content="通知" placement="bottom" :show-after="500">
            <div class="opt-item-div cp">
              <el-icon class="toolbar-icon bell-icon" :size="18">
                <Bell />
              </el-icon>
            </div>
          </el-tooltip>

          <!-- 用户下拉菜单 -->
          <div class="opt-item-div logout">
            <el-dropdown :teleported="false" class="logout-drop" @command="handleCommand">
              <div class="avatar-wrapper el-dropdown-selfdefine">
                <el-avatar size="small" class="el-avatar" :src="userInfo?.avatar">
                  {{ userDisplayName }}
                </el-avatar>
                <span v-if="!isMobile" class="username-text">{{ userDisplayName }}</span>
                <el-icon class="dropdown-arrow" :size="12" style="margin-left: 5px">
                  <ArrowDown />
                </el-icon>
              </div>
              <template #dropdown>
                <el-dropdown-menu class="user-dropdown">
                  <div class="user-info-header">
                    <div class="user-info-text">
                      <div class="user-name">
                        {{ userInfo?.realname || userInfo?.username || '用户' }}
                      </div>
                      <div v-if="userInfo?.username && userInfo?.realname" class="user-username">
                        {{ userInfo.username }}
                      </div>
                    </div>
                  </div>
                  <el-divider style="margin: 8px 0" />
                  <el-dropdown-item command="logout">
                    <el-icon><SwitchButton /></el-icon>
                    <span>退出登录</span>
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </div>
      </div>
    </div>

    <!-- 面包屑 + TagsView -->
    <div class="child-menu">
      <div class="submenu-content">
        <div class="menu-crumbs">
          <span class="sub-menu-flag"></span>
          <span class="sub-menu-name" :title="breadcrumbText">{{ breadcrumbText }}</span>
        </div>

        <TagsView class="header-tags-view" />
      </div>
    </div>

    <!-- 消息中心弹窗 -->
    <MessageCenter v-model="messageCenterVisible" />

    <!-- RKLLM Chat 浮动气泡按钮，常驻页面，可拖拽移动位置 -->
    <div
      class="rkllm-chat-bubble"
      :class="{ 'bubble-dragging': bubbleDragging }"
      :style="bubbleStyle"
      title="RKLLM Chat"
      @click="onBubbleClick"
      @mousedown="onBubbleMouseDown"
    >
      <div class="bubble-pulse"></div>
      <div class="bubble-icon-container">
        <!-- 科技感对话图标 -->
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="currentColor"
        >
          <path
            d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z"
          />
        </svg>
      </div>
    </div>

    <!-- RKLLM Chat 弹出窗口（仅使用 iframe 自带的标题栏，不再叠加自定义标题栏） -->
    <div
      class="rkllm-chat-window"
      :class="{ 'chat-window-visible': chatVisible }"
      :style="{ width: chatWidth + 'px', height: chatHeight + 'px' }"
    >
      <!-- 左上角拖拽调整大小的手柄 -->
      <div class="chat-resize-handle-tl" @mousedown="startResize"></div>

      <!-- 窗口主体，内嵌 http://192.168.100.181:8081/ -->
      <div class="chat-window-body">
        <iframe v-if="chatVisible" src="http://192.168.100.181:8081/" class="chat-iframe"></iframe>
      </div>
    </div>

    <!-- 全局拖拽遮罩层，防止页面上任何 iframe 拦截鼠标事件，维持全局 nw-resize 手势 -->
    <div v-if="isDragging" class="rkllm-global-drag-overlay"></div>
  </header>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { useSystemStore } from '@/stores/system'
import { useTenantStore } from '@/stores/tenant'
import { ElMessageBox, ElMessage } from 'element-plus'
import {
  Message,
  HomeFilled,
  Setting,
  Bell,
  ArrowDown,
  Menu as MenuIcon,
  Close,
  SwitchButton,
} from '@element-plus/icons-vue'
import MessageCenter from '@/components/common/MessageCenter.vue'
import TagsView from '@/components/layout/TagsView.vue'
import { getMessageStatistics } from '@/api/common/messageCenterApi'
import { turbineMenuList } from '@/components/layout/menu'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()
const systemStore = useSystemStore()
const tenantStore = useTenantStore()

// 用户信息
const userInfo = computed(() => {
  const userInfoStr = localStorage.getItem('userInfo')
  if (userInfoStr) {
    try {
      return JSON.parse(userInfoStr)
    } catch (e) {
      return null
    }
  }
  return null
})

// 用户显示名称（用于头像）
const userDisplayName = computed(() => {
  if (userInfo.value?.realname) {
    return userInfo.value.realname.charAt(0)
  }
  if (userInfo.value?.username) {
    return userInfo.value.username.charAt(0).toUpperCase()
  }
  return 'U'
})

const activeMenu = ref('turbine-dashboard') // 当前激活的一级菜单

// RKLLM Chat 窗口可见性控制
const chatVisible = ref(false)

// RKLLM Chat 窗口尺寸与拖拽控制
const chatWidth = ref(400) // 默认宽度 400px
const chatHeight = ref(600) // 默认高度 600px
const isDragging = ref(false) // 拖拽状态，用于控制透明遮罩层展示

// RKLLM Chat 气泡拖拽（可移动气泡位置）
const BUBBLE_SIZE = 56
// 气泡默认位置：右下角（right:24, bottom:24）
const bubblePos = ref({ right: 24, bottom: 24 })
const bubbleDragging = ref(false)
// 临时记录 mousedown 时的初始坐标，用于判断是「点击」还是「拖拽」
let bubbleDownX = 0
let bubbleDownY = 0
let bubbleDownRight = 0
let bubbleDownBottom = 0
let bubbleMoved = false

// 气泡内联样式（使用 right/bottom 定位）
const bubbleStyle = computed(() => ({
  right: bubblePos.value.right + 'px',
  bottom: bubblePos.value.bottom + 'px',
}))

/**
 * 气泡点击：仅在未发生拖拽（点击）时切换聊天窗口
 */
const onBubbleClick = () => {
  if (bubbleMoved) return // 拖拽过则不触发点击
  chatVisible.value = !chatVisible.value
}

/**
 * 气泡鼠标按下：开始拖拽
 */
const onBubbleMouseDown = (e: MouseEvent) => {
  // 仅响应主键（左键）
  if (e.button !== 0) return
  e.preventDefault()
  bubbleDragging.value = true
  bubbleMoved = false
  bubbleDownX = e.clientX
  bubbleDownY = e.clientY
  bubbleDownRight = bubblePos.value.right
  bubbleDownBottom = bubblePos.value.bottom
  document.addEventListener('mousemove', onBubbleMouseMove)
  document.addEventListener('mouseup', onBubbleMouseUp)
}

/**
 * 气泡拖拽移动：根据鼠标位移更新 right/bottom 定位
 */
const onBubbleMouseMove = (e: MouseEvent) => {
  if (!bubbleDragging.value) return
  const dx = e.clientX - bubbleDownX
  const dy = e.clientY - bubbleDownY
  // 超过 4px 才视为拖拽，避免微小抖动误判
  if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
    bubbleMoved = true
  }
  // 鼠标向右移动 -> right 减小；鼠标向下移动 -> bottom 减小
  let newRight = bubbleDownRight - dx
  let newBottom = bubbleDownBottom - dy
  // 限制在视口范围内
  const maxX = window.innerWidth - BUBBLE_SIZE
  const maxY = window.innerHeight - BUBBLE_SIZE
  newRight = Math.max(0, Math.min(maxX, newRight))
  newBottom = Math.max(0, Math.min(maxY, newBottom))
  bubblePos.value = { right: newRight, bottom: newBottom }
}

/**
 * 气泡鼠标释放：结束拖拽并持久化位置
 */
const onBubbleMouseUp = () => {
  if (bubbleDragging.value) {
    bubbleDragging.value = false
    document.removeEventListener('mousemove', onBubbleMouseMove)
    document.removeEventListener('mouseup', onBubbleMouseUp)
    // 持久化气泡位置
    localStorage.setItem('rkllm_bubble_pos', JSON.stringify(bubblePos.value))
  }
}

// 拖拽过程中的位置变量
let startX = 0
let startY = 0
let startWidth = 0
let startHeight = 0

/**
 * 鼠标按下左上角，开启拖拽调整窗口大小
 * @param e 鼠标事件
 */
const startResize = (e: MouseEvent) => {
  e.preventDefault()
  isDragging.value = true
  startX = e.clientX
  startY = e.clientY
  startWidth = chatWidth.value
  startHeight = chatHeight.value

  document.addEventListener('mousemove', handleResize)
  document.addEventListener('mouseup', stopResize)
}

/**
 * 拖拽移动过程中，动态计算新的窗口宽高
 * @param e 鼠标事件
 */
const handleResize = (e: MouseEvent) => {
  if (!isDragging.value) return

  // 窗口在右下角，右边界固定在 right: 24px，向左拖拽 (clientX 变小) 意味着宽度增加
  const deltaX = startX - e.clientX
  const newWidth = startWidth + deltaX
  // 限制宽度在 320px 到 1200px 之间
  chatWidth.value = Math.max(320, Math.min(1200, newWidth))

  // 窗口在右下角，底边界固定在 bottom: 96px，向上拖拽 (clientY 变小) 意味着高度增加
  const deltaY = startY - e.clientY
  const newHeight = startHeight + deltaY
  // 限制高度在 400px 到 900px 之间
  chatHeight.value = Math.max(400, Math.min(900, newHeight))
}

/**
 * 鼠标释放，停止拖拽并保存尺寸到本地
 */
const stopResize = () => {
  if (isDragging.value) {
    isDragging.value = false
    localStorage.setItem('rkllm_chat_width', chatWidth.value.toString())
    localStorage.setItem('rkllm_chat_height', chatHeight.value.toString())
  }
  document.removeEventListener('mousemove', handleResize)
  document.removeEventListener('mouseup', stopResize)
}

// 菜单结构 - 使用风力发电机监控平台菜单
const menuList = computed(() => turbineMenuList)

// 消息中心相关
const messageCenterVisible = ref(false)
const unreadMessageCount = ref(0)
let refreshMessageCountTimer: ReturnType<typeof setInterval> | null = null

// 移动端相关状态
const isMobile = ref(false)
const mobileMenuVisible = ref(false)

// 动态面包屑文本
const breadcrumbText = computed(() => {
  const breadcrumb = route.meta.breadcrumb as string[] | undefined
  if (breadcrumb && breadcrumb.length >= 2) {
    return breadcrumb.slice(0, 2).join('/')
  }
  return '数据总览'
})

// 响应式检测
const checkIsMobile = () => {
  isMobile.value = window.innerWidth <= 768
  if (!isMobile.value && mobileMenuVisible.value) {
    mobileMenuVisible.value = false
  }
}

// 根据当前路由更新菜单激活状态
const updateMenuState = () => {
  const currentPath = route.path

  // 特殊处理综合信息
  if (currentPath === '/turbine/monitor/process-overview') {
    activeMenu.value = 'turbine-dashboard'
    return
  }

  // 风力发电机页面
  if (currentPath === '/turbine-monitor') {
    activeMenu.value = 'turbine-monitor'
    return
  }

  // 更新一级菜单激活状态
  for (const topMenu of menuList.value) {
    if (topMenu.path && currentPath.startsWith(topMenu.path)) {
      activeMenu.value = topMenu.id
      break
    }
    if (topMenu.id !== 'turbine-dashboard' && currentPath.includes(topMenu.id.split('-')[1])) {
      activeMenu.value = topMenu.id
      break
    }
  }
}

// 一级菜单点击
const handleMenuClick = (menu: any) => {
  activeMenu.value = menu.id
  if (menu.path && !menu.children) {
    if (route.path === menu.path) {
      window.location.reload()
    } else {
      router.push(menu.path)
    }
  }
}

// 下拉菜单命令处理
const handleCommand = (command: string | undefined) => {
  if (!command) return
  if (command === 'logout') {
    logout()
  } else {
    if (route.path === command) {
      // 已经在当前路由页面，强制重新加载以提供刷新反馈
      window.location.reload()
    } else {
      router.push(command)
    }
  }
}

// 判断路径是否激活
const isActivePath = (path?: string) => {
  if (!path) return false
  try {
    const pathObj = new URL('http://dummy' + path)
    return route.path === pathObj.pathname
  } catch {
    return route.path === path
  }
}

// 回到首页
const goHome = () => {
  router.push('/turbine/monitor/process-overview')
}

// 消息中心点击
const handleMessageCenterClick = () => {
  messageCenterVisible.value = true
}

// 系统设置点击处理函数
const handleSystemSettingsClick = () => {
  // 获取用户认证的 token 信息
  const token = localStorage.getItem('token') || userStore.token || ''
  // 获取租户 ID，若无则默认为 '1'
  const tenantId = tenantStore.currentTenantId || localStorage.getItem('tenant_id') || '1'
  // 获取序列化后的用户信息字符串
  const userInfoStr = localStorage.getItem('userInfo')

  // 检查 token 是否有效，如果无效则提示并返回
  if (!token) {
    ElMessage.warning('未找到登录凭证，请重新登录')
    return
  }

  // 从环境变量中获取配置的目标跳转基础 URL，若未配置则默认使用生产环境地址 'https://ypt.ccswkj.cn'
  let baseUrl = import.meta.env.VITE_APP_DEVICE_JUMP_URL || 'https://ypt.ccswkj.cn'

  // 去除 baseUrl 末尾可能存在的斜杠，以确保拼接后的 URL 格式规范
  if (baseUrl.endsWith('/')) {
    baseUrl = baseUrl.slice(0, -1)
  }

  // 拼接完整的跳转链接，附带 token 与 tenantId 参数
  let systemSettingsUrl = `${baseUrl}/#/dashboard/analysis?token=${token}&tenantId=${tenantId}`

  // 如果用户信息存在，将其追加到跳转 URL 的查询参数中
  if (userInfoStr) {
    systemSettingsUrl += `&userInfo=${userInfoStr}`
  }

  // 在新窗口中打开系统设置页面
  window.open(systemSettingsUrl, '_blank')
}

// 移动端菜单控制
const toggleMobileMenu = () => {
  mobileMenuVisible.value = !mobileMenuVisible.value
}

const closeMobileMenu = () => {
  mobileMenuVisible.value = false
}

// 加载未读消息数量
const loadUnreadMessageCount = async () => {
  try {
    const stats = await getMessageStatistics()
    unreadMessageCount.value = stats.unreadCount
  } catch (error) {
    console.error('获取未读消息数量失败:', error)
  }
}

// 退出登录
const logout = async () => {
  try {
    await ElMessageBox.confirm('确定要退出登录吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await userStore.logout()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('退出登录失败', error)
    }
  }
}

/**
 * 处理系统切换
 */
const handleSystemSwitch = (systemType: 'pv' | 'es' | 'turbine') => {
  if (systemType === 'turbine') {
    // 已经在风力发电机监控平台，不需要跳转
    return
  }

  // 切换到其他系统
  systemStore.setCurrentSystem(systemType)
  const homePath = systemType === 'pv' ? '/pv/dashboard' : '/es/dashboard'
  router.push(homePath)
}

/**
 * 获取系统标题
 */
const getSystemTitle = () => {
  if (isMobile.value) {
    return '风力发电机监控'
  } else {
    return '多能互补场景演示'
  }
}

// 监听路由变化
watch(
  () => route.path,
  () => {
    updateMenuState()
  },
  { immediate: true }
)

// 组件挂载时初始化
onMounted(() => {
  updateMenuState()
  loadUnreadMessageCount()

  checkIsMobile()
  window.addEventListener('resize', checkIsMobile)

  refreshMessageCountTimer = setInterval(loadUnreadMessageCount, 5 * 60 * 1000)

  // 读取本地记忆的聊天窗口大小
  const savedWidth = localStorage.getItem('rkllm_chat_width')
  if (savedWidth) {
    const val = parseInt(savedWidth, 10)
    if (!isNaN(val) && val >= 320 && val <= 1200) {
      chatWidth.value = val
    }
  }
  const savedHeight = localStorage.getItem('rkllm_chat_height')
  if (savedHeight) {
    const val = parseInt(savedHeight, 10)
    if (!isNaN(val) && val >= 400 && val <= 900) {
      chatHeight.value = val
    }
  }

  // 读取本地记忆的气泡位置
  const savedBubblePos = localStorage.getItem('rkllm_bubble_pos')
  if (savedBubblePos) {
    try {
      const parsed = JSON.parse(savedBubblePos)
      const maxX = window.innerWidth - BUBBLE_SIZE
      const maxY = window.innerHeight - BUBBLE_SIZE
      const r = Math.max(0, Math.min(maxX, Number(parsed.right) || 0))
      const b = Math.max(0, Math.min(maxY, Number(parsed.bottom) || 0))
      bubblePos.value = { right: r, bottom: b }
    } catch (e) {
      // ignore
    }
  }
})

// 组件卸载时清理
onBeforeUnmount(() => {
  window.removeEventListener('resize', checkIsMobile)
  if (refreshMessageCountTimer) {
    clearInterval(refreshMessageCountTimer)
  }

  // 移除全局可能残留的拖拽事件监听器
  document.removeEventListener('mousemove', handleResize)
  document.removeEventListener('mouseup', stopResize)
  document.removeEventListener('mousemove', onBubbleMouseMove)
  document.removeEventListener('mouseup', onBubbleMouseUp)
})
</script>
<style scoped lang="scss">
.layout-header {
  width: 100%;
  background-color: transparent;
  position: relative;
  z-index: 10001;
}

/* 顶部导航栏 */
.header-top {
  height: 62px;
  background: url('/images/layout/top-container.png');
  background-size: 100% 100%;
  background-repeat: repeat;
  background-position: 0 0;
  position: relative;
}

.header-content {
  height: 100%;
  padding: 0 0 0 50px;
  display: flex;
  align-items: normal;
  justify-content: normal;
  flex-direction: row;
}

/* Logo 区域 */
.sys-info {
  color: hsla(0, 0%, 100%, 0.85);
  /* 缩放适配：保持原始比例宽度，仅将最小值从 487px 降低到 280px */
  width: clamp(280px, 35.67708vw, 35.67708vw);
  display: flex;
  font-size: clamp(16px, 1.66667vw, 22px); /* 缩放适配：字号下限降低 */
  font-family: Microsoft YaHei;
  font-weight: 600;
  line-height: clamp(50px, 7.40741vh, 7.40741vh); /* 缩放适配：行高下限降低 */
}

.logo-icon {
  width: clamp(28px, 2.05vw, 2.05vw); // 稍大于字体，确保视觉对齐
  height: clamp(28px, 2.05vw, 2.05vw);
  object-fit: contain;
  filter: drop-shadow(0 0 4px rgba(0, 212, 255, 0.5));
}

.system-title {
  /* 缩放适配：字号使用 clamp，在窄视口下自动缩小 */
  font-size: clamp(16px, 1.28vw, 24.5px);
  font-weight: 600;
  color: rgba(255, 255, 255, 0.85);
  letter-spacing: 0.5px;
  flex: 0 1 auto;
  margin: 0;
  line-height: 62px; /* 保持原始行高，与 header-top 高度一致 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

/* Logo系统切换下拉菜单样式 */
.logo-dropdown-wrapper {
  display: flex;
  align-items: center;
}

.logo-system-dropdown {
  display: flex;
  align-items: center;
}

.logo-btn {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  display: block;
  flex: 0 1 auto;
  margin: 7.7px 3.56px 0 0;
  position: relative;
  transition: all 0.3s;

  &:hover {
    transform: scale(1.05);
    filter: drop-shadow(0 0 8px rgba(0, 212, 255, 0.8));
  }
}

/* 移动端Logo系统切换下拉菜单 */
.mobile-logo-dropdown-wrapper {
  display: flex;
  align-items: center;
}

.mobile-logo-system-dropdown {
  display: flex;
  align-items: center;
}

.mobile-logo-btn {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  position: relative;
  margin: 7.7px 8px 0 0;
  transition: all 0.3s;

  &:hover {
    transform: scale(1.05);
    filter: drop-shadow(0 0 6px rgba(0, 212, 255, 0.6));
  }

  &:active {
    transform: scale(0.98);
  }
}

/* 一级菜单 */
.menu-content {
  display: block;
  flex: 1 1 0%;
  text-align: center;
  padding: 0;
  margin: 0;
  margin-left: 10px;
  min-width: 0; /* 缩放适配：允许 flex 子元素收缩 */
}

.menu-wrapper {
  display: flex;
  justify-content: normal;
  align-items: normal;
  text-align: center;
  padding: 0;
  margin: 0;
}

.new-menu-list {
  display: flex;
  justify-content: normal;
  align-items: normal;
  text-align: center;
  padding: 9.25px 0 0 0;
  margin: 0;
}

.new-menu {
  display: inline-block;
  position: relative;
  vertical-align: baseline;
  margin: 0;
}

.cp {
  cursor: pointer;
}

.menu-el-dropdown {
  width: 100%;
  height: 100%;
  position: relative;
}

.new-menu-item {
  display: block;
  width: clamp(80px, 7.5vw, 140px);
  height: 42px;
  color: rgba(255, 255, 255, 0.95);
  font-size: clamp(13px, 0.83vw, 16px);
  line-height: 42px;
  text-align: center;
  cursor: pointer;
  background: url('/images/layout/menu.png') no-repeat center center;
  background-size: 100% 100%;
  transition:
    color 0.3s,
    filter 0.3s,
    transform 0.3s,
    box-shadow 0.3s;
  position: relative;
  padding: 0;
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 悬停高亮：轻柔的光晕效果，区别于选中态 */
.new-menu-item::after {
  content: '';
  position: absolute;
  bottom: 4px;
  left: 50%;
  width: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, #00d4ff, transparent);
  transition:
    width 0.3s ease,
    left 0.3s ease;
  border-radius: 1px;
}

.new-menu-item:hover {
  color: rgba(0, 212, 255, 0.85);
  filter: brightness(1.2);
  transform: translateY(-1px);
}

.new-menu-item:hover::after {
  width: 60%;
  left: 20%;
}

/* 已选中态不显示底部光条 */
.new-menu-item.active::after {
  display: none;
}

/* 选中态：完整高亮背景 + 辉光 */
.new-menu-item.active {
  background-image: url('/images/layout/menu-active.png');
  color: #00d4ff;
  filter: drop-shadow(0 0 10px rgba(0, 212, 255, 0.6));
}

/* 选中态上悬停：保持选中样式，微调亮度 */
.new-menu-item.active:hover {
  filter: drop-shadow(0 0 12px rgba(0, 212, 255, 0.8)) brightness(1.1);
  transform: none;
}

/* 右侧工具栏 */
.top-opt-content {
  display: flex;
  align-items: center;
  gap: clamp(6px, 0.625vw, 12px); /* 缩放适配：工具栏间距随视口缩放 */
  flex: 0 0 auto; /* 不收缩，保持工具栏完整显示 */
  justify-content: flex-end;
  padding: 0;
  margin-right: clamp(10px, 1.04vw, 20px); /* 缩放适配 */
}

.opt-item-div {
  display: inline-block;
}

.img-opt {
  width: 16px;
  height: 16px;
  cursor: pointer;
  opacity: 0.8;
  transition: opacity 0.3s;
}

.img-opt:hover {
  opacity: 1;
}

.sys-img {
  width: 24px;
  height: 24px;
}

/* 工具栏图标通用样式 */
.toolbar-icon {
  color: rgba(255, 255, 255, 0.8);
  cursor: pointer;
  transition: all 0.3s;

  &:hover {
    color: #00d4ff;
    transform: scale(1.1);
  }
}

/* 特定图标样式 */
.home-icon {
  &:hover {
    color: #00d4ff;
    filter: drop-shadow(0 0 6px rgba(0, 212, 255, 0.6));
  }
}

.setting-icon {
  &:hover {
    color: #00d4ff;
    transform: scale(1.1) rotate(90deg);
  }
}

.bell-icon {
  &:hover {
    color: #00d4ff;
    filter: drop-shadow(0 0 6px rgba(0, 212, 255, 0.6));
    animation: bell-shake 0.5s ease-in-out;
  }
}

/* 铃铛摇晃动画 */
@keyframes bell-shake {
  0%,
  100% {
    transform: rotate(0deg);
  }
  25% {
    transform: rotate(-10deg);
  }
  75% {
    transform: rotate(10deg);
  }
}

/* 下拉箭头样式 */
.dropdown-arrow {
  color: rgba(255, 255, 255, 0.7);
  transition: all 0.3s;

  &:hover {
    color: #00d4ff;
  }
}

.message-center-btn {
  display: flex;
  align-items: center;
  justify-content: center;

  .message-icon {
    color: rgba(255, 255, 255, 0.8);
    transition: color 0.3s;

    &:hover {
      color: #00d4ff;
    }
  }

  :deep(.el-badge__content) {
    background-color: #ff4757;
    border-color: #ff4757;
    font-size: 10px;
    min-width: 16px;
    height: 16px;
    line-height: 16px;
  }
}

.logout {
  cursor: pointer;
}

.logout-drop {
  width: 100%;
  height: 100%;
}

.avatar-wrapper {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 8px;
  cursor: pointer;
  transition: all 0.3s;

  &:hover {
    background: rgba(255, 255, 255, 0.1);
    border-radius: 4px;
  }
}

.username-text {
  color: rgba(255, 255, 255, 0.9);
  font-size: 14px;
  font-weight: 500;
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.el-avatar {
  background-color: #00d4ff;
  color: #fff;
  font-size: 14px;
  flex-shrink: 0;
}

/* 用户下拉菜单样式 */
.user-dropdown {
  min-width: 180px;
}

.user-info-header {
  padding: 12px 16px;
}

.user-info-text {
  flex: 1;
  min-width: 0;
}

.user-name {
  font-size: 14px;
  font-weight: 500;
  color: #ffffff;
  margin-bottom: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-username {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-tenant {
  display: flex;
  align-items: center;
  font-size: 12px;
  color: rgba(0, 212, 255, 0.9);
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  .el-icon {
    flex-shrink: 0;
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

/* 用户下拉菜单样式 */
.user-dropdown {
  min-width: 180px;
  background: rgba(0, 0, 0, 0.8);
  border: 1px solid rgba(0, 212, 255, 0.3);
}

.user-dropdown :deep(.el-dropdown-menu__item) {
  display: flex;
  align-items: center;
  gap: 8px;
  color: rgba(255, 255, 255, 0.9);

  &:hover {
    background: rgba(0, 212, 255, 0.2);
    color: #00d4ff;
  }

  .el-icon {
    font-size: 16px;
  }
}

.user-dropdown :deep(.el-dropdown-menu__item) {
  display: flex;
  align-items: center;
  gap: 8px;

  .el-icon {
    font-size: 16px;
  }
}

/* 面包屑 + 三级菜单 */
.child-menu {
  background: url('/images/layout/third_menu_back.png');
  background-size: 100% 100%; /* 完全拉伸填充 */
  background-repeat: no-repeat;
  background-position: center;
  position: relative;
  min-height: 42px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.3);
}

.submenu-content {
  padding: 0;
  position: relative;
  display: flex;
  flex-direction: row;
  align-items: center;
  min-height: 50px;
}

/* 面包屑 */
.menu-crumbs {
  /* 缩放适配：字号随视口缩放 */
  font-size: clamp(13px, 0.83vw, 16px);
  font-weight: 400;
  color: rgb(255, 255, 255);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  /* 缩放适配：弹性宽度范围，替代固定 260px */
  width: auto;
  min-width: 180px;
  max-width: 300px;
  flex-shrink: 0;
}

.sub-menu-flag {
  display: inline-block;
  width: 12px;
  height: 12px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16'%3E%3Cpath d='M2 4 L8 2 L14 4 L14 8 L8 14 L2 8 Z' fill='none' stroke='%2300D4FF' stroke-width='1.5'/%3E%3C/svg%3E");
  background-size: contain;
  background-repeat: no-repeat;
  margin-right: 8px;
}

.sub-menu-name {
  color: rgb(255, 255, 255);
  /* 缩放适配：字号随视口缩放 */
  font-size: clamp(13px, 0.83vw, 16px);
  font-weight: 400;
}

/* 三级菜单 */
.third-menu {
  display: flex;
  gap: 0;
  align-items: center;
  margin-left: clamp(24.9px, 1.823vw, 1.823vw);
}

.third-menu-item {
  height: 38px;
  line-height: clamp(32px, 2.344vw, 2.344vw);
  padding: 0 clamp(14.23px, 1.042vw, 1.042vw) 0 clamp(10.67px, 0.781vw, 0.781vw);
  color: #fff;
  font-size: clamp(12.81px, 0.938vw, 0.938vw);
  font-family: 'Microsoft YaHei', sans-serif;
  font-weight: 400;
  opacity: 0.8;
  cursor: pointer;
  border-radius: 0;
  border: none;
  border-bottom: 3px solid transparent;
  transition: all 0.3s;
  position: relative;
  background: none; /* 默认无背景 */
  white-space: nowrap;
  display: flex;
}

.third-menu-item:hover {
  opacity: 1;
}

.third-menu-item.active {
  opacity: 1;
  border-bottom: 3px solid #00d5ff;
  background: linear-gradient(0deg, rgba(46, 184, 255, 0.53), rgba(0, 123, 208, 0.01) 98%);
  transform: skewX(-30deg);
}

.third-menu-item.active span {
  transform: skewX(30deg); /* 反向倾斜文字，保持文字正常 */
  display: inline-block;
}

/* 嵌套下拉菜单的包装器 */
.nested-dropdown-wrapper {
  width: 100%;
  padding: 0;
  margin: 0;
  display: block;
  position: relative;
}

/* 三级菜单触发器样式 */
.submenu-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 42px; /* 固定高度，增大为42px以配合更大字体 */
  line-height: 42px; /* 与el-dropdown-item-inner保持一致 */
  padding: 0 7.6562px; /* 与el-dropdown-item-inner的padding完全一致 */
  cursor: pointer;
  color: rgb(96, 174, 254) !important;
  font-size: 18px; /* 增大字体为18px */
  transition: all 0.3s;
  position: relative;
  box-sizing: border-box;
  margin-top: -1px; /* 重叠上面边框 */
  border-top: 1px solid rgba(255, 255, 255, 0.8) !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.8) !important;
  border-left: none !important;
  border-right: none !important;

  .menu-name {
    flex: auto;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: center;
  }

  .arrow-right-icon {
    position: absolute;
    right: 12px;
    font-size: 14px; /* 稍微增大图标 */
    color: rgba(255, 255, 255, 0.6);
    transition: all 0.3s;
    flex-shrink: 0;
  }

  &:hover {
    background: rgba(0, 212, 255, 0.15);
    color: #00d4ff;

    .arrow-right-icon {
      color: #00d4ff;
      transform: translateX(2px);
    }
  }

  &.is-active {
    color: #00d4ff;
    background: rgba(0, 212, 255, 0.1);

    .arrow-right-icon {
      color: #00d4ff;
    }
  }
}

/* 手动控制的三级菜单 */
.manual-third-menu {
  position: fixed !important; /* 使用fixed定位，不受父容器限制 */
  left: auto;
  top: auto;
  min-width: 160px;
  z-index: 3000 !important; /* 更高的z-index */

  .new-dropdown-menu {
    background: rgba(0, 20, 40, 0.95);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(0, 212, 255, 0.3);
    border-radius: 4px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    overflow: visible !important;
  }
}

/* 手动菜单项 */
.manual-menu-item {
  padding: 0 10px;
  cursor: pointer;
  color: rgba(255, 255, 255, 0.85);
  font-size: 18px; /* 放大字体为18px */
  line-height: 42px; /* 增加行高 */
  transition: all 0.3s;
  white-space: nowrap;
  text-align: center; /* 居中 */
  border-top: 1px solid rgba(255, 255, 255, 0.8);
  border-bottom: 1px solid rgba(255, 255, 255, 0.8);
  border-left: none;
  border-right: none;
  margin-top: -1px; /* 避免双重线条 */

  &:hover {
    background: rgba(0, 212, 255, 0.15);
    color: #00d4ff;
  }

  &.is-active {
    color: #00d4ff;
    background: rgba(0, 212, 255, 0.1);
  }

  .menu-name {
    display: block;
    text-align: center;
  }
}

/* 嵌套包装器需要相对定位 */
.nested-dropdown-wrapper {
  position: relative;
}

/* Tooltip 主题样式 */
:deep(.el-tooltip__popper) {
  background: rgba(0, 20, 40, 0.95) !important;
  border: 1px solid rgba(0, 212, 255, 0.3) !important;
  color: #ffffff !important;
  backdrop-filter: blur(10px);
  font-size: 12px;

  &.is-dark {
    background: rgba(0, 20, 40, 0.95) !important;

    .el-tooltip__arrow::before {
      background: rgba(0, 20, 40, 0.95) !important;
      border: 1px solid rgba(0, 212, 255, 0.3) !important;
    }
  }
}

/* ================= 移动端响应式样式 ================= */

/* 移动端汉堡菜单按钮 */
.mobile-menu-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
  cursor: pointer;
  transition: all 0.3s;
  position: relative;
  z-index: 1001; /* 确保汉堡菜单按钮在顶层 */

  .menu-icon {
    color: rgba(255, 255, 255, 0.9);
    transition: color 0.3s;

    &:hover {
      color: #00d4ff;
    }
  }
}

/* 移动端抽屉菜单样式 */
:deep(.mobile-drawer) {
  z-index: 3000 !important; /* 确保抽屉菜单在最顶层 */

  .el-drawer {
    z-index: 3000 !important;
  }

  .el-overlay {
    z-index: 2999 !important;
  }

  .el-drawer__header {
    background: linear-gradient(135deg, rgba(0, 20, 40, 0.95), rgba(0, 40, 80, 0.95));
    color: #00d4ff;
    border-bottom: 1px solid rgba(0, 212, 255, 0.3);
    margin-bottom: 0;
    padding: 16px 20px;
    position: relative;
    z-index: 3001;

    .el-drawer__title {
      color: #00d4ff;
      font-weight: 600;
      font-size: 16px;
    }

    .el-drawer__close-btn {
      color: rgba(255, 255, 255, 0.8);
      font-size: 18px;
      z-index: 3002;

      &:hover {
        color: #00d4ff;
      }
    }
  }

  .el-drawer__body {
    background: linear-gradient(180deg, rgba(0, 20, 40, 0.98), rgba(0, 40, 80, 0.98));
    padding: 0;
    z-index: 3001;
  }
}

.mobile-menu-content {
  height: 100%;
  overflow-y: auto;
}

.mobile-menu-group {
  margin-bottom: 8px;
}

.mobile-menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  cursor: pointer;
  transition: all 0.3s;
  border-left: 3px solid transparent;
  min-height: 48px; /* 移动端友好的触摸目标大小 */

  .menu-text {
    flex: 1;
    color: rgba(255, 255, 255, 0.85);
    font-size: 15px;
    font-weight: 400;
    line-height: 1.4;
  }

  .expand-icon {
    color: rgba(255, 255, 255, 0.6);
    font-size: 14px;
    transition: all 0.3s;
    flex-shrink: 0;
    margin-left: 8px;
  }

  &:hover {
    background: rgba(0, 212, 255, 0.1);
    border-left-color: rgba(0, 212, 255, 0.5);

    .menu-text {
      color: #00d4ff;
    }

    .expand-icon {
      color: #00d4ff;
      transform: translateX(2px);
    }
  }

  &.active {
    background: rgba(0, 212, 255, 0.15);
    border-left-color: #00d4ff;

    .menu-text {
      color: #00d4ff;
      font-weight: 500;
    }

    .expand-icon {
      color: #00d4ff;
    }
  }

  &.expanded {
    .expand-icon {
      transform: rotate(90deg);
    }
  }
}

/* 展开图标旋转动画 */
.expand-icon {
  &.rotated {
    transform: rotate(90deg);
  }
}

/* 不同级别菜单的样式差异 */
.mobile-menu-item.level-1 {
  background: rgba(0, 212, 255, 0.05);
  font-weight: 500;

  .menu-text {
    font-size: 16px;
    font-weight: 500;
  }
}

.mobile-menu-item.level-2 {
  padding-left: 35px;
  background: rgba(0, 0, 0, 0.1);

  .menu-text {
    font-size: 14px;
  }
}

.mobile-menu-item.level-3 {
  padding-left: 50px;
  background: rgba(0, 0, 0, 0.15);

  .menu-text {
    font-size: 13px;
  }
}

.mobile-submenu {
  background: rgba(0, 0, 0, 0.1);

  &.level-3 {
    background: rgba(0, 0, 0, 0.2);
  }
}

/* 移动端响应式断点 */
@media (max-width: 768px) {
  .layout-header {
    position: relative;
    z-index: 10001; /* 确保header在移动端及带有绝对定位侧栏时有足够高的层级 */
  }

  .header-top {
    height: 50px; /* 移动端减小高度 */
  }

  .header-content {
    padding: 0 15px; /* 减小左右间距 */
    gap: 0;
  }

  .sys-info {
    width: auto;
    flex: 1;
    min-width: 0; /* 允许收缩 */
    gap: 0; /* 移动端紧凑间距 */
  }

  /* 移动端隐藏桌面端Logo下拉菜单 */
  .logo-dropdown-wrapper {
    display: none;
  }

  /* 移动端Logo下拉菜单调整 */
  .mobile-logo-dropdown-wrapper {
    display: flex;
    align-items: center;
  }

  .mobile-logo-btn {
    margin: 5px 6px 0 0;
  }

  .system-title.mobile-title {
    font-size: 16px;
    font-weight: 500;
    line-height: 50px;
    margin-left: 8px;
  }

  .logo-icon {
    width: 24px;
    height: 24px;
  }

  .logo-btn {
    margin: 5px 0 0 0;
  }

  /* 移动端工具栏显示优化 */
  .top-opt-content {
    gap: 6px;
    margin-right: 10px;

    /* 移动端显示关键工具项 */
    .opt-item-div {
      /* 显示所有工具项，但调整尺寸 */
      .toolbar-icon {
        font-size: 16px;
      }

      /* 工具提示在移动端隐藏文字，只显示图标 */
      .el-tooltip__trigger {
        min-width: 32px;
        min-height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
    }

    /* 用户头像和消息中心保持较大尺寸 */
    .message-center-btn,
    .logout {
      .el-badge,
      .avatar-wrapper {
        min-width: 36px;
        min-height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
    }

    /* 移动端消息中心角标位置调整 */
    .message-center-btn {
      :deep(.el-badge__content) {
        right: 0px;
        top: 0px;
        transform: scale(0.85);
      }
    }
  }

  /* 移动端面包屑和三级菜单调整 */
  .child-menu {
    min-height: 38px;
    display: block; /* 移动端始终显示 */
  }

  .submenu-content {
    min-height: 38px;
    padding: 0 15px;
    flex-direction: column; /* 移动端垂直布局 */
    align-items: flex-start;
  }

  .menu-crumbs {
    width: 100%;
    padding: 8px 0 4px 0;
    font-size: 14px;
    display: flex;
    align-items: center;
    justify-content: space-between; /* 面包屑和下拉选择器分别占据两端 */
    gap: 10px;

    .sub-menu-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .mobile-third-menu-select {
    flex-shrink: 0;
    width: 120px;

    :deep(.el-select__wrapper) {
      background: rgba(0, 212, 255, 0.1);
      border: 1px solid rgba(0, 212, 255, 0.3);
      color: #fff;

      .el-select__placeholder {
        color: rgba(255, 255, 255, 0.6);
      }

      .el-select__selected-item {
        color: #00d4ff;
      }

      .el-select__caret {
        color: rgba(255, 255, 255, 0.6);
      }
    }
  }

  .third-menu {
    width: 100%;
    flex-wrap: wrap;
    gap: 6px;
    margin: 4px 0 0 0;
    justify-content: flex-start;
  }

  .third-menu-item {
    font-size: 12px;
    height: 32px;
    line-height: 28px;
    padding: 0 12px;
    margin: 0 4px 4px 0;

    &.active {
      transform: skewX(-15deg); /* 移动端减小倾斜角度 */
    }
  }
}

/* 更小屏幕的适配 */
@media (max-width: 480px) {
  .header-content {
    padding: 0 10px;
  }

  .system-title.mobile-title {
    font-size: 14px;
    margin-left: 6px;
  }

  .logo-icon {
    width: 20px;
    height: 20px;
  }

  .mobile-menu-toggle .menu-icon {
    font-size: 20px;
  }

  .top-opt-content {
    gap: 6px;
    margin-right: 8px;
  }

  .submenu-content {
    padding: 0 10px;
  }

  .menu-crumbs {
    font-size: 13px;
    padding: 6px 0 4px 0;

    .sub-menu-name {
      font-size: 12px;
    }
  }

  .mobile-third-menu-select {
    width: 100px;

    :deep(.el-select__wrapper) {
      font-size: 12px;
    }
  }

  .third-menu-item {
    font-size: 11px;
    height: 30px;
    line-height: 26px;
    padding: 0 8px;
    margin: 0 2px 4px 0;
  }
}

/* 菜单展开动画 */
.menu-expand-enter-active,
.menu-expand-leave-active {
  transition: all 0.3s ease-in-out;
  overflow: hidden;
}

.menu-expand-enter-from,
.menu-expand-leave-to {
  opacity: 0;
  max-height: 0;
}

.menu-expand-enter-to,
.menu-expand-leave-from {
  opacity: 1;
  max-height: 500px; /* 足够大的值以容纳菜单内容 */
}

/* 平板端适配 */
@media (min-width: 769px) and (max-width: 1024px) {
  .new-menu-item {
    width: 100px;
    font-size: 14px;
  }

  .system-title {
    font-size: 20px;
  }

  .top-opt-content {
    gap: 10px;
    margin-right: 15px;
  }
}

/* ==========================================
   RKLLM Chat 浮动气泡与窗口样式
   ========================================== */

/* 浮动气泡按钮（可拖拽移动位置） */
.rkllm-chat-bubble {
  position: fixed;
  right: 24px;
  bottom: 24px;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: rgba(10, 25, 41, 0.85);
  border: 1px solid rgba(0, 212, 255, 0.4);
  box-shadow: 0 0 15px rgba(0, 212, 255, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  /* 拖拽时禁用 hover 缩放动画，便于精确放置 */
  user-select: none;
  z-index: 9999;
  transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
  backdrop-filter: blur(8px);
  /* 右下角默认位置由 inline style（right/bottom）控制 */

  &:hover {
    transform: scale(1.1);
    border-color: #00d4ff;
    box-shadow: 0 0 25px rgba(0, 212, 255, 0.6);
    background: rgba(10, 25, 41, 0.95);
    cursor: grab;
  }

  &:active {
    cursor: grabbing;
  }

  /* 拖拽进行中：禁用缩放，避免抖动 */
  &.bubble-dragging {
    transform: none !important;
    cursor: grabbing !important;
    transition: none !important;
    opacity: 0.9;
  }

  .bubble-icon-container {
    color: #00d4ff;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.3s ease;
    pointer-events: none;
  }

  &:hover .bubble-icon-container {
    transform: rotate(15deg);
  }
}

/* 气泡呼吸灯扩散特效 */
.bubble-pulse {
  position: absolute;
  top: -2px;
  left: -2px;
  right: -2px;
  bottom: -2px;
  border-radius: 50%;
  border: 2px solid rgba(0, 212, 255, 0.4);
  animation: bubble-pulse-anim 2s infinite;
  pointer-events: none;
}

@keyframes bubble-pulse-anim {
  0% {
    transform: scale(1);
    opacity: 1;
  }
  100% {
    transform: scale(1.3);
    opacity: 0;
  }
}

/* 弹出聊天窗口 */
.rkllm-chat-window {
  position: fixed;
  right: 24px;
  bottom: 96px;
  width: 400px;
  height: 600px;
  background: rgba(10, 25, 41, 0.9);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 8px;
  box-shadow:
    0 10px 30px rgba(0, 0, 0, 0.5),
    0 0 20px rgba(0, 212, 255, 0.2);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  z-index: 9998;
  transform: translateY(20px) scale(0.95);
  opacity: 0;
  pointer-events: none;
  transition:
    transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1),
    opacity 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
  backdrop-filter: blur(12px);

  /* 显示状态 */
  &.chat-window-visible {
    transform: translateY(0) scale(1);
    opacity: 1;
    pointer-events: auto;
  }
}

/* 窗口主体（直接承载 iframe，iframe 自带标题栏） */
.chat-window-body {
  flex: 1;
  width: 100%;
  background: rgba(10, 25, 41, 0.5);
  position: relative;
}

/* 全局拖拽遮罩层，防止页面上任何 iframe 拦截鼠标事件，维持全局 nw-resize 手势 */
.rkllm-global-drag-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: 99999;
  cursor: nw-resize;
  background: transparent;
}

.chat-iframe {
  width: 100%;
  height: 100%;
  border: none;
  background: transparent;
  display: block;
}

/* 左上角拖拽手柄，科技感斜角效果 */
.chat-resize-handle-tl {
  position: absolute;
  top: 0;
  left: 0;
  width: 14px;
  height: 14px;
  cursor: nw-resize;
  z-index: 1000;
  background: linear-gradient(
    135deg,
    rgba(0, 212, 255, 0.5) 0%,
    rgba(0, 212, 255, 0.5) 40%,
    transparent 40%,
    transparent 100%
  );
  transition: all 0.2s ease;

  &:hover {
    background: linear-gradient(135deg, #00d4ff 0%, #00d4ff 50%, transparent 50%, transparent 100%);
    filter: drop-shadow(0 0 4px #00d4ff);
  }
}

/* 移动端特殊适配 */
@media (max-width: 480px) {
  .rkllm-chat-window {
    right: 12px;
    left: 12px;
    bottom: 96px;
    width: auto;
    height: calc(100vh - 160px);
  }
}
</style>
