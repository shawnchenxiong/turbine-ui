<template>
  <DeviceMonitorLayout>
    <!-- ========== 左侧工艺流程树菜单 ========== -->
    <template #left>
      <div style="padding: 10px; color: #fff;">
        <el-input v-model="treeSearch" placeholder="请输入关键字搜索" clearable style="margin-bottom: 15px;" />
        <el-tree
          :data="stationTree"
          :props="{ label: 'name', children: 'children' }"
          @node-click="handleNodeClick"
          default-expand-all
          highlight-current
          style="background: transparent; color: #fff;"
        >
          <template #default="{ node, data }">
            <AutoTooltip :content="node.label || data.name || data.label || data.regionName" placement="top-start" effect="dark" :show-after="200" :enterable="false">
              <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; width: 100%; display: inline-block;">
                {{ node.label || data.name || data.label || data.regionName }}
              </span>
            </AutoTooltip>
          </template>
        </el-tree>
      </div>
    </template>

    <!-- ========== 右侧内容区 ========== -->
    <template #right>
      <div class="alarm-overview-wrapper">
        <!-- 顶部二级导航标签栏 -->
        <div class="sub-nav-bar">
          <router-link
            v-for="tab in navTabs"
            :key="tab.path"
            :to="tab.path"
            :class="['nav-tab', { active: isActiveTab(tab.path) }]"
          >
            {{ tab.name }}
          </router-link>
        </div>

        <!-- 告警概览大屏内容 -->
        <div class="overview-content">
          <!-- ========== 第一行：三个统计面板 ========== -->
          <el-row :gutter="12" class="top-row">
            <!-- 今日告警统计 -->
            <el-col :span="8">
              <div class="panel">
                <div class="panel-title">
                  今日告警统计
                  <!-- 时间范围切换 -->
                  <div class="period-tabs">
                    <span :class="{ active: alarmRatePeriod === 1 }" @click="switchAlarmRatePeriod(1)">24小时</span>
                    <span :class="{ active: alarmRatePeriod === 7 }" @click="switchAlarmRatePeriod(7)">7天</span>
                    <span :class="{ active: alarmRatePeriod === 30 }" @click="switchAlarmRatePeriod(30)">30天</span>
                  </div>
                </div>
                <div class="panel-body stat-panel">
                  <div class="stat-left">
                    <div class="stat-numbers">
                      <div class="stat-item">
                        <span class="stat-val highlight">{{ todayRealtime }}</span>
                        <span class="stat-desc">实时告警</span>
                      </div>
                      <div class="stat-item">
                        <span class="stat-val">{{ todayHistory }}</span>
                        <span class="stat-desc">告警总数</span>
                      </div>
                    </div>
                    <div ref="donutChartRef" class="donut-chart"></div>
                  </div>
                  <div class="stat-legend">
                    <div class="legend-item"><span class="dot urgent"></span>紧急 <b>{{ alarmLevelCount.urgent }}</b></div>
                    <div class="legend-item"><span class="dot important"></span>重要 <b>{{ alarmLevelCount.important }}</b></div>
                    <div class="legend-item"><span class="dot normal"></span>一般 <b>{{ alarmLevelCount.normal }}</b></div>
                  </div>
                </div>
              </div>
            </el-col>

            <!-- 今日时段告警 -->
            <el-col :span="8">
              <div class="panel">
                <div class="panel-title">
                  时段告警分布
                  <div class="period-tabs">
                    <span :class="{ active: timeIntervalPeriod === 1 }" @click="switchTimeIntervalPeriod(1)">24h</span>
                    <span :class="{ active: timeIntervalPeriod === 3 }" @click="switchTimeIntervalPeriod(3)">3天</span>
                    <span :class="{ active: timeIntervalPeriod === 7 }" @click="switchTimeIntervalPeriod(7)">7天</span>
                  </div>
                </div>
                <div class="panel-body">
                  <div ref="hourlyChartRef" class="chart-fill"></div>
                </div>
              </div>
            </el-col>

            <!-- 今日告警设备 -->
            <el-col :span="8">
              <div class="panel">
                <div class="panel-title">告警设备状态</div>
                <div class="panel-body device-panel">
                  <div ref="deviceDonutRef" class="device-donut"></div>
                  <div class="device-legend">
                    <div class="device-stat-item">
                      <span class="dot-lg" style="background:#ff4444"></span>
                      <span>故障设备</span>
                      <b>{{ deviceStats.fault }}</b>
                    </div>
                    <div class="device-stat-item">
                      <span class="dot-lg" style="background:#ffb800"></span>
                      <span>告警设备</span>
                      <b>{{ deviceStats.warning }}</b>
                    </div>
                    <div class="device-stat-item">
                      <span class="dot-lg" style="background:#67c23a"></span>
                      <span>正常设备</span>
                      <b>{{ deviceStats.normal }}</b>
                    </div>
                  </div>
                </div>
              </div>
            </el-col>
          </el-row>

          <!-- ========== 第二行：告警次数统计 + 设备告警 TOP ========== -->
          <el-row :gutter="12" class="bottom-row">
            <!-- 告警次数统计 -->
            <el-col :span="12">
              <div class="panel">
                <div class="panel-title">
                  告警次数统计
                  <div class="period-tabs">
                    <span :class="{ active: barPeriod === 1 }" @click="switchBarPeriod(1)">24小时</span>
                    <span :class="{ active: barPeriod === 3 }" @click="switchBarPeriod(3)">3天</span>
                    <span :class="{ active: barPeriod === 7 }" @click="switchBarPeriod(7)">7天</span>
                    <span :class="{ active: barPeriod === 15 }" @click="switchBarPeriod(15)">15天</span>
                    <span :class="{ active: barPeriod === 30 }" @click="switchBarPeriod(30)">30天</span>
                  </div>
                </div>
                <div class="panel-body">
                  <div class="summary-bar">
                    <span class="summary-tag urgent">告警总数 <b>{{ barSummary.alarmSum }}</b> 条</span>
                    <span class="summary-tag important">已确认 <b>{{ barSummary.confirmAlarmSum }}</b> 条</span>
                    <span class="summary-tag normal">误报 <b>{{ barSummary.falseAlarmSum }}</b> 条</span>
                    <span class="summary-tag rate">准确率 <b>{{ barSummary.accuracy }}%</b></span>
                  </div>
                  <div ref="barChartRef" class="chart-fill-lg"></div>
                </div>
              </div>
            </el-col>

            <!-- 设备告警TOP -->
            <el-col :span="12">
              <div class="panel">
                <div class="panel-title">
                  设备告警TOP10
                  <div class="period-tabs">
                    <span :class="{ active: topPeriod === 0 }" @click="switchTopPeriod(0)">近7天</span>
                    <span :class="{ active: topPeriod === 1 }" @click="switchTopPeriod(1)">月</span>
                    <span :class="{ active: topPeriod === 2 }" @click="switchTopPeriod(2)">年</span>
                  </div>
                </div>
                <div class="panel-body">
                  <div ref="topChartRef" class="chart-fill-lg"></div>
                </div>
              </div>
            </el-col>
          </el-row>
        </div>
      </div>
    </template>
  </DeviceMonitorLayout>
