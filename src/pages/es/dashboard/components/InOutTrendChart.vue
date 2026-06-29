<template>
  <div class="trend-chart-card">
    <div class="trend-header">
      <div class="trend-title">进出水趋势</div>
      <div class="trend-divider"></div>
      <div class="tab-buttons">
        <div
          v-for="tab in tabs"
          :key="tab.key"
          :class="['tab-btn', { active: activeTab === tab.key }]"
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
        </div>
      </div>
    </div>
    <div class="chart-area">
      <div ref="chartRef" class="chart-container"></div>
      <div v-if="noData" class="no-data">无数据 N/A</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import * as echarts from 'echarts'
import type { TrendDataPoint, TrendMetric } from '@/api/types/ww-dashboard'
import { getTrendData } from '@/api/wwDashboardApi'

const tabs: { key: TrendMetric; label: string }[] = [
  { key: 'flow', label: '实时流量' },
  { key: 'nh3n', label: 'NH3-N' },
  { key: 'tn', label: 'TN' },
  { key: 'cod', label: 'COD' },
  { key: 'tp', label: 'TP' },
  { key: 'ss', label: 'SS' },
]

const activeTab = ref<TrendMetric>('flow')
const chartRef = ref<HTMLElement>()
let chart: echarts.ECharts | null = null
let resizeObserver: ResizeObserver | null = null
const noData = ref(true)

const loadData = async () => {
  try {
    const res = await getTrendData(activeTab.value)
    if (res.code === 200 && res.data && res.data.length) {
      noData.value = false
      renderChart(res.data)
    } else {
      noData.value = true
      chart?.clear()
    }
  } catch (e) {
    console.error('加载趋势数据失败:', e)
    noData.value = true
  }
}

const renderChart = (data: TrendDataPoint[]) => {
  if (!chart) return
  const unitMap: Record<string, string> = {
    flow: 'm³/h',
    nh3n: 'mg/L',
    tn: 'mg/L',
    cod: 'mg/L',
    tp: 'mg/L',
    ss: 'mg/L',
  }
  chart.setOption({
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(5,20,40,0.85)',
      borderColor: '#163460',
      textStyle: { color: '#fff', fontSize: 14 },
    },
    legend: {
      data: ['进水', '出水'],
      top: 0,
      right: 10,
      textStyle: { color: '#fff', fontSize: 13 },
    },
    grid: { top: 30, right: 15, bottom: 25, left: 50 },
    xAxis: {
      type: 'category',
      data: data.map(d => d.time),
      axisLine: { lineStyle: { color: '#163460' } },
      axisLabel: { color: '#bfdfff', fontSize: 12, interval: 2 },
    },
    yAxis: {
      type: 'value',
      name: unitMap[activeTab.value] || '',
      nameTextStyle: { color: '#bfdfff', fontSize: 12 },
      axisLine: { show: false },
      splitLine: { lineStyle: { color: 'rgba(22,52,96,0.5)' } },
      axisLabel: { color: '#bfdfff', fontSize: 12 },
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
        data: data.map(d => d.inlet),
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
        data: data.map(d => d.outlet),
      },
    ],
  })
}

watch(activeTab, loadData)

onMounted(async () => {
  await nextTick()
  if (chartRef.value) {
    chart = echarts.init(chartRef.value)
    resizeObserver = new ResizeObserver(() => chart?.resize())
    resizeObserver.observe(chartRef.value)
    loadData()
  }
})

onUnmounted(() => {
  chart?.dispose()
  resizeObserver?.disconnect()
})
</script>

<style scoped lang="scss">
.trend-chart-card {
  background: rgba(5, 20, 40, 0.8);
  border: 1px solid #163460;
  border-radius: 4px;
  padding: 10px 12px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.trend-header {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
  flex-shrink: 0;
  gap: 10px;
}

.trend-title {
  color: #fff;
  font-size: 18px;
  white-space: nowrap;
}

.trend-divider {
  width: 1px;
  height: 20px;
  background: #163460;
  flex-shrink: 0;
}

.tab-buttons {
  display: flex;
  gap: 4px;
  flex-wrap: nowrap;
}

.tab-btn {
  width: 72px;
  height: 30px;
  line-height: 30px;
  text-align: center;
  font-size: 13px;
  cursor: pointer;
  border-radius: 3px;
  background: rgba(22, 52, 96, 0.6);
  color: #fff;
  transition: all 0.2s;
  user-select: none;

  &:hover {
    background: rgba(0, 160, 233, 0.3);
  }

  &.active {
    background: rgba(0, 160, 233, 0.4);
    color: #08ffc9;
  }
}

.chart-area {
  flex: 1;
  position: relative;
  min-height: 120px;
}

.chart-container {
  width: 100%;
  height: 100%;
}

.no-data {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.45);
  font-size: 14px;
  letter-spacing: 1px;
}
</style>
