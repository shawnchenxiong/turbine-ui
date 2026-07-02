<template>
  <div class="device-monitor-layout">
    <!-- 移动端浮动菜单按钮 -->
    <div class="mobile-menu-fab" v-if="isMobile && !hideLeft" @click="toggleCollapse">
      <el-icon :size="20">
        <MenuIcon v-if="!mobileDrawerVisible" />
        <Close v-else />
      </el-icon>
    </div>

    <!-- 桌面端展开按钮（收起时浮在主窗口左侧边缘） -->
    <div
      class="expand-float-btn"
      v-if="!isMobile && !hideLeft && shared.isCollapsed"
      @click="toggleCollapse"
      title="展开菜单"
    >
      <el-icon><DArrowRight /></el-icon>
    </div>

    <!-- 桌面端左侧面板 -->
    <div
      v-if="!hideLeft"
      class="left-panel"
      :class="{ collapsed: shared.isCollapsed }"
      v-show="!isMobile"
    >
      <div class="left-panel-content" ref="leftContentRef" @mouseenter="handleContentMouseEnter">
        <slot name="left" />
      </div>

      <!-- 桌面端收起按钮（展开状态下显示） -->
      <div class="collapse-btn" @click="toggleCollapse" title="收起菜单">
        <el-icon><DArrowLeft /></el-icon>
      </div>
    </div>

    <!-- 移动端抽屉面板 -->
    <el-drawer
      v-if="!hideLeft"
      v-model="mobileDrawerVisible"
      title="设备监控"
      direction="ltr"
      :modal="true"
      :size="300"
      class="mobile-device-drawer"
      @close="closeMobileDrawer"
    >
      <div class="mobile-drawer-content">
        <slot name="left" />
      </div>
    </el-drawer>

    <!-- 右侧面板 -->
    <div class="right-panel" :class="{ 'mobile-full': isMobile }">
      <div class="right-panel-content">
        <slot name="right" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { DArrowLeft, DArrowRight, Menu as MenuIcon, Close } from '@element-plus/icons-vue';
// 导入模块级共享状态（真正只初始化一次，跨组件实例共享）
import { shared } from './deviceLayoutState'

const props = defineProps<{
  hideLeft?: boolean
}>()

const isMobile = ref(false);
const mobileDrawerVisible = ref(false);
const leftContentRef = ref<HTMLElement>();

/**
 * 鼠标悬停时为溢出文本动态设置/清除原生 title 属性。
 *
 * 检测策略：优先使用 scrollWidth > clientWidth（CSS 裁剪方式），
 * 适用于 overflow:hidden + text-overflow:ellipsis 的场景。
 * 同时兼容两种节点结构：
 *   - 默认插槽：.el-tree-node__content > .el-tree-node__label
 *   - 自定义插槽：.el-tree-node__content > .el-tree-node__label > .tree-node-label
 *
 * 关键：只在悬停节点变化时设置 title，避免同一节点上反复赋值导致
 * 浏览器原生 tooltip 计时器被重置而永远不弹出。
 */
let lastHoveredNode: HTMLElement | null = null
const _canvas = document.createElement('canvas')
const _ctx = _canvas.getContext('2d')!

/** 用 canvas 测量文本在指定元素字体下的自然渲染宽度 */
const measureTextNaturalWidth = (text: string, el: HTMLElement): number => {
  const s = getComputedStyle(el)
  _ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
  return _ctx.measureText(text).width
}

