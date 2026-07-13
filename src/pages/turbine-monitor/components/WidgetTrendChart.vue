<template>
  <LayoutPanel>
    <!-- 小图表，点击打开放大视图 -->
    <div
      ref="chartContainer"
      class="trend-chart-container"
      @click="showModal = true"
      title="点击查看详细趋势并进行局部放大"
    ></div>

    <!-- 局部放大自定义玻璃微晶弹窗遮罩 -->
    <Transition name="fade">
      <div v-if="showModal" class="modal-mask" @click.self="closeModal">
        <div class="modal-wrapper animate animate__zoomIn">
          <div class="modal-header">
            <span class="modal-title">
              <i class="fa-solid fa-chart-line title-icon"></i>
              CMS振动及声发射 - 详细趋势与局部缩放分析
            </span>
            <div class="modal-controls">
              <!-- 实时更新 / 暂停分析 切换控制 -->
              <button
                class="control-btn"
                :class="{ paused: !isLive }"
                @click="isLive = !isLive"
              >
                <i :class="isLive ? 'fa-solid fa-pause' : 'fa-solid fa-play'"></i>
                {{ isLive ? '实时更新中 (点击暂停)' : '已暂停分析 (点击恢复)' }}
              </button>
              <!-- 关闭按钮 -->
              <button class="close-btn" @click="closeModal">&times;</button>
            </div>
          </div>
          <div class="modal-body">
            <div ref="modalChartContainer" class="modal-chart-container"></div>
            <!-- 说明提示 -->
            <div class="modal-footer-tips">
              <i class="fa-solid fa-circle-info info-icon"></i>
              <span>提示：在图表内**滚动鼠标滚轮**或在下方**左右拖拽选框**可进行局部精细放大和视窗移动。点击“恢复实时更新”可重新跟踪最新动态。</span>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </LayoutPanel>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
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

// 弹窗局部放大相关状态
const showModal = ref(false)
const isLive = ref(true)
const modalChartContainer = ref<HTMLDivElement>()
let modalChartInstance: echarts.ECharts | null = null

// 配置参数
const CHART_TITLE = 'CMS振动及声发射'
const MQTT_TOPIC = 'demo/scada/out'
const TIME_WINDOW = 60000 // 缓存历史数据窗口为60秒，为局部放大提供足够的滑动空间
const UPDATE_INTERVAL = 1000 // 1秒更新一次曲线数据（series）
const SMALL_WINDOW = 10000 // 小图表展示最近 10 秒

// 时间轴均匀平移：用 requestAnimationFrame 按「真实时间」连续移动坐标轴，
// 避免每收到一个 MQTT 包就离散跳跃，实现按时间均匀平移。
let axisRafId: number | null = null
let lastAxisTs = 0

/**
 * Tooltip 自定义 formatter：按「时间窗口」聚合同一时刻所有曲线的高频采样，
 * 展示窗口内的统计量（当前/均值/峰值/谷值/样本数），既不丢失振动幅度细节，
 * 又避免把上百个原始采样点全部铺开造成冗杂。
 *
 * 数据特性：每秒 5 包 × 每包 20 个采样 = 100 点/秒，点间隔约 10ms。
 * 因此在 hover 时刻取 ±50ms（约 10 个采样）作为一个分析窗口。
 */
