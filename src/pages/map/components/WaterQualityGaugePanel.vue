<template>
  <div class="gauge-panel" :class="{ 'is-collapsed': isCollapsed }">
    <div class="panel-title">出水水质监测</div>
    <div class="panel-divider"></div>

    <div class="gauge-grid">
      <div v-for="item in gauges" :key="item.label" class="gauge-item">
        <div class="gauge-circle">
          <svg viewBox="0 0 100 100" width="72" height="72">
            <circle cx="50" cy="50" r="42" fill="none" stroke="#163460" stroke-width="5" />
            <circle
              cx="50" cy="50" r="42"
              fill="none"
              :stroke="item.color"
              stroke-width="5"
              stroke-linecap="round"
              :stroke-dasharray="item.pct * 2.64 + ' ' + 263.89"
              transform="rotate(-90 50 50)"
            />
          </svg>
          <div class="gauge-pct" :style="{ color: item.color }">{{ item.pct }}%</div>
        </div>
        <div class="gauge-info">
          <div class="gauge-val" :style="{ color: item.color }">{{ item.value }}</div>
          <div class="gauge-label">{{ item.label }}</div>
        </div>
      </div>
    </div>

    <!-- 折叠把手（贴合在左侧边缘，支持点击折叠/展开） -->
    <div class="toggle-handle" title="折叠/展开水质面板" @click="isCollapsed = !isCollapsed">
      <span class="chevron-icon" :class="{ 'collapsed': isCollapsed }"></span>
      <span class="handle-text">出水水质</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useMapData } from '../composables/useMapData'

/** 是否折叠收起面板 */
const isCollapsed = ref(false)

const { isScadaDrawerOpen } = useMapData()

// 当右侧控制抽屉开启时，自动收起右侧水质面板以腾出空间；关闭抽屉时自动恢复展开
watch(isScadaDrawerOpen, (isOpen) => {
  isCollapsed.value = isOpen
})

const gauges = [
  { label: 'pH', value: '7.2', pct: 90, color: '#10b981' },
  { label: 'COD', value: '28.5', pct: 71, color: '#53f8f5' },
  { label: 'TN', value: '12.3', pct: 77, color: '#00a0e9' },
  { label: 'NH3-N', value: '1.8', pct: 82, color: '#7c3aed' },
  { label: 'TP', value: '0.35', pct: 88, color: '#f59e0b' },
  { label: 'SS', value: '15', pct: 75, color: '#ef4444' },
]
</script>

<style scoped lang="scss">
.gauge-panel {
  position: absolute;
  top: 84px;
  right: 20px;
  z-index: 60;
  width: 260px;
  background: rgba(5, 20, 40, 0.88);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 4px;
  padding: 14px 16px;
  backdrop-filter: blur(8px);
  transition: border-color 0.3s ease, transform 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.panel-title {
  font-size: 15px;
  font-weight: 600;
  color: #00d4ff;
  margin-bottom: 8px;
}

.panel-divider {
  height: 1px;
  background: linear-gradient(90deg, #163460, #00a0e9, #163460);
  margin-bottom: 12px;
}

.gauge-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 6px;
}

.gauge-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.gauge-circle {
  position: relative;
  flex-shrink: 0;
}

.gauge-pct {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 12px;
  font-weight: 600;
}

.gauge-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gauge-val {
  font-size: 16px;
  font-weight: 700;
  font-family: 'DM Mono', monospace;
}

.gauge-label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

/* 折叠后的定位与拉手样式 */
.gauge-panel.is-collapsed {
  transform: translateX(280px);
}

.toggle-handle {
  position: absolute;
  top: 50%;
  left: -24px;
  transform: translateY(-50%);
  width: 24px;
  height: 84px;
  background: linear-gradient(135deg, rgba(8, 22, 48, 0.95) 0%, rgba(4, 10, 24, 0.98) 100%);
  border: 1px solid rgba(0, 212, 255, 0.35);
  border-right: none;
  border-radius: 6px 0 0 6px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: #00d4ff;
  box-shadow: -4px 0 10px rgba(0, 0, 0, 0.4);
  transition: all 0.3s ease;
  z-index: 10;
  pointer-events: auto;

  &:hover {
    background: rgba(0, 212, 255, 0.15);
    color: #ffffff;
    box-shadow: -4px 0 15px rgba(0, 212, 255, 0.3);
  }

  .handle-text {
    font-size: 10px;
    font-weight: 600;
    writing-mode: vertical-lr;
    letter-spacing: 1px;
    color: rgba(255, 255, 255, 0.85);
    text-shadow: 0 0 4px rgba(0, 212, 255, 0.5);
  }
}

.chevron-icon {
  width: 6px;
  height: 6px;
  border-left: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(-135deg); /* 指向右 */
  transition: transform 0.3s ease;

  &.collapsed {
    transform: rotate(45deg); /* 指向左 */
  }
}
</style>
