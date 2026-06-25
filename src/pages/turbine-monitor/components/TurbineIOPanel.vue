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
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { RcMqtt } from '@/api/rcMqtt'
import { upData } from '@/api/device/deviceControl'
import { DEFAULT_IO_CONFIG, type IOPointConfig } from '@/pages/turbine/monitor/process-overview/config/ioConfig'
import { useTurbineStore } from '@/stores/turbine'

// IO 配置（演示设备 b5928122fe01137e 的 DI0-7 / DO0-7 点位）
const ioConfig = ref<IOPointConfig>(DEFAULT_IO_CONFIG)

const store = useTurbineStore()

// DI 状态（输入，只读，由 WebSocket 实时驱动 —— 指示灯与 0/1 数字）
const diStates = ref<boolean[]>(Array(8).fill(false))
// DO 状态（输出，按钮 ON/OFF 回显由 WebSocket 实时驱动）
const doStates = ref<boolean[]>(Array(8).fill(false))

// 回显协议（依据原项目 HAR 实测）：MQTT 订阅 rc/{deviceId}/realtime，
//   服务端推送 { "<pointKey>": <value>, ... }，这里按 pointKey 反查到对应的 DI/DO 索引。
type PointRef = { kind: 'DI' | 'DO'; index: number }
const pointKeyMap = new Map<string, PointRef>()
for (let i = 0; i < 8; i++) {
  const di = ioConfig.value.points[`DI${i}`]
  if (di) pointKeyMap.set(di.key, { kind: 'DI', index: i })
  const dO = ioConfig.value.points[`DO${i}`]
  if (dO) pointKeyMap.set(dO.key, { kind: 'DO', index: i })
}

// MQTT 组态实时数据客户端（单连接，覆盖 DI + DO 回显）
let rcMqtt: RcMqtt | null = null

// 节流：避免同一监控点短时间内频繁触发状态重绘
const updateThrottleTimers = new Map<string, ReturnType<typeof setTimeout>>()
const THROTTLE_DELAY = 200 // 200ms 节流延迟

const throttleUpdate = (key: string, updateFn: () => void) => {
  // 已有待执行的更新则跳过本次
  if (updateThrottleTimers.has(key)) return
  const timer = setTimeout(() => {
    updateFn()
    updateThrottleTimers.delete(key)
  }, THROTTLE_DELAY)
  updateThrottleTimers.set(key, timer)
}

// 命令相关定时器（等待 MQTT 回显）
const pendingTimers: ReturnType<typeof setTimeout>[] = []
// 设备执行可能较慢：超过该时长仍未回显时仅作友好提示，不改变状态（回显到达即成功）
const COMMAND_SOFT_WARN = 8000 // 8s

// 正在等待回显的 DO 索引，避免同一 DO 重复下发
const pendingDO = new Set<number>()

// 把 WebSocket 推送的值解析为布尔状态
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

// 初始化 MQTT 组态实时数据（DI/DO 回显）
const initRcMqtt = () => {
  // 数据回调：把 { pointKey: value } 反查到 DI/DO 索引后更新对应状态
  const onData = (record: Record<string, number | string | boolean>) => {
    for (const key in record) {
      const ref = pointKeyMap.get(key)
      if (!ref) continue
      const newValue = parseBool(record[key])
      const target = ref.kind === 'DI' ? diStates : doStates
      // 仅当值真正变化时才（节流）更新
      if (target.value[ref.index] !== newValue) {
        throttleUpdate(`${ref.kind}${ref.index}`, () => {
          target.value[ref.index] = newValue
        })
      }
    }
  }

  // 状态回调：出错记日志（断线重连由 mqtt.js 内部自动处理）
  const onState = (state: string) => {
    if (state === 'error') {
      console.error('[TurbineIO] MQTT 连接错误')
    }
  }

  rcMqtt = new RcMqtt(String(ioConfig.value.deviceId), onData, onState)
  rcMqtt.connect()
}

// 切换 DO：真实下发 upData 命令，等待 MQTT 回显后再更新状态/命令历史
const toggle = async (index: number) => {
  // 同一 DO 已有命令在等待回显，忽略重复点击
  if (pendingDO.has(index)) return

  const newState = !doStates.value[index]
  const pointKey = `DO${index}`
  const pointConfig = ioConfig.value.points[pointKey]
  if (!pointConfig) {
    ElMessage.error(`DO${index} 点位未配置，无法下发`)
    return
  }

  pendingDO.add(index)
  const commandText = `下发 DO${index} 控制命令: ${newState ? 'ON' : 'OFF'}`
  const logId = store.addCommand(commandText, 'pending')

  let done = false
  let stopWatch: (() => void) | null = null
  let softWarnTimer: ReturnType<typeof setTimeout> | null = null

  // 收尾：更新命令状态并清理 watch/定时器/待确认标记
  const finish = (
    status: 'success' | 'failed',
    msg?: { type: 'warning' | 'error'; text: string }
  ) => {
    if (done) return
    done = true
    stopWatch?.()
    if (softWarnTimer) clearTimeout(softWarnTimer)
    pendingDO.delete(index)
    store.updateCommandStatus(logId, status)
    if (msg) {
      if (msg.type === 'warning') ElMessage.warning(msg.text)
      else ElMessage.error(msg.text)
    }
  }

  // 监听 DO 回显：值变为 newState 即视为设备已执行 → 已完成
  // 不设硬超时——设备执行 / MQTT 推送有固有延迟，回显到达即成功，避免被误判为失败
  stopWatch = watch(
    () => doStates.value[index],
    (val) => {
      if (val === newState) finish('success')
    }
  )

  // 设备响应较慢时仅作友好提示，状态保持「已下发」，继续等待回显
  softWarnTimer = setTimeout(() => {
    if (!done) {
      ElMessage.warning(`DO${index} 设备响应较慢，请以实际状态为准`)
    }
  }, COMMAND_SOFT_WARN)
  pendingTimers.push(softWarnTimer)

  try {
    // 下发 DO 控制命令（参考 deviceControl.upData 的请求格式）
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
    // 不做乐观更新，等待 MQTT 回显真实状态
    ElMessage.success(`DO${index} 命令已下发，等待设备响应...`)
  } catch (error: any) {
    // 下发本身失败（接口异常）：立即结束等待，标记失败
    finish('failed', {
      type: 'error',
      text: `DO${index} 控制失败: ${error?.message || '未知错误'}`,
    })
  }
}

// 清理 MQTT 连接与定时器
const cleanup = () => {
  pendingTimers.forEach((t) => clearTimeout(t))
  pendingTimers.length = 0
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
