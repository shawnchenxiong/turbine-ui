<template>
  <div class="io-control-panel">
    <div class="panel-title">多能互补场景下高安全分布式采集计算装置研制与示范项目样机功能演示</div>
    <div class="io-grid">
      <!-- DI 输入指示灯 -->
      <div v-for="i in 8" :key="`di-${i-1}`" class="io-item">
        <div class="io-label">DI{{ i-1 }}</div>
        <div class="indicator" :class="{ active: diStates[i-1] }"></div>
        <div class="value-display">{{ diStates[i-1] ? '1' : '0' }}</div>
        <div class="do-label">DO{{ i-1 }}</div>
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
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { MonitorPointWs } from '@/api/monitorPointWs'
import { upData } from '@/api/device/deviceControl'
import { DEFAULT_IO_CONFIG, type IOPointConfig } from '../config/ioConfig'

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
        console.log(`[IO-Panel] DI${i} 收到数据:`, points, 'monitorId:', monitorId)
        if (points && points.length > 0) {
          const latestPoint = points[points.length - 1]
          const newValue = latestPoint.value === 1 || latestPoint.value === '1' || latestPoint.value === true
          console.log(`[IO-Panel] DI${i} 解析值:`, latestPoint.value, '→', newValue)

          // 节流更新：只有值真正变化时才更新
          if (diStates.value[i] !== newValue) {
            throttleUpdate(`DI${i}`, () => {
              diStates.value[i] = newValue
              console.log(`[IO-Panel] DI${i} 状态已更新:`, newValue)
            })
          }
        }
      }

      // 状态回调函数 - 减少日志输出
      const onState = (state: string) => {
        if (state === 'error') {
          console.error(`[IO-Panel] DI${i} 连接错误`)
        } else if (state === 'disconnected') {
          // 静默重连，不输出日志
          setTimeout(() => {
            const client = wsClients.get(pointKey)
            if (client) {
              client.connect()
            }
          }, 5000)
        }
      }

      const client = new MonitorPointWs(pointConfig.key, onData, onState, ioConfig.value.tenantId)
      client.connect()
      wsClients.set(pointKey, client)
      console.log(`[IO-Panel] DI${i} WebSocket 已初始化:`, {
        pointKey,
        key: pointConfig.key,
        pointId: pointConfig.pointId,
        tenantId: ioConfig.value.tenantId
      })
    } catch (error) {
      console.error(`[IO-Panel] DI${i} 初始化失败:`, error)
    }
  }

  // 订阅所有 DO 监控点（用于回显状态）
  for (let i = 0; i < 8; i++) {
    const pointKey = `DO${i}`
    const pointConfig = ioConfig.value.points[pointKey as keyof typeof ioConfig.value.points]

    try {
      // 数据回调函数 - 使用节流优化
      const onData = (points: any[], monitorId: string) => {
        if (points && points.length > 0) {
          const latestPoint = points[points.length - 1]
          const newValue = latestPoint.value === 1 || latestPoint.value === '1' || latestPoint.value === true

          // 节流更新：只有值真正变化时才更新
          if (doStates.value[i] !== newValue) {
            throttleUpdate(`DO${i}`, () => {
              doStates.value[i] = newValue
            })
          }
        }
      }

      // 状态回调函数 - 减少日志输出
      const onState = (state: string) => {
        if (state === 'error') {
          console.error(`[IO-Panel] DO${i} 连接错误`)
        } else if (state === 'disconnected') {
          // 静默重连，不输出日志
          setTimeout(() => {
            const client = wsClients.get(pointKey)
            if (client) {
              client.connect()
            }
          }, 5000)
        }
      }

      const client = new MonitorPointWs(pointConfig.key, onData, onState, ioConfig.value.tenantId)
      client.connect()
      wsClients.set(pointKey, client)
    } catch (error) {
      console.error(`[IO-Panel] DO${i} 初始化失败:`, error)
    }
  }
}

