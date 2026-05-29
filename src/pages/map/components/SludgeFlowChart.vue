<template>
  <div class="sludge-chart-card">
    <div class="chart-header">
      <span class="chart-title">污泥流量</span>
      <span class="chart-unit">m³/d</span>
    </div>
    <div class="chart-divider"></div>
    <div ref="chartRef" class="chart-container"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import * as echarts from 'echarts'

const chartRef = ref<HTMLElement>()
let chart: echarts.ECharts | null = null
let resizeObserver: ResizeObserver | null = null

const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const sludgeData = [85, 92, 78, 95, 88, 76, 82]

onMounted(async () => {
  await nextTick()
  if (!chartRef.value) return

  chart = echarts.init(chartRef.value)
  resizeObserver = new ResizeObserver(() => chart?.resize())
  resizeObserver.observe(chartRef.value)

  chart.setOption({
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(5,20,40,0.85)',
      borderColor: '#163460',
      textStyle: { color: '#fff', fontSize: 12 },
    },
    grid: { top: 10, right: 10, bottom: 20, left: 42 },
    xAxis: {
      type: 'category',
      data: days,
      axisLine: { lineStyle: { color: '#163460' } },
      axisLabel: { color: '#bfdfff', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      splitLine: { lineStyle: { color: 'rgba(22,52,96,0.5)' } },
      axisLabel: { color: '#bfdfff', fontSize: 10 },
    },
    series: [
      {
        type: 'bar',
        barWidth: '40%',
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#00d4ff' },
            { offset: 1, color: 'rgba(0,212,255,0.2)' },
          ]),
          borderRadius: [3, 3, 0, 0],
        },
        data: sludgeData,
      },
    ],
  })
})

onUnmounted(() => {
  chart?.dispose()
  resizeObserver?.disconnect()
})
</script>

<style scoped lang="scss">
.sludge-chart-card {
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