</template>

<script setup lang="ts">
/**
 * 告警概览页面 - 对接 Volt-Wise 真实 API 接口
 * 左侧工艺流程树 + 顶部二级Tab导航 + 多图表告警大屏
 * 
 * 真实API接口：
 * 1. getDeviceAlarmRate - 设备告警率统计（饼图）
 * 2. getTimeIntervalLogs - 时间区间告警统计（折线图）
 * 3. getAlarmCountTrend - 告警数量趋势（柱状图）
 * 4. getAlarmRank - 设备告警排名TOP（横向柱状）
 * 5. getAlertDevicesNum / getAllDevices - 设备状态统计
 */
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import * as echarts from 'echarts'
import DeviceMonitorLayout from '@/components/layout/DeviceMonitorLayout.vue'
import dayjs from 'dayjs'
import {
  getDeviceAlarmRate,
  getTimeIntervalLogs,
  getAlarmCountStats,
  getAlarmRank,
  getAlertDevicesNum,
  getAllDevices,
  getOnLineDeviceNum,
} from '@/api/alarm/overview'

const route = useRoute()

// 根据当前路由前缀自动适配一期/二期路径
const prefix = computed(() => route.path.startsWith('/es') ? '/es' : '/pv')

// ==================== 二级导航标签 ====================
const navTabs = computed(() => [
  { name: '告警概览', path: `${prefix.value}/diagnosis/alarm-overview` },
  { name: '实时告警', path: `${prefix.value}/diagnosis/alarm-realtime` },
  { name: '历史告警', path: `${prefix.value}/diagnosis/alarm-history` },
  { name: '告警规则', path: `${prefix.value}/diagnosis/alarm-rules` },
  { name: '告警统计', path: `${prefix.value}/diagnosis/alarm-statistics` },
])

