<template>
  <DeviceMonitorLayout>
    <!-- 左侧设备树 -->
    <template #left>
      <div class="device-tree-panel">
        <!-- 搜索栏 -->
        <div class="tree-toolbar">
          <div class="search-box">
            <el-input
              v-model="deviceFilterText"
              placeholder="搜索设备"
              :prefix-icon="Search"
              clearable
            />
          </div>
          <div class="refresh-btn" @click="loadDeviceTree" title="刷新">
            <el-icon><Refresh /></el-icon>
          </div>
        </div>

        <!-- 设备树 -->
        <div class="tree-container" v-loading="deviceTreeLoading">
          <el-tree
            ref="deviceTreeRef"
            :data="deviceTreeData"
            :props="{ children: 'children', label: 'name' }"
            :filter-node-method="filterDeviceNode"
            :expand-on-click-node="false"
            :default-expanded-keys="defaultExpandedKeys"
            :highlight-current="true"
            node-key="id"
            class="device-tree"
            @node-click="handleDeviceNodeClick"
          >
            <template #default="{ data }">
              <div class="tree-node-content">
                <!-- 根节点图标：工厂 -->
                <el-icon class="tree-node-icon icon-root" v-if="data.isRoot">
                  <OfficeBuilding />
                </el-icon>
                <!-- 设备节点图标：闪电 -->
                <el-icon class="tree-node-icon icon-device" v-else>
                  <Lightning />
                </el-icon>
                <span class="tree-node-label" :title="data.name">{{ data.name }}</span>
                <!-- 设备SN号小标 -->
                <span class="tree-node-sn" v-if="data.sn">{{ data.sn }}</span>
              </div>
            </template>
          </el-tree>
          <div class="tree-empty" v-if="!deviceTreeLoading && deviceTreeData.length === 0">
            <el-empty description="暂无设备数据" :image-size="60" />
          </div>
        </div>
      </div>
    </template>

    <!-- 右侧内容 -->
    <template #right>
      <div class="alarm-overview-content">
        <!-- 顶部三列 -->
        <div class="top-row" :class="{ 'mobile-top-row': isMobile }">
          <!-- 设备概览 -->
          <div class="stat-card">
            <div class="card-title">设备概览</div>
            <div class="alarm-stats">
              <div class="overview-grid">
                <div class="overview-item">
                  <div class="label">所有设备</div>
                  <div class="value">{{ deviceOverview.allDevices }}</div>
                </div>
                <div class="overview-item">
                  <div class="label">在线设备</div>
                  <div class="value">{{ deviceOverview.onLineDevices }}</div>
                </div>
                <div class="overview-item">
                  <div class="label">活跃设备</div>
                  <div class="value">{{ deviceOverview.activeDevices }}</div>
                </div>
                <div class="overview-item">
                  <div class="label">告警设备</div>
                  <div class="value">{{ deviceOverview.alertDevices }}</div>
                </div>
                <div class="overview-item">
                  <div class="label">告警量</div>
                  <div class="value">{{ deviceOverview.dailyOperation }}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 今日新增告警 -->
          <div class="chart-card">
            <div class="card-title">今日新增告警</div>
            <div ref="todayChartRef" class="mini-chart"></div>
          </div>

          <!-- 设备统计 -->
          <div class="device-card">
            <div class="card-title">设备统计</div>
            <div class="device-stats-grid">
              <div class="stat-item monitor">
                <div class="label">监测数据</div>
                <div class="value">{{ deviceStats.monitorData }}</div>
              </div>
              <div class="stat-item alert">
                <div class="label">告警数量</div>
                <div class="value">{{ deviceStats.alertNum }}</div>
              </div>
              <div class="stat-item operation">
                <div class="label">操作量</div>
                <div class="value">{{ deviceStats.operationLog }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 底部两列 -->
        <div class="bottom-row" :class="{ 'mobile-bottom-row': isMobile }">
          <!-- 告警次数统计 - 柱状图（真实接口） -->
          <div class="chart-card">
            <div class="card-header">
              <span class="card-title">告警次数统计</span>
              <div class="controls">
                <el-radio-group v-model="trendTimeRange" @change="fetchAlarmCountStats">
                  <el-radio-button label="24h">日</el-radio-button>
                  <el-radio-button label="7d">周</el-radio-button>
                  <el-radio-button label="30d">月</el-radio-button>
                </el-radio-group>
              </div>
            </div>
            <!-- 统计汇总行 -->
            <div class="alarm-summary-bar">
              <span class="summary-item">
                已产生 <em>{{ alarmCountStat.alarmSum }}</em> 条
              </span>
              <span class="summary-item">
                口确认 <em class="green">{{ alarmCountStat.confirmAlarmSum }}</em> 条
              </span>
              <span class="summary-item">
                误报 <em class="red">{{ alarmCountStat.falseAlarmSum }}</em> 条
              </span>
              <span class="summary-item">
                准确率 <em class="cyan">{{ alarmCountStat.accuracy }}%</em>
              </span>
            </div>
            <div ref="trendChartRef" class="chart" v-loading="trendLoading"></div>
          </div>

          <!-- 设备告警TOP10 - 横条图（真实接口） -->
          <div class="chart-card">
            <div class="card-header">
              <span class="card-title">设备告警TOP10</span>
              <div class="controls">
                <el-radio-group v-model="top10TimeRange" @change="fetchTop10Data">
                  <el-radio-button label="24h">日</el-radio-button>
                  <el-radio-button label="7d">周</el-radio-button>
                  <el-radio-button label="30d">月</el-radio-button>
                </el-radio-group>
              </div>
            </div>
            <div ref="rankChartRef" class="chart" v-loading="top10Loading"></div>
          </div>
        </div>
      </div>
    </template>
  </DeviceMonitorLayout>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, onBeforeUnmount, watch } from 'vue'
