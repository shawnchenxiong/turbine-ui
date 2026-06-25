<template>
  <div class="page-wrapper">
    <!-- 引入系统顶部导航组件 -->
    <TurbineHeader />

    <!-- 容器主区域 -->
    <div class="panel-container">
      <!-- 统一的加载遮罩层，在 iframe 加载完成前展示 -->
      <div class="loading-overlay" v-if="loading">
        <div class="loading-content">
          <div class="loading-spinner"></div>
          <div class="loading-text">正在加载 RKNN AI 演示平台...</div>
          <div class="loading-tip">正在建立与 AI 推理服务平台的连接</div>
        </div>
      </div>

      <!-- 单个大面板卡片，占满所有剩余空间 -->
      <div class="iframe-box">
        <div class="iframe-header">
          <span class="header-dot"></span>
          <span class="header-title">RKNN AI 推理演示平台 (端口: 8000)</span>
        </div>
        <div class="iframe-body">
          <iframe
            src="http://192.168.100.181:8000/"
            class="monitor-iframe"
            @load="onIframeLoad"
          ></iframe>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import TurbineHeader from '@/pages/turbine-monitor/components/TurbineHeader.vue'

// 整体加载状态控制
const loading = ref(true)

/**
 * 监听 iframe 的加载完成事件
 */
const onIframeLoad = () => {
  loading.value = false
}

// 兜底超时处理：避免内网服务未启动或因协议/拦截导致永久处于 Loading 状态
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

/* 单个 Iframe 卡片样式 */
.iframe-box {
  flex: 1;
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
