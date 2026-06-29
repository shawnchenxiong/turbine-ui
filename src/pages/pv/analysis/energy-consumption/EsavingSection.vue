<template>
  <div class="esaving-section">
    <!-- 演示数据角标 -->
    <div class="demo-watermark">演示数据</div>

    <!-- ========== 节能降耗核心 KPI ========== -->
    <div class="kpi-strip">
      <div class="kpi-card" v-for="k in kpiList" :key="k.label">
        <div class="kpi-icon">{{ k.icon }}</div>
        <div class="kpi-body">
          <div class="kpi-label">{{ k.label }}</div>
          <div class="kpi-value">
            {{ k.value }}<span class="kpi-unit">{{ k.unit }}</span>
          </div>
          <div class="kpi-sub" :class="k.delta >= 0 ? 'down' : 'up'">
            {{ k.delta >= 0 ? '↓' : '↑' }} 同比 {{ Math.abs(k.delta) }}%
          </div>
        </div>
      </div>
    </div>

    <!-- ========== 分项能耗占比 + 峰谷平用电 ========== -->
    <div class="dual-charts">
      <div class="trend-section">
        <div class="section-title-bar"><span class="section-dot"></span><span class="section-title">分项能耗占比</span></div>
        <div class="chart-box"><div ref="shareRef" class="chart-container"></div></div>
      </div>
      <div class="trend-section">
        <div class="section-title-bar"><span class="section-dot"></span><span class="section-title">峰谷平用电分析</span></div>
        <div class="chart-box"><div ref="peakValleyRef" class="chart-container"></div></div>
      </div>
    </div>

    <!-- ========== 节能目标进度 + 设备能耗排名 ========== -->
    <div class="dual-charts">
      <div class="trend-section">
        <div class="section-title-bar"><span class="section-dot"></span><span class="section-title">节能目标完成进度</span></div>
        <div class="chart-box"><div ref="targetRef" class="chart-container"></div></div>
      </div>
      <div class="trend-section">
        <div class="section-title-bar"><span class="section-dot"></span><span class="section-title">设备能耗排名 TOP</span></div>
        <div class="chart-box"><div ref="rankingRef" class="chart-container"></div></div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import * as echarts from 'echarts'
import type { ECharts } from 'echarts'

// ========== KPI（演示数据） ==========
const kpiList = [
  { icon: '⚡', label: '吨水能耗', value: '0.32', unit: 'kWh/m³', delta: 8.5 },
  { icon: '📉', label: '同比节能率', value: '8.5', unit: '%', delta: 8.5 },
  { icon: '🌱', label: 'CO₂减排(月)', value: '38.4', unit: 't', delta: 12.0 },
  { icon: '💰', label: '综合电费(月)', value: '13.56', unit: '万元', delta: 7.8 },
]

// ========== 图表引用 ==========
const shareRef = ref<HTMLElement>()
const peakValleyRef = ref<HTMLElement>()
const targetRef = ref<HTMLElement>()
const rankingRef = ref<HTMLElement>()
let shareChart: ECharts | null = null
let peakValleyChart: ECharts | null = null
let targetChart: ECharts | null = null
let rankingChart: ECharts | null = null

const baseTooltip = {
  backgroundColor: 'rgba(10, 24, 45, 0.95)',
  borderColor: 'rgba(0, 212, 255, 0.4)',
  borderWidth: 1,
  textStyle: { color: '#fff', fontSize: 12 },
}