import { ElMessage } from 'element-plus'
import * as echarts from 'echarts'
import {
  OfficeBuilding,
  Lightning,
  Search,
  Refresh
} from '@element-plus/icons-vue'
import type { ElTree } from 'element-plus'
import DeviceMonitorLayout from '@/components/layout/DeviceMonitorLayout.vue'
import {
  getMonitorData,
  getAlertNum,
  getOperationLog,
  getAllDevices,
  getOnLineDeviceNum,
  getActiveDevicesNum,
  getAlertDevicesNum,
  getDailyOperation,
  getAlarmCountStats,
  getDeviceAlarmTop10,
  getDeviceSelectionList
} from '@/api/alarm/overview'

// ===================== 左侧设备树状态 =====================

/** 设备树数据节点类型 */
interface DeviceNode {
  id: string | number
  name: string
  sn?: string
  isRoot?: boolean
  children?: DeviceNode[]
  [key: string]: any
}

const deviceTreeRef = ref<InstanceType<typeof ElTree>>()
const deviceFilterText = ref('')
const deviceTreeData = ref<DeviceNode[]>([])
const deviceTreeLoading = ref(false)
/** 默认展开根节点 */
const defaultExpandedKeys = ref<(string | number)[]>(['ROOT'])
/** 当前选中的设备SN或名称 */
const selectedDeviceSn = ref<string | undefined>(undefined)
const selectedDeviceId  = ref<string | number | undefined>(undefined)

/**
 * 加载设备树
 * 调用 /device/deviceSelection 接口，将平铺设备列表组织为带根节点的树结构
 */
async function loadDeviceTree() {
  deviceTreeLoading.value = true
  try {
    const list = await getDeviceSelectionList()

    // 构造带根节点的单层树结构
    const rootNode: DeviceNode = {
      id: 'ROOT',
      name: '所有设备',
      isRoot: true,
      children: list.map(item => ({
        id: item.id,
        name: item.name,
        sn: item.sn,
        isRoot: false,
        children: []
      }))
    }

    deviceTreeData.value = [rootNode]
    // 默认展开根节点
    defaultExpandedKeys.value = ['ROOT']
  } catch (error) {
    console.error('[告警概览] 加载设备树失败:', error)
    // 加载失败时显示根节点（空列表）
    deviceTreeData.value = [{
      id: 'ROOT',
      name: '所有设备',
      isRoot: true,
      children: []
    }]
  } finally {
    deviceTreeLoading.value = false
  }
}

