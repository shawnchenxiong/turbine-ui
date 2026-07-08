<template>
  <DeviceMonitorLayout>
    <!-- ========== 左侧工艺流程/监控点树（多选模式） ========== -->
    <template #left>
      <div style="padding: 10px; color: #fff; height: 100%; display: flex; flex-direction: column;">
        <el-input v-model="treeSearch" placeholder="搜索监控点" clearable style="margin-bottom: 15px; flex-shrink: 0;" />

        <!-- 加载中 -->
        <div v-if="treeLoading" class="tree-loading" style="flex-shrink: 0;">
          <el-icon class="is-loading"><Loading /></el-icon>
          <span>加载中...</span>
        </div>

        <!-- 工艺流程树（支持多选复选框） -->
        <el-tree
          v-else
          ref="treeRef"
          :data="filteredTreeData"
          :props="treeProps"
          node-key="value"
          :default-expanded-keys="defaultExpandedKeys"
          show-checkbox
          check-strictly
          @check="handleTreeCheck"
          highlight-current
          :expand-on-click-node="true"
          style="background: transparent; color: #fff; flex: 1; overflow: auto; margin-bottom: 10px;"
        >
          <template #default="{ data }">
            <span class="tree-node-label">
              <el-icon v-if="!data.children || data.children.length === 0" class="leaf-icon"><Monitor /></el-icon>
              {{ data.label }}
            </span>
          </template>
        </el-tree>

        <!-- 已选中的监控点列表 -->
        <div class="selected-points-box" v-if="selectedPoints.length > 0">
          <div class="sp-header">
            <span>已选 {{ selectedPoints.length }} 个监控点</span>
            <el-button type="danger" link size="small" @click="clearAllSelected">清空</el-button>
          </div>
          <div class="sp-list">
            <el-tag
              v-for="pt in selectedPoints"
              :key="pt.value"
              closable
              size="small"
              :color="getSeriesColor(pt.value, 0.2)"
              :style="{ borderColor: getSeriesColor(pt.value, 0.6), color: getSeriesColor(pt.value, 1) }"
              @close="removeSelectedPoint(pt.value)"
              class="sp-tag"
            >
              {{ pt.label }}
            </el-tag>
          </div>
        </div>

        <!-- 手动测试点位 -->
        <div class="manual-test-box">
          <div class="test-title">手动测试点位</div>
          <el-input v-model="testPointId" placeholder="点位ID (如: 14030)" size="small" style="margin-bottom: 8px;" clearable />
          <el-input v-model="testTenantId" placeholder="租户ID (如: 1)" size="small" style="margin-bottom: 8px;" clearable />
          <el-button type="primary" size="small" style="width: 100%;" @click="handleManualTest">
            {{ dataMode === 'realtime' ? '连接实时数据' : '查询历史数据' }}
          </el-button>
        </div>
      </div>
    </template>

    <!-- ========== 右侧内容区 ========== -->
    <template #right>
      <div class="content-container">
        <!-- 顶部控制栏 -->
        <div class="control-bar">
          <div class="left-controls">
            <div class="current-point-info">
              <span class="point-label">
                {{ selectedPoints.length > 0 ? `已选 ${selectedPoints.length} 个监控点进行对比` : '请选择监控点' }}
              </span>
              <!-- 实时模式下的总连接状态 -->
              <el-tag
                v-if="selectedPoints.length > 0 && dataMode === 'realtime'"
                :type="overallWsStatusType"
                size="small"
                class="ws-status-tag"
              >
                {{ overallWsStatusText }}
              </el-tag>
            </div>
          </div>

          <div class="right-controls">
            <!-- 数据模式切换 -->
            <el-radio-group v-model="dataMode" size="default" @change="handleModeChange">
              <el-radio-button label="realtime">实时数据</el-radio-button>
              <el-radio-button label="history">历史数据</el-radio-button>
              <el-radio-button label="real">采集真实值</el-radio-button>
            </el-radio-group>

            <!-- 图表视图模式 -->
            <el-radio-group v-model="chartViewMode" size="default">
              <el-radio-button label="line">趋势曲线</el-radio-button>
              <el-radio-button label="heatmap">时间热力图</el-radio-button>
            </el-radio-group>

            <!-- 刷新按钮 -->
            <el-button :icon="Refresh" @click="handleRefresh">刷新</el-button>
          </div>
        </div>

        <!-- 历史数据查询条件（独立一行） -->
        <div class="history-control-bar" v-if="dataMode === 'history' || dataMode === 'real'">
          <div class="history-controls-row">
            <!-- 粒度选择 -->
            <el-select v-model="historyDateType" size="default" class="granularity-select" @change="handleGranularityChange">
              <el-option label="按小时" value="hour" />
              <el-option label="按日" value="date" />
              <el-option label="按月" value="month" />
              <el-option label="按年" value="year" />
            </el-select>

            <!-- 快速时间范围选择 -->
            <div class="quick-range-group">
              <el-button
                v-for="item in quickRangeOptions"
                :key="item.label"
                :type="activeQuickRange === item.label ? 'primary' : 'default'"
                size="small"
                @click="applyQuickRange(item.label)"
              >
                {{ item.label }}
              </el-button>
            </div>

            <!-- 按小时模式：独立的起始/结束日期时间选择器 -->
            <template v-if="historyDateType === 'hour'">
              <el-date-picker
                v-model="historyStartDateTime"
                type="datetime"
                placeholder="开始时间"
                format="YYYY-MM-DD HH:00"
                value-format="YYYY-MM-DD HH:00"
                size="default"
                clearable
                style="width: 190px;"
                @change="activeQuickRange = ''"
              />
              <span style="color: rgba(255,255,255,0.6); margin: 0 4px;">至</span>
              <el-date-picker
                v-model="historyEndDateTime"
                type="datetime"
                placeholder="结束时间"
                format="YYYY-MM-DD HH:00"
                value-format="YYYY-MM-DD HH:00"
                size="default"
                clearable
                style="width: 190px;"
                @change="activeQuickRange = ''"
              />
            </template>
            <!-- 其他粒度：统一范围选择器 -->
            <el-date-picker
              v-else
              v-model="historyDateRange"
              :type="historyRangePickerType"
              range-separator="至"
              start-placeholder="开始时间"
              end-placeholder="结束时间"
              :format="historyDateFormat"
              :value-format="historyDateFormat"
              size="default"
              clearable
              style="width: 340px;"
              @change="activeQuickRange = ''"
            />

            <!-- 查询按钮 -->
            <el-button type="primary" :icon="Search" @click="handleHistoryQuery" :loading="historyLoading">
              查询
            </el-button>

            <!-- 求平均下拉菜单 (仅在历史数据模式下显示) -->
            <el-dropdown v-if="dataMode === 'history'" trigger="click" @command="handleAverageCommand" :disabled="selectedPoints.length === 0 || rawDataMap.size === 0">
              <el-button :type="averageGranularity ? 'warning' : 'default'">
                {{ averageGranularity ? `平均(${averageGranularityLabel})` : '求平均' }}
                <el-icon class="el-icon--right"><ArrowDown /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="hour" :class="{ 'is-active': averageGranularity === 'hour' }">按小时平均</el-dropdown-item>
                  <el-dropdown-item command="date" :class="{ 'is-active': averageGranularity === 'date' }">按日平均</el-dropdown-item>
                  <el-dropdown-item command="week" :class="{ 'is-active': averageGranularity === 'week' }">按周平均</el-dropdown-item>
                  <el-dropdown-item command="month" :class="{ 'is-active': averageGranularity === 'month' }">按月平均</el-dropdown-item>
                  <el-dropdown-item command="" divided>取消平均</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </div>

        <!-- 实时数据显示控制（独立一行） -->
        <div class="realtime-control-bar" v-if="dataMode === 'realtime'">
          <div class="realtime-controls-row">
            <span class="control-label">显示图表点数:</span>
            <el-input-number v-model="chartMaxPoints" :min="10" :max="10000" :step="100" size="default" style="width: 120px;" controls-position="right" />
            <span class="control-label">显示表格条数:</span>
            <el-input-number v-model="tableMaxPoints" :min="10" :max="2000" :step="50" size="default" style="width: 120px;" controls-position="right" />
          </div>
        </div>

        <!-- 统计信息区已移除，避免与左侧树选中状态不一致的问题 -->

        <!-- 分页签展示：趋势图表与数据明细，分别撑满整个窗口 -->
        <el-tabs v-model="activeTab" class="trend-tabs" @tab-change="handleTabChange">
          <!-- 趋势图表页签 -->
          <el-tab-pane label="趋势图表" name="chart">
            <div class="chart-wrapper">
              <div class="chart-mode-tip">{{ chartModeTip }}</div>
              <div v-if="chartViewMode === 'heatmap'" class="heatmap-config-bar">
                <div class="heatmap-config-item">
                  <span class="config-label">平滑窗口</span>
                  <el-input-number v-model="heatmapSmoothingWindow" :min="1" :max="30" :step="1" size="small" style="width: 110px;" controls-position="right" />
                </div>
                <div class="heatmap-config-item">
                  <span class="config-label">阈值1</span>
                  <el-input-number v-model="thresholdBreak1" :min="-99999" :max="99999" :step="1" size="small" style="width: 110px;" controls-position="right" />
                  <el-color-picker v-model="thresholdColor1" size="small" />
                </div>
                <div class="heatmap-config-item">
                  <span class="config-label">阈值2</span>
                  <el-input-number v-model="thresholdBreak2" :min="-99999" :max="99999" :step="1" size="small" style="width: 110px;" controls-position="right" />
                  <el-color-picker v-model="thresholdColor2" size="small" />
                </div>
                <div class="heatmap-config-item">
                  <span class="config-label">阈值3</span>
                  <el-input-number v-model="thresholdBreak3" :min="-99999" :max="99999" :step="1" size="small" style="width: 110px;" controls-position="right" />
                  <el-color-picker v-model="thresholdColor3" size="small" />
                </div>
                <div class="heatmap-config-item">
                  <span class="config-label">高值颜色</span>
                  <el-color-picker v-model="thresholdColor4" size="small" />
                </div>
              </div>
              <div ref="chartRef" class="trend-chart" v-loading="chartLoading"></div>
            </div>
          </el-tab-pane>

          <!-- 数据明细页签 -->
          <el-tab-pane label="数据明细" name="table">
            <div class="table-container">
              <div class="table-header">
                <span class="table-title">数据明细（{{ dataMode === 'realtime' ? `最近 ${tableMaxPoints} 条` : `共 ${mergedTableData.length} 条` }}）</span>
                <el-button type="primary" size="small" @click="handleExport" :disabled="mergedTableData.length === 0">
                  <el-icon><Download /></el-icon>
                  导出
                </el-button>
              </div>

              <el-table
                :data="mergedTableData"
                stripe
                height="100%"
                :header-cell-style="headerCellStyle"
                :cell-style="cellStyle"
              >
                <el-table-column prop="time" label="时间" width="200" />
                <el-table-column prop="pointName" label="监控点" width="180" show-overflow-tooltip>
                  <template #default="{ row }">
                    <span :style="{ color: getSeriesColor(row.pointId, 1) }">{{ row.pointName }}</span>
                  </template>
                </el-table-column>
                <el-table-column prop="value" label="数值" width="150" align="right">
                  <template #default="{ row }">
                    {{ typeof row.value === 'number' ? row.value.toFixed(2) : row.value }}
                  </template>
                </el-table-column>
                <el-table-column prop="pointId" label="监控点ID" width="120" />
              </el-table>
            </div>
          </el-tab-pane>
        </el-tabs>
      </div>
    </template>
  </DeviceMonitorLayout>