const handleContentMouseEnter = () => {
  const container = leftContentRef.value
  if (!container) return

  const moveHandler = (ev: MouseEvent) => {
    const target = ev.target as HTMLElement
    const nodeContent = target.closest('.el-tree-node__content') as HTMLElement

    if (nodeContent === lastHoveredNode) return

    if (lastHoveredNode) {
      lastHoveredNode.removeAttribute('title')
    }
    lastHoveredNode = nodeContent

    if (!nodeContent) return

    const labelEl = (nodeContent.querySelector('.tree-node-label')
      || nodeContent.querySelector('.el-tree-node__label')
      || nodeContent.querySelector('.el-checkbox__label')) as HTMLElement | null
    if (!labelEl) return

    // 提取纯文本节点内容（排除图标文字）
    let pureText = ''
    for (const node of Array.from(labelEl.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        pureText += node.textContent
      }
    }
    pureText = pureText.trim()

    if (!pureText) {
      // fallback: 直接用 textContent
      pureText = labelEl.textContent?.trim() || ''
    }
    if (!pureText) return

    // 用 canvas 测量文本自然宽度
    const textW = measureTextNaturalWidth(pureText, labelEl)
    const icon = labelEl.querySelector('.leaf-icon')
    const iconW = icon ? icon.getBoundingClientRect().width : 0
    const gap = parseFloat(getComputedStyle(labelEl).gap) || 0
    const totalW = textW + iconW + (iconW > 0 ? gap : 0)

    // 用 getBoundingClientRect 比较文本与容器的可见区域
    const labelRect = labelEl.getBoundingClientRect()
    const containerRect = container.getBoundingClientRect()
    const visibleW = containerRect.right - labelRect.left
    const isOverflow = totalW > visibleW

    console.log('[tooltip]', pureText.substring(0, 20), { totalW: totalW.toFixed(0), visibleW: visibleW.toFixed(0), isOverflow })

    if (isOverflow) {
      nodeContent.title = pureText
    }
  }

  container.addEventListener('mousemove', moveHandler)
  container.addEventListener('mouseleave', () => {
    container.removeEventListener('mousemove', moveHandler)
    if (lastHoveredNode) {
      lastHoveredNode.removeAttribute('title')
      lastHoveredNode = null
    }
  }, { once: true })
}

const checkIsMobile = () => {
  const newIsMobile = window.innerWidth <= 768
  const wasMobile = isMobile.value
  isMobile.value = newIsMobile
  if (newIsMobile) {
    shared.isCollapsed = false
  } else if (wasMobile && mobileDrawerVisible.value) {
    mobileDrawerVisible.value = false
  }
}

const toggleCollapse = () => {
  if (isMobile.value) {
    mobileDrawerVisible.value = !mobileDrawerVisible.value
  } else {
    shared.isCollapsed = !shared.isCollapsed;
  }
};

const closeMobileDrawer = () => {
  mobileDrawerVisible.value = false;
};

onMounted(() => {
  checkIsMobile()
  window.addEventListener('resize', checkIsMobile)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', checkIsMobile)
})
</script>

<style scoped lang="scss">
.device-monitor-layout {
  width: 100%;
  max-width: 100%;
  height: 100%;
  min-height: 0;
  display: flex;
  background: linear-gradient(180deg, rgba(15, 30, 60, 0.9) 0%, rgba(20, 40, 80, 0.95) 100%);
  position: relative;
  overflow: hidden;
  box-sizing: border-box;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: radial-gradient(circle at 30% 50%, rgba(0, 212, 255, 0.08) 0%, transparent 60%);
    pointer-events: none;
    z-index: 1;
  }
}