const isActiveTab = (path: string) => route.path === path

// ==================== 左侧工艺流程树 ====================
const treeSearch = ref('')
const selectedNode = ref('')
const stationTree = ref([
  {
    name: '污水处理厂',
    children: [
      { id: 'pre-treatment', name: '预处理' },
      { id: 'stage1-aao', name: 'I段AAO' },
      { id: 'sedimentation', name: '二沉池及出水' },
      { id: 'sludge', name: '污泥脱水' },
      { id: 'high-sedimentation', name: '高效沉淀池' },
      { id: 'denitrification', name: '反硝化深床滤池' },
      { id: 'dosing', name: '加药系统' },
      { id: 'stage2-aao', name: 'II段AAO' },
      { id: 'blower', name: '鼓风机房' },
    ]
  }
])

const handleNodeClick = (node: any) => {
  if (node.id) {
    selectedNode.value = node.id
    // 切换工艺时重新加载数据
    loadAllData()
  }
}

// ==================== 图表 DOM 引用 ====================
const donutChartRef = ref<HTMLElement>()
const hourlyChartRef = ref<HTMLElement>()
const deviceDonutRef = ref<HTMLElement>()
const barChartRef = ref<HTMLElement>()
const topChartRef = ref<HTMLElement>()

let donutChart: echarts.ECharts | null = null
let hourlyChart: echarts.ECharts | null = null
let deviceDonut: echarts.ECharts | null = null
let barChart: echarts.ECharts | null = null
let topChart: echarts.ECharts | null = null

// ==================== 切换周期（使用 API dateType） ====================
const alarmRatePeriod = ref(1)    // 设备告警率：1=24小时, 7=7天, 30=30天
const timeIntervalPeriod = ref(1) // 时间区间：1=24h, 3=3天, 7=7天
const barPeriod = ref(7)          // 告警趋势：1=24h, 3=3天, 7=7天, 15=15天, 30=30天
const topPeriod = ref(0)          // TOP排名：0=近7天, 1=月, 2=年

// ==================== 统计数据 ====================
const todayRealtime = ref(0)
const todayHistory = ref(0)
const alarmLevelCount = ref({ urgent: 0, important: 0, normal: 0 })
const deviceStats = ref({ fault: 0, warning: 0, normal: 0, total: 0 })
const barSummary = ref({ alarmSum: 0, confirmAlarmSum: 0, falseAlarmSum: 0, accuracy: '0' })

// ==================== API 数据加载函数 ====================

/**
 * 加载设备告警率数据（饼图 + 统计数字）
 * 调用真实API: /index/deviceAlarmRate
 */