const TOOLTIP_HALF_WINDOW = 50 // hover 时刻前后各 50ms，共 100ms 窗口
const fmt = (v: number) => (Number.isFinite(v) ? v.toFixed(6) : '--')
const buildTooltipFormatter = () => {
  return (params: any) => {
    if (!Array.isArray(params) || params.length === 0) return ''
    const hoverTs = typeof params[0].axisValue === 'number'
      ? params[0].axisValue
      : new Date(params[0].axisValue).getTime()

    const winStart = hoverTs - TOOLTIP_HALF_WINDOW
    const winEnd = hoverTs + TOOLTIP_HALF_WINDOW

    const lines: string[] = []
    let nearestTs: number | null = null

    seriesOrder.forEach((topic) => {
      const data = realtimeBuffer[topic]
      if (!data || data.length === 0) return

      // 二分定位窗口左端，向后扫描收集窗口内的点
      let lo = 0
      let hi = data.length - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (data[mid][0] < winStart) lo = mid + 1
        else hi = mid
      }

      let sum = 0
      let min = Infinity
      let max = -Infinity
      let count = 0
      let cur = NaN // 离 hoverTs 最近的采样值
      let curDelta = Infinity

      for (let i = lo; i < data.length; i++) {
        const [t, v] = data[i]
        if (t > winEnd) break
        if (t < winStart) continue
        sum += v
        if (v < min) min = v
        if (v > max) max = v
        count++
        const d = Math.abs(t - hoverTs)
        if (d < curDelta) {
          curDelta = d
          cur = v
          if (nearestTs === null || d < Math.abs(nearestTs - hoverTs)) nearestTs = t
        }
      }
      if (count === 0) return

      const avg = sum / count
      const parts = topic.split('/')
      const name = parts[parts.length - 1]
      const color = seriesColorMap[topic] || '#fff'
      // 峰/谷/当前值直接展示原始数值（不省略精度）；均值保留 6 位小数
      lines.push(
        `<div style="margin-top:4px;padding-top:4px;border-top:1px solid rgba(98,114,164,0.25);">` +
        `<div style="display:flex;align-items:center;gap:6px;">` +
        `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};box-shadow:0 0 4px ${color};"></span>` +
        `<span style="flex:1;font-weight:bold;">${name}</span>` +
        `<span style="font-weight:bold;margin-left:10px;color:${color};">${cur}</span>` +
        `</div>` +
        `<div style="display:flex;gap:10px;margin-top:2px;margin-left:14px;font-size:10.5px;color:#a0aec0;">` +
        `<span>均值 <b style="color:#e2e8f0;">${fmt(avg)}</b></span>` +
        `<span>峰 <b style="color:#ff79c6;">${max}</b></span>` +
        `<span>谷 <b style="color:#8be9fd;">${min}</b></span>` +
        `<span>×${count}</span>` +
        `</div>` +
        `</div>`
      )
    })

    if (lines.length === 0) return ''
    const d = new Date(nearestTs ?? hoverTs)
    const hh = d.getHours().toString().padStart(2, '0')
    const mm = d.getMinutes().toString().padStart(2, '0')
    const ss = d.getSeconds().toString().padStart(2, '0')
    const ms = d.getMilliseconds().toString().padStart(3, '0')
    const header =
      `<div style="font-weight:bold;margin-bottom:2px;border-bottom:1px solid rgba(98,114,164,0.4);padding-bottom:3px;">${hh}:${mm}:${ss}.${ms}` +
      `<span style="font-size:10px;font-weight:normal;color:#a0aec0;margin-left:6px;">±${TOOLTIP_HALF_WINDOW}ms 窗口</span>` +
      `</div>`
    return header + lines.join('')
  }
}

// 初始化小图表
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
      formatter: buildTooltipFormatter(),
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

  // 启动定时更新曲线数据
  startUpdate()

  // 启动时间轴均匀平移循环（按真实时间连续滚动坐标轴）
  startAxisPan()
}

// 初始化弹窗大图表
const initModalChart = () => {
  if (!modalChartContainer.value) return

  modalChartInstance = echarts.init(modalChartContainer.value)

  const option: echarts.EChartsOption = {
    animation: false,
    title: {
      text: CHART_TITLE + ' - 高精度数据与局部放大分析',
      left: 'center',
      top: 10,
      textStyle: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: 'bold',
      },
    },
    backgroundColor: 'transparent',
    grid: {
      left: '4%',
      right: '4%',
      top: '18%',
      bottom: '18%',
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(10, 25, 50, 0.95)',
      borderColor: '#00d4ff',
      borderWidth: 1,
      textStyle: {
        color: '#f8f8f2',
      },
      axisPointer: {
        type: 'cross',
        label: {
          backgroundColor: '#005f73',
        },
      },
      formatter: buildTooltipFormatter(),
    },
    legend: {
      top: 40,
      right: 50,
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
        color: '#e2e8f0',
        fontSize: 11,
        hideOverlap: true, // 开启防重叠，防止刻度拥挤
        // 高精度刻度信息格式：如果毫秒部分为0则不显示，极大减小字符宽度防拥挤
        formatter: (value: number) => {
          const d = new Date(value)
          const hh = d.getHours().toString().padStart(2, '0')
          const mm = d.getMinutes().toString().padStart(2, '0')
          const ss = d.getSeconds().toString().padStart(2, '0')
          const ms = d.getMilliseconds()
          if (ms === 0) {
            return `${hh}:${mm}:${ss}`
          }
          return `${hh}:${mm}:${ss}.${ms.toString().padStart(3, '0')}`
        },
      },
      splitLine: {
        show: true,
        lineStyle: {
          color: 'rgba(0, 212, 255, 0.1)',
          type: 'dashed',
        },
      },
      // 移除手动的 splitNumber，让 ECharts 引擎自动适应分配最佳间距，避免挤压
    },
    yAxis: {
      type: 'value',
      axisLine: {
        lineStyle: {
          color: '#6272a4',
        },
      },
      axisLabel: {
        color: '#e2e8f0',
      },
      splitLine: {
        show: true,
        lineStyle: {
          color: 'rgba(0, 212, 255, 0.1)',
          type: 'dashed',
        },
      },
      splitNumber: 8,
    },
    // 添加缩放辅助 dataZoom 插件
    dataZoom: [
      {
        type: 'inside', // 滚轮缩放
        realtime: true,
      },
      {
        type: 'slider', // 滑动选择条
        realtime: true,
        bottom: 15,
        textStyle: {
          color: '#e2e8f0',
        },
        brushSelect: false,
        fillerColor: 'rgba(0, 212, 255, 0.15)',
        borderColor: 'rgba(0, 212, 255, 0.3)',
      },
    ],
    toolbox: {
      show: true,
      feature: {
        dataZoom: {
          yAxisIndex: 'none',
        },
        restore: {},
        saveAsImage: {},
      },
      iconStyle: {
        borderColor: '#00d4ff',
      },
      right: 30,
      top: 10,
    },
    series: [],
  }

  modalChartInstance.setOption(option)

  // 监听图表手动缩放：用户缩放分析时自动暂停实时滚动
  modalChartInstance.on('datazoom', () => {
    isLive.value = false
  })
}