</template>

<script setup lang="ts">
/**
 * 鹤问湖二期 - 数据趋势查询页面（多选对比版）
 *
 * 核心能力：
 * 1. 左侧树支持 checkbox 多选叶子节点
 * 2. 每个选中的监控点独立连接 WebSocket / 独立查询历史数据
 * 3. 所有选中监控点的数据叠加在同一张 ECharts 图表上进行对比
 * 4. 每条曲线使用不同颜色，图例可交互显示/隐藏
 * 5. 统计信息按监控点分组展示
 *
 * 数据结构：
 *   multiDataMap: Map<pointId, MonitorDataPoint[]>  — 多点位数据存储
 *   selectedPoints: Array<{ value, label }>          — 已选中的监控点列表
 */
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh, Download, Loading, Monitor, Search, ArrowDown } from '@element-plus/icons-vue'
import * as echarts from 'echarts'
import type { ECharts } from 'echarts'
import dayjs from 'dayjs'
import DeviceMonitorLayout from '@/components/layout/DeviceMonitorLayout.vue'
import {
  getAllMonitorList,
  type MonitorTreeNode,
} from '@/api/monitorApi'
import {
  MonitorPointWs,
  type MonitorDataPoint,
  type WsConnectionState,
} from '@/api/monitorPointWs'
import { getHistoricalData, getRealHistoricalData } from '@/api/analysis/waterTrend'

// ==================== 多系列颜色方案 ====================
/** 10 种高对比度色彩，用于区分不同监控点曲线 */
const SERIES_COLORS = [
  '#00d4ff', '#ff4444', '#67c23a', '#ffb800', '#9467ff',
  '#ff6b9d', '#00e396', '#ff9f43', '#26c6da', '#ab47bc',
]

