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
      <div class="alarm-history-wrapper">
        <!-- 顶部二级导航标签栏 -->
        <div class="sub-nav-bar">
          <router-link
            v-for="tab in navTabs"
            :key="tab.path"
            :to="tab.path"
            :class="['nav-tab', { active: isActiveTab(tab.path) }]"
          >{{ tab.name }}</router-link>
        </div>

        <!-- 筛选区域 -->
        <div class="filter-area">
          <el-row :gutter="12" align="middle">
            <el-col :span="3">
              <el-select v-model="filter.alarmLevel" placeholder="告警等级" clearable size="small" style="width:100%">
                <el-option label="全部" value="" />
                <el-option label="紧急" value="3" />
                <el-option label="重要" value="2" />
                <el-option label="一般" value="1" />
              </el-select>
            </el-col>
            <el-col :span="3">
              <el-select v-model="filter.deviceType" placeholder="设备类型" clearable size="small" style="width:100%">
                <el-option label="全部" value="" />
                <el-option
                  v-for="dt in deviceTypeOptions"
                  :key="dt.value"
                  :label="dt.name"
                  :value="dt.value"
                />
              </el-select>
            </el-col>
            <el-col :span="3">
              <el-input v-model="filter.deviceName" placeholder="设备名称" clearable size="small" />
            </el-col>
            <el-col :span="3">
              <el-input v-model="filter.alarmName" placeholder="告警名称" clearable size="small" />
            </el-col>
            <el-col :span="3">
              <el-select v-model="filter.confirmStatus" placeholder="确认状态" clearable size="small" style="width:100%">
                <el-option label="全部" value="" />
                <el-option label="未确认" value="0" />
                <el-option label="已确认" value="1" />
                <el-option label="已消除" value="2" />
              </el-select>
            </el-col>
            <el-col :span="3">
              <el-button type="primary" size="small" @click="handleSearch">搜索</el-button>
              <el-button size="small" @click="handleReset">重置</el-button>
            </el-col>
          </el-row>
          <el-row :gutter="12" align="middle" style="margin-top: 8px;">
            <el-col :span="8">
              <span class="filter-label">告警产生时间</span>
              <el-date-picker
                v-model="filter.alarmTimeRange"
                type="daterange"
                range-separator="~"
                start-placeholder="开始时间"
                end-placeholder="结束时间"
                size="small"
                style="width: calc(100% - 90px);"
                value-format="YYYY-MM-DD"
              />
            </el-col>
            <el-col :span="8">
              <span class="filter-label">告警消除时间</span>
              <el-date-picker
                v-model="filter.clearTimeRange"
                type="daterange"
                range-separator="~"
                start-placeholder="开始时间"
                end-placeholder="结束时间"
                size="small"
                style="width: calc(100% - 90px);"
                value-format="YYYY-MM-DD"
              />
            </el-col>
            <el-col :span="8" style="text-align: right;">
              <el-button type="warning" size="small" @click="handleBatchConfirm">批量确认</el-button>
              <el-button type="success" size="small" @click="handleExport">导出</el-button>
            </el-col>
          </el-row>
        </div>

        <!-- 告警列表表格 -->
        <div class="table-area">
          <el-table
            ref="tableRef"
            :data="alarmList"
            stripe
            style="width: 100%"
            v-loading="loading"
            @selection-change="handleSelectionChange"
            :header-cell-style="{ background: 'rgba(0,40,80,0.6)', color: '#00d4ff', fontSize: '12px', borderBottom: '1px solid rgba(0,212,255,0.2)' }"
            :cell-style="{ fontSize: '12px', borderBottom: '1px solid rgba(0,212,255,0.08)' }"
            max-height="calc(100vh - 320px)"
          >
            <el-table-column type="selection" width="45" align="center" />
            <el-table-column label="告警等级" width="85" align="center">
              <template #default="{ row }">
                <el-tag
                  :type="String(row.level) === '3' ? 'danger' : String(row.level) === '2' ? 'warning' : 'info'"
                  size="small" effect="dark"
                >{{ getLevelText(row.level) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="告警内容" min-width="140" prop="content" show-overflow-tooltip />
            <el-table-column label="厂站名称" width="120" prop="factoryName" align="center" show-overflow-tooltip />
            <el-table-column label="告警设备" width="120" prop="deviceName" show-overflow-tooltip />
            <el-table-column label="设备类型" width="90" prop="deviceType" align="center" />
            <el-table-column label="告警产生时间" width="158" prop="time" align="center" />
            <el-table-column label="告警消除时间" width="158" align="center">
              <template #default="{ row }">
                {{ row.eliminationTime || '--' }}
              </template>
            </el-table-column>
            <el-table-column label="确认状态" width="85" align="center">
              <template #default="{ row }">
                <span :style="{ color: row.isConfirm === 1 ? '#67c23a' : row.isConfirm === 2 ? '#0096ff' : '#ffb800' }">
                  {{ getConfirmText(row.isConfirm) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="120" align="center" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="handleDetail(row)">详情</el-button>
                <el-button
                  v-if="row.isConfirm === 0"
                  type="warning" link size="small"
                  @click="handleConfirmSingle(row)"
                >确认</el-button>
              </template>
            </el-table-column>
          </el-table>

          <!-- 分页 -->
          <div class="pagination-bar">
            <span class="total-text">共 {{ total }} 条</span>
            <el-pagination
              v-model:current-page="currentPage"
              v-model:page-size="pageSize"
              :page-sizes="[20, 40, 60, 100]"
              :total="total"
              layout="prev, pager, next, sizes, jumper"
              small
              @current-change="loadHistoryAlarms"
              @size-change="loadHistoryAlarms"
            />
          </div>
        </div>

        <!-- 详情弹窗 -->
        <el-dialog v-model="detailVisible" title="告警详情" width="560px" destroy-on-close>
          <div v-if="selectedAlarm" class="detail-content">
            <div class="detail-row"><span class="detail-label">告警等级：</span><el-tag :type="String(selectedAlarm.level) === '3' ? 'danger' : String(selectedAlarm.level) === '2' ? 'warning' : 'info'" size="small" effect="dark">{{ getLevelText(selectedAlarm.level) }}</el-tag></div>
            <div class="detail-row"><span class="detail-label">告警内容：</span><span>{{ selectedAlarm.content }}</span></div>
            <div class="detail-row"><span class="detail-label">厂站名称：</span><span>{{ selectedAlarm.factoryName }}</span></div>
            <div class="detail-row"><span class="detail-label">告警设备：</span><span>{{ selectedAlarm.deviceName }}</span></div>
            <div class="detail-row"><span class="detail-label">设备类型：</span><span>{{ selectedAlarm.deviceType }}</span></div>
            <div class="detail-row"><span class="detail-label">产生时间：</span><span>{{ selectedAlarm.time }}</span></div>
            <div class="detail-row"><span class="detail-label">消除时间：</span><span>{{ selectedAlarm.eliminationTime || '--' }}</span></div>
            <div class="detail-row"><span class="detail-label">确认状态：</span><span>{{ getConfirmText(selectedAlarm.isConfirm) }}</span></div>
            <div class="detail-row"><span class="detail-label">处理建议：</span><span>{{ selectedAlarm.suggest }}</span></div>
          </div>
          <template #footer>
            <el-button @click="detailVisible = false">关闭</el-button>
          </template>
        </el-dialog>
      </div>
    </template>
  </DeviceMonitorLayout>
</template>

<script setup lang="ts">
/**
 * 历史告警页面 - 对接真实 API 接口
 * 布局：左侧工艺流程树 + 顶部二级Tab导航 + 筛选条件 + 数据表格
 *
 * 真实API接口：
 * 1. getHistoryAlarmList - 获取历史告警列表（/api/operation-logs）
 * 2. getDeviceTypeList - 获取设备类型下拉
 * 3. confirmAlarm - 确认告警
 * 4. getAlarmDetails - 获取告警详情
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import DeviceMonitorLayout from '@/components/layout/DeviceMonitorLayout.vue'
import dayjs from 'dayjs'
import {
  getHistoryAlarmList,
  getDeviceTypeList,
  confirmAlarm,
  type DeviceTypeOption,
} from '@/api/alarm/history'
import type { OperationLogItem } from '@/api/types/alarm/history'

const route = useRoute()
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

// ==================== 左侧工艺树 ====================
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
    currentPage.value = 1
    loadHistoryAlarms()
  }
}

// ==================== 筛选状态 ====================
const filter = ref({
  alarmLevel: '' as string,
  deviceType: '',
  deviceName: '',
  alarmName: '',
  confirmStatus: '',
  alarmTimeRange: null as string[] | null,
  clearTimeRange: null as string[] | null,
})

// ==================== 表格状态 ====================
const currentPage = ref(1)
const pageSize = ref(40)
const total = ref(0)
const loading = ref(false)
const selectedRows = ref<OperationLogItem[]>([])
const detailVisible = ref(false)
const selectedAlarm = ref<OperationLogItem | null>(null)
const alarmList = ref<OperationLogItem[]>([])
const deviceTypeOptions = ref<DeviceTypeOption[]>([])

// ==================== 工具方法 ====================
const getLevelText = (level: number | string) => ({ '1': '一般', '2': '重要', '3': '紧急', 1: '一般', 2: '重要', 3: '紧急' }[level] || '未知')
const getConfirmText = (status: number) => ({ 0: '未确认', 1: '已确认', 2: '已消除' }[status] || '未知')

// ==================== 真实API：加载历史告警列表 ====================
async function loadHistoryAlarms() {
  loading.value = true
  try {
    // 构建查询参数
    const params: Record<string, any> = {
      pageNum: currentPage.value,
      pageSize: pageSize.value,
    }
    // 可选筛选参数
    if (filter.value.alarmLevel) params.alarmLevel = filter.value.alarmLevel
    if (filter.value.deviceType) params.deviceType = filter.value.deviceType
    if (filter.value.deviceName) params.deviceName = filter.value.deviceName
    if (filter.value.alarmName) params.alarmName = filter.value.alarmName
    if (filter.value.confirmStatus) params.confirmStatus = filter.value.confirmStatus
    // 告警产生时间范围
    if (filter.value.alarmTimeRange && filter.value.alarmTimeRange.length === 2) {
      params.startTime = filter.value.alarmTimeRange[0] + ' 00:00:00'
      params.endTime = filter.value.alarmTimeRange[1] + ' 23:59:59'
    }
    // 告警消除时间范围
    if (filter.value.clearTimeRange && filter.value.clearTimeRange.length === 2) {
      params.eliminationStartTime = filter.value.clearTimeRange[0] + ' 00:00:00'
      params.eliminationEndTime = filter.value.clearTimeRange[1] + ' 23:59:59'
    }

    const result = await getHistoryAlarmList(params)
    if (result.code === 200) {
      alarmList.value = result.data.list
      total.value = result.data.total
    }
  } catch (error: any) {
    console.error('[历史告警] 加载失败:', error)
    ElMessage.error('获取历史告警列表失败')
  } finally {
    loading.value = false
  }
}

/** 加载设备类型下拉选项 - 调用真实API: /api/operation-logs/deviceType */
async function loadDeviceTypes() {
  try {
    deviceTypeOptions.value = await getDeviceTypeList()
  } catch (error) {
    console.error('[历史告警] 获取设备类型失败:', error)
  }
}

// ==================== 事件处理 ====================
const handleSearch = () => { currentPage.value = 1; loadHistoryAlarms() }
const handleReset = () => {
  filter.value = { alarmLevel: '', deviceType: '', deviceName: '', alarmName: '', confirmStatus: '', alarmTimeRange: null, clearTimeRange: null }
  selectedNode.value = ''
  currentPage.value = 1
  loadHistoryAlarms()
}
const handleSelectionChange = (rows: OperationLogItem[]) => { selectedRows.value = rows }

/** 批量确认 - 调用真实API */
const handleBatchConfirm = async () => {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先选择告警记录')
    return
  }
  const unconfirmedRows = selectedRows.value.filter(r => r.isConfirm === 0)
  if (unconfirmedRows.length === 0) {
    ElMessage.warning('选中的告警均已确认')
    return
  }

  try {
    await ElMessageBox.confirm(`确认批量确认 ${unconfirmedRows.length} 条告警？`, '批量确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })

    // 逐条调用确认API
    let successCount = 0
    for (const row of unconfirmedRows) {
      if (row.id) {
        try {
          await confirmAlarm({ id: row.id, confirmOpinions: '批量确认' })
          successCount++
        } catch { /* 单条失败继续 */ }
      }
    }
    ElMessage.success(`成功确认 ${successCount} 条告警`)
    loadHistoryAlarms()
  } catch {
    // 用户取消
  }
}

const handleExport = () => { ElMessage.info('导出功能开发中...') }

const handleDetail = (row: OperationLogItem) => {
  selectedAlarm.value = row
  detailVisible.value = true
}

/** 单条确认告警 */
const handleConfirmSingle = async (row: OperationLogItem) => {
  if (!row.id) return
  try {
    const { value } = await ElMessageBox.prompt('请输入确认意见', '确认告警', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      inputPattern: /.+/,
      inputErrorMessage: '确认意见不能为空',
    })
    await confirmAlarm({ id: row.id!, confirmOpinions: value })
    ElMessage.success('告警已确认')
    loadHistoryAlarms()
  } catch {
    // 用户取消
  }
}

// ==================== 生命周期 ====================
onMounted(() => {
  loadHistoryAlarms()
  loadDeviceTypes()
})
</script>

<style scoped lang="scss">
.alarm-history-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

/* ========== 二级导航栏 ========== */
.sub-nav-bar {
  display: flex;
  align-items: center;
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

    &:hover { color: rgba(255, 255, 255, 0.85); }
    &.active {
      color: #00d4ff;
      border-bottom-color: #00d4ff;
      font-weight: 600;
      text-shadow: 0 0 8px rgba(0, 212, 255, 0.4);
    }
  }
}

/* ========== 筛选区域 ========== */
.filter-area {
  padding: 10px 14px;
  background: rgba(10, 24, 45, 0.6);
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  flex-shrink: 0;

  .filter-label {
    color: rgba(255,255,255,0.65);
    font-size: 12px;
    margin-right: 6px;
    white-space: nowrap;
  }
}

/* ========== 表格区域 ========== */
.table-area {
  flex: 1;
  padding: 0 14px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.pagination-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding: 8px 0;
  flex-shrink: 0;

  .total-text {
    color: rgba(255,255,255,0.6);
    font-size: 12px;
  }
}

/* ========== 详情弹窗 ========== */
.detail-content {
  .detail-row {
    display: flex;
    align-items: flex-start;
    padding: 9px 0;
    border-bottom: 1px solid rgba(0, 212, 255, 0.1);
    font-size: 13px;
    color: rgba(255,255,255,0.9);
    &:last-child { border-bottom: none; }

    .detail-label {
      flex-shrink: 0;
      width: 85px;
      color: rgba(255, 255, 255, 0.6);
    }
  }
}
</style>