// 监听弹窗打开与关闭
watch(showModal, (val) => {
  if (val) {
    isLive.value = true
    nextTick(() => {
      initModalChart()
    })
  } else {
    if (modalChartInstance) {
      modalChartInstance.dispose()
      modalChartInstance = null
    }
  }
})

// 关闭弹窗
const closeModal = () => {
  showModal.value = false
}

// 连接MQTT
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

// 处理MQTT消息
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

/**
 * 时间轴均匀平移循环
 * 用 requestAnimationFrame 按真实流逝时间连续更新坐标轴 min/max，
 * 与 MQTT 数据包到达频率解耦，实现「按时间均匀平移」。
 * 节流到约 30fps，降低 setOption 开销。
 */
const startAxisPan = () => {
  if (axisRafId !== null) return
  lastAxisTs = 0
  const loop = (ts: number) => {
    axisRafId = window.requestAnimationFrame(loop)
    // 节流：每帧间隔约 33ms（~30fps）
    if (ts - lastAxisTs < 33) return
    lastAxisTs = ts

    // 始终以真实时间作为窗口右端，保证均匀平移
    const now = Date.now()

    // 小图表：连续平移最近 10 秒窗口
    safeSetOption(
      { xAxis: { min: now - SMALL_WINDOW, max: now } },
      { notMerge: false, silent: true }
    )

    // 大屏弹窗：仅在实时模式且已暂停分析时不位移
    if (
      showModal.value &&
      modalChartInstance &&
      !modalChartInstance.isDisposed() &&
      isLive.value
    ) {
      safeSetOptionModal(
        { xAxis: { min: now - TIME_WINDOW, max: now } },
        { notMerge: false, silent: true }
      )
    }
  }
  axisRafId = window.requestAnimationFrame(loop)
}

const stopAxisPan = () => {
  if (axisRafId !== null) {
    window.cancelAnimationFrame(axisRafId)
    axisRafId = null
  }
}

// 启动定时器
const startUpdate = () => {
  updateTimer = window.setInterval(() => {
    updateChart()
  }, UPDATE_INTERVAL)
}

// 小图表 setOption
const safeSetOption = (option: any, opts?: any) => {
  try {
    if (chartInstance && !chartInstance.isDisposed()) {
      chartInstance.setOption(option, opts)
    }
  } catch (e) {
    // 忽略异常
  }
}

// 大图表 setOption
const safeSetOptionModal = (option: any, opts?: any) => {
  try {
    if (modalChartInstance && !modalChartInstance.isDisposed()) {
      modalChartInstance.setOption(option, opts)
    }
  } catch (e) {
    // 忽略异常
  }
}

// 更新数据图表（仅负责更新曲线 series 数据；时间轴平移交由 startAxisPan 统一处理）
const updateChart = () => {
  if (!chartInstance || !hasInitialOption || chartInstance.isDisposed()) return

  const now = Date.now()
  const bufferStart = now - TIME_WINDOW // 清理 60 秒历史以外的老数据

  // 清理过期数据
  Object.keys(realtimeBuffer).forEach((topic) => {
    realtimeBuffer[topic] = realtimeBuffer[topic].filter((point) => point[0] >= bufferStart)
  })

  // 无新数据则不重渲染曲线（时间轴由 RAF 循环均匀平移）
  if (!hasNewData) return
  hasNewData = false

  // 给新Topic分配曲线颜色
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
        id: topic,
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

  if (seriesData.length === 0) return

  // 1. 更新主面板小图表（仅 series，不动坐标轴）
  safeSetOption({
    animation: false,
    series: seriesData
  }, { replaceMerge: ['series'], lazyUpdate: true, silent: true })

  // 2. 更新大屏弹窗分析图表
  if (showModal.value && modalChartInstance && !modalChartInstance.isDisposed()) {
    if (isLive.value) {
      // 实时滚动模式：坐标轴由 RAF 循环平移，这里只喂曲线
      safeSetOptionModal({
        series: seriesData
      }, { replaceMerge: ['series'], lazyUpdate: true, silent: true })
    } else {
      // 暂停分析模式：仅在后台喂入最新数据点，锁定当前坐标轴视图不位移
      safeSetOptionModal({
        series: seriesData
      }, { replaceMerge: ['series'], lazyUpdate: true, silent: true })
    }
  }
}