/** 根据 pointId 获取对应颜色（稳定映射） */
const getSeriesColor = (pointId: string, alpha = 1) => {
  const idx = selectedPoints.value.findIndex(p => p.value === pointId)
  const colorHex = SERIES_COLORS[idx >= 0 ? idx % SERIES_COLORS.length : 0]
  if (alpha >= 1) return colorHex
  // 转换为 rgba
  const r = parseInt(colorHex.slice(1, 3), 16)
  const g = parseInt(colorHex.slice(3, 5), 16)
  const b = parseInt(colorHex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

const hexToRgba = (hex: string, alpha = 1) => {
  const normalized = hex.replace('#', '')
  const fullHex = normalized.length === 3
    ? normalized.split('').map(part => `${part}${part}`).join('')
    : normalized
  const r = parseInt(fullHex.slice(0, 2), 16)
  const g = parseInt(fullHex.slice(2, 4), 16)
  const b = parseInt(fullHex.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

// ==================== 数据模式 ====================
const dataMode = ref<'realtime' | 'history' | 'real'>('realtime')
const chartViewMode = ref<'line' | 'heatmap'>('line')
const heatmapSmoothingWindow = ref(5)
const thresholdBreak1 = ref(25)
const thresholdBreak2 = ref(50)
const thresholdBreak3 = ref(75)
const thresholdColor1 = ref('#126bff')
const thresholdColor2 = ref('#00d4ff')
const thresholdColor3 = ref('#fadb14')
const thresholdColor4 = ref('#ff4d4f')

/**
 * 自动计算热力图阈值：遍历 multiDataMap 中所有变量的全部数据点，
 * 取全局最小值和最大值，将值域均分为 4 段，得到 3 个阈值断点。
 * 保留两位小数，方便用户微调。
 */
const autoCalcThresholds = () => {
  // 收集所有数据点的数值
  const allValues: number[] = []
  for (const points of multiDataMap.value.values()) {
    for (const p of points) {
      if (typeof p.value === 'number' && !Number.isNaN(p.value)) {
        allValues.push(p.value)
      }
    }
  }

  // 数据不足时不更新阈值，保留用户当前设置
  if (allValues.length < 2) return

  const minVal = Math.min(...allValues)
  const maxVal = Math.max(...allValues)

  // 最大最小值相同时（数据完全一致），做保护性处理
  if (maxVal - minVal < 1e-6) {
    thresholdBreak1.value = Number((minVal - 1).toFixed(2))
    thresholdBreak2.value = Number(minVal.toFixed(2))
    thresholdBreak3.value = Number((minVal + 1).toFixed(2))
    return
  }

  // 将 [min, max] 均分为 4 段，产生 3 个分界点
  const step = (maxVal - minVal) / 4
  thresholdBreak1.value = Number((minVal + step).toFixed(2))
  thresholdBreak2.value = Number((minVal + step * 2).toFixed(2))
  thresholdBreak3.value = Number((minVal + step * 3).toFixed(2))
}

const chartModeTip = computed(() => {
  if (chartViewMode.value === 'line') {
    return '趋势曲线适合看连续变化、峰谷与交叉关系'
  }
  return '时间热力图适合看秒级波动、异常跳变、周期条纹和多点位分布差异'
})

// ==================== 左侧树 ====================
const treeLoading = ref(false)
const treeSearch = ref('')
const treeRef = ref<any>(null)
const treeData = ref<MonitorTreeNode[]>([])

const treeProps = {
  label: 'label',
  children: 'children',
  isLeaf: (data: any) => !data.children || data.children.length === 0,
}

const defaultExpandedKeys = computed(() => treeData.value.map(n => n.value))

/** 根据关键词过滤树 */
const filteredTreeData = computed(() => {
  if (!treeSearch.value) return treeData.value
  const keyword = treeSearch.value.toLowerCase()
  function filterNodes(nodes: MonitorTreeNode[]): MonitorTreeNode[] {
    const result: MonitorTreeNode[] = []
    for (const node of nodes) {
      if (node.label.toLowerCase().includes(keyword)) {
        result.push(node)
        continue
      }
      if (node.children) {
        const filtered = filterNodes(node.children)
        if (filtered.length > 0) result.push({ ...node, children: filtered })
      }
    }
    return result
  }
  return filterNodes(treeData.value)
})

// 监听搜索词的变化，在搜索词非空时自动展开所有过滤后的匹配节点，在清除搜索词时自动收起并恢复仅展开根节点
watch(treeSearch, (newValue) => {
  nextTick(() => {
    // 检查树组件实例是否已经挂载就绪
    if (!treeRef.value) return
    
    /**
     * 递归获取指定树节点列表下的所有节点 key/value 的辅助函数
     * @param nodes 树节点数组
     * @returns 所有子节点的 key 数组
     */
    const getAllNodeKeys = (nodes: any[]): any[] => {
      const keys: any[] = []
      const traverse = (list: any[]) => {
        for (const node of list) {
          keys.push(node.value)
          if (node.children && node.children.length > 0) {
            traverse(node.children)
          }
        }
      }
      traverse(nodes)
      return keys
    }
    
    if (newValue) {
      // 当有检索词输入时，收集过滤后所有包含匹配结果的节点 ID
      const activeKeys = getAllNodeKeys(filteredTreeData.value)
      activeKeys.forEach((key) => {
        const node = treeRef.value.getNode(key)
        if (node) {
          // 将节点状态设为已展开，确保匹配的叶子节点完全可见
          node.expanded = true
        }
      })
    } else {
      // 当清空搜索框时，恢复最初状态：仅展开顶级根节点，其余收起
      const rootKeys = treeData.value.map(n => n.value)
      const allKeys = getAllNodeKeys(treeData.value)
      allKeys.forEach((key) => {
        const node = treeRef.value.getNode(key)
        if (node) {
          // 如果是顶级根节点则保持展开，其他节点折叠收起
          node.expanded = rootKeys.includes(key)
        }
      })
    }
  })
})

const loadTreeData = async () => {
  treeLoading.value = true
  try {
    treeData.value = await getAllMonitorList()
  } catch (e) {
    console.error('[EsTrend] 加载树数据失败:', e)
  } finally {
    treeLoading.value = false
  }
}

// ==================== 多选管理 ====================
/** 已选中的监控点列表 */
const selectedPoints = ref<{ value: string; label: string }[]>([])
/** 最大同时选中数量 */
const MAX_SELECTED = 10

/** 树复选框变化处理：只保留叶子节点 */
const handleTreeCheck = (_data: any, treeState: any) => {
  // 获取所有选中的叶子节点
  const checkedNodes: MonitorTreeNode[] = treeState.checkedNodes.filter(
    (n: MonitorTreeNode) => !n.children || n.children.length === 0
  )

  if (checkedNodes.length > MAX_SELECTED) {
    ElMessage.warning(`最多同时选择 ${MAX_SELECTED} 个监控点`)
    // 回退到之前的选中状态
    nextTick(() => {
      treeRef.value?.setCheckedKeys(selectedPoints.value.map(p => p.value))
    })
    return
  }

  // 找出新增和移除的点位
  const oldSet = new Set(selectedPoints.value.map(p => p.value))
  const newSet = new Set(checkedNodes.map(n => n.value))
  const added = checkedNodes.filter(n => !oldSet.has(n.value))
  const removed = selectedPoints.value.filter(p => !newSet.has(p.value))

  // 更新选中列表
  selectedPoints.value = checkedNodes.map(n => ({ value: n.value, label: n.label }))

  // 处理新增点位
  for (const pt of added) {
    if (dataMode.value === 'realtime') {
      connectPointWebSocket(pt.value)
    }
  }

  // 处理移除点位
  for (const pt of removed) {
    disconnectPointWebSocket(pt.value)
    multiDataMap.value.delete(pt.value)
  }

  // 历史模式或真实值模式下自动查询
  if ((dataMode.value === 'history' || dataMode.value === 'real') && added.length > 0) {
    queryHistoryForPoints(added.map(n => n.value))
  }

  scheduleChartUpdate(true)
}

/** 移除单个已选监控点 */
const removeSelectedPoint = (pointValue: string) => {
  selectedPoints.value = selectedPoints.value.filter(p => p.value !== pointValue)
  disconnectPointWebSocket(pointValue)
  multiDataMap.value.delete(pointValue)
  // 同步树的选中状态
  treeRef.value?.setCheckedKeys(selectedPoints.value.map(p => p.value))
  scheduleChartUpdate(true)
}

/** 清空所有选中 */
const clearAllSelected = () => {
  disconnectAllWebSockets()
  selectedPoints.value = []
  multiDataMap.value.clear()
  treeRef.value?.setCheckedKeys([])
  scheduleChartUpdate(true)
}

// ==================== 多点位数据存储 ====================
/** 多点位数据 Map：pointId → MonitorDataPoint[] */
const multiDataMap = ref<Map<string, MonitorDataPoint[]>>(new Map())

// ==================== 多 WebSocket 管理 ====================
/** 每个点位的 WebSocket 实例 Map */
const wsInstanceMap = new Map<string, MonitorPointWs>()
/** 每个点位的连接状态 Map */
const wsStateMap = ref<Map<string, WsConnectionState>>(new Map())

const chartMaxPoints = ref(500)
const tableMaxPoints = ref(100)
const REALTIME_CHART_UPDATE_DELAY = 300

const testPointId = ref('')
const testTenantId = ref('1')

const getPointTimeValue = (time: string) => {
  const value = dayjs(time).valueOf()
  return Number.isNaN(value) ? time : value
}

const getSortedTimeline = () => {
  const timeMap = new Map<string, number | string>()
  for (const points of multiDataMap.value.values()) {
    for (const point of points) {
      timeMap.set(point.time, getPointTimeValue(point.time))
    }
  }

  return Array.from(timeMap.entries())
    .sort((a, b) => {
      if (typeof a[1] === 'number' && typeof b[1] === 'number') {
        return a[1] - b[1]
      }
      return String(a[0]).localeCompare(String(b[0]))
    })
    .map(([time]) => time)
}

const hasPointTime = (timeline: string[], time: string) => {
  return timeline.includes(time)
}

const getThresholdConfig = () => {
  const [level1, level2, level3] = [
    Number(thresholdBreak1.value) || 0,
    Number(thresholdBreak2.value) || 0,
    Number(thresholdBreak3.value) || 0,
  ].sort((a, b) => a - b)

  return {
    level1,
    level2,
    level3,
    colors: [
      thresholdColor1.value,
      thresholdColor2.value,
      thresholdColor3.value,
      thresholdColor4.value,
    ]
  }
}

const getHeatmapPieces = () => {
  const { level1, level2, level3, colors } = getThresholdConfig()
  return [
    { lte: level1, color: colors[0], label: `≤ ${level1}` },
    { gt: level1, lte: level2, color: colors[1], label: `${level1} - ${level2}` },
    { gt: level2, lte: level3, color: colors[2], label: `${level2} - ${level3}` },
    { gt: level3, color: colors[3], label: `> ${level3}` },
  ]
}

const smoothPoints = (points: MonitorDataPoint[], windowSize: number) => {
  if (windowSize <= 1 || points.length <= 2) {
    return points
  }

  return points.map((point, index) => {
    const start = Math.max(0, index - windowSize + 1)
    const slice = points.slice(start, index + 1)
    const avg = slice.reduce((sum, item) => sum + item.value, 0) / slice.length
    return {
      ...point,
      value: Number(avg.toFixed(2))
    }
  })
}

const getAnomalyAxisBounds = (points: MonitorDataPoint[]) => {
  const { level1, level2, level3 } = getThresholdConfig()
  const values = points.map(point => point.value)
  const minValue = values.length ? Math.min(...values, level1, level2, level3) : 0
  const maxValue = values.length ? Math.max(...values, level1, level2, level3) : level3
  const padding = Math.max((maxValue - minValue) * 0.08, 1)
  return {
    min: minValue - padding,
    max: maxValue + padding,
  }
}

/**
 * 将 HEX 颜色解析为 [r, g, b] 数组，用于插值计算
 */
const hexToRgb = (hex: string): [number, number, number] => {
  const normalized = hex.replace('#', '')
  const fullHex = normalized.length === 3
    ? normalized.split('').map(c => `${c}${c}`).join('')
    : normalized
  return [
    parseInt(fullHex.slice(0, 2), 16),
    parseInt(fullHex.slice(2, 4), 16),
    parseInt(fullHex.slice(4, 6), 16),
  ]
}

/**
 * 在两个 RGB 颜色之间做线性插值，t 取 [0, 1]
 */
const lerpColorRgb = (
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): string => {
  const clamp = (v: number) => Math.round(Math.max(0, Math.min(255, v)))
  const r = clamp(c1[0] + (c2[0] - c1[0]) * t)
  const g = clamp(c1[1] + (c2[1] - c1[1]) * t)
  const b = clamp(c1[2] + (c2[2] - c1[2]) * t)
  return `rgb(${r},${g},${b})`
}

/**
 * 根据数值在阈值区间中的位置返回渐变颜色。
 * 以 4 个阈值颜色作为控制点（对应 ≤level1 / level1~level2 / level2~level3 / >level3），
 * 在相邻控制点之间做线性 RGB 插值，实现平滑渐变效果。
 * 超出范围则取边界颜色。
 */
const getThresholdColor = (value: number) => {
  const { level1, level2, level3, colors } = getThresholdConfig()

  // 解析 4 个控制点颜色
  const rgbs = colors.map(hexToRgb)

  // 低于最低阈值 → 返回最低色
  if (value <= level1) return colors[0]
  // 高于最高阈值 → 返回最高色
  if (value >= level3) return colors[3]

  // 在相邻阈值之间线性插值
  if (value <= level2) {
    // level1 ~ level2 之间：颜色从 colors[0] 渐变到 colors[1]
    const t = (value - level1) / (level2 - level1)
    return lerpColorRgb(rgbs[0], rgbs[1], t)
  }
  // level2 ~ level3 之间：颜色从 colors[1] 渐变到 colors[2]
  // 注意：colors[2] → colors[3] 的过渡在 level3 阈值处跳跃（>level3 → colors[3]）
  // 为了更平滑，这里改为 level2→level3 使用 colors[1]→colors[3] 中间经过 colors[2]
  const halfPoint = (level2 + level3) / 2
  if (value <= halfPoint) {
    const t = (value - level2) / (halfPoint - level2)
    return lerpColorRgb(rgbs[1], rgbs[2], t)
  }
  const t = (value - halfPoint) / (level3 - halfPoint)
  return lerpColorRgb(rgbs[2], rgbs[3], t)
}

const getTimeCellDuration = (points: MonitorDataPoint[], index: number) => {
  const current = getPointTimeValue(points[index]?.time)
  const next = getPointTimeValue(points[index + 1]?.time)
  const previous = getPointTimeValue(points[index - 1]?.time)

  if (typeof current === 'number' && typeof next === 'number' && next > current) {
    return next - current
  }
  if (typeof current === 'number' && typeof previous === 'number' && current > previous) {
    return current - previous
  }
  return 1000
}

const mergePointSeries = (existing: MonitorDataPoint[], incoming: MonitorDataPoint[]) => {
  const mergedMap = new Map<string, MonitorDataPoint>()

  for (const point of existing) {
    mergedMap.set(point.time, point)
  }

  for (const point of incoming) {
    mergedMap.set(point.time, point)
  }

  const merged = Array.from(mergedMap.values()).sort((a, b) => {
    const aTime = getPointTimeValue(a.time)
    const bTime = getPointTimeValue(b.time)
    if (typeof aTime === 'number' && typeof bTime === 'number') {
      return aTime - bTime
    }
    return String(a.time).localeCompare(String(b.time))
  })

  return merged.length > chartMaxPoints.value
    ? merged.slice(-chartMaxPoints.value)
    : merged
}

/** 为单个点位连接 WebSocket */
const connectPointWebSocket = (pointValue: string, customTenantId?: string) => {
  // 如果已有连接，先断开
  disconnectPointWebSocket(pointValue)

  // 初始化该点位的数据数组
  if (!multiDataMap.value.has(pointValue)) {
    multiDataMap.value.set(pointValue, [])
  }

  const ws = new MonitorPointWs(
    pointValue,
    // 数据回调
    (points, _monitorId) => {
      const existing = multiDataMap.value.get(pointValue) || []
      multiDataMap.value.set(pointValue, mergePointSeries(existing, points))
      // 实时模式下也根据累积数据自动更新热力图阈值
      autoCalcThresholds()
      scheduleChartUpdate()
    },
    // 状态回调
    (state) => {
      wsStateMap.value.set(pointValue, state)
    },
    customTenantId
  )

  wsInstanceMap.set(pointValue, ws)
  ws.connect()
}

/** 断开单个点位的 WebSocket */
const disconnectPointWebSocket = (pointValue: string) => {
  const ws = wsInstanceMap.get(pointValue)
  if (ws) {
    ws.disconnect()
    wsInstanceMap.delete(pointValue)
  }
  wsStateMap.value.delete(pointValue)
}

/** 断开所有 WebSocket */
const disconnectAllWebSockets = () => {
  for (const [key, ws] of wsInstanceMap.entries()) {
    ws.disconnect()
  }
  wsInstanceMap.clear()
  wsStateMap.value.clear()
}

/** 总体 WebSocket 状态 */
const overallWsStatusType = computed(() => {
  if (wsStateMap.value.size === 0) return 'info'
  const states = Array.from(wsStateMap.value.values())
  if (states.every(s => s === 'connected')) return 'success'
  if (states.some(s => s === 'error')) return 'danger'
  if (states.some(s => s === 'connecting')) return 'warning'
  return 'info'
})

const overallWsStatusText = computed(() => {
  if (wsStateMap.value.size === 0) return '未连接'
  const connected = Array.from(wsStateMap.value.values()).filter(s => s === 'connected').length
  return `${connected}/${wsStateMap.value.size} 已连接`
})

// ==================== 手动测试 ====================
const handleManualTest = () => {
  if (!testPointId.value) {
    ElMessage.warning('请输入测试的点位ID')
    return
  }

  if (testTenantId.value) {
    localStorage.setItem('tenant_id', testTenantId.value)
  }

  // 添加到选中列表
  const existing = selectedPoints.value.find(p => p.value === testPointId.value)
  if (!existing) {
    if (selectedPoints.value.length >= MAX_SELECTED) {
      ElMessage.warning(`最多同时选择 ${MAX_SELECTED} 个监控点`)
      return
    }
    selectedPoints.value.push({ value: testPointId.value, label: `[手动] ${testPointId.value}` })
  }

  if (dataMode.value === 'realtime') {
    connectPointWebSocket(testPointId.value, testTenantId.value)
  } else {
    queryHistoryForPoints([testPointId.value])
  }
}

/** 存储原始未聚合数据，用于切换平均显示 */
const rawDataMap = ref<Map<string, MonitorDataPoint[]>>(new Map())

/** 对已查询的原始数据重新应用/取消聚合 */
const reapplyAggregation = () => {
  for (const [pointId, rawPoints] of rawDataMap.value.entries()) {
    if (averageGranularity.value) {
      multiDataMap.value.set(pointId, aggregateByGranularity(rawPoints, averageGranularity.value as any))
    } else {
      multiDataMap.value.set(pointId, [...rawPoints])
    }
  }
  scheduleChartUpdate(true)
}

// ==================== 历史数据 ====================
/** 查询粒度：按小时 / 按日 / 按月 / 按年 */
const historyDateType = ref<'hour' | 'date' | 'month' | 'year'>('hour')

/** 时间范围（统一用范围选择器，[startStr, endStr]） */
const historyDateRange = ref<[string, string] | null>(null)
/** 按小时模式：独立的起止日期时间 */
const historyStartDateTime = ref<string>('')
const historyEndDateTime = ref<string>('')

const historyLoading = ref(false)

/** 当前选择的平均粒度：null 表示不平均 */
const averageGranularity = ref<'hour' | 'date' | 'week' | 'month' | ''>('')
const averageGranularityLabel = computed(() => {
  const map: Record<string, string> = { hour: '小时', date: '日', week: '周', month: '月' }
  return map[averageGranularity.value] || ''
})

/** 当前激活的快速范围按钮 */
const activeQuickRange = ref('')

/** 快速时间范围选项 */
const quickRangeOptions = [
  { label: '一天内', days: 1 },
  { label: '一周内', days: 7 },
  { label: '一个月内', days: 30 },
  { label: '三个月内', days: 90 },
  { label: '半年内', days: 180 },
]

/** 应用快速时间范围 */
const applyQuickRange = (label: string) => {
  activeQuickRange.value = label
  const option = quickRangeOptions.find(o => o.label === label)
  if (!option) return

  const now = dayjs()
  const start = now.subtract(option.days, 'day')

  if (historyDateType.value === 'hour') {
    historyStartDateTime.value = start.format('YYYY-MM-DD HH:00')
    historyEndDateTime.value = now.format('YYYY-MM-DD HH:00')
  } else if (historyDateType.value === 'date') {
    historyDateRange.value = [start.format('YYYY-MM-DD'), now.format('YYYY-MM-DD')]
  } else if (historyDateType.value === 'month') {
    historyDateRange.value = [start.format('YYYY-MM'), now.format('YYYY-MM')]
  } else if (historyDateType.value === 'year') {
    historyDateRange.value = [start.format('YYYY'), now.format('YYYY')]
  }
}

/** 粒度切换时重置时间范围 */
const handleGranularityChange = () => {
  historyDateRange.value = null
  historyStartDateTime.value = ''
  historyEndDateTime.value = ''
  activeQuickRange.value = ''
}

/** 处理平均下拉菜单选择 */
const handleAverageCommand = (command: string) => {
  averageGranularity.value = command as any
  if (selectedPoints.value.length > 0) {
    reapplyAggregation()
  }
}

/**
 * 根据粒度计算 el-date-picker 的 type
 * hour → datetimerange，date → daterange，month → monthrange，year → yearrange
 */
const historyRangePickerType = computed(() => {
  const map: Record<string, string> = {
    hour: 'datetimerange',
    date: 'daterange',
    month: 'monthrange',
    year: 'yearrange',
  }
  return map[historyDateType.value] ?? 'daterange'
})

/** 根据粒度计算日期格式字符串 */
const historyDateFormat = computed(() => {
  const map: Record<string, string> = {
    hour: 'YYYY-MM-DD HH:mm',
    date: 'YYYY-MM-DD',
    month: 'YYYY-MM',
    year: 'YYYY',
  }
  return map[historyDateType.value] ?? 'YYYY-MM-DD'
})

/** 模式切换 */
const handleModeChange = (mode: string | number | boolean | undefined) => {
  // 清空所有数据和连接
  disconnectAllWebSockets()
  multiDataMap.value.clear()
  scheduleChartUpdate(true)

  if (mode === 'realtime') {
    // 切回实时模式，为每个选中点位重连 WebSocket
    for (const pt of selectedPoints.value) {
      connectPointWebSocket(pt.value)
    }
  } else if (mode === 'real') {
    // 切到真实值模式，清除可能存在的求平均状态
    averageGranularity.value = ''
  }
}

/**
 * 按指定时间粒度对原始数据做聚合（求平均）
 * hour  → 按小时分组，时间标签取 "YYYY-MM-DD HH:00"
 * date  → 按天分组求平均，时间标签取 "YYYY-MM-DD"
 * week  → 按周分组求平均，时间标签取 "YYYY-wwX"
 * month → 按月分组求平均，时间标签取 "YYYY-MM"
 * year  → 按年分组求平均，时间标签取 "YYYY"
 */
const aggregateByGranularity = (data: MonitorDataPoint[], granularity: 'hour' | 'date' | 'week' | 'month' | 'year'): MonitorDataPoint[] => {
  if (data.length === 0) return data

  const groups = new Map<string, number[]>()
  for (const p of data) {
    let key = ''
    if (granularity === 'hour') {
      key = p.time.substring(0, 13) + ':00'   // "2026-04-29 14:00"
    } else if (granularity === 'date') {
      key = p.time.substring(0, 10)           // "2026-04-29"
    } else if (granularity === 'week') {
      // 用该日期所在周的周一作为分组key
      const d = dayjs(p.time.substring(0, 10))
      const weekStart = d.startOf('week').add(1, 'day') // Monday
      key = weekStart.format('YYYY-MM-DD')
    } else if (granularity === 'month') {
      key = p.time.substring(0, 7)            // "2026-04"
    } else if (granularity === 'year') {
      key = p.time.substring(0, 4)            // "2026"
    }
    if (!key) continue
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(p.value)
  }

  const result: MonitorDataPoint[] = []
  for (const [key, values] of groups) {
    const avg = values.reduce((s, v) => s + v, 0) / values.length
    result.push({ time: key, value: Number(avg.toFixed(2)) })
  }
  return result.sort((a, b) => a.time.localeCompare(b.time))
}

/** 查询指定点位的历史数据 */
const queryHistoryForPoints = async (pointIds: string[]) => {
  // 按小时模式使用独立选择器
  if (historyDateType.value === 'hour') {
    if (!historyStartDateTime.value || !historyEndDateTime.value) {
      ElMessage.warning('请选择查询时间范围')
      return
    }
  } else {
    if (!historyDateRange.value) {
      ElMessage.warning('请选择查询时间范围')
      return
    }
  }

  historyLoading.value = true
  chartLoading.value = true
  try {
    let startTime = ''
    let endTime = ''
    if (historyDateType.value === 'hour') {
      startTime = historyStartDateTime.value
      endTime = historyEndDateTime.value
    } else {
      const [startRaw, endRaw] = historyDateRange.value!
      if (historyDateType.value === 'date') {
        startTime = startRaw + ' 00:00'
        endTime = endRaw + ' 23:59'
      } else if (historyDateType.value === 'month') {
        startTime = dayjs(startRaw).startOf('month').format('YYYY-MM-DD 00:00')
        endTime = dayjs(endRaw).endOf('month').format('YYYY-MM-DD 23:59')
      } else if (historyDateType.value === 'year') {
        startTime = startRaw + '-01-01 00:00'
        endTime = endRaw + '-12-31 23:59'
      }
    }

    // 采集真实值模式使用特殊的接口（不聚合的纯原始数据查询）
    const promises = pointIds.map(async (pointId) => {
      const params: any = { pointId, startTime, endTime }
      
      let rawPoints: MonitorDataPoint[] = []
      if (dataMode.value === 'real') {
        rawPoints = await getRealHistoricalData(params)
      } else {
        rawPoints = await getHistoricalData(params)
      }
      
      rawDataMap.value.set(pointId, rawPoints)
      const points = averageGranularity.value
        ? aggregateByGranularity(rawPoints, averageGranularity.value as any)
        : rawPoints
      multiDataMap.value.set(pointId, points)
    })

    await Promise.allSettled(promises)
    // 根据所有变量的实际数据范围自动计算热力图阈值
    autoCalcThresholds()
    scheduleChartUpdate(true)

    // 检查是否所有查询都无数据
    const totalPoints = Array.from(multiDataMap.value.values()).reduce((sum, arr) => sum + arr.length, 0)
    if (totalPoints === 0) {
      ElMessage.info('该时间范围内暂无数据')
    }
  } catch (e: any) {
    console.error('[EsTrend] 查询历史数据失败:', e)
    ElMessage.error('查询历史数据失败: ' + (e?.message || '未知错误'))
  } finally {
    historyLoading.value = false
    chartLoading.value = false
  }
}

/** 全部选中点位查询历史 */
const handleHistoryQuery = async () => {
  if (selectedPoints.value.length === 0) {
    ElMessage.warning('请先从左侧勾选监控点')
    return
  }
  if (historyDateType.value === 'hour') {
    if (!historyStartDateTime.value || !historyEndDateTime.value) {
      ElMessage.warning('请选择查询时间范围')
      return
    }
  } else {
    if (!historyDateRange.value) {
      ElMessage.warning('请选择查询时间范围')
      return
    }
  }
  multiDataMap.value.clear()
  rawDataMap.value.clear()
  await queryHistoryForPoints(selectedPoints.value.map(p => p.value))
}

// ==================== 统计信息（按监控点分组） ====================
const getPointStats = (pointId: string) => {
  const data = multiDataMap.value.get(pointId) || []
  if (data.length === 0) return { count: 0, latest: '--', max: '--', min: '--' }
  return {
    count: data.length,
    latest: data[data.length - 1].value.toFixed(2),
    max: Math.max(...data.map(p => p.value)).toFixed(2),
    min: Math.min(...data.map(p => p.value)).toFixed(2),
  }
}

// ==================== ECharts 图表（多系列） ====================
const chartRef = ref<HTMLElement>()
let chartInstance: ECharts | null = null
const chartLoading = ref(false)
let chartUpdateTimer: ReturnType<typeof setTimeout> | null = null

const getLineChartBaseOption = () => ({
  animation: false,
  tooltip: {
    trigger: 'axis',
    backgroundColor: 'rgba(10, 24, 45, 0.95)',
    borderColor: '#00d4ff',
    borderWidth: 1,
    textStyle: { color: '#fff', fontSize: 13 },
    axisPointer: { type: 'cross' },
  },
  legend: {
    show: true,
    top: 8,
    right: 120,
    textStyle: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
    icon: 'roundRect',
    itemWidth: 14,
    itemHeight: 4,
  },
  toolbox: {
    right: '10px',
    top: '10px',
    feature: {
      dataZoom: { yAxisIndex: 'none', title: { zoom: '框选区域缩放', back: '还原缩放' } },
      restore: { title: '还原图表' }
    },
    iconStyle: { borderColor: 'rgba(0, 212, 255, 0.8)' }
  },
  grid: { left: '60px', right: '40px', top: '60px', bottom: '60px' },
  xAxis: {
    type: 'time',
    axisLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.3)' } },
    axisLabel: { color: 'rgba(255, 255, 255, 0.65)', fontSize: 11 },
  },
  yAxis: {
    type: 'value',
    name: '数值',
    axisLine: { show: true, lineStyle: { color: 'rgba(0, 212, 255, 0.3)' } },
    axisLabel: { color: 'rgba(255, 255, 255, 0.65)' },
    splitLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.1)', type: 'dashed' } },
  },
  dataZoom: [
    { type: 'inside', xAxisIndex: 0 },
    { type: 'slider', xAxisIndex: 0, height: 20, bottom: 5, borderColor: 'transparent', backgroundColor: 'rgba(0,0,0,0.1)' },
  ],
  series: [],
})

const getHeatmapBaseOption = () => ({
  animation: false,
  tooltip: {
    position: 'top',
    backgroundColor: 'rgba(10, 24, 45, 0.95)',
    borderColor: '#00d4ff',
    borderWidth: 1,
    textStyle: { color: '#fff', fontSize: 13 },
    formatter: (params: any) => {
      const data = params?.data
      if (!data) return ''
      const value = Array.isArray(data.value) ? data.value : []
      return [
        `监控点：${data.pointLabel || value[5] || '--'}`,
        `时间：${data.rawTime || dayjs(value[0]).format('YYYY-MM-DD HH:mm:ss')}`,
        `数值：${Number(data.numericValue ?? value[3] ?? 0).toFixed(2)}`
      ].join('<br/>')
    }
  },
  grid: { left: '80px', right: '40px', top: '40px', bottom: '90px' },
  xAxis: {
    type: 'time',
    axisLabel: {
      color: 'rgba(255, 255, 255, 0.65)',
      fontSize: 11,
      formatter: (value: number) => dayjs(value).format('HH:mm:ss')
    },
    axisLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.3)' } },
    splitArea: { show: false },
  },
  yAxis: {
    type: 'category',
    data: [],
    axisLabel: { color: 'rgba(255, 255, 255, 0.85)', fontSize: 12 },
    axisLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.3)' } },
    splitArea: { show: false }
  },
  dataZoom: [
    { type: 'inside', xAxisIndex: 0 },
    { type: 'slider', xAxisIndex: 0, height: 20, bottom: 18, borderColor: 'transparent', backgroundColor: 'rgba(0,0,0,0.1)' },
  ],
  series: [{
    type: 'custom',
    coordinateSystem: 'cartesian2d',
    renderItem: (params: any, api: any) => {
      const start = api.coord([api.value(0), api.value(2)])
      const end = api.coord([api.value(1), api.value(2)])
      const bandHeight = Math.max(api.size([0, 1])[1] * 0.74, 8)
      const rectShape = echarts.graphic.clipRectByRect(
        {
          x: start[0],
          y: start[1] - bandHeight / 2,
          width: Math.max(end[0] - start[0], 1),
          height: bandHeight,
        },
        {
          x: params.coordSys.x,
          y: params.coordSys.y,
          width: params.coordSys.width,
          height: params.coordSys.height,
        }
      )

      if (!rectShape) return null

      return {
        type: 'rect',
        transition: ['shape'],
        shape: rectShape,
        style: api.style({
          fill: api.value(4),
          opacity: 0.98,
        }),
      }
    },
    data: [],
    progressive: 0,
    encode: {
      x: [0, 1],
      y: 2,
      tooltip: [3],
    },
    clip: true,
  }]
})

