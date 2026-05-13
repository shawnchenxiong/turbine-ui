<template>
  <div class="turbine-io-panel">
    <!-- 第一排：DI0-DI3 / DO0-DO3 -->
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
              @click="toggleDO(i-1)"
            >
              {{ doStates[i-1] ? 'ON' : 'OFF' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 第二排：DI4-DI7 / DO4-DO7 -->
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
              @click="toggleDO(i+3)"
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
import { MonitorPointWs } from '@/api/monitorPointWs'
import { upData } from '@/api/device/deviceControl'
import { DEFAULT_IO_CONFIG, type IOPointConfig } from '@/pages/turbine/monitor/process-overview/config/ioConfig'

// 使用配置文件中的配置
const ioConfig = ref<IOPointConfig>(DEFAULT_IO_CONFIG)

// DI 状态（输入，只读）
const diStates = ref<boolean[]>(Array(8).fill(false))

// DO 状态（输出，可控制）
const doStates = ref<boolean[]>(Array(8).fill(false))

// WebSocket 客户端映射
const wsClients = new Map<string, MonitorPointWs>()

// 节流控制：防止频繁更新
const updateThrottleTimers = new Map<string, ReturnType<typeof setTimeout>>()
const THROTTLE_DELAY = 200 // 200ms 节流延迟

// 节流更新函数
const throttleUpdate = (key: string, updateFn: () => void) => {
  const existingTimer = updateThrottleTimers.get(key)
  if (existingTimer) {
    return // 如果已有待执行的更新，跳过本次
  }

  const timer = setTimeout(() => {
    updateFn()
    updateThrottleTimers.delete(key)
  }, THROTTLE_DELAY)

  updateThrottleTimers.set(key, timer)
}

// 初始化 WebSocket 连接，订阅所有 DI 和 DO 状态
const initWebSocketConnections = () => {
  // 订阅所有 DI 监控点
  for (let i = 0; i < 8; i++) {
    const pointKey = `DI${i}`
    const pointConfig = ioConfig.value.points[pointKey as keyof typeof ioConfig.value.points]

    try {
      // 数据回调函数 - 使用节流优化
      const onData = (points: any[], monitorId: string) => {
        if (points && points.length > 0) {
          const latestPoint = points[points.length - 1]
          const newValue = latestPoint.value === 1 || latestPoint.value === '1' || latestPoint.value === true

          // 节流更新：只有值真正变化时才更新
          if (diStates.value[i] !== newValue) {
            throttleUpdate(`DI${i}`, () => {
              diStates.value[i] = newValue
            })
          }
        }
      }

      // 状态回调函数 - 自动重连
      const onState = (state: string) => {
        if (state === 'disconnected') {
          setTimeout(() => {
            const client = wsClients.get(pointKey)
            if (client) {
              client.connect()
            }
          }, 5000)
        }
      }

      // 创建 WebSocket 客户端
      const client = new MonitorPointWs(
        pointConfig.key,
        onData,
        onState,
        pointConfig.tenantId
      )

      wsClients.set(pointKey, client)
    } catch (error) {
      console.error(`[TurbineIO] DI${i} 初始化失败:`, error)
    }
  }

  // 订阅所有 DO 监控点
  for (let i = 0; i < 8; i++) {
    const pointKey = `DO${i}`
    const pointConfig = ioConfig.value.points[pointKey as keyof typeof ioConfig.value.points]

    try {
      const onData = (points: any[], monitorId: string) => {
        if (points && points.length > 0) {
          const latestPoint = points[points.length - 1]
          const newValue = latestPoint.value === 1 || latestPoint.value === '1' || latestPoint.value === true

          if (doStates.value[i] !== newValue) {
            throttleUpdate(`DO${i}`, () => {
              doStates.value[i] = newValue
            })
          }
        }
      }

      const onState = (state: string) => {
        if (state === 'disconnected') {
          setTimeout(() => {
            const client = wsClients.get(pointKey)
            if (client) {
              client.connect()
            }
          }, 5000)
        }
      }

      const client = new MonitorPointWs(
        pointConfig.key,
        onData,
        onState,
        pointConfig.tenantId
      )

      wsClients.set(pointKey, client)
    } catch (error) {
      console.error(`[TurbineIO] DO${i} 初始化失败:`, error)
    }
  }
}

// 切换 DO 状态
const toggleDO = async (index: number) => {
  const newState = !doStates.value[index]
  const pointKey = `DO${index}`
  const pointConfig = ioConfig.value.points[pointKey as keyof typeof ioConfig.value.points]

  try {
    // 发送控制命令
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

    // 不进行乐观更新，等待 WebSocket 回显真实状态
    ElMessage.success(`✅ DO${index} 命令已下发，等待设备响应...`)

    // 可选：设置一个超时检查，如果3秒后状态还没更新，提示用户
    setTimeout(() => {
      if (doStates.value[index] !== newState) {
        ElMessage.warning(`DO${index} 设备响应延迟，请检查实际状态`)
      }
    }, 3000)
  } catch (error: any) {
    console.error(`[TurbineIO] DO${index} 控制失败:`, error)
    ElMessage.error(`操作失败，${error.message || '未知错误'}`)
  }
}

// 组件挂载时初始化
onMounted(() => {
  initWebSocketConnections()
})

// 组件卸载时清理
onBeforeUnmount(() => {
  // 清理所有节流定时器
  updateThrottleTimers.forEach((timer) => clearTimeout(timer))
  updateThrottleTimers.clear()

  // 断开所有 WebSocket 连接
  wsClients.forEach((client) => {
    client.disconnect()
  })
  wsClients.clear()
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
