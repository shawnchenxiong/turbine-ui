<template>
  <div class="page-wrapper">
    <!-- 引入系统顶部导航组件 -->
    <TurbineHeader />

    <!-- 容器主区域 -->
    <div class="panel-container">
      <!-- 统一的加载遮罩层，在 iframe 加载完成前展示 -->
      <div v-if="loading" class="loading-overlay">
        <div class="loading-content">
          <div class="loading-spinner"></div>
          <div class="loading-text">正在加载服务端面板...</div>
          <div class="loading-tip">正在建立与内网监控服务的连接</div>
        </div>
      </div>

      <!-- 科技感标签页头部导航 -->
      <div class="tab-bar">
        <div class="tab-item" :class="{ active: activeTab === 1 }" @click="activeTab = 1">
          <span class="tab-dot"></span>
          <span class="tab-label">监控主面板 (端口: 8082)</span>
        </div>
        <div class="tab-item" :class="{ active: activeTab === 2 }" @click="activeTab = 2">
          <span class="tab-dot"></span>
          <span class="tab-label">远程文件中心 (端口: 8083)</span>
        </div>
      </div>

      <!-- 标签页内容区域 -->
      <div class="tab-content">
        <!-- 标签页一：端口 8082 监控页面 -->
        <div v-show="activeTab === 1" class="iframe-box">
          <div class="iframe-header">
            <span class="header-dot"></span>
            <span class="header-title">服务端监控主面板 (端口: 8082)</span>
          </div>
          <div class="iframe-body">
            <iframe
              src="http://192.168.100.181:8082/"
              class="monitor-iframe"
              @load="onIframeLoad(1)"
            ></iframe>
          </div>
        </div>

        <!-- 标签页二：端口 8083 监控页面 -->
        <div v-show="activeTab === 2" class="iframe-box">
          <div class="iframe-header">
            <span class="header-dot"></span>
            <span class="header-title">远程文件中心 (端口: 8083)</span>
          </div>
          <div class="iframe-body">
            <iframe
              src="http://192.168.100.181:8083/"
              class="monitor-iframe"
              @load="onIframeLoad(2)"
            ></iframe>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import TurbineHeader from '@/pages/turbine-monitor/components/TurbineHeader.vue'

// 当前激活的标签页，默认展示第一个页面（1）
const activeTab = ref(1)

// 整体加载状态控制
const loading = ref(true)

// 分别记录两个 iframe 的加载状态
const iframe1Loaded = ref(false)
const iframe2Loaded = ref(false)

/**
 * 监听单个 iframe 的加载完成事件
 * @param index iframe 序号 (1 或 2)
 */
const onIframeLoad = (index: number) => {
  if (index === 1) {
    iframe1Loaded.value = true
  } else if (index === 2) {
    iframe2Loaded.value = true
  }

  // 当两个 iframe 都完成加载时，关闭 loading 遮罩
  if (iframe1Loaded.value && iframe2Loaded.value) {
    loading.value = false
  }
}

// 兜底超时处理：避免内网服务未启动或网络原因导致遮罩不消失
onMounted(() => {
  setTimeout(() => {
    loading.value = false
  }, 4000) // 4秒后自动关闭加载提示
})
</script>

<style lang="scss" scoped>
.page-wrapper {
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #0a1929;
}

.panel-container {
  position: relative;
  flex: 1;
  width: 100%;
  display: flex;
  flex-direction: column;
  padding: 16px;
  box-sizing: border-box;
  overflow: hidden;
}

/* 标签页头部导航样式 */
.tab-bar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  padding-bottom: 12px;
}

.tab-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 24px;
  background: rgba(0, 212, 255, 0.03);
  border: 1px solid rgba(0, 212, 255, 0.15);
  border-radius: 4px;
  cursor: pointer;
  color: #c2d6ff;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.3s ease;
  position: relative;
  overflow: hidden;

  &:hover {
    background: rgba(0, 212, 255, 0.08);
    border-color: rgba(0, 212, 255, 0.35);
    color: #fff;
  }

  &.active {
    background: linear-gradient(180deg, rgba(0, 212, 255, 0.12) 0%, rgba(0, 212, 255, 0.02) 100%);
    border-color: #00d4ff;
    color: #00d4ff;
    box-shadow: 0 0 12px rgba(0, 212, 255, 0.15);

    &::after {
      content: '';
      position: absolute;
      bottom: 0;
      left: 0;
      width: 100%;
      height: 2px;
      background: #00d4ff;
      box-shadow: 0 0 8px #00d4ff;
    }
  }
}

.tab-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(194, 214, 255, 0.4);
  transition: all 0.3s ease;
}

.tab-item.active .tab-dot {
  background: #00d4ff;
  box-shadow: 0 0 8px #00d4ff;
}

.tab-label {
  letter-spacing: 1px;
}

/* 标签页内容区域 */
.tab-content {
  flex: 1;
  width: 100%;
  position: relative;
  overflow: hidden;
}

/* Iframe 外层卡片样式 */
.iframe-box {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  background: rgba(10, 25, 41, 0.7);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 6px;
  box-shadow: 0 0 15px rgba(0, 212, 255, 0.1);
  overflow: hidden;
  transition: all 0.3s ease;

  &:hover {
    border-color: rgba(0, 212, 255, 0.4);
    box-shadow: 0 0 20px rgba(0, 212, 255, 0.2);
  }
}

/* 面板卡片的标题头部装饰 */
.iframe-header {
  height: 36px;
  padding: 0 16px;
  background: linear-gradient(90deg, rgba(0, 212, 255, 0.15) 0%, rgba(0, 212, 255, 0) 100%);
  border-bottom: 1px solid rgba(0, 212, 255, 0.2);
  display: flex;
  align-items: center;
  gap: 8px;
}

.header-dot {
  width: 6px;
  height: 6px;
  background: #00d4ff;
  border-radius: 50%;
  box-shadow: 0 0 8px #00d4ff;
}

.header-title {
  font-size: 14px;
  color: #c2d6ff;
  font-weight: 500;
  letter-spacing: 1px;
}

/* Iframe 主体区域 */
.iframe-body {
  flex: 1;
  width: 100%;
  position: relative;
}

.monitor-iframe {
  width: 100%;
  height: 100%;
  border: none;
  background: transparent;
  display: block;
}

/* 加载遮罩层样式 */
.loading-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 25, 41, 0.95);
  backdrop-filter: blur(8px);
  z-index: 100;
}

.loading-content {
  text-align: center;
  color: #fff;
}

.loading-spinner {
  width: 50px;
  height: 50px;
  border: 3px solid rgba(0, 212, 255, 0.1);
  border-top-color: #00d4ff;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 20px;
  box-shadow: 0 0 15px rgba(0, 212, 255, 0.2);
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.loading-text {
  font-size: 18px;
  color: #00d4ff;
  font-weight: 500;
  margin-bottom: 8px;
  text-shadow: 0 0 10px rgba(0, 212, 255, 0.3);
}

.loading-tip {
  font-size: 13px;
  color: rgba(194, 214, 255, 0.6);
}
</style>
