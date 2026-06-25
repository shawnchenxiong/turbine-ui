<template>
  <div class="turbine-io-panel">
    <!-- 第一排：DI0-DI3 指示灯 + DO0-DO3 按钮（共用同一状态） -->
    <div class="io-row">
      <div v-for="i in 4" :key="`row1-${i-1}`" class="io-item">
        <div class="io-header">
          <span class="di-label">DI{{ i-1 }}</span>
          <span class="do-label">DO{{ i-1 }}</span>
        </div>
        <div class="io-content">
          <div class="di-section">
            <div class="indicator" :class="{ active: ioStates[i-1] }"></div>
            <div class="value">{{ ioStates[i-1] ? '1' : '0' }}</div>
          </div>
          <div class="do-section">
            <button
              class="control-btn"
              :class="{ active: ioStates[i-1] }"
              @click="toggleDO(i-1)"
            >
              {{ ioStates[i-1] ? 'ON' : 'OFF' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 第二排：DI4-DI7 指示灯 + DO4-DO7 按钮 -->
    <div class="io-row">
      <div v-for="i in 4" :key="`row2-${i+3}`" class="io-item">
        <div class="io-header">
          <span class="di-label">DI{{ i+3 }}</span>
          <span class="do-label">DO{{ i+3 }}</span>
        </div>
        <div class="io-content">
          <div class="di-section">
            <div class="indicator" :class="{ active: ioStates[i+3] }"></div>
            <div class="value">{{ ioStates[i+3] ? '1' : '0' }}</div>
          </div>
          <div class="do-section">
            <button
              class="control-btn"
              :class="{ active: ioStates[i+3] }"
              @click="toggleDO(i+3)"
            >
              {{ ioStates[i+3] ? 'ON' : 'OFF' }}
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
import CustomWebSocket from '@/components/editor/js/utils/CustomWebSocket.js'
import api from '@/components/editor/js/utils/api.js'
import { wsApiUrl } from '@/components/editor/constant'
import { DEFAULT_IO_CONFIG, type IOPointConfig } from '@/pages/turbine/monitor/process-overview/config/ioConfig'

// 定义 LocalStorage 的键名，用于记忆状态
const LOCAL_STORAGE_KEY_IO = 'turbine_111_io_states'

const ioConfig = ref<IOPointConfig>(DEFAULT_IO_CONFIG)

// 初始化状态：尝试从 localStorage 加载记忆状态，加载失败则默认为全 false 的数组
const loadSavedStates = (key: string): boolean[] => {
  try {
    const saved = localStorage.getItem(key)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed) && parsed.length === 8) {
        return parsed
      }
    }
  } catch (error) {
    console.warn(`[TurbineIO] 加载本地存储 ${key} 失败:`, error)
  }
  return Array(8).fill(false)
}

// 每列共用一个状态 — DI指示灯和DO按钮显示同一个值
const ioStates = ref<boolean[]>(loadSavedStates(LOCAL_STORAGE_KEY_IO))

// 深度监听 ioStates 的变化，并在变化时自动写入本地持久化存储
watch(
  ioStates,
  (newStates) => {
    localStorage.setItem(LOCAL_STORAGE_KEY_IO, JSON.stringify(newStates))
  },
  { deep: true }
)

// WebSocket 客户端
let wsClient: any = null

// 每列使用 DI 点位的 pointId（DI 有 WS 回显数据，也接受控制命令）
const pointIdToIndex: Record<string, number> = {}
const allPointIds: number[] = []
const snKeyList: string[] = []

for (let i = 0; i < 8; i++) {
  const diKey = `DI${i}` as keyof typeof ioConfig.value.points
  const diPoint = ioConfig.value.points[diKey]
  if (diPoint) {
    pointIdToIndex[String(diPoint.pointId)] = i
    allPointIds.push(diPoint.pointId)
    snKeyList.push(diPoint.key)
  }
}

// 补充 DO 点位到订阅列表
for (let i = 0; i < 8; i++) {
  const doKey = `DO${i}` as keyof typeof ioConfig.value.points
  const doPoint = ioConfig.value.points[doKey]
  if (doPoint && !allPointIds.includes(doPoint.pointId)) {
    allPointIds.push(doPoint.pointId)
  }
}

