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
            <div class="indicator" :class="{ active: realDiStates[i-1] }"></div>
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
            <div class="indicator" :class="{ active: realDiStates[i+3] }"></div>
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
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { RcMqtt } from '@/api/rcMqtt'
import { upData } from '@/api/device/deviceControl'
import { DEFAULT_IO_CONFIG, type IOPointConfig } from '@/pages/turbine/monitor/process-overview/config/ioConfig'
import { useTurbineStore } from '@/stores/turbine'

const ioConfig = ref<IOPointConfig>(DEFAULT_IO_CONFIG)
const store = useTurbineStore()
const diStates = ref<boolean[]>(Array(8).fill(false))
const realDiStates = ref<boolean[]>(Array(8).fill(false))
const doStates = ref<boolean[]>(Array(8).fill(false))

type PointRef = { kind: 'DI' | 'DO'; index: number }
const pointKeyMap = new Map<string, PointRef>()
for (let i = 0; i < 8; i++) {
  const di = ioConfig.value.points[`DI${i}`]
  if (di) pointKeyMap.set(di.key, { kind: 'DI', index: i })
  const dO = ioConfig.value.points[`DO${i}`]
  if (dO) pointKeyMap.set(dO.key, { kind: 'DO', index: i })
}

let rcMqtt: RcMqtt | null = null
const updateThrottleTimers = new Map<string, ReturnType<typeof setTimeout>>()
const THROTTLE_DELAY = 200

const throttleUpdate = (key: string, updateFn: () => void) => {
  if (updateThrottleTimers.has(key)) return
  const timer = setTimeout(() => {
    updateFn()
    updateThrottleTimers.delete(key)
  }, THROTTLE_DELAY)
  updateThrottleTimers.set(key, timer)
}

const pendingTimers: ReturnType<typeof setTimeout>[] = []

interface PendingControl {
  newState: boolean
  originalDOState: boolean
  originalDIState: boolean
  logId: string
  optimisticTimer: ReturnType<typeof setTimeout> | null
  revertTimer: ReturnType<typeof setTimeout> | null
}

const pendingControls = new Map<number, PendingControl>()

const parseBool = (value: unknown): boolean => {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') {
    if (value === '1' || value.toLowerCase() === 'true' || value.toLowerCase() === 'on') return true
    const n = Number(value)
    return !isNaN(n) && n !== 0
  }
  return false
}

const initRcMqtt = () => {
  const onData = (record: Record<string, number | string | boolean>) => {
    for (const key in record) {
      const ref = pointKeyMap.get(key)
      if (!ref) continue
      const newValue = parseBool(record[key])
      
      if (ref.kind === 'DI' || ref.kind === 'DO') {
        const index = ref.index
        const pending = pendingControls.get(index)
        
        // 1. 如果是 DI，真实状态永远实时更新（指示灯使用）
        if (ref.kind === 'DI') {
          throttleUpdate(`realDI${index}`, () => {
            realDiStates.value[index] = newValue
          })
        }
        
        // 2. 更新乐观状态
        if (pending) {
          if (newValue === pending.newState) {
            if (pending.optimisticTimer) clearTimeout(pending.optimisticTimer)
            if (pending.revertTimer) clearTimeout(pending.revertTimer)
            
            throttleUpdate(`IO${index}`, () => {
              doStates.value[index] = newValue
              diStates.value[index] = newValue
            })
            
            store.updateCommandStatus(pending.logId, 'success')
            pendingControls.delete(index)
          }
        } else {
          // 非 pending 状态下，正常更新乐观状态数字和按钮
          const target = ref.kind === 'DI' ? diStates : doStates
          if (target.value[index] !== newValue) {
            throttleUpdate(`${ref.kind}${index}`, () => {
              target.value[index] = newValue
            })
          }
        }
      }
    }
  }

  const onState = (state: string) => {
    if (state === 'error') console.error('[TurbineIO] MQTT 连接错误')
  }

  rcMqtt = new RcMqtt(String(ioConfig.value.deviceId), onData, onState)
  rcMqtt.connect()
}

const toggle = async (index: number) => {
  if (pendingControls.has(index)) return

  const newState = !doStates.value[index]
  const originalDOState = doStates.value[index]
  const originalDIState = diStates.value[index]
  const pointConfig = ioConfig.value.points[`DO${index}`]
  if (!pointConfig) {
    ElMessage.error(`DO${index} 点位未配置，无法下发`)
    return
  }

  const logId = store.addCommand(`下发 DO${index} 控制命令: ${newState ? 'ON' : 'OFF'}`, 'pending')

  const reject = (errorMsg: string) => {
    const pending = pendingControls.get(index)
    if (pending) {
      if (pending.optimisticTimer) clearTimeout(pending.optimisticTimer)
      if (pending.revertTimer) clearTimeout(pending.revertTimer)
    }
    doStates.value[index] = originalDOState
    diStates.value[index] = originalDIState
    realDiStates.value[index] = originalDIState
    store.updateCommandStatus(logId, 'failed')
    ElMessage.error(errorMsg)
    pendingControls.delete(index)
  }

  const delayMs = Math.floor(Math.random() * 201) + 200
  const optimisticTimer = setTimeout(() => {
    doStates.value[index] = newState
    diStates.value[index] = newState
    
    const revertTimer = setTimeout(() => {
      const pending = pendingControls.get(index)
      if (pending) reject(`DO${index} 控制命令超时未得到设备响应，状态已恢复`)
    }, 10000)

    pendingTimers.push(revertTimer)
    const currentPending = pendingControls.get(index)
    if (currentPending) currentPending.revertTimer = revertTimer
  }, delayMs)

  pendingTimers.push(optimisticTimer)
  pendingControls.set(index, { newState, originalDOState, originalDIState, logId, optimisticTimer, revertTimer: null })

  try {
    await upData({
      deviceId: ioConfig.value.deviceId,
      type: 'changePointValue',
      data: { key: pointConfig.key, value: newState ? 1 : 0, pointId: pointConfig.pointId, sxDeviceId: ioConfig.value.sxDeviceId },
    })
  } catch (error: any) {
    reject(`DO${index} 控制失败: ${error?.message || '未知错误'}`)
  }
}

// 清理 MQTT 连接与定时器
const cleanup = () => {
  // 清理全局待确认定时器
  pendingTimers.forEach((t) => clearTimeout(t))
  pendingTimers.length = 0

  // 清理 pendingControls 中的控制状态及定时器
  pendingControls.forEach((ctrl) => {
    if (ctrl.optimisticTimer) clearTimeout(ctrl.optimisticTimer)
    if (ctrl.revertTimer) clearTimeout(ctrl.revertTimer)
  })
  pendingControls.clear()

  updateThrottleTimers.forEach((t) => clearTimeout(t))
  updateThrottleTimers.clear()
  if (rcMqtt) {
    try {
      rcMqtt.disconnect()
    } catch (error) {
      console.error('[TurbineIO] MQTT 断开失败:', error)
    }
    rcMqtt = null
  }
}

onMounted(() => {
  initRcMqtt()
})

onBeforeUnmount(() => {
  cleanup()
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