// 切换 DO 状态并发送控制命令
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
        sxDeviceId: ioConfig.value.sxDeviceId
      }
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
    console.error(`[IO-Panel] DO${index} 控制失败:`, error)
    ElMessage.error(`DO${index} 控制失败: ${error.message || '未知错误'}`)
  }
}

// 清理所有 WebSocket 连接
const cleanupWebSocketConnections = () => {
  // 清理所有节流定时器
  updateThrottleTimers.forEach((timer) => clearTimeout(timer))
  updateThrottleTimers.clear()

  // 断开所有 WebSocket 连接
  wsClients.forEach((client) => {
    try {
      client.disconnect()
    } catch (error) {
      console.error('[IO-Panel] WebSocket 断开失败:', error)
    }
  })
  wsClients.clear()
}

onMounted(() => {
  console.log('[IO-Panel] 初始化 IO 控制面板')
  initWebSocketConnections()
})

onBeforeUnmount(() => {
  console.log('[IO-Panel] 清理 IO 控制面板')
  cleanupWebSocketConnections()
})
</script>

<style lang="scss" scoped>
.io-control-panel {
  width: 100%;
  background: rgba(10, 25, 41, 0.8);
  /* 移除 backdrop-filter - 这是性能杀手 */
  border: 2px solid rgba(0, 212, 255, 0.3);
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
  /* 启用硬件加速 */
  will-change: auto;
  transform: translateZ(0);
}

.panel-title {
  font-size: 20px;
  font-weight: 600;
  color: #00d4ff;
  text-align: center;
  margin-bottom: 20px;
  /* 简化 text-shadow */
  text-shadow: 0 0 8px rgba(0, 212, 255, 0.4);
}

.io-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 15px;
  /* 优化渲染性能 */
  contain: layout style;
}

.io-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 15px 10px;
  background: rgba(0, 0, 0, 0.4);
  border-radius: 8px;
  border: 1px solid rgba(0, 212, 255, 0.2);
  /* 移除 transition - 减少重绘 */

  &:hover {
    border-color: rgba(0, 212, 255, 0.5);
    background: rgba(0, 0, 0, 0.6);
  }
}

.io-label,
.do-label {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  text-align: center;
}

.indicator {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(100, 100, 100, 0.8), rgba(60, 60, 60, 0.8));
  border: 3px solid rgba(150, 150, 150, 0.5);
  /* 简化 box-shadow */
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.5);
  /* 移除 transition，改用 transform 优化 */
  will-change: transform;

  &.active {
    background: radial-gradient(circle, rgba(0, 255, 136, 1), rgba(0, 200, 100, 0.8));
    border-color: rgba(0, 255, 136, 0.8);
    /* 简化发光效果 */
    box-shadow:
      inset 0 2px 5px rgba(0, 0, 0, 0.3),
      0 0 15px rgba(0, 255, 136, 0.5);
  }
}

.value-display {
  font-size: 18px;
  font-weight: 700;
  color: #00ff88;
  min-width: 30px;
  text-align: center;
  padding: 4px 8px;
  background: rgba(0, 0, 0, 0.5);
  border-radius: 4px;
  border: 1px solid rgba(0, 212, 255, 0.3);
}

.control-btn {
  width: 100%;
  padding: 8px 12px;
  font-size: 14px;
  font-weight: 600;
  color: white;
  background: linear-gradient(135deg, #ff4444, #cc0000);
  border: none;
  border-radius: 6px;
  cursor: pointer;
  /* 只对 transform 做过渡 - 性能最好 */
  transition: transform 0.2s ease;
  box-shadow: 0 2px 8px rgba(255, 68, 68, 0.3);
  /* 启用硬件加速 */
  will-change: transform;

  &:hover {
    transform: translateY(-2px);
  }

  &:active {
    transform: translateY(0);
  }

  &.active {
    background: linear-gradient(135deg, #00ff88, #00cc66);
    box-shadow: 0 2px 8px rgba(0, 255, 136, 0.3);

    &:hover {
      box-shadow: 0 4px 12px rgba(0, 255, 136, 0.5);
    }
  }
}
</style>