function initShare() {
  if (!shareRef.value) return
  shareChart = echarts.init(shareRef.value)
  shareChart.setOption({
    backgroundColor: 'transparent',
    tooltip: { trigger: 'item', ...baseTooltip, formatter: '{b}: {c} ({d}%)' },
    legend: { bottom: 0, textStyle: { color: 'rgba(255,255,255,0.75)', fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
    series: [{
      type: 'pie',
      radius: ['38%', '62%'],
      center: ['50%', '44%'],
      avoidLabelOverlap: true,
      itemStyle: { borderColor: 'rgba(10,24,45,0.95)', borderWidth: 2 },
      label: { color: 'rgba(255,255,255,0.85)', fontSize: 11 },
      labelLine: { lineStyle: { color: 'rgba(255,255,255,0.4)' } },
      data: [
        { value: 38, name: '鼓风机房', itemStyle: { color: '#00d4ff' } },
        { value: 22, name: '提升泵房', itemStyle: { color: '#36cfc9' } },
        { value: 15, name: '污泥脱水', itemStyle: { color: '#9254de' } },
        { value: 12, name: '加药系统', itemStyle: { color: '#ffc53d' } },
        { value: 13, name: '照明及其他', itemStyle: { color: '#73d13d' } },
      ],
    }],
  })
}

function initPeakValley() {
  if (!peakValleyRef.value) return
  peakValleyChart = echarts.init(peakValleyRef.value)
  const months = ['1月', '2月', '3月', '4月', '5月', '6月']
  peakValleyChart.setOption({
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', ...baseTooltip, axisPointer: { type: 'shadow' } },
    legend: { top: 0, right: 10, textStyle: { color: 'rgba(255,255,255,0.75)', fontSize: 11 } },
    grid: { left: '3%', right: '4%', bottom: '6%', top: '40px', containLabel: true },
    xAxis: { type: 'category', data: months, axisLine: { lineStyle: { color: 'rgba(0,212,255,0.2)' } }, axisLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11 } },
    yAxis: { type: 'value', name: 'kWh', nameTextStyle: { color: 'rgba(255,255,255,0.6)' }, axisLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11 }, splitLine: { lineStyle: { color: 'rgba(0,212,255,0.08)', type: 'dashed' } } },
    series: [
      { name: '峰', type: 'bar', stack: 't', barWidth: '45%', data: [11200, 10850, 11600, 12030, 11800, 11560], itemStyle: { color: '#ff4d4f' } },
      { name: '平', type: 'bar', stack: 't', data: [12800, 12300, 13100, 13520, 13280, 13010], itemStyle: { color: '#ffc53d' } },
      { name: '谷', type: 'bar', stack: 't', data: [8000, 7700, 8200, 8500, 8360, 8190], itemStyle: { color: '#52c41a' } },
    ],
  })
}

function initTarget() {
  if (!targetRef.value) return
  targetChart = echarts.init(targetRef.value)
  targetChart.setOption({
    backgroundColor: 'transparent',
    tooltip: { ...baseTooltip, formatter: '当前节能率: 8.5%<br/>目标: 10%' },
    series: [{
      type: 'gauge',
      startAngle: 200,
      endAngle: -20,
      min: 0,
      max: 12,
      center: ['50%', '52%'],
      radius: '90%',
      progress: { show: true, width: 14, itemStyle: { color: '#00d4ff' } },
      axisLine: { lineStyle: { width: 14, color: [[0.833, '#163460']] } },
      pointer: { width: 5, length: '60%', itemStyle: { color: '#53f8f5' } },
      axisTick: { show: false },
      splitLine: { length: 10, lineStyle: { color: 'rgba(255,255,255,0.3)' } },
      axisLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 10, distance: -28 },
      anchor: { show: false },
      title: { show: true, offsetCenter: [0, '72%'], color: 'rgba(255,255,255,0.7)', fontSize: 12 },
      detail: { valueAnimation: true, formatter: '{value}%', color: '#53f8f5', fontSize: 22, fontWeight: 700, offsetCenter: [0, '30%'] },
      data: [{ value: 8.5, name: '目标 10%' }],
    }],
  })
}