/** 设备树搜索过滤 */
function filterDeviceNode(value: string, data: any) {
  if (!value) return true
  return (data.name || '').includes(value) || (data.sn || '').includes(value)
}

/** 监听搜索文本变化，实时过滤 */
watch(deviceFilterText, (val) => {
  deviceTreeRef.value?.filter(val)
})

/** 处理设备树节点点击：选中非根节点的设备 */
function handleDeviceNodeClick(data: DeviceNode) {
  if (data.isRoot) return   // 根节点不触发查询

  // 更新选中状态
  selectedDeviceId.value  = data.id
  selectedDeviceSn.value  = data.sn || String(data.id)

  // 刷新图表数据（按选中设备过滤）
  fetchAlarmCountStats()
  fetchTop10Data()
}

// ===================== 设备统计和概览 =====================

const deviceStats = ref({
  monitorData: 0,
  alertNum: 0,
  operationLog: 0
})

const deviceOverview = ref({
  allDevices: 0,
  onLineDevices: 0,
  activeDevices: 0,
  alertDevices: 0,
  dailyOperation: 0
})

/** 移动端检测 */
const isMobile = ref(false)

const checkIsMobile = () => {
  const newVal = window.innerWidth <= 768
  const changed = isMobile.value !== newVal
  isMobile.value = newVal
  if (changed) {
    setTimeout(() => {
      todayChart?.dispose()
      todayChart = null
      initTodayChart()
      trendChart?.dispose()
      trendChart = null
      fetchAlarmCountStats()
      rankChart?.dispose()
      rankChart = null
      fetchTop10Data()
    }, 300)
  } else {
    setTimeout(() => {
      todayChart?.resize()
      trendChart?.resize()
      rankChart?.resize()
    }, 100)
  }
}

/** 获取设备概览统计 */
async function fetchDeviceOverview() {
  const item = 1
  try {
    const [allDevices, onLineDevices, activeDevices, alertDevices, dailyOperation] = await Promise.all([
      getAllDevices(),
      getOnLineDeviceNum(),
      getActiveDevicesNum(item),
      getAlertDevicesNum(item),
      getDailyOperation(item)
    ])
    deviceOverview.value = { allDevices, onLineDevices, activeDevices, alertDevices, dailyOperation }
  } catch (error) {
    console.error('[告警概览] 设备概览加载失败:', error)
  }
}

/** 获取设备统计（监测数据/告警数量/操作量） */
async function fetchDeviceStats() {
  const item = 1
  try {
    const [monitorData, alertNum, operationLog] = await Promise.all([
      getMonitorData(item),
      getAlertNum(item),
      getOperationLog(item)
    ])
    deviceStats.value = { monitorData, alertNum, operationLog }
  } catch (error) {
    console.error('[告警概览] 设备统计加载失败:', error)
  }
}

// ===================== 告警次数统计（柱状图） =====================

/** 时间范围：日/周/月对应 item 参数 */
const trendTimeRange = ref('7d')
const trendLoading   = ref(false)
const trendChartRef  = ref<HTMLElement>()
let trendChart: echarts.ECharts | null = null

/** 统计汇总数据（显示在图表上方的摘要行） */
const alarmCountStat = ref({
  alarmSum: 0,
  confirmAlarmSum: 0,
  falseAlarmSum: 0,
  accuracy: '0.0'
})

/** 时间范围标签转 item 参数映射 */
const timeRangeToItem: Record<string, number> = {
  '24h': 1,
  '3d': 3,
  '7d': 7,
  '15d': 15,
  '30d': 30
}

/**
 * 获取并渲染告警次数统计柱状图
 * 数据接口：/index/timeIntervalLogs（真实后端）
 */