async function loadAlarmRateData() {
  try {
    const data = await getDeviceAlarmRate(alarmRatePeriod.value)
    // API 返回的是字符串格式的数字
    const urgent = parseInt(data.emergent) || 0
    const important = parseInt(data.serious) || 0
    const normal = parseInt(data.commonly) || 0
    
    alarmLevelCount.value = { urgent, important, normal }
    todayRealtime.value = urgent + important + normal
    todayHistory.value = todayRealtime.value // 后续可对接更详细的历史接口
    
    nextTick(initDonutChart)
  } catch (error) {
    console.error('[告警概览] 获取设备告警率失败:', error)
    // 降级：保持当前数据不变
  }
}

/**
 * 加载时间区间告警统计（折线图）
 * 调用真实API: /index/timeIntervalLogs
 */
async function loadTimeIntervalData() {
  try {
    const data = await getTimeIntervalLogs(timeIntervalPeriod.value)
    // data['1'] = 普通告警, data['2'] = 重要告警, data['3'] = 紧急告警
    // 每条记录包含 { time_interval: string, total_data: number }
    nextTick(() => initHourlyChart(data))
  } catch (error) {
    console.error('[告警概览] 获取时间区间告警失败:', error)
  }
}

/**
 * 加载告警数量趋势（柱状图）
 * 调用真实API: /index/timeIntervalLogs?item=N
 */
async function loadAlarmTrendData() {
  try {
    const result = await getAlarmCountStats(barPeriod.value)

    barSummary.value = {
      alarmSum: result.alarmSum,
      confirmAlarmSum: result.confirmAlarmSum,
      falseAlarmSum: result.falseAlarmSum,
      accuracy: result.accuracy
    }
    nextTick(() => initBarChart(result))
  } catch (error) {
    console.error('[告警概览] 获取告警趋势失败:', error)
  }
}

/**
 * 加载设备告警排名TOP（横向柱状图）
 * 调用真实API: /auxsysAlarm/alarmQuery/selectAlarmRank
 */
async function loadAlarmRankData() {
  try {
    const regionId = selectedNode.value || 'LHYR98NH00000001'
    const result = await getAlarmRank({
      regionId,
      dateType: topPeriod.value
    })
    
    if (result.code === 200 && result.data) {
      nextTick(() => initTopChart(result.data))
    }
  } catch (error) {
    console.error('[告警概览] 获取告警排名失败:', error)
  }
}

/**
 * 加载设备状态统计
 * 调用真实API: /index/findAlertDevicesNum + /index/list + /index/findOnLineDeviceNum
 */
async function loadDeviceStats() {
  try {
    const [alertDevices, totalDevices, onlineDevices] = await Promise.allSettled([
      getAlertDevicesNum(alarmRatePeriod.value),
      getAllDevices(),
      getOnLineDeviceNum(),
    ])
    
    const fault = alertDevices.status === 'fulfilled' ? alertDevices.value : 0
    const total = totalDevices.status === 'fulfilled' ? totalDevices.value : 0
    const online = onlineDevices.status === 'fulfilled' ? onlineDevices.value : 0
    const normalDevs = Math.max(0, total - fault)
    
    deviceStats.value = {
      fault: typeof fault === 'number' ? fault : 0,
      warning: Math.max(0, (typeof total === 'number' ? total : 0) - (typeof online === 'number' ? online : 0) - (typeof fault === 'number' ? fault : 0)),
      normal: typeof normalDevs === 'number' ? normalDevs : 0,
      total: typeof total === 'number' ? total : 0
    }
    
    nextTick(initDeviceDonut)
  } catch (error) {
    console.error('[告警概览] 获取设备统计失败:', error)
  }
}

/** 全量加载所有数据 */
async function loadAllData() {
  await Promise.allSettled([
    loadAlarmRateData(),
    loadTimeIntervalData(),
    loadAlarmTrendData(),
    loadAlarmRankData(),
    loadDeviceStats(),
  ])
}