// 窗口 Resize 自适应
const handleResize = () => {
  if (chartInstance) {
    chartInstance.resize()
  }
  if (modalChartInstance) {
    modalChartInstance.resize()
  }
}

// 清理函数
const cleanup = () => {
  if (updateTimer !== null) {
    clearInterval(updateTimer)
    updateTimer = null
  }

  // 停止时间轴均匀平移循环
  stopAxisPan()

  if (mqttClient) {
    mqttClient.close()
    mqttClient = null
  }

  if (chartInstance) {
    chartInstance.dispose()
    chartInstance = null
  }

  if (modalChartInstance) {
    modalChartInstance.dispose()
    modalChartInstance = null
  }

  hasInitialOption = false
  hasNewData = false
  seriesColorMap = {}
  seriesOrder = []
  realtimeBuffer = {}
}

onMounted(() => {
  window.addEventListener('resize', handleResize)
  setTimeout(() => {
    initChart()
  }, 100)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  cleanup()
})
</script>

<style lang="scss" scoped>
.trend-chart-container {
  width: 100%;
  height: 100%;
  min-height: 300px;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 5px 15px rgba(0, 212, 255, 0.15);
  }
}

/* 弹窗背景遮罩层 */
.modal-mask {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: 9999;
  background-color: rgba(0, 5, 15, 0.75);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 弹窗主体包裹容器 */
.modal-wrapper {
  width: 80%;
  max-width: 1100px;
  height: 600px;
  background: rgba(4, 20, 48, 0.9);
  border: 1px solid rgba(0, 212, 255, 0.3);
  box-shadow: 0 0 35px rgba(0, 212, 255, 0.25);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 弹窗头部布局 */
.modal-header {
  height: 55px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  background: rgba(0, 10, 30, 0.4);

  .modal-title {
    font-size: 15px;
    font-weight: bold;
    color: #fff;
    font-family: SarasaMonoSC, monospace;
    display: flex;
    align-items: center;
    gap: 8px;
    .title-icon {
      color: #00d4ff;
    }
  }

  .modal-controls {
    display: flex;
    align-items: center;
    gap: 15px;

    .control-btn {
      padding: 6px 12px;
      font-size: 12px;
      font-weight: bold;
      color: #fff;
      background: linear-gradient(135deg, #00b4d8 0%, #0077b6 100%);
      border: 1px solid rgba(0, 212, 255, 0.4);
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
      transition: all 0.3s ease;

      &:hover {
        background: linear-gradient(135deg, #00d4ff 0%, #0096c7 100%);
        box-shadow: 0 0 10px rgba(0, 212, 255, 0.5);
      }

      &.paused {
        background: linear-gradient(135deg, #e38d70 0%, #ff79c6 100%);
        border-color: rgba(255, 121, 198, 0.4);
        &:hover {
          background: linear-gradient(135deg, #f8a183 0%, #ffa3db 100%);
          box-shadow: 0 0 10px rgba(255, 121, 198, 0.5);
        }
      }
    }

    .close-btn {
      background: none;
      border: none;
      color: #a0aec0;
      font-size: 28px;
      cursor: pointer;
      transition: color 0.3s ease;
      line-height: 1;

      &:hover {
        color: #ff5555;
      }
    }
  }
}

/* 弹窗主要内容区域 */
.modal-body {
  flex: 1;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  min-height: 0;
}

/* 弹窗大图表绘图容器 */
.modal-chart-container {
  flex: 1;
  width: 100%;
  min-height: 0;
}

/* 弹窗底部操作说明指示栏 */
.modal-footer-tips {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #a0aec0;
  padding: 8px 12px;
  background: rgba(0, 212, 255, 0.05);
  border-left: 3px solid #00d4ff;
  border-radius: 0 4px 4px 0;

  .info-icon {
    color: #00d4ff;
  }
}

/* Vue 弹窗进出动画 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