async function fetchAlarmCountStats() {
  trendLoading.value = true
  try {
    const item = timeRangeToItem[trendTimeRange.value] || 7
    const result = await getAlarmCountStats(item)

    // 更新汇总行数据
    alarmCountStat.value = {
      alarmSum:        result.alarmSum,
      confirmAlarmSum: result.confirmAlarmSum,
      falseAlarmSum:   result.falseAlarmSum,
      accuracy:        result.accuracy
    }

    // 构建 ECharts 柱状图配置
    const option: echarts.EChartsOption = {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(10,30,50,0.9)',
        borderColor: 'rgba(0,212,255,0.5)',
        textStyle: { color: '#fff' },
        axisPointer: { type: 'shadow' }
      },
      legend: {
        data: ['新告警', '已确认'],
        textStyle: { color: '#fff', fontSize: isMobile.value ? 11 : 13 },
        top: '6px'
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '3%',
        top: '40px',
        containLabel: true
      },
      xAxis: {
        type: 'category',
        data: result.timeList,
        axisLabel: {
          color: 'rgba(255,255,255,0.7)',
          fontSize: isMobile.value ? 10 : 12,
          rotate: result.timeList.length > 15 ? 40 : 0
        },
        axisLine: { lineStyle: { color: 'rgba(0,212,255,0.3)' } }
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
        axisLine: { lineStyle: { color: 'rgba(0,212,255,0.3)' } },
        splitLine: { lineStyle: { color: 'rgba(0,212,255,0.1)' } }
      },
      series: [
        {
          name: '新告警',
          type: 'bar',
          barMaxWidth: 30,
          itemStyle: { color: '#FF6B6B', borderRadius: [3, 3, 0, 0] },
          data: result.newAlarmList
        },
        {
          name: '已确认',
          type: 'bar',
          barMaxWidth: 30,
          itemStyle: { color: '#52C41A', borderRadius: [3, 3, 0, 0] },
          data: result.confirmAlarmList
        }
      ]
    }

    if (!trendChartRef.value) return
    if (!trendChart) trendChart = echarts.init(trendChartRef.value)
    trendChart.setOption(option, { notMerge: true })
    setTimeout(() => trendChart?.resize(), 100)
  } catch (error) {
    console.error('[告警概览] 告警次数统计加载失败:', error)
    ElMessage.error('加载告警次数统计失败')
  } finally {
    trendLoading.value = false
  }
}

// ===================== 设备告警TOP10（横条图） =====================

const top10TimeRange = ref('7d')
const top10Loading   = ref(false)
const rankChartRef   = ref<HTMLElement>()
let rankChart: echarts.ECharts | null = null

/**
 * 获取并渲染设备告警TOP10横条图
 * 数据接口：/api/operation-logs/alarmList（真实后端，按 source 分组统计）
 */
async function fetchTop10Data() {
  top10Loading.value = true
  try {
    const item = timeRangeToItem[top10TimeRange.value] || 7
    const list = await getDeviceAlarmTop10(item)

    // 反转顺序以使最高项显示在顶部
    const reversed = [...list].reverse()
    const names  = reversed.map(d => d.deviceName)
    const counts = reversed.map(d => d.alarmcount)

    const maxVal = Math.max(...counts, 1)

    const option: echarts.EChartsOption = {
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(10,30,50,0.9)',
        borderColor: 'rgba(0,212,255,0.5)',
        textStyle: { color: '#fff' },
        axisPointer: { type: 'shadow' },
        formatter: (params: any) => {
          const p = Array.isArray(params) ? params[0] : params
          return `${p.name}：<b>${p.value}</b> 次`
        }
      },
      grid: {
        left: isMobile.value ? '2%' : '3%',
        right: '8%',
        bottom: '3%',
        top: '5%',
        containLabel: true
      },
      xAxis: {
        type: 'value',
        axisLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
        axisLine: { lineStyle: { color: 'rgba(0,212,255,0.3)' } },
        splitLine: { lineStyle: { color: 'rgba(0,212,255,0.1)' } }
      },
      yAxis: {
        type: 'category',
        data: names,
        axisLabel: {
          color: 'rgba(255,255,255,0.85)',
          fontSize: isMobile.value ? 10 : 12,
          formatter: (val: string) => val.length > 8 ? val.substring(0, 8) + '…' : val
        },
        axisLine: { lineStyle: { color: 'rgba(0,212,255,0.3)' } }
      },
      series: [
        {
          name: '告警次数',
          type: 'bar',
          barMaxWidth: 20,
          data: counts.map((v, i) => ({
            value: v,
            itemStyle: {
              // 渐变色：TOP1 最亮，颜色从青蓝到深蓝
              color: {
                type: 'linear',
                x: 0, y: 0, x2: 1, y2: 0,
                colorStops: [
                  { offset: 0, color: `rgba(0,212,255,${0.4 + (i / names.length) * 0.6})` },
                  { offset: 1, color: `rgba(0,100,200,${0.3 + (i / names.length) * 0.5})` }
                ]
              },
              borderRadius: [0, 3, 3, 0]
            }
          })),
          label: {
            show: true,
            position: 'right',
            color: 'rgba(255,255,255,0.85)',
            fontSize: 12,
            formatter: '{c}次'
          }
        }
      ]
    }

    if (!rankChartRef.value) return
    if (!rankChart) rankChart = echarts.init(rankChartRef.value)
    rankChart.setOption(option, { notMerge: true })
    setTimeout(() => rankChart?.resize(), 100)
  } catch (error) {
    console.error('[告警概览] 设备告警TOP10加载失败:', error)
    ElMessage.error('加载设备告警TOP10失败')
  } finally {
    top10Loading.value = false
  }
}