const getAnomalyBandBaseOption = (minValue: number, maxValue: number) => ({
  animation: false,
  tooltip: {
    trigger: 'axis',
    backgroundColor: 'rgba(10, 24, 45, 0.95)',
    borderColor: '#00d4ff',
    borderWidth: 1,
    textStyle: { color: '#fff', fontSize: 13 },
    axisPointer: { type: 'cross' },
  },
  legend: {
    show: true,
    top: 8,
    right: 120,
    textStyle: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  },
  toolbox: {
    right: '10px',
    top: '10px',
    feature: {
      dataZoom: { yAxisIndex: 'none', title: { zoom: '框选区域缩放', back: '还原缩放' } },
      restore: { title: '还原图表' }
    },
    iconStyle: { borderColor: 'rgba(0, 212, 255, 0.8)' }
  },
  grid: { left: '60px', right: '40px', top: '60px', bottom: '60px' },
  xAxis: {
    type: 'time',
    axisLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.3)' } },
    axisLabel: { color: 'rgba(255, 255, 255, 0.65)', fontSize: 11 },
  },
  yAxis: {
    type: 'value',
    min: minValue,
    max: maxValue,
    name: '数值',
    axisLine: { show: true, lineStyle: { color: 'rgba(0, 212, 255, 0.3)' } },
    axisLabel: { color: 'rgba(255, 255, 255, 0.65)' },
    splitLine: { lineStyle: { color: 'rgba(0, 212, 255, 0.1)', type: 'dashed' } },
  },
  dataZoom: [
    { type: 'inside', xAxisIndex: 0 },
    { type: 'slider', xAxisIndex: 0, height: 20, bottom: 5, borderColor: 'transparent', backgroundColor: 'rgba(0,0,0,0.1)' },
  ],
  series: [],
})