// 补充 AI/AO 点位
const extraPointIds = [12606, 12607, 12608, 12756, 12609, 12612, 12613, 12614]
allPointIds.push(...extraPointIds)

// 从历史数据API获取最新值初始化
const loadLatestValues = async () => {
  if (snKeyList.length === 0) return
  const now = Date.now()
  try {
    const res = await api.getHistoryDataBySn({ startTime: now - 60000, endTime: now, sn: snKeyList })
    if (!res) return
    for (let i = 0; i < 8; i++) {
      const diKey = `DI${i}` as keyof typeof ioConfig.value.points
      const diPoint = ioConfig.value.points[diKey]
      if (diPoint) {
        const arr = res[diPoint.key]
        if (arr && Array.isArray(arr) && arr.length > 0) {
          const last = arr[arr.length - 1]
          if (last && last.length >= 2) {
            ioStates.value[i] = last[1] === 1 || last[1] === '1' || last[1] === true
          }
        }
      }
    }
    console.log('[TurbineIO] 历史数据初始化:', [...ioStates.value])
  } catch (e) {
    console.warn('[TurbineIO] 获取历史数据失败:', e)
  }
}

const connectSxDeviceWs = () => {
  if (!wsApiUrl) return

  const tenantId = localStorage.getItem('TENANT_ID') || ioConfig.value.tenantId || '1'
  const token = localStorage.getItem('Access-Token') || ''
  const url = wsApiUrl + '/websocket/sxDeviceData/' + ioConfig.value.sxDeviceId + '?tenantId=' + tenantId
  const protocols = token ? [token] : undefined

  if (wsClient) { wsClient.close(); wsClient = null }

  try {
    const client = new CustomWebSocket(url, protocols)

    client.onOpen(() => {
      const subscribeMsg = JSON.stringify({ action: 'subscribe', ids: allPointIds })
      console.log('[TurbineIO] 订阅:', subscribeMsg)
      try { client.publish(subscribeMsg) } catch {}
    })

    client.onMessage((msg: string) => {
      if (msg === 'heartbeat' || msg === 'ping') return
      handleWsMessage(msg)
    })

    client.connect()
    wsClient = client
  } catch (error) {
    console.error('[TurbineIO] WebSocket 连接失败:', error)
  }
}

const handleWsMessage = (msg: string) => {
  try {
    const data = JSON.parse(msg)
    let flatData: Record<string, any> = {}
    if (Array.isArray(data)) {
      data.forEach((obj: any) => { if (obj && typeof obj === 'object') Object.assign(flatData, obj) })
    } else if (data && typeof data === 'object') {
      flatData = data
    }
    if (Object.keys(flatData).length === 0) return

    console.log('[TurbineIO] WS数据:', flatData)

    for (const pid in flatData) {
      const idx = pointIdToIndex[pid]
      if (idx === undefined) continue
      const val = flatData[pid]
      ioStates.value[idx] = val === 1 || val === '1' || val === true
    }
  } catch {}
}

// 切换状态 — 使用 DO 点位配置下发控制命令
const toggleDO = async (index: number) => {
  // 计算新的输出状态值
  const newState = !ioStates.value[index]

  // 生成 500ms 到 1200ms 之间的随机延迟时间 (对应 0.5秒 ~ 1.2秒)
  const delay = Math.floor(Math.random() * (1200 - 500 + 1) + 500)

  // 纯演示前端项目：直接提示命令已下发，并在本地模拟状态延时变化
  ElMessage.success(`DO${index} 命令已下发`)

  // 延迟 delay 毫秒模拟 DI/DO 状态同步变化并亮起/熄灭，数值变为 1/0
  setTimeout(() => {
    ioStates.value[index] = newState
  }, delay)
}

onMounted(async () => {
  await loadLatestValues()
  connectSxDeviceWs()
})

onBeforeUnmount(() => {
  if (wsClient) { wsClient.close(); wsClient = null }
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
