<template>
  <div class="flow-chart-card">
    <div class="chart-header">
      <span class="chart-title">实时进出水流量</span>
      <span class="chart-unit">m³/h</span>
    </div>
    <div class="chart-divider"></div>
    <div ref="chartRef" class="chart-container"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, watch } from 'vue'
import * as echarts from 'echarts'
import { useMapData } from '../composables/useMapData'

const chartRef = ref<HTMLElement>()
let chart: echarts.ECharts | null = null
let resizeObserver: ResizeObserver | null = null

// 共享的实时遥测状态
const { activeStationId, stationData, activeStation } = useMapData()

const hours = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`)
const inletData = [320, 335, 310, 290, 280, 275, 290, 350, 420, 480, 510, 525, 530, 520, 500, 480, 460, 440, 420, 400, 380, 360, 340, 325]
const outletData = [280, 295, 270, 255, 245, 240, 255, 310, 380, 440, 470, 485, 490, 480, 460, 440, 420, 400, 380, 360, 340, 320, 300, 285]

onMounted(async () => {
  await nextTick()
  if (!chartRef.value) return

  chart = echarts.init(chartRef.value)
  resizeObserver = new ResizeObserver(() => chart?.resize())
  resizeObserver.observe(chartRef.value)

  // 根据当前泵站瞬时流量计算初始缩放比例
  const nominalFlow = activeStation.value?.variables.find(v => v.key === 'flowRate')?.defaultValue || 914.10
  const currentFlow = stationData[activeStationId.value]?.flowRate ?? nominalFlow
  const ratio = nominalFlow > 0 ? currentFlow / nominalFlow : 0
  const initialInlet = inletData.map(val => val * ratio)
  const initialOutlet = outletData.map(val => val * ratio)

  chart.setOption({
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(5,20,40,0.85)',
      borderColor: '#163460',
      textStyle: { color: '#fff', fontSize: 12 },
    },
    legend: {
      data: ['进水', '出水'],
      top: 0,
      right: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      itemWidth: 14,
      itemHeight: 8,
    },
    grid: { top: 28, right: 10, bottom: 20, left: 42 },
    xAxis: {
      type: 'category',
      data: hours,
      axisLine: { lineStyle: { color: '#163460' } },
      axisLabel: { color: '#bfdfff', fontSize: 10, interval: 3 },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      splitLine: { lineStyle: { color: 'rgba(22,52,96,0.5)' } },
      axisLabel: { color: '#bfdfff', fontSize: 10 },
    },
    series: [
      {
        name: '进水',
        type: 'line',
        smooth: true,
        symbol: 'none',
        lineStyle: { color: '#00a0e9', width: 2 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(0,160,233,0.3)' },
            { offset: 1, color: 'rgba(0,160,233,0.02)' },
          ]),
        },
        data: initialInlet,
      },
      {
        name: '出水',
        type: 'line',
        smooth: true,
        symbol: 'none',
        lineStyle: { color: '#53f8f5', width: 2 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(83,248,245,0.3)' },
            { offset: 1, color: 'rgba(83,248,245,0.02)' },
          ]),
        },
        data: initialOutlet,
      },
    ],
  })

  // 监听当前选中泵站流量变化，动态更新趋势曲线以展现联动效果
  watch(
    () => stationData[activeStationId.value]?.flowRate,
    (newFlowRate) => {
      if (!chart) return
      const currentNominalFlow = activeStation.value?.variables.find(v => v.key === 'flowRate')?.defaultValue || 914.10
      const currentRatio = currentNominalFlow > 0 ? (newFlowRate || 0) / currentNominalFlow : 0
      const scaledInlet = inletData.map(val => val * currentRatio)
      const scaledOutlet = outletData.map(val => val * currentRatio)
      chart.setOption({
        series: [
          { data: scaledInlet },
          { data: scaledOutlet }
        ]
      })
    }
  )
})

onUnmounted(() => {
  chart?.dispose()
  resizeObserver?.disconnect()
})
</script>

<style scoped lang="scss">
.flow-chart-card {
  background: rgba(5, 20, 40, 0.88);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 4px;
  padding: 10px 14px;
  backdrop-filter: blur(8px);
  width: 100%;
}

.chart-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.chart-title {
  font-size: 14px;
  font-weight: 600;
  color: #00d4ff;
}

.chart-unit {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.5);
}

.chart-divider {
  height: 1px;
  background: linear-gradient(90deg, #163460, #00a0e9, #163460);
  margin-bottom: 8px;
}

.chart-container {
  width: 100%;
  height: 160px;
}
</style>