const applyChartBaseOption = () => {
  if (!chartInstance) return
  // 根据用户选择的视图模式决定基础配置（趋势曲线 / 时间热力图）
  const activeOption = chartViewMode.value === 'line' ? getLineChartBaseOption() : getHeatmapBaseOption()
  chartInstance.setOption(
    activeOption,
    { notMerge: true, lazyUpdate: true, silent: true }
  )
}

const initChart = () => {
  if (!chartRef.value) return
  
  // 打印调试日志，记录容器渲染尺寸
  console.log('[ECharts Init] Container size:', chartRef.value.clientWidth, 'x', chartRef.value.clientHeight)
  
  chartInstance = echarts.init(chartRef.value)
  applyChartBaseOption()
  window.addEventListener('resize', handleChartResize)
  
  // 延迟触发一次 resize，防止初始化时因 DOM 尺寸尚未就绪导致图表高度为 0
  setTimeout(() => {
    if (chartInstance) {
      console.log('[ECharts Resize] Delayed container size:', chartRef.value?.clientWidth, 'x', chartRef.value?.clientHeight)
      handleChartResize()
    }
  }, 150)
}

const flushLineChartUpdate = () => {
  if (!chartInstance) return

  const series: any[] = []
  const isAggregated = !!averageGranularity.value
  const aggLabel = isAggregated ? `（${averageGranularityLabel.value}平均）` : ''

  for (const pt of selectedPoints.value) {
    const data = multiDataMap.value.get(pt.value) || []
    const colorIdx = selectedPoints.value.findIndex(p => p.value === pt.value)
    const color = SERIES_COLORS[colorIdx % SERIES_COLORS.length]

    series.push({
      id: pt.value,
      name: pt.label + aggLabel,
      type: 'line',
      data: data.map(p => [getPointTimeValue(p.time), p.value]),
      smooth: true,
      symbol: isAggregated ? 'circle' : 'none',
      showSymbol: isAggregated,
      symbolSize: 6,
      sampling: 'lttb',
      animation: false,
      animationDurationUpdate: 0,
      animationEasingUpdate: 'linear',
      lineStyle: { color, width: 2 },
      areaStyle: {
        color: {
          type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color: color.replace(')', ',0.2)').replace('rgb(', 'rgba(') || `${color}33` },
            { offset: 1, color: 'rgba(0,0,0,0)' },
          ],
        },
        opacity: 0.5,
      },
      itemStyle: { color },
    })
  }

  chartInstance.setOption({
    series,
    legend: {
      data: selectedPoints.value.map(pt => pt.label + aggLabel),
    },
    yAxis: {
      name: isAggregated ? '平均值' : '数值',
    },
    tooltip: {
      trigger: 'axis',
      valueFormatter: isAggregated
        ? (val: number) => val != null ? `${val}（平均值）` : '--'
        : undefined,
    },
  }, { replaceMerge: ['series'], lazyUpdate: true, silent: true })
}