.left-panel {
  /* 增加 2/3 宽度：从原 ~200px 扩大至 330px 左右，使监控点树与文本舒适展示 */
  width: clamp(280px, 18vw, 360px);
  height: 100%;
  flex-shrink: 0;
  position: relative;
  background: url('/images/left-box.png') no-repeat center center;
  background-size: 100% 100%;
  z-index: 2;
  transition: width 0.3s ease;
  overflow: hidden;

  // 收起状态：完全隐藏，不留任何缝隙
  &.collapsed {
    width: 0;
    background: none;
    border: none;

    .left-panel-content {
      opacity: 0;
      pointer-events: none;
      width: 0;
      padding: 0;
      overflow: hidden;
    }

    &::before {
      display: none;
    }

    .collapse-btn {
      display: none;
    }
  }

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: linear-gradient(135deg,
      rgba(20, 40, 80, 0.5) 0%,
      rgba(30, 60, 120, 0.4) 50%,
      rgba(20, 40, 80, 0.5) 100%
    );
    border-radius: 0;
    border-right: 1px solid rgba(0, 212, 255, 0.3);
  }

  .left-panel-content {
    width: 100%;
    height: 100%;
    padding: 10px 8px;
    box-sizing: border-box;
    position: relative;
    z-index: 3;
    transition: opacity 0.2s ease;
    background: transparent;
    overflow: auto;

    &::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }

    &::-webkit-scrollbar-track {
      background: rgba(10, 30, 50, 0.4);
      border-radius: 3px;
    }

    &::-webkit-scrollbar-thumb {
      background: linear-gradient(180deg,
        rgba(0, 212, 255, 0.6) 0%,
        rgba(0, 180, 230, 0.8) 50%,
        rgba(0, 212, 255, 0.6) 100%
      );
      border-radius: 3px;
    }

    // 统一处理树节点等文本溢出：省略号 + 悬停显示全称
    :deep(.el-tree-node__label),
    :deep(.el-checkbox__label),
    :deep(.el-tree-node__content) {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }

    :deep(.el-tree-node__content) {
      overflow: hidden;
    }

    :deep(.el-tree) {
      background: transparent;
    }

    // .tree-node-label 是自定义插槽的文本容器，需要 flex:1 收缩才能正确检测溢出
    :deep(.tree-node-label) {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    :deep(.el-tree-node__label) {
      flex: 1;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .collapse-btn {
    position: absolute;
    bottom: 20px;
    right: 12px;
    width: 32px;
    height: 32px;
    background: rgba(10, 30, 50, 0.85);
    border: 1px solid rgba(0, 212, 255, 0.6);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    z-index: 4;
    transition: all 0.3s ease;

    &:hover {
      background: rgba(15, 40, 70, 0.95);
      border-color: #00d4ff;
      transform: scale(1.1);
    }

    .el-icon {
      color: #00d4ff;
      font-size: 16px;
    }
  }
}

// 收起时浮在主窗口左侧的展开按钮
.expand-float-btn {
  position: absolute;
  top: 50%;
  left: 4px;
  transform: translateY(-50%);
  width: 28px;
  height: 56px;
  background: rgba(10, 30, 50, 0.9);
  border: 1px solid rgba(0, 212, 255, 0.6);
  border-radius: 0 6px 6px 0;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 10;
  transition: all 0.3s ease;

  &:hover {
    background: rgba(15, 40, 70, 0.95);
    border-color: #00d4ff;
    transform: translateY(-50%) scale(1.05);
  }

  .el-icon {
    color: #00d4ff;
    font-size: 16px;
  }
}

.right-panel {
  flex: 1;
  min-width: 0;
  width: 100%;
  max-width: 100%;
  height: 100%;
  position: relative;
  background: url('/images/right-box.png') no-repeat center center;
  background-size: 100% 100%;
  z-index: 2;
  box-sizing: border-box;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: linear-gradient(135deg,
      rgba(25, 45, 85, 0.5) 0%,
      rgba(35, 65, 125, 0.4) 50%,
      rgba(25, 45, 85, 0.5) 100%
    );
    border-radius: 0;
  }

  .right-panel-content {
    width: 100%;
    max-width: 100%;
    height: 100%;
    padding: 0;
    box-sizing: border-box;
    position: relative;
    z-index: 3;
    overflow-y: auto;
    overflow-x: hidden;
    background: transparent;

    &::-webkit-scrollbar {
      width: 8px;
    }

    &::-webkit-scrollbar-track {
      background: rgba(10, 30, 50, 0.4);
      border-radius: 4px;
    }

    &::-webkit-scrollbar-thumb {
      background: linear-gradient(180deg,
        rgba(0, 212, 255, 0.6) 0%,
        rgba(0, 180, 230, 0.8) 50%,
        rgba(0, 212, 255, 0.6) 100%
      );
      border-radius: 4px;

      &:hover {
        background: linear-gradient(180deg,
          rgba(0, 212, 255, 0.8) 0%,
          rgba(0, 200, 255, 1) 50%,
          rgba(0, 212, 255, 0.8) 100%
        );
      }
    }

    &::-webkit-scrollbar-corner {
      background: rgba(10, 30, 50, 0.4);
    }
  }
}