// ===================== 今日告警小图（顶部） =====================

const todayChartRef = ref<HTMLElement>()
let todayChart: echarts.ECharts | null = null

/** 初始化今日新增告警折线图（调用时序接口获取当日24小时数据） */
async function initTodayChart() {
  if (!todayChartRef.value) return
  if (!todayChart) todayChart = echarts.init(todayChartRef.value)

  try {
    // 使用 item=1 拉取24小时数据
    const result = await getAlarmCountStats(1)
    const hours = result.timeList.length > 0
      ? result.timeList
      : Array.from({ length: 24 }, (_, i) => `${i}:00`)
    const data = result.timeList.length > 0
      ? result.newAlarmList
      : Array(24).fill(0)

    todayChart.setOption({
      tooltip: { trigger: 'axis', textStyle: { color: '#fff' }, backgroundColor: 'rgba(10,30,50,0.9)' },
      grid: { left: '3%', right: '4%', bottom: '3%', top: '5%', containLabel: true },
      xAxis: {
        type: 'category',
        data: hours,
        axisLabel: { color: '#fff', interval: Math.floor(hours.length / 6) }
      },
      yAxis: { type: 'value', axisLabel: { color: '#fff' }, splitLine: { lineStyle: { color: 'rgba(0,212,255,0.1)' } } },
      series: [{
        type: 'line',
        data: data,
        smooth: true,
        itemStyle: { color: '#FF6B6B' },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(255,107,107,0.5)' },
              { offset: 1, color: 'rgba(255,107,107,0.05)' }
            ]
          }
        }
      }]
    })
  } catch (e) {
    // 降级为空图
    todayChart.setOption({
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: { type: 'category', data: [] },
      yAxis: { type: 'value' },
      series: [{ type: 'line', data: [] }]
    })
  }
}

// ===================== 生命周期 =====================

async function initData() {
  await Promise.all([
    loadDeviceTree(),          // 左侧设备树
    fetchDeviceOverview(),     // 设备概览数
    fetchDeviceStats(),        // 设备统计三项
    fetchAlarmCountStats(),    // 柱状图
    fetchTop10Data()           // TOP10横条图
  ])
}

onMounted(() => {
  checkIsMobile()
  window.addEventListener('resize', checkIsMobile)

  setTimeout(() => {
    initData()
    initTodayChart()
  }, 200)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', checkIsMobile)
})

onUnmounted(() => {
  trendChart?.dispose();  trendChart  = null
  rankChart?.dispose();   rankChart   = null
  todayChart?.dispose();  todayChart  = null
})

watch(isMobile, () => {
  setTimeout(() => {
    todayChart?.dispose();  todayChart  = null
    trendChart?.dispose();  trendChart  = null
    rankChart?.dispose();   rankChart   = null
    setTimeout(() => {
      initTodayChart()
      fetchAlarmCountStats()
      fetchTop10Data()
    }, 100)
  }, 200)
})
</script>