const flushHeatmapChartUpdate = () => {
  if (!chartInstance) return

  const isAggregated = !!averageGranularity.value
  const aggLabel = isAggregated ? `（${averageGranularityLabel.value}平均）` : ''
  const pointLabels = selectedPoints.value.map(pt => pt.label + aggLabel)
  const heatmapData: any[] = []

  selectedPoints.value.forEach((pt, rowIndex) => {
    const points = smoothPoints(multiDataMap.value.get(pt.value) || [], heatmapSmoothingWindow.value)
    points.forEach((point, index) => {
      const startValue = getPointTimeValue(point.time)
      if (typeof startValue !== 'number' || Number.isNaN(point.value)) return

      const endValue = startValue + getTimeCellDuration(points, index)
      heatmapData.push({
        value: [startValue, endValue, rowIndex, point.value, getThresholdColor(point.value), pt.label + aggLabel],
        pointLabel: pt.label + aggLabel,
        rawTime: point.time,
        numericValue: point.value,
        isAggregated,
        itemStyle: {
          color: getThresholdColor(point.value),
        },
      })
    })
  })

  const baseOption = getHeatmapBaseOption()

  chartInstance.setOption({
    ...baseOption,
    tooltip: {
      ...baseOption.tooltip,
      formatter: (params: any) => {
        const data = params?.data
        if (!data) return ''
        const value = Array.isArray(data.value) ? data.value : []
        const numVal = Number(data.numericValue ?? value[3] ?? 0).toFixed(2)
        const avgTag = data.isAggregated ? '（平均值）' : ''
        return [
          `监控点：${data.pointLabel || value[5] || '--'}`,
          `时间：${data.rawTime || dayjs(value[0]).format('YYYY-MM-DD HH:mm:ss')}`,
          `数值：${numVal}${avgTag}`
        ].join('<br/>')
      }
    },
    yAxis: {
      ...(baseOption.yAxis as any),
      data: pointLabels,
    },
    series: [{
      type: 'custom',
      coordinateSystem: 'cartesian2d',
      renderItem: (baseOption.series as any[])[0].renderItem,
      data: heatmapData,
      progressive: 0,
      encode: {
        x: [0, 1],
        y: 2,
        tooltip: 3,
      },
      clip: true,
    }]
  }, { notMerge: true, lazyUpdate: true, silent: true })
}