function initRanking() {
  if (!rankingRef.value) return
  rankingChart = echarts.init(rankingRef.value)
  const devices = ['1#鼓风机', '2#鼓风机', '1#提升泵', '2#提升泵', '回流泵', '加药泵', '其他']
  const values = [3260, 2980, 1820, 1680, 1240, 920, 560]
  rankingChart.setOption({
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', ...baseTooltip, axisPointer: { type: 'shadow' }, formatter: '{b}: {c} kWh' },
    grid: { left: '3%', right: '8%', bottom: '4%', top: '10px', containLabel: true },
    xAxis: { type: 'value', axisLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11 }, splitLine: { lineStyle: { color: 'rgba(0,212,255,0.08)', type: 'dashed' } } },
    yAxis: { type: 'category', inverse: true, data: devices, axisLine: { lineStyle: { color: 'rgba(0,212,255,0.2)' } }, axisLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 11 } },
    series: [{
      type: 'bar',
      data: values,
      barWidth: '52%',
      label: { show: true, position: 'right', color: 'rgba(255,255,255,0.75)', fontSize: 11, formatter: '{c}' },
      itemStyle: {
        color: { type: 'linear', x: 0, y: 0, x2: 1, y2: 0, colorStops: [{ offset: 0, color: '#00d4ff' }, { offset: 1, color: 'rgba(0,212,255,0.25)' }] },
        borderRadius: [0, 4, 4, 0],
      },
    }],
  })
}

function handleResize() {
  shareChart?.resize()
  peakValleyChart?.resize()
  targetChart?.resize()
  rankingChart?.resize()
}

onMounted(async () => {
  await nextTick()
  initShare()
  initPeakValley()
  initTarget()
  initRanking()
  window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  shareChart?.dispose()
  peakValleyChart?.dispose()
  targetChart?.dispose()
  rankingChart?.dispose()
})
</script>

<style scoped lang="scss">
.esaving-section {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex-shrink: 0;
}

.demo-watermark {
  position: absolute;
  top: -6px;
  right: 0;
  z-index: 2;
  font-size: 11px;
  color: rgba(0, 212, 255, 0.6);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 3px;
  padding: 1px 8px;
  background: rgba(0, 212, 255, 0.06);
  letter-spacing: 1px;
}

/* KPI 条 */
.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}

.kpi-card {
  background: rgba(10, 24, 45, 0.6);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-left: 3px solid rgba(0, 212, 255, 0.6);
  border-radius: 6px;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  transition: border-color 0.3s, box-shadow 0.3s;

  &:hover {
    border-color: rgba(0, 212, 255, 0.45);
    box-shadow: 0 0 16px rgba(0, 212, 255, 0.1);
  }
}

.kpi-icon {
  font-size: 26px;
  flex-shrink: 0;
}

.kpi-body {
  min-width: 0;
}

.kpi-label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.55);
  margin-bottom: 2px;
}

.kpi-value {
  font-size: 22px;
  font-weight: 700;
  color: #fff;
  line-height: 1.15;
  text-shadow: 0 0 10px rgba(0, 212, 255, 0.3);
}

.kpi-unit {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.5);
  margin-left: 4px;
  font-weight: 400;
}

.kpi-sub {
  font-size: 11px;
  margin-top: 2px;

  &.down { color: #67c23a; }
  &.up { color: #f56c6c; }
}

/* 双图区 */
.dual-charts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.trend-section {
  background: rgba(10, 24, 45, 0.6);
  border: 1px solid rgba(0, 212, 255, 0.15);
  border-radius: 6px;
  overflow: hidden;
}

.section-title-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px 4px;
}

.section-dot {
  width: 4px;
  height: 14px;
  background: #00d4ff;
  border-radius: 2px;
  box-shadow: 0 0 6px rgba(0, 212, 255, 0.5);
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  letter-spacing: 0.5px;
}

.chart-box {
  height: 250px;
  padding: 0 8px 8px;
}

.chart-container {
  width: 100%;
  height: 100%;
}

@media (max-width: 900px) {
  .kpi-strip { grid-template-columns: repeat(2, 1fr); }
  .dual-charts { grid-template-columns: 1fr; }
}

@media (max-width: 560px) {
  .kpi-strip { grid-template-columns: 1fr; }
  .chart-box { height: 220px; }
}
</style>