<style scoped lang="scss">
/* ===================== 左侧设备树 ===================== */
.device-tree-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.tree-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px 16px 12px;
  border-bottom: 1px solid rgba(0, 212, 255, 0.2);
  flex-shrink: 0;
}

.search-box {
  flex: 1;
  :deep(.el-input__wrapper) {
    background: rgba(0, 30, 60, 0.6);
    border: 1px solid rgba(0, 212, 255, 0.3);
    border-radius: 4px;
    &:hover { border-color: rgba(0, 212, 255, 0.5); }
    &.is-focus { border-color: #00d4ff; box-shadow: 0 0 8px rgba(0, 212, 255, 0.3); }
  }
  :deep(.el-input__inner) {
    color: #fff;
    &::placeholder { color: rgba(255, 255, 255, 0.5); }
  }
  :deep(.el-input__prefix) { color: #00d4ff; }
}

.refresh-btn {
  width: 32px; height: 32px;
  display: flex; align-items: center; justify-content: center;
  background: rgba(0, 30, 60, 0.6);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.3s;
  &:hover { border-color: #00d4ff; background: rgba(0, 212, 255, 0.1); }
  .el-icon { color: #00d4ff; font-size: 16px; }
}

.tree-container {
  flex: 1;
  overflow: auto;
  
  &::-webkit-scrollbar { width: 6px; height: 6px; }
  &::-webkit-scrollbar-track { background: rgba(10, 30, 50, 0.4); border-radius: 4px; }
  &::-webkit-scrollbar-thumb {
    background: rgba(0, 212, 255, 0.4);
    border-radius: 4px;
    &:hover { background: rgba(0, 212, 255, 0.6); }
  }
}

.tree-empty {
  padding: 40px 0;
  display: flex;
  justify-content: center;
  :deep(.el-empty__description) { color: rgba(255,255,255,0.5); }
}

// 设备树样式
.device-tree {
  background: transparent !important;
  
  :deep(.el-tree-node__content) {
    height: 36px;
    &:hover { background: rgba(0, 212, 255, 0.1); }
  }
  
  :deep(.el-tree-node.is-current > .el-tree-node__content) {
    background: rgba(0, 212, 255, 0.15);
    border-left: 2px solid #00d4ff;
  }
  
  :deep(.el-tree__empty-block) { background: transparent; }
}

// 树节点内容
.tree-node-content {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  overflow: hidden;
}

.tree-node-icon {
  font-size: 14px;
  flex-shrink: 0;
  
  &.icon-root   { color: #ffd700; }   // 根节点金色
  &.icon-device { color: #00d4ff; }   // 设备节点青蓝
}

.tree-node-label {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: rgba(255, 255, 255, 0.85);
  font-size: 13px;
}

.tree-node-sn {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.4);
  flex-shrink: 0;
  max-width: 70px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ===================== 右侧内容区域 ===================== */
.alarm-overview-content {
  width: 100%;
  height: 100%;
  padding: 20px;
  box-sizing: border-box;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 20px;

  @media (max-width: 768px) { padding: 12px; gap: 16px; }
  @media (max-width: 480px) { padding: 8px; gap: 12px; }

  // 自定义滚动条
  &::-webkit-scrollbar { width: 6px; }
  &::-webkit-scrollbar-track { background: rgba(10, 30, 50, 0.4); border-radius: 3px; }
  &::-webkit-scrollbar-thumb {
    background: rgba(0, 212, 255, 0.3);
    border-radius: 3px;
    &:hover { background: rgba(0, 212, 255, 0.5); }
  }

  .top-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 20px;
    &.mobile-top-row { grid-template-columns: 1fr; gap: 16px; }
  }

  .bottom-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    flex: 1;
    min-height: 500px;
    &.mobile-bottom-row { grid-template-columns: 1fr; gap: 16px; min-height: auto; }
  }

  // 通用卡片
  .stat-card, .device-card, .chart-card {
    background: rgba(10, 30, 50, 0.6);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(0, 212, 255, 0.2);
    border-radius: 6px;
    padding: 20px;
    box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3);
    transition: all 0.3s ease;
    &:hover { border-color: rgba(0, 212, 255, 0.4); box-shadow: 0 4px 20px rgba(0, 212, 255, 0.2); }
    @media (max-width: 768px) { padding: 16px; }
    @media (max-width: 480px) { padding: 12px; }
  }

  // 设备概览卡
  .stat-card {
    .card-title {
      font-size: 16px; font-weight: 600; color: #00d4ff;
      margin-bottom: 16px;
      text-shadow: 0 0 10px rgba(0, 212, 255, 0.5);
      text-align: center;
    }
    .overview-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 10px;
      @media (max-width: 768px) { grid-template-columns: repeat(3, 1fr); }
      @media (max-width: 480px) { grid-template-columns: repeat(2, 1fr); }

      .overview-item {
        text-align: center;
        padding: 12px 6px;
        background: rgba(0, 212, 255, 0.1);
        border: 1px solid rgba(0, 212, 255, 0.2);
        border-radius: 4px;
        transition: all 0.3s;
        &:hover { border-color: rgba(0, 212, 255, 0.5); transform: translateY(-2px); }
        .label { font-size: 12px; color: rgba(255,255,255,0.6); margin-bottom: 6px; }
        .value { font-size: 20px; font-weight: 600; color: #00d4ff; }
      }
    }
  }

  // 设备统计卡
  .device-card {
    .card-title { font-size: 16px; font-weight: 600; color: #00d4ff; margin-bottom: 16px; text-shadow: 0 0 10px rgba(0,212,255,0.5); }
    .device-stats-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 14px;
      .stat-item {
        text-align: center;
        padding: 16px 8px;
        background: rgba(0, 212, 255, 0.1);
        border: 1px solid rgba(0, 212, 255, 0.2);
        border-radius: 4px;
        transition: all 0.3s;
        &:hover { border-color: rgba(0, 212, 255, 0.5); transform: translateY(-2px); }
        .label { font-size: 13px; color: rgba(255,255,255,0.65); margin-bottom: 8px; }
        .value { font-size: 22px; font-weight: 600; color: #00d4ff; }
        &.alert .value  { color: #FF6B6B; }
        &.operation .value { color: #52C41A; }
      }
    }
  }

  // 图表卡
  .chart-card {
    display: flex;
    flex-direction: column;
    
    .card-title {
      font-size: 16px; font-weight: 600; color: #00d4ff;
      text-shadow: 0 0 10px rgba(0, 212, 255, 0.5);
    }
    
    // 今日告警小图
    .mini-chart { height: 180px; width: 100%; min-height: 120px; @media (max-width: 768px) { height: 140px; } }
    
    // 底部图表头部
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      flex-shrink: 0;
      @media (max-width: 768px) {
        flex-direction: column;
        gap: 10px;
        align-items: flex-start;
      }
    }

    // 告警摘要行
    .alarm-summary-bar {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 8px;
      padding: 8px 12px;
      background: rgba(0, 212, 255, 0.05);
      border: 1px solid rgba(0, 212, 255, 0.15);
      border-radius: 4px;
      flex-shrink: 0;
      
      .summary-item {
        font-size: 13px;
        color: rgba(255,255,255,0.7);
        
        em {
          font-style: normal;
          font-weight: 700;
          color: #00d4ff;
          margin: 0 2px;
          &.green { color: #52C41A; }
          &.red   { color: #FF6B6B; }
          &.cyan  { color: #00d4ff; }
        }
      }
    }

    // 主图表区域
    .chart { flex: 1; min-height: 350px; }
  }
}

// Element Plus 组件样式覆盖
:deep(.el-radio-group) {
  .el-radio-button__inner {
    background: rgba(0, 212, 255, 0.1);
    border-color: rgba(0, 212, 255, 0.3);
    color: rgba(255, 255, 255, 0.85);
    transition: all 0.3s;
    &:hover { background: rgba(0, 212, 255, 0.2); border-color: #00d4ff; color: #fff; }
  }
  .el-radio-button__original-radio:checked + .el-radio-button__inner {
    background: rgba(0, 212, 255, 0.3);
    border-color: #00d4ff;
    color: #fff;
    box-shadow: 0 0 10px rgba(0, 212, 255, 0.3);
  }
}
</style>
