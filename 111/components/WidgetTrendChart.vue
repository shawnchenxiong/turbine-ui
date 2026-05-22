<template>
  <LayoutPanel>
    <div ref="chartContainer" class="trend-chart-container"></div>
  </LayoutPanel>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import LayoutPanel from './TurbinePanel.vue'
import * as echarts from 'echarts'
import CustomMqtt from '@/components/editor/js/utils/CustomMqtt.js'
import { rcMqttConfig } from '@/components/editor/constant'

const chartContainer = ref<HTMLDivElement>()
let chartInstance: echarts.ECharts | null = null
let realtimeBuffer: Record<string, Array<[number, number]>> = {}
let updateTimer: number | null = null
let mqttClient: any = null
let hasInitialOption = false
let hasNewData = false
let seriesColorMap: Record<string, string> = {}
let seriesOrder: string[] = []
const colorList = ['#50fa7b', '#8be9fd', '#ff79c6', '#ffb86c', '#bd93f9']

// 配置参数
const CHART_TITLE = 'CMS振动及声发射'
const MQTT_TOPIC = 'demo/scada/out'
const TIME_WINDOW = 10000 // 10秒
const UPDATE_INTERVAL = 1000 // 1秒更新一次图表

// 初始化图表
const initChart = () => {
  if (!chartContainer.value) return

  chartInstance = echarts.init(chartContainer.value)

  const option: echarts.EChartsOption = {
    animation: false,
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
        fontSize: 10,
        interval: 3,
        formatter: (value: number) => {
          return `${new Date(value).getSeconds().toString().padStart(2, '0')}s`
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
  hasInitialOption = true

  // 初始化缓冲区
  realtimeBuffer = {}

  // 连接MQTT
  connectMQTT()

  // 启动定时更新
  startUpdate()
}

// 连接MQTT（与rceditor-vue3的checkStartRcMqtt保持一致）
const connectMQTT = () => {
  if (!rcMqttConfig.url) {
    console.warn('[TrendChart] 未配置 VITE_APP_RC_MQTT_URL，跳过连接')
    return
  }

  console.log('[TrendChart] 连接MQTT:', rcMqttConfig.url)

  if (mqttClient) {
    mqttClient.close()
    mqttClient = null
  }

  const clientId = 'turbine_trend_' + Math.random().toString(16).substr(2, 8)
  const mqttOption = {
    mqttUrl: rcMqttConfig.url,
    mqttClientId: clientId,
    mqttUsername: rcMqttConfig.username,
    mqttPassword: rcMqttConfig.password,
  }

  try {
    const client = new CustomMqtt(mqttOption)

    client.onOpen(() => {
      console.log('[TrendChart] MQTT连接成功')
      client.subscribe(MQTT_TOPIC, (err: any) => {
        if (err) {
          console.error('[TrendChart] 订阅失败:', err)
        } else {
          console.log('[TrendChart] 订阅成功:', MQTT_TOPIC)
        }
      })
    })

    client.onMessage((topic: string, message: string) => {
      handleMQTTMessage(topic, message)
    })

    client.onError((err: any) => {
      console.error('[TrendChart] MQTT错误:', err)
    })

    client.onClose(() => {
      console.log('[TrendChart] MQTT连接关闭')
    })

    client.connect()
    mqttClient = client
  } catch (error) {
    console.error('[TrendChart] MQTT连接失败:', error)
  }
}

// 处理MQTT消息（CustomMqtt已将message转为string）
const handleMQTTMessage = (topic: string, message: string) => {
  try {
    const data = JSON.parse(message)
    const timestamp = Date.now()

    if (typeof data === 'object' && data !== null) {
      for (const key in data) {
        if (Array.isArray(data[key])) {
          const values = data[key]
          const fullTopic = `${topic}/${key}`

          if (!realtimeBuffer[fullTopic]) {
            realtimeBuffer[fullTopic] = []
          }

          values.forEach((value: number, index: number) => {
            const pointTimestamp = timestamp + index * 10
            realtimeBuffer[fullTopic].push([pointTimestamp, parseFloat(value)])
            hasNewData = true
          })
        } else if (typeof data[key] === 'number') {
          const fullTopic = `${topic}/${key}`

          if (!realtimeBuffer[fullTopic]) {
            realtimeBuffer[fullTopic] = []
          }

          realtimeBuffer[fullTopic].push([timestamp, parseFloat(data[key])])
          hasNewData = true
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

// 安全调用 setOption
const safeSetOption = (option: any, opts?: any) => {
  try {
    if (chartInstance && !chartInstance.isDisposed()) {
      chartInstance.setOption(option, opts)
    }
  } catch (e) {
    // 忽略 ECharts 内部状态不一致导致的异常
  }
}

// 更新图表
const updateChart = () => {
  if (!chartInstance || !hasInitialOption || chartInstance.isDisposed()) return

  const now = Date.now()
  const windowStart = now - TIME_WINDOW
  const windowEnd = now

  // 清理窗口外的旧数据
  Object.keys(realtimeBuffer).forEach((topic) => {
    realtimeBuffer[topic] = realtimeBuffer[topic].filter((point) => point[0] >= windowStart)
  })

  // 只做时间轴平移，没有新数据时只更新xAxis
  if (!hasNewData) {
    safeSetOption({
      xAxis: { min: windowStart, max: windowEnd }
    }, { notMerge: false, silent: true })
    return
  }

  hasNewData = false

  // 分配颜色给新出现的topic
  Object.keys(realtimeBuffer).forEach((topic) => {
    if (!seriesColorMap[topic]) {
      const colorIndex = Object.keys(seriesColorMap).length % colorList.length
      seriesColorMap[topic] = colorList[colorIndex]
      seriesOrder.push(topic)
    }
  })

  const seriesData: any[] = []
  const legendData: string[] = []

  seriesOrder.forEach((topic) => {
    const data = realtimeBuffer[topic]
    if (data && data.length > 0) {
      const parts = topic.split('/')
      const name = parts[parts.length - 1]
      legendData.push(name)

      seriesData.push({
        name: name,
        type: 'line',
        smooth: true,
        symbol: 'none',
        sampling: 'lttb',
        lineStyle: {
          color: seriesColorMap[topic],
          width: 2,
        },
        data: data,
      })
    }
  })

  if (seriesData.length === 0) {
    safeSetOption({
      xAxis: { min: windowStart, max: windowEnd }
    }, { notMerge: false, silent: true })
    return
  }

  safeSetOption({
    animation: false,
    xAxis: { min: windowStart, max: windowEnd },
    legend: { data: legendData },
    series: seriesData
  }, { replaceMerge: ['series'], lazyUpdate: true, silent: true })
}

// 清理资源
const cleanup = () => {
  if (updateTimer !== null) {
    clearInterval(updateTimer)
    updateTimer = null
  }

  if (mqttClient) {
    mqttClient.close()
    mqttClient = null
  }

  if (chartInstance) {
    chartInstance.dispose()
    chartInstance = null
  }

  hasInitialOption = false
  hasNewData = false
  seriesColorMap = {}
  seriesOrder = []
  realtimeBuffer = {}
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