// ==================== 周期切换函数 ====================
function switchAlarmRatePeriod(period: number) {
  alarmRatePeriod.value = period
  loadAlarmRateData()
  loadDeviceStats()
}

function switchTimeIntervalPeriod(period: number) {
  timeIntervalPeriod.value = period
  loadTimeIntervalData()
}

function switchBarPeriod(period: number) {
  barPeriod.value = period
  loadAlarmTrendData()
}

function switchTopPeriod(period: number) {
  topPeriod.value = period
  loadAlarmRankData()
}

// ==================== 图表1: 告警级别环形图 ====================
const initDonutChart = () => {
  if (!donutChartRef.value) return
  if (donutChart) donutChart.dispose()
  donutChart = echarts.init(donutChartRef.value)
  const { urgent, important, normal } = alarmLevelCount.value
  const total = urgent + important + normal
  donutChart.setOption({
    series: [{
      type: 'pie', radius: ['55%', '80%'], center: ['50%', '50%'],
      label: {
        show: true, position: 'center', fontSize: 13, fontWeight: 'bold', color: '#FFD700',
        formatter: `${total}\n{sub|告警总数}`,
        rich: { sub: { fontSize: 10, color: 'rgba(255,255,255,0.6)', lineHeight: 18 } }
      },
      data: [
        { value: urgent, name: '紧急', itemStyle: { color: '#ff4444' } },
        { value: important, name: '重要', itemStyle: { color: '#ffb800' } },
        { value: normal, name: '一般', itemStyle: { color: '#67c23a' } }
      ],
      emphasis: { scale: false }
    }]
  })
}

