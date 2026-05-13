<template>
  <LayoutPanel>
    <div ref="chartContainer" class="trend-chart-container"></div>
  </LayoutPanel>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import LayoutPanel from './TurbinePanel.vue'
import * as echarts from 'echarts'
import mqtt from '@/components/editor/js/utils/mqtt.js'

const chartContainer = ref<HTMLDivElement>()
let chartInstance: echarts.ECharts | null = null
let realtimeBuffer: Record<string, Array<[number, number]>> = {}
let updateTimer: number | null = null
let mqttClient: any = null

// 配置参数
const CHART_TITLE = 'CMS振动及声发射'
const MQTT_TOPIC = 'demo/scada/out'
const TIME_WINDOW = 10000 // 10秒
const UPDATE_INTERVAL = 1000 // 1秒更新一次图表

// MQTT配置（从环境变量读取）
const MQTT_CONFIG = {
  url: import.meta.env.VITE_APP_RC_MQTT_URL || 'ws://192.168.10.180:8084/mqtt',
  username: import.meta.env.VITE_APP_RC_MQTT_USERNAME || 'swkj',
  password: import.meta.env.VITE_APP_RC_MQTT_PASSWORD || 'swkj123_@CT',
}

// 初始化图表
const initChart = () => {
  if (!chartContainer.value) return

  chartInstance = echarts.init(chartContainer.value)

  const option: echarts.EChartsOption = {
    title: {
      text: CHART_TITLE,
      left: 'center',
      top: 10,
      textStyle: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: 'bold',
      },
    },
    backgroundColor: 'transparent',
    grid: {
      left: '8%',
      right: '5%',
      top: '20%',
      bottom: '15%',
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(40, 42, 54, 0.95)',
      borderColor: '#6272a4',
      borderWidth: 1,
      textStyle: {
        color: '#f8f8f2',
      },
      axisPointer: {
        type: 'cross',
        label: {
          backgroundColor: '#6272a4',
        },
      },
    },
    legend: {
      top: 40,
      right: 20,
      textStyle: {
        color: '#fff',
      },
    },
    xAxis: {
      type: 'time',
      boundaryGap: false,
      axisLine: {
        lineStyle: {
          color: '#6272a4',
        },
      },
      axisLabel: {
        color: '#f8f8f2',
        formatter: (value: number) => {
          const date = new Date(value)
          return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`
        },
      },
      splitLine: {
        show: true,
        lineStyle: {
          color: 'rgba(98, 114, 164, 0.1)',
          type: 'dashed',
        },
      },
    },
    yAxis: {
      type: 'value',
      axisLine: {
        lineStyle: {
          color: '#6272a4',
        },
      },
      axisLabel: {
        color: '#f8f8f2',
      },
      splitLine: {
        lineStyle: {
          color: 'rgba(98, 114, 164, 0.1)',
          type: 'dashed',
        },
      },
    },
    series: [],
  }

  chartInstance.setOption(option)

  // 初始化缓冲区
  realtimeBuffer = {}

  // 连接MQTT
  connectMQTT()

  // 启动定时更新
  startUpdate()
}

// 连接MQTT
const connectMQTT = () => {
  console.log('[TrendChart] 连接MQTT:', MQTT_CONFIG.url)

  try {
    mqttClient = mqtt.connect(MQTT_CONFIG.url, {
      username: MQTT_CONFIG.username,
      password: MQTT_CONFIG.password,
      clientId: `turbine_trend_${Math.random().toString(16).substr(2, 8)}`,
      clean: true,
      reconnectPeriod: 5000,
    })

    mqttClient.on('connect', () => {
      console.log('[TrendChart] MQTT连接成功')
      mqttClient.subscribe(MQTT_TOPIC, (err: any) => {
        if (err) {
          console.error('[TrendChart] 订阅失败:', err)
        } else {
          console.log('[TrendChart] 订阅成功:', MQTT_TOPIC)
        }
      })
    })

    mqttClient.on('message', (topic: string, message: Buffer) => {
      handleMQTTMessage(topic, message.toString())
    })

    mqttClient.on('error', (err: any) => {
      console.error('[TrendChart] MQTT错误:', err)
    })

    mqttClient.on('close', () => {
      console.log('[TrendChart] MQTT连接关闭')
    })
  } catch (error) {
    console.error('[TrendChart] MQTT连接失败:', error)
  }
}

// 处理MQTT消息
const handleMQTTMessage = (topic: string, message: string) => {
  console.log('[TrendChart] 收到消息:', topic, message)

  try {
    const data = JSON.parse(message)
    const timestamp = Date.now()

    // 检查数据格式：{"AO0": [values], "AO1": [values], ...}
    if (typeof data === 'object' && data !== null) {
      for (const key in data) {
        if (Array.isArray(data[key])) {
          // 数组格式：每个键对应一个数据数组
          const values = data[key]
          const fullTopic = `${topic}/${key}`

          if (!realtimeBuffer[fullTopic]) {
            realtimeBuffer[fullTopic] = []
          }

          // 为数组中的每个值分配时间戳
          values.forEach((value: number, index: number) => {
            const pointTimestamp = timestamp + index * 10 // 每个点间隔10ms
            realtimeBuffer[fullTopic].push([pointTimestamp, parseFloat(value)])
          })
        } else if (typeof data[key] === 'number') {
          // 单值格式：{"AO0": 123.45, "AO1": 67.89}
          const fullTopic = `${topic}/${key}`

          if (!realtimeBuffer[fullTopic]) {
            realtimeBuffer[fullTopic] = []
          }

          realtimeBuffer[fullTopic].push([timestamp, parseFloat(data[key])])
        }
      }
    }
  } catch (error) {
    console.error('[TrendChart] 解析消息失败:', error)
  }
}

// 启动定时更新
const startUpdate = () => {
  updateTimer = window.setInterval(() => {
    updateChart()
  }, UPDATE_INTERVAL)
}

// 更新图表
const updateChart = () => {
  if (!chartInstance) return

  const now = Date.now()
  const windowStart = now - TIME_WINDOW

  // 清理超出时间窗口的数据
  Object.keys(realtimeBuffer).forEach((topic) => {
    realtimeBuffer[topic] = realtimeBuffer[topic].filter((point) => point[0] >= windowStart)
  })

  // 构建系列数据
  const series: any[] = []
  const colors = ['#50fa7b', '#8be9fd', '#ff79c6', '#ffb86c', '#bd93f9']
  let colorIndex = 0

  Object.keys(realtimeBuffer).forEach((topic) => {
    const data = realtimeBuffer[topic]
    if (data.length > 0) {
      // 从topic中提取显示名称（如 demo/scada/out/AO0 -> AO0）
      const parts = topic.split('/')
      const name = parts[parts.length - 1]

      series.push({
        name: name,
        type: 'line',
        smooth: true,
        symbol: 'none',
        sampling: 'lttb',
        lineStyle: {
          color: colors[colorIndex % colors.length],
          width: 2,
        },
        data: data,
      })

      colorIndex++
    }
  })

  chartInstance.setOption({
    series: series,
  })
}

// 清理资源
const cleanup = () => {
  if (updateTimer !== null) {
    clearInterval(updateTimer)
    updateTimer = null
  }

  if (mqttClient) {
    mqttClient.end()
    mqttClient = null
  }

  if (chartInstance) {
    chartInstance.dispose()
    chartInstance = null
  }
}

onMounted(() => {
  setTimeout(() => {
    initChart()
  }, 100)
})

onBeforeUnmount(() => {
  cleanup()
})
</script>

<style lang="scss" scoped>
.trend-chart-container {
  width: 100%;
  height: 100%;
  min-height: 300px;
}
</style>
