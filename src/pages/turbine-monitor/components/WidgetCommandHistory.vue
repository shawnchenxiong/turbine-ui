<template>
  <LayoutPanel title="命令历史记录">
    <div class="wrap">
      <div class="item-list">
        <!-- 循环渲染命令历史记录 -->
        <div
          class="item"
          v-for="item in commandHistory"
          :key="item.id"
          :class="item.status"
        >
          <!-- 左侧小状态圆点指示灯 -->
          <div class="item-circle"></div>
          <div class="item-content">
            <div class="item-header">
              <!-- 命令名字/详情 -->
              <span class="item-name">{{ item.command }}</span>
              <!-- 状态标签 (已下发 / 已完成) -->
              <span class="item-status" :class="item.status">
                {{ item.statusText }}
              </span>
            </div>
            <!-- 下发时间 -->
            <div class="item-time">{{ item.time }}</div>
          </div>
        </div>
        <!-- 暂无数据提示 -->
        <div v-if="commandHistory.length === 0" class="empty-tip">
          <i class="fa-solid fa-clock-rotate-left empty-icon"></i>
          <span>等待接收控制指令下发...</span>
        </div>
      </div>
    </div>
  </LayoutPanel>
</template>

<script setup lang="ts">
import LayoutPanel from './TurbinePanel.vue'
import { useTurbineStore } from '@/stores/turbine'
import { storeToRefs } from 'pinia'

// 获取全局的 Pinia Store
const store = useTurbineStore()
// 使用 storeToRefs 以保持解构后数据的响应式
const { commandHistory } = storeToRefs(store)
</script>

<style lang="scss" scoped>
.wrap {
  height: 100%;
  overflow-y: auto;
  padding-right: 4px;
  box-sizing: border-box;

  /* 隐藏默认滚动条，并使用更美观的半透明科技感滚动条 */
  &::-webkit-scrollbar {
    width: 4px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: rgba(0, 212, 255, 0.3);
    border-radius: 2px;
  }
  &::-webkit-scrollbar-thumb:hover {
    background: rgba(0, 212, 255, 0.6);
  }
}

.item-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 4px 0;
}

.item {
  position: relative;
  display: flex;
  align-items: flex-start;
  padding: 8px 10px;
  min-height: 48px;
  font-size: 13px;
  line-height: 1.4;
  border-radius: 4px;
  transition: all 0.3s ease;
  box-sizing: border-box;

  /* 不同状态的渐变背景与左侧边框颜色 */
  background: linear-gradient(90deg, rgba(0, 150, 255, 0.1) 0%, transparent 100%);
  border-left: 2px solid rgba(0, 150, 255, 0.5);

  &.pending {
    background: linear-gradient(90deg, rgba(255, 183, 77, 0.12) 0%, transparent 100%);
    border-left: 2px solid #ffb74d;
    .item-circle {
      background-color: #ffb74d;
      box-shadow: 0 0 8px #ffb74d;
    }
  }

  &.success {
    background: linear-gradient(90deg, rgba(129, 199, 132, 0.12) 0%, transparent 100%);
    border-left: 2px solid #81c784;
    .item-circle {
      background-color: #81c784;
      box-shadow: 0 0 8px #81c784;
    }
  }

  .item-circle {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    margin-top: 6px;
    margin-right: 8px;
    flex-shrink: 0;
    transition: all 0.3s ease;
  }

  .item-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .item-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    gap: 8px;
  }

  .item-name {
    font-weight: 600;
    color: #ffffff;
    font-family: SarasaMonoSC, monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .item-status {
    font-size: 11px;
    font-weight: bold;
    padding: 1px 6px;
    border-radius: 10px;
    flex-shrink: 0;

    &.pending {
      color: #ffb74d;
      background: rgba(255, 183, 77, 0.2);
      border: 1px solid rgba(255, 183, 77, 0.3);
    }

    &.success {
      color: #81c784;
      background: rgba(129, 199, 132, 0.2);
      border: 1px solid rgba(129, 199, 132, 0.3);
    }
  }

  .item-time {
    margin-top: 4px;
    font-size: 11px;
    color: #a0aec0;
    font-family: SarasaMonoSC, monospace;
  }
}

.empty-tip {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 10px;
  color: #718096;
  font-size: 12px;
  gap: 8px;

  .empty-icon {
    font-size: 24px;
    color: #4a5568;
    animation: pulse 2s infinite ease-in-out;
  }
}

@keyframes pulse {
  0%, 100% {
    opacity: 0.6;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.05);
  }
}
</style>
