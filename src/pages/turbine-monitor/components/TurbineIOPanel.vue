<template>
  <div class="turbine-io-panel">
    <!-- 第一排 -->
    <div class="io-row">
      <div v-for="i in 4" :key="`row1-${i-1}`" class="io-item">
        <div class="io-header">
          <span class="di-label">DI{{ i-1 }}</span>
          <span class="do-label">DO{{ i-1 }}</span>
        </div>
        <div class="io-content">
          <div class="di-section">
            <div class="indicator" :class="{ active: diStates[i-1] }"></div>
            <div class="value">{{ diStates[i-1] ? '1' : '0' }}</div>
          </div>
          <div class="do-section">
            <button
              class="control-btn"
              :class="{ active: doStates[i-1] }"
              @click="toggle(i-1)"
            >
              {{ doStates[i-1] ? 'ON' : 'OFF' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 第二排 -->
    <div class="io-row">
      <div v-for="i in 4" :key="`row2-${i+3}`" class="io-item">
        <div class="io-header">
          <span class="di-label">DI{{ i+3 }}</span>
          <span class="do-label">DO{{ i+3 }}</span>
        </div>
        <div class="io-content">
          <div class="di-section">
            <div class="indicator" :class="{ active: diStates[i+3] }"></div>
            <div class="value">{{ diStates[i+3] ? '1' : '0' }}</div>
          </div>
          <div class="do-section">
            <button
              class="control-btn"
              :class="{ active: doStates[i+3] }"
              @click="toggle(i+3)"
            >
              {{ doStates[i+3] ? 'ON' : 'OFF' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { upData } from '@/api/device/deviceControl'
import { DEFAULT_IO_CONFIG, type IOPointConfig } from '@/pages/turbine/monitor/process-overview/config/ioConfig'

const ioConfig = ref<IOPointConfig>(DEFAULT_IO_CONFIG)

const diStates = ref<boolean[]>(Array(8).fill(false))
const doStates = ref<boolean[]>(Array(8).fill(false))

const pendingTimers: number[] = []

const toggle = async (index: number) => {
  const newState = !doStates.value[index]
  const diKey = `DI${index}` as keyof typeof ioConfig.value.points
  const pointConfig = ioConfig.value.points[diKey]

  // 下发命令
  try {
    await upData({
      deviceId: ioConfig.value.deviceId,
      type: 'changePointValue',
      data: {
        key: pointConfig.key,
        value: newState ? 1 : 0,
        pointId: pointConfig.pointId,
        sxDeviceId: ioConfig.value.sxDeviceId,
      },
    })
  } catch (error: any) {
    console.warn(`[TurbineIO] DO${index} 下发失败:`, error.message || '未知错误')
    return
  }

  ElMessage.success(`DO${index} 命令已下发`)

  // 延迟200ms DI变化
  const t1 = window.setTimeout(() => {
    diStates.value[index] = newState
  }, 200)

  // 再延迟200ms DO变化
  const t2 = window.setTimeout(() => {
    doStates.value[index] = newState
  }, 400)

  pendingTimers.push(t1, t2)
}

onBeforeUnmount(() => {
  pendingTimers.forEach(t => clearTimeout(t))
})
</script>

<style lang="scss" scoped>
.turbine-io-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  background: rgba(0, 20, 40, 0.8);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 8px;
  backdrop-filter: blur(5px);
  min-height: 400px;
}

.io-row {
  display: flex;
  gap: 8px;
  flex: 1;
}

.io-item {
  flex: 1;
  background: rgba(0, 30, 60, 0.6);
  border: 1px solid rgba(0, 150, 255, 0.3);
  border-radius: 6px;
  padding: 8px;
  transition: border-color 0.3s ease;
  display: flex;
  flex-direction: column;

  &:hover {
    border-color: rgba(0, 212, 255, 0.6);
  }
}

.io-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.di-label {
  color: #4fc3f7;
}

.do-label {
  color: #81c784;
}

.io-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  justify-content: center;
}

.di-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.indicator {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgba(100, 100, 100, 0.5);
  border: 2px solid rgba(150, 150, 150, 0.5);
  transition: all 0.3s ease;

  &.active {
    background: #4fc3f7;
    border-color: #4fc3f7;
    box-shadow: 0 0 20px rgba(79, 195, 247, 0.8), 0 0 40px rgba(79, 195, 247, 0.4);
  }
}

.value {
  font-size: 18px;
  font-weight: 700;
  color: #fff;
  min-width: 24px;
  text-align: center;
}

.do-section {
  display: flex;
  justify-content: center;
}

.control-btn {
  padding: 8px 12px;
  font-size: 14px;
  font-weight: 700;
  color: #fff;
  background: rgba(100, 100, 100, 0.5);
  border: 2px solid rgba(150, 150, 150, 0.5);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.3s ease;
  min-width: 50px;

  &:hover {
    background: rgba(120, 120, 120, 0.7);
    border-color: rgba(180, 180, 180, 0.7);
    transform: translateY(-2px);
  }

  &.active {
    background: linear-gradient(135deg, #66bb6a 0%, #43a047 100%);
    border-color: #66bb6a;
    box-shadow: 0 0 20px rgba(102, 187, 106, 0.6), 0 0 40px rgba(102, 187, 106, 0.3);
  }

  &:active {
    transform: scale(0.95);
  }
}
</style>