/* 移动端浮动菜单按钮 */
.mobile-menu-fab {
  position: fixed;
  bottom: 30px;
  left: 20px;
  width: 56px;
  height: 56px;
  background: linear-gradient(135deg, rgba(0, 212, 255, 0.9), rgba(0, 180, 230, 0.9));
  border: 2px solid rgba(0, 212, 255, 0.6);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 100;
  transition: all 0.3s ease;
  box-shadow: 0 4px 12px rgba(0, 212, 255, 0.4);

  &:hover {
    transform: scale(1.1);
    box-shadow: 0 6px 16px rgba(0, 212, 255, 0.6);
    background: linear-gradient(135deg, rgba(0, 212, 255, 1), rgba(0, 180, 230, 1));
  }

  &:active {
    transform: scale(0.95);
  }

  .el-icon {
    color: #fff;
    font-size: 22px;
  }
}

/* 移动端抽屉样式 */
:deep(.mobile-device-drawer) {
  z-index: 1000 !important;

  .el-drawer {
    z-index: 1000 !important;
  }

  .el-overlay {
    z-index: 999 !important;
  }

  .el-drawer__header {
    background: linear-gradient(135deg, rgba(0, 20, 40, 0.95), rgba(0, 40, 80, 0.95));
    color: #00d4ff;
    border-bottom: 1px solid rgba(0, 212, 255, 0.3);
    margin-bottom: 0;
    padding: 16px 20px;
    position: relative;
    z-index: 1001;

    .el-drawer__title {
      color: #00d4ff;
      font-weight: 600;
      font-size: 16px;
    }

    .el-drawer__close-btn {
      color: rgba(255, 255, 255, 0.8);
      font-size: 18px;
      z-index: 1002;

      &:hover {
        color: #00d4ff;
      }
    }
  }

  .el-drawer__body {
    background: linear-gradient(180deg, rgba(0, 20, 40, 0.98), rgba(0, 40, 80, 0.98));
    padding: 0;
    z-index: 1001;
  }
}

.mobile-drawer-content {
  height: 100%;
  overflow-y: auto;
  padding: 10px;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: rgba(10, 30, 50, 0.4);
    border-radius: 3px;
  }

  &::-webkit-scrollbar-thumb {
    background: linear-gradient(180deg,
      rgba(0, 212, 255, 0.6) 0%,
      rgba(0, 180, 230, 0.8) 50%,
      rgba(0, 212, 255, 0.6) 100%
    );
    border-radius: 3px;

    &:hover {
      background: linear-gradient(180deg,
        rgba(0, 212, 255, 0.8) 0%,
        rgba(0, 200, 255, 1) 50%,
        rgba(0, 212, 255, 0.8) 100%
      );
    }
  }
}

// 响应式适配
@media (max-width: 1200px) {
  .left-panel {
    width: clamp(160px, 13vw, 200px); /* 缩放适配：中等屏幕也使用弹性宽度 */
  }
}

@media (max-width: 768px) {
  .device-monitor-layout {
    height: 100%;
    min-height: 0;
  }

  .right-panel.mobile-full {
    width: 100%;
    height: 100%;
    flex: none;
  }

  .mobile-menu-fab {
    bottom: 50px;
    left: 15px;
    width: 52px;
    height: 52px;

    .el-icon {
      font-size: 20px;
    }
  }
}

@media (max-width: 480px) {
  .mobile-menu-fab {
    bottom: 20px;
    left: 12px;
    width: 48px;
    height: 48px;

    .el-icon {
      font-size: 18px;
    }
  }

  .mobile-drawer-content {
    padding: 8px;
  }
}
</style>