const flushAnomalyBandChartUpdate = () => {
  if (!chartInstance || selectedPoints.value.length !== 1) return

  const point = selectedPoints.value[0]
  const rawPoints = multiDataMap.value.get(point.value) || []
  const { level1, level2, level3, colors } = getThresholdConfig()
  const bounds = getAnomalyAxisBounds(rawPoints)
  const seriesColor = getSeriesColor(point.value, 1)
  const lineData = rawPoints.map(item => [getPointTimeValue(item.time), item.value])
  const anomalyPoints = rawPoints
    .filter(item => item.value <= level1 || item.value >= level3)
    .map(item => [getPointTimeValue(item.time), item.value])

  chartInstance.setOption({
    ...getAnomalyBandBaseOption(bounds.min, bounds.max),
    series: [
      {
        name: point.label,
        type: 'line',
        smooth: true,
        symbol: 'none',
        showSymbol: false,
        data: lineData,
        lineStyle: { color: seriesColor, width: 2.5 },
        areaStyle: { color: hexToRgba(seriesColor, 0.08) },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { color: 'rgba(255,255,255,0.65)' },
          lineStyle: { type: 'dashed', width: 1.2 },
          data: [
            { yAxis: level1, lineStyle: { color: colors[0] } },
            { yAxis: level2, lineStyle: { color: colors[1] } },
            { yAxis: level3, lineStyle: { color: colors[2] } },
          ]
        },
        markArea: {
          silent: true,
          data: [
            [{ yAxis: bounds.min, itemStyle: { color: hexToRgba(colors[0], 0.12) } }, { yAxis: level1 }],
            [{ yAxis: level1, itemStyle: { color: hexToRgba(colors[1], 0.1) } }, { yAxis: level2 }],
            [{ yAxis: level2, itemStyle: { color: hexToRgba(colors[2], 0.1) } }, { yAxis: level3 }],
            [{ yAxis: level3, itemStyle: { color: hexToRgba(colors[3], 0.12) } }, { yAxis: bounds.max }],
          ]
        }
      },
      {
        name: '异常点',
        type: 'scatter',
        data: anomalyPoints,
        symbolSize: 8,
        itemStyle: { color: colors[3] },
        emphasis: { scale: true },
      }
    ]
  }, { notMerge: true, lazyUpdate: true, silent: true })
}

const flushChartUpdate = () => {
  if (!chartInstance) return

  // 根据用户选择的视图模式渲染图表（不再自动切换为异常带状图）
  if (chartViewMode.value === 'heatmap') {
    flushHeatmapChartUpdate()
    return
  }

  flushLineChartUpdate()
}

const scheduleChartUpdate = (immediate = false) => {
  if (!chartInstance) return

  if (chartUpdateTimer) {
    clearTimeout(chartUpdateTimer)
    chartUpdateTimer = null
  }

  if (immediate || dataMode.value !== 'realtime') {
    flushChartUpdate()
    return
  }

  chartUpdateTimer = setTimeout(() => {
    chartUpdateTimer = null
    flushChartUpdate()
  }, REALTIME_CHART_UPDATE_DELAY)
}

const handleChartResize = () => chartInstance?.resize()

// ==================== 页签切换逻辑 ====================
// 当前激活的页签：'chart' 为趋势图表，'table' 为数据明细
const activeTab = ref<'chart' | 'table'>('chart')

// 监听页签切换事件，若切换回图表页签则在下一帧触发 resize 保持图表尺寸正常自适应
const handleTabChange = (name: any) => {
  if (name === 'chart') {
    nextTick(() => {
      handleChartResize()
    })
  }
}

watch(chartMaxPoints, (value) => {
  for (const [pointId, points] of multiDataMap.value.entries()) {
    if (points.length > value) {
      multiDataMap.value.set(pointId, points.slice(-value))
    }
  }
  scheduleChartUpdate(true)
})

watch(chartViewMode, () => {
  if (!chartInstance) return
  chartInstance.clear()
  applyChartBaseOption()
  scheduleChartUpdate(true)
})

watch([heatmapSmoothingWindow, thresholdBreak1, thresholdBreak2, thresholdBreak3], () => {
  if (chartViewMode.value !== 'heatmap') return
  scheduleChartUpdate(true)
})

watch([thresholdColor1, thresholdColor2, thresholdColor3, thresholdColor4], () => {
  if (chartViewMode.value !== 'heatmap') return
  scheduleChartUpdate(true)
})

// ==================== 合并表格数据 ====================
const mergedTableData = computed(() => {
  const allRows: { time: string; value: number; pointId: string; pointName: string }[] = []

  for (const pt of selectedPoints.value) {
    const data = multiDataMap.value.get(pt.value) || []
    for (const p of data) {
      allRows.push({ time: p.time, value: p.value, pointId: pt.value, pointName: pt.label })
    }
  }

  // 按时间倒序
  allRows.sort((a, b) => b.time.localeCompare(a.time))

  // 限制条数
  if (dataMode.value === 'realtime') {
    return allRows.slice(0, tableMaxPoints.value)
  }
  return allRows
})

const headerCellStyle = {
  background: 'rgba(0, 212, 255, 0.1)',
  color: 'rgba(255, 255, 255, 0.85)',
  borderColor: 'rgba(0, 212, 255, 0.2)',
}
const cellStyle = { borderColor: 'rgba(0, 212, 255, 0.1)' }