// ==================== 图表2: 时段告警折线图（API数据驱动） ====================
const initHourlyChart = (apiData?: any) => {
  if (!hourlyChartRef.value) return
  if (hourlyChart) hourlyChart.dispose()
  hourlyChart = echarts.init(hourlyChartRef.value)

  // 从 API 数据中提取时间和告警数值
  let hours: string[] = []
  let urgentData: number[] = []
  let importantData: number[] = []
  let normalData: number[] = []

  if (apiData && apiData['3'] && apiData['2'] && apiData['1']) {
    // 使用紧急告警的时间轴作为基准
    const baseData = apiData['3'].length > 0 ? apiData['3']
      : apiData['2'].length > 0 ? apiData['2']
      : apiData['1']
    
    hours = baseData.map((item: any) => item.time_interval || '')
    urgentData = apiData['3'].map((item: any) => item.total_data || 0)
    importantData = apiData['2'].map((item: any) => item.total_data || 0)
    normalData = apiData['1'].map((item: any) => item.total_data || 0)
  } else {
    // 降级为空图表
    hours = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`)
    urgentData = hours.map(() => 0)
    importantData = hours.map(() => 0)
    normalData = hours.map(() => 0)
  }

  hourlyChart.setOption({
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(10,24,45,0.9)',
      borderColor: '#00d4ff',
      textStyle: { color: '#fff', fontSize: 11 }
    },
    legend: {
      data: ['紧急', '重要', '一般'],
      textStyle: { color: 'rgba(255,255,255,0.7)', fontSize: 10 },
      top: 0, right: 0,
      icon: 'roundRect', itemWidth: 10, itemHeight: 3,
    },
    grid: { left: 32, right: 12, top: 25, bottom: 22 },
    xAxis: {
      type: 'category', data: hours, boundaryGap: false,
      axisLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 9, interval: 'auto' },
      axisLine: { lineStyle: { color: 'rgba(0,212,255,0.2)' } }
    },
    yAxis: {
      type: 'value', minInterval: 1,
      axisLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 9 },
      splitLine: { lineStyle: { color: 'rgba(0,212,255,0.1)', type: 'dashed' } }
    },
    series: [
      {
        name: '紧急', type: 'line', data: urgentData, smooth: true, symbol: 'none',
        lineStyle: { color: '#ff4444', width: 2 },
        areaStyle: {
          color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: 'rgba(255,68,68,0.3)' }, { offset: 1, color: 'rgba(255,68,68,0.02)' }]
          }
        }
      },
      {
        name: '重要', type: 'line', data: importantData, smooth: true, symbol: 'none',
        lineStyle: { color: '#ffb800', width: 2 },
        areaStyle: {
          color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: 'rgba(255,184,0,0.3)' }, { offset: 1, color: 'rgba(255,184,0,0.02)' }]
          }
        }
      },
      {
        name: '一般', type: 'line', data: normalData, smooth: true, symbol: 'none',
        lineStyle: { color: '#67c23a', width: 2 },
        areaStyle: {
          color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: 'rgba(103,194,58,0.3)' }, { offset: 1, color: 'rgba(103,194,58,0.02)' }]
          }
        }
      },
    ]
  })
}

// ==================== 图表3: 设备状态环形图 ====================
const initDeviceDonut = () => {
  if (!deviceDonutRef.value) return
  if (deviceDonut) deviceDonut.dispose()
  deviceDonut = echarts.init(deviceDonutRef.value)
  const { fault, warning, normal, total } = deviceStats.value
  deviceDonut.setOption({
    series: [{
      type: 'pie', radius: ['55%', '80%'], center: ['50%', '50%'],
      label: {
        show: true, position: 'center', fontSize: 13, fontWeight: 'bold', color: '#FFD700',
        formatter: `${total}\n{sub|设备总数}`,
        rich: { sub: { fontSize: 10, color: 'rgba(255,255,255,0.6)', lineHeight: 18 } }
      },
      data: [
        { value: fault, name: '故障', itemStyle: { color: '#ff4444' } },
        { value: warning, name: '告警', itemStyle: { color: '#ffb800' } },
        { value: normal, name: '正常', itemStyle: { color: '#67c23a' } }
      ],
      emphasis: { scale: false }
    }]
  })
}

// ==================== 图表4: 告警次数统计（改为折线图） ====================
const initBarChart = (trendData?: any) => {
  if (!barChartRef.value) return
  if (barChart) barChart.dispose()
  barChart = echarts.init(barChartRef.value)
  
  let labels: string[] = []
  let emergentData: number[] = []
  let seriousData: number[] = []
  let commonlyData: number[] = []
  
  if (trendData && trendData.timeList) {
    labels = trendData.timeList
    emergentData = trendData.emergentList || []
    seriousData = trendData.seriousList || []
    commonlyData = trendData.commonlyList || []
  }

  barChart.setOption({
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(10,24,45,0.9)',
      borderColor: '#00d4ff',
      textStyle: { color: '#fff' }
    },
    legend: {
      data: ['紧急警告', '重要警告', '普通警告'],
      textStyle: { color: 'rgba(255,255,255,0.7)', fontSize: 10 },
      top: 0,
      icon: 'emptyCircle'
    },
    grid: { left: 35, right: 12, top: 35, bottom: 22 },
    xAxis: {
      type: 'category', data: labels,
      axisLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 10 },
      axisLine: { lineStyle: { color: 'rgba(0,212,255,0.2)' } }
    },
    yAxis: {
      type: 'value', minInterval: 1,
      axisLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 10 },
      splitLine: { lineStyle: { color: 'rgba(0,212,255,0.1)', type: 'solid' } }
    },
    series: [
      {
        name: '紧急警告', type: 'line', data: emergentData,
        itemStyle: { color: '#ff4d4f' }, lineStyle: { width: 2 }, symbol: 'circle', symbolSize: 6
      },
      {
        name: '重要警告', type: 'line', data: seriousData,
        itemStyle: { color: '#ff7a45' }, lineStyle: { width: 2 }, symbol: 'circle', symbolSize: 6
      },
      {
        name: '普通警告', type: 'line', data: commonlyData,
        itemStyle: { color: '#a0d911' }, lineStyle: { width: 2 }, symbol: 'circle', symbolSize: 6
      },
    ]
  }, true)
}

// ==================== 图表5: 设备告警TOP10（API驱动横向柱状） ====================
const initTopChart = (rankData?: any[]) => {
  if (!topChartRef.value) return
  if (topChart) topChart.dispose()
  topChart = echarts.init(topChartRef.value)
  
  // 取前10条，并按告警数升序排列（echarts横向柱状图从下到上）
  let devices: string[] = []
  let values: number[] = []
  
  if (rankData && rankData.length > 0) {
    const top10 = rankData.slice(0, 10).reverse()
    devices = top10.map(item => item.deviceName || '未知设备')
    values = top10.map(item => item.alarmcount || 0)
  }

  topChart.setOption({
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(10,24,45,0.9)',
      borderColor: '#00d4ff',
      textStyle: { color: '#fff' }
    },
    grid: { left: 80, right: 48, top: 6, bottom: 6 },
    xAxis: { type: 'value', show: false },
    yAxis: {
      type: 'category', data: devices, inverse: false,
      axisLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 11 },
      axisLine: { show: false }, axisTick: { show: false }
    },
    series: [{
      type: 'bar', data: values, barWidth: 12,
      label: { show: true, position: 'right', color: '#00d4ff', fontSize: 11, formatter: '{c}次' },
      itemStyle: {
        color: { type: 'linear', x: 0, y: 0, x2: 1, y2: 0,
          colorStops: [{ offset: 0, color: 'rgba(0,212,255,0.3)' }, { offset: 1, color: '#00d4ff' }]
        },
        borderRadius: [0, 4, 4, 0]
      }
    }]
  }, true)
}

// ==================== resize ====================
const handleResize = () => {
  donutChart?.resize()
  hourlyChart?.resize()
  deviceDonut?.resize()
  barChart?.resize()
  topChart?.resize()
}

// ==================== 生命周期 ====================
onMounted(async () => {
  // 首次加载所有真实API数据
  await loadAllData()
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  donutChart?.dispose()
  hourlyChart?.dispose()
  deviceDonut?.dispose()
  barChart?.dispose()
  topChart?.dispose()
  window.removeEventListener('resize', handleResize)
})
</script>

<style scoped lang="scss">
/* ========== 整体容器 ========== */
.alarm-overview-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

/* ========== 二级导航栏 ========== */
.sub-nav-bar {
  display: flex;
  align-items: center;
  gap: 0;
  padding: 0 16px;
  height: 42px;
  background: rgba(10, 24, 45, 0.9);
  border-bottom: 1px solid rgba(0, 212, 255, 0.2);
  flex-shrink: 0;

  .nav-tab {
    padding: 8px 20px;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.55);
    text-decoration: none;
    cursor: pointer;
    transition: all 0.25s;
    border-bottom: 2px solid transparent;
    line-height: 24px;

    &:hover {
      color: rgba(255, 255, 255, 0.85);
    }

    &.active {
      color: #00d4ff;
      border-bottom-color: #00d4ff;
      font-weight: 600;
      text-shadow: 0 0 8px rgba(0, 212, 255, 0.4);
    }
  }
}

/* ========== 概览正文区 ========== */
.overview-content {
  flex: 1;
  padding: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* ========== 面板通用 ========== */
.panel {
  background: rgba(10, 24, 45, 0.85);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 6px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.panel-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  font-size: 14px;
  font-weight: 600;
  color: #00d4ff;
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  text-shadow: 0 0 8px rgba(0, 212, 255, 0.4);
  flex-shrink: 0;
}

.panel-body {
  flex: 1;
  padding: 10px 14px;
  min-height: 0;
}

/* ========== 行高度（缩放适配：改为 min-height + flex） ========== */
.top-row {
  flex-shrink: 0;
  .el-col { min-height: 200px; height: clamp(200px, 22vh, 280px); } /* 缩放适配：弹性高度范围 */
}
.bottom-row {
  flex: 1;
  min-height: 0; /* 允许 flex 子元素正确收缩 */
  .el-col { min-height: 260px; height: 100%; } /* 缩放适配：随父容器弹性伸缩 */
}

/* ========== 统计面板 ========== */
.stat-panel {
  display: flex;
  gap: 10px;

  .stat-left {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .stat-numbers {
    display: flex;
    gap: clamp(10px, 1vw, 20px); /* 缩放适配 */
    margin-bottom: 6px;

    .stat-item {
      text-align: center;
      .stat-val { font-size: clamp(16px, 1.15vw, 22px); font-weight: 700; color: rgba(255,255,255,0.9); display: block; } /* 缩放适配 */
      .stat-val.highlight { color: #FFD700; }
      .stat-desc { font-size: clamp(9px, 0.52vw, 10px); color: rgba(255,255,255,0.5); } /* 缩放适配 */
    }
  }

  .donut-chart { width: clamp(80px, 5.7vw, 110px); height: clamp(80px, 5.7vw, 110px); } /* 缩放适配 */

  .stat-legend {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 7px;
    min-width: 95px;

    .legend-item {
      font-size: 11px;
      color: rgba(255,255,255,0.75);
      display: flex;
      align-items: center;
      gap: 5px;

      b { color: #fff; margin-left: auto; }

      .dot {
        width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
        &.urgent { background: #ff4444; }
        &.important { background: #ffb800; }
        &.normal { background: #67c23a; }
      }
    }
  }
}

/* ========== 设备面板 ========== */
.device-panel {
  display: flex;
  align-items: center;
  gap: 14px;

  .device-donut { width: clamp(90px, 6.25vw, 120px); height: clamp(90px, 6.25vw, 120px); flex-shrink: 0; } /* 缩放适配 */

  .device-legend {
    display: flex;
    flex-direction: column;
    gap: 10px;

    .device-stat-item {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: rgba(255,255,255,0.8);
      b { margin-left: auto; color: #fff; font-size: 15px; }
    }

    .dot-lg {
      width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0;
    }
  }
}

/* ========== 图表填充 ========== */
.chart-fill { width: 100%; height: 100%; }
.chart-fill-lg { width: 100%; height: calc(100% - 30px); }

/* ========== 汇总条 ========== */
.summary-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 4px;
  flex-wrap: wrap;

  .summary-tag {
    padding: 3px 10px;
    border-radius: 3px;
    font-size: 11px;
    color: rgba(255,255,255,0.85);
    b { margin-left: 3px; }

    &.urgent { background: rgba(255,68,68,0.15); border: 1px solid rgba(255,68,68,0.3); }
    &.important { background: rgba(103,194,58,0.15); border: 1px solid rgba(103,194,58,0.3); }
    &.normal { background: rgba(255,184,0,0.15); border: 1px solid rgba(255,184,0,0.3); }
    &.rate { background: rgba(0,212,255,0.1); border: 1px solid rgba(0,212,255,0.3); }
  }
}

/* ========== 周期标签 ========== */
.period-tabs {
  display: flex;
  gap: 3px;

  span {
    padding: 2px 8px;
    font-size: 11px;
    cursor: pointer;
    border-radius: 3px;
    color: rgba(255,255,255,0.5);
    font-weight: 400;
    transition: all 0.2s;

    &.active {
      background: rgba(0, 212, 255, 0.2);
      color: #00d4ff;
      border: 1px solid rgba(0, 212, 255, 0.4);
    }

    &:hover:not(.active) { color: rgba(255,255,255,0.8); }
  }
}
</style>