// ==================== 操作 ====================
const handleRefresh = () => {
  if (selectedPoints.value.length === 0) {
    ElMessage.warning('请先从左侧勾选监控点')
    return
  }
  if (dataMode.value === 'realtime') {
    disconnectAllWebSockets()
    multiDataMap.value.clear()
    for (const pt of selectedPoints.value) {
      connectPointWebSocket(pt.value)
    }
    ElMessage.success('已重新连接')
  } else {
    handleHistoryQuery()
  }
}

const handleExport = () => {
  const rows = mergedTableData.value
  if (rows.length === 0) {
    ElMessage.warning('暂无数据可导出')
    return
  }

  const header = '时间,数值,监控点,监控点ID\n'
  const csvRows = rows.map(r => `${r.time},${r.value},${r.pointName},${r.pointId}`).join('\n')
  const csv = '\uFEFF' + header + csvRows
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `趋势对比_${selectedPoints.value.map(p => p.label).join('_')}_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
  ElMessage.success('导出成功')
}

// ==================== 生命周期 ====================
onMounted(async () => {
  await loadTreeData()
  await nextTick()
  initChart()
})

onBeforeUnmount(() => {
  disconnectAllWebSockets()
  if (chartInstance) {
    chartInstance.dispose()
    chartInstance = null
  }
  if (chartUpdateTimer) {
    clearTimeout(chartUpdateTimer)
    chartUpdateTimer = null
  }
  window.removeEventListener('resize', handleChartResize)
})
</script>

<style scoped lang="scss">
/* ========== 树节点 ========== */
.tree-loading {
  display: flex;
  align-items: center;
  gap: 8px;
  color: rgba(255, 255, 255, 0.6);
  font-size: 13px;
  padding: 20px 0;
  justify-content: center;
}

.tree-node-label {
  display: flex;
  align-items: center;
  gap: 4px;

  .leaf-icon {
    font-size: 12px;
    color: rgba(0, 212, 255, 0.6);
  }
}

/* ========== 已选监控点面板 ========== */
.selected-points-box {
  flex-shrink: 0;
  margin-top: 8px;
  padding: 10px;
  background: rgba(0, 212, 255, 0.06);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 6px;

  .sp-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.7);
    margin-bottom: 6px;
  }

  .sp-list {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .sp-tag {
    font-size: 11px;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.manual-test-box {
  flex-shrink: 0;
  margin-top: 10px;
  padding: 12px;
  background: rgba(10, 24, 45, 0.4);
  border: 1px dashed rgba(0, 212, 255, 0.3);
  border-radius: 4px;

  .test-title {
    color: rgba(0, 212, 255, 0.8);
    font-size: 13px;
    margin-bottom: 10px;
    font-weight: bold;
    text-align: center;
  }
}

/* ========== 主内容区 ========== */
.content-container {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 控制栏 */
.control-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 14px 20px;
  background: rgba(10, 24, 45, 0.4);
  border-bottom: 1px solid rgba(0, 212, 255, 0.2);

  :deep(.el-radio-group) {
    .el-radio-button__inner {
      background: rgba(10, 24, 45, 0.6);
      border-color: rgba(0, 212, 255, 0.3);
      color: rgba(255, 255, 255, 0.85);
      &:hover { color: #00d4ff; }
    }
    .el-radio-button__original-radio:checked + .el-radio-button__inner {
      background: rgba(0, 212, 255, 0.3);
      border-color: #00d4ff;
      color: #00d4ff;
      box-shadow: -1px 0 0 0 #00d4ff;
    }
  }
}

/* 历史数据控制栏（独立行） */
.history-control-bar {
  padding: 12px 20px;
  background: rgba(10, 24, 45, 0.3);
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
}

.history-controls-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.granularity-select {
  width: 100px;
  flex-shrink: 0;
}

.quick-range-group {
  display: flex;
  gap: 0;

  .el-button {
    border-radius: 0;
    margin-left: 0;
    font-size: 12px;
    padding: 5px 10px;

    &:first-child {
      border-radius: 4px 0 0 4px;
    }
    &:last-child {
      border-radius: 0 4px 4px 0;
    }
  }
}

/* 实时数据控制栏（独立行） */
.realtime-control-bar {
  padding: 12px 20px;
  background: rgba(10, 24, 45, 0.3);
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
}

.realtime-controls-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.control-label {
  color: rgba(255, 255, 255, 0.7);
  font-size: 13px;
  white-space: nowrap;
}

.left-controls {
  display: flex;
  align-items: center;
  gap: 12px;
}

.right-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;

  :deep(.el-date-editor) {
    --el-fill-color-blank: rgba(10, 24, 45, 0.6);
    --el-text-color-regular: rgba(255, 255, 255, 0.85);
    --el-border-color: rgba(0, 212, 255, 0.3);
  }
}

.current-point-info {
  display: flex;
  align-items: center;
  gap: 10px;

  .point-label {
    font-size: 16px;
    font-weight: 600;
    color: #fff;
    text-shadow: 0 0 6px rgba(0, 212, 255, 0.3);
    white-space: nowrap;
  }

  .ws-status-tag { flex-shrink: 0; }
}

/* 统计信息 — 多监控点分组 */
.summary-info {
  display: flex;
  gap: 12px;
  padding: 12px 20px;
  background: rgba(10, 24, 45, 0.4);
  border-bottom: 1px solid rgba(0, 212, 255, 0.1);
  flex-wrap: wrap;
  overflow-x: auto;
  flex-shrink: 0;

  .info-item {
    display: flex;
    align-items: baseline;
    gap: 8px;
    flex: 1;
    min-width: 140px;

    .label { font-size: 14px; color: rgba(255, 255, 255, 0.7); }
    .value {
      font-size: 26px; font-weight: 700; color: #00d4ff;
      text-shadow: 0 0 12px rgba(0, 212, 255, 0.5);
    }
    .unit { font-size: 13px; color: rgba(255, 255, 255, 0.5); }
  }

  .info-group {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 12px;
    background: rgba(10, 24, 45, 0.6);
    border-radius: 6px;
    border-left: 3px solid #00d4ff;
    min-width: 0;
    flex-shrink: 0;

    .group-name {
      font-size: 13px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100px;
    }

    .group-stat {
      font-size: 11px;
      color: rgba(255, 255, 255, 0.6);
      white-space: nowrap;
      b { color: rgba(255, 255, 255, 0.95); font-size: 13px; margin-left: 2px; }
    }
  }
}

/* ========== 页签切换样式 ========== */
.trend-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  margin-top: 10px;

  :deep(.el-tabs__header) {
    margin: 0;
    padding: 0 20px;
    background: rgba(10, 24, 45, 0.4);
    border-bottom: 1px solid rgba(0, 212, 255, 0.15);

    .el-tabs__item {
      color: rgba(255, 255, 255, 0.75);
      font-size: 14px;
      height: 40px;
      line-height: 40px;

      &:hover {
        color: #00d4ff;
      }
      &.is-active {
        color: #00d4ff;
        font-weight: bold;
      }
    }

    .el-tabs__active-bar {
      background-color: #00d4ff;
    }
  }

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: rgba(10, 24, 45, 0.2);

    .el-tab-pane {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
  }
}

/* 图表区域 */
.chart-wrapper {
  flex: 1;
  min-height: 0;
  padding: 16px 20px;
  background: rgba(10, 24, 45, 0.3);
  display: flex;
  flex-direction: column;
}



.chart-mode-tip {
  margin-bottom: 10px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.65);
}

.heatmap-config-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  margin-bottom: 12px;
  padding: 10px 12px;
  background: rgba(8, 23, 46, 0.45);
  border: 1px solid rgba(0, 212, 255, 0.16);
  border-radius: 8px;
}

.heatmap-config-item {
  display: flex;
  align-items: center;
  gap: 8px;

  .config-label {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.7);
    white-space: nowrap;
  }
}

.trend-chart {
  width: 100%;
  flex: 1;
  min-height: 0;
}

/* 数据表格 */
.table-container {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 16px 20px;
  min-height: 0;

  .table-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
    flex-shrink: 0;
  }

  .table-title {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.7);
  }

  :deep(.el-table) {
    flex: 1;
    min-height: 0;
    background: rgba(10, 24, 45, 0.4);
    color: rgba(255, 255, 255, 0.85);

    .el-table__body tr.el-table__row--striped {
      background: rgba(10, 24, 45, 0.5);
    }

    .el-table__body tr:hover {
      background: rgba(0, 212, 255, 0.05);
    }
  }
}
</style>
