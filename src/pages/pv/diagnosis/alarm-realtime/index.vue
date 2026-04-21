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
      <div class="alarm-realtime-wrapper">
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
            <el-col :span="4">
              <el-select v-model="filterLevel" placeholder="告警级别" clearable size="small" style="width: 100%">
                <el-option label="一般" value="1" />
                <el-option label="重要" value="2" />
                <el-option label="紧急" value="3" />
              </el-select>
            </el-col>
            <el-col :span="4">
              <el-select v-model="filterConfirmStatus" placeholder="确认状态" clearable size="small" style="width: 100%">
                <el-option label="未确认" value="0" />
                <el-option label="已确认" value="1" />
              </el-select>
            </el-col>
            <el-col :span="4">
              <el-input v-model="filterDeviceName" placeholder="设备名称" clearable size="small" />
            </el-col>
            <el-col :span="4">
              <el-input v-model="filterAlarmName" placeholder="告警名称" clearable size="small" />
            </el-col>
            <el-col :span="4">
              <el-button type="primary" size="small" @click="handleSearch">查询</el-button>
              <el-button size="small" @click="handleReset">重置</el-button>
            </el-col>
          </el-row>
        </div>

        <!-- 统计卡片 -->
        <div class="stat-cards">
          <div class="stat-card stat-total">
            <div class="stat-number">{{ totalCount }}</div>
            <div class="stat-label">告警总数</div>
          </div>
          <div class="stat-card stat-urgent">
            <div class="stat-number">{{ urgentCount }}</div>
            <div class="stat-label">紧急告警</div>
          </div>
          <div class="stat-card stat-important">
            <div class="stat-number">{{ importantCount }}</div>
            <div class="stat-label">重要告警</div>
          </div>
          <div class="stat-card stat-normal">
            <div class="stat-number">{{ normalCount }}</div>
            <div class="stat-label">一般告警</div>
          </div>
        </div>

        <!-- 告警列表表格 -->
        <div class="table-area">
          <el-table
            :data="alarmList"
            stripe
            style="width: 100%"
            v-loading="loading"
            :header-cell-style="{ background: 'rgba(0,40,80,0.6)', color: '#00d4ff', fontSize: '12px', borderBottom: '1px solid rgba(0,212,255,0.2)' }"
            :cell-style="{ fontSize: '12px', borderBottom: '1px solid rgba(0,212,255,0.08)' }"
            @row-click="handleRowClick"
            max-height="calc(100vh - 340px)"
          >
            <el-table-column label="序号" width="55" align="center" type="index" :index="getIndex" />
            <el-table-column label="告警级别" width="90" align="center">
              <template #default="{ row }">
                <el-tag :type="getLevelTagType(row.level)" size="small" effect="dark">
                  {{ getLevelText(row.level) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="告警内容" min-width="180" prop="content" show-overflow-tooltip />
            <el-table-column label="厂站名称" width="140" prop="factoryName" align="center" show-overflow-tooltip />
            <el-table-column label="设备名称" width="130" prop="deviceName" show-overflow-tooltip />
            <el-table-column label="告警时间" width="158" prop="time" align="center" />
            <el-table-column label="确认状态" width="85" align="center">
              <template #default="{ row }">
                <span :style="{ color: row.isConfirm === 1 ? '#67c23a' : row.isConfirm === 2 ? '#0096ff' : '#ff4444' }">
                  {{ getConfirmText(row.isConfirm) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="140" align="center" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click.stop="showDetail(row)">详情</el-button>
                <el-button
                  v-if="row.isConfirm === 0"
                  type="warning" link size="small"
                  @click.stop="handleConfirm(row)"
                >确认</el-button>
                <el-button
                  v-if="row.isConfirm !== 2"
                  type="success" link size="small"
                  @click.stop="handleEliminate(row)"
                >消除</el-button>
              </template>
            </el-table-column>
          </el-table>

          <!-- 分页 -->
          <div class="pagination-bar">
            <span class="total-text">共 {{ total }} 条</span>
            <el-pagination
              v-model:current-page="currentPage"
              v-model:page-size="pageSize"
              :page-sizes="[10, 20, 50]"
              :total="total"
              layout="prev, pager, next, sizes, jumper"
              small
              @current-change="loadAlarmList"
              @size-change="loadAlarmList"
            />
          </div>
        </div>

        <!-- 告警详情弹窗 -->
        <el-dialog
          v-model="detailVisible"
          title="告警详情"
          width="560px"
          :close-on-click-modal="true"
          destroy-on-close
        >
          <div v-if="selectedAlarm" class="detail-content">
            <div class="detail-row">
              <span class="detail-label">告警级别：</span>
              <el-tag :type="getLevelTagType(selectedAlarm.level)" size="small" effect="dark">
                {{ getLevelText(selectedAlarm.level) }}
              </el-tag>
            </div>
            <div class="detail-row"><span class="detail-label">告警内容：</span><span class="detail-value">{{ selectedAlarm.content }}</span></div>
            <div class="detail-row"><span class="detail-label">厂站名称：</span><span class="detail-value">{{ selectedAlarm.factoryName }}</span></div>
            <div class="detail-row"><span class="detail-label">设备名称：</span><span class="detail-value">{{ selectedAlarm.deviceName }}</span></div>
            <div class="detail-row"><span class="detail-label">设备类型：</span><span class="detail-value">{{ selectedAlarm.deviceType }}</span></div>
            <div class="detail-row"><span class="detail-label">告警时间：</span><span class="detail-value">{{ selectedAlarm.time }}</span></div>
            <div class="detail-row"><span class="detail-label">整改建议：</span><span class="detail-value">{{ selectedAlarm.suggest }}</span></div>
            <div class="detail-row">
              <span class="detail-label">确认状态：</span>
              <span :style="{ color: selectedAlarm.isConfirm === 1 ? '#67c23a' : selectedAlarm.isConfirm === 2 ? '#0096ff' : '#ff4444' }">
                {{ getConfirmText(selectedAlarm.isConfirm) }}
              </span>
            </div>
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
 * 实时告警页面 - 对接真实 API 接口
 * 布局：左侧工艺流程树 + 顶部二级Tab导航 + 筛选栏 + 数据表格
 *
 * 真实API接口：
 * 1. getHistoryAlarmList (isReal=1) - 获取实时告警列表
 * 2. confirmAlarm - 确认告警
 * 3. eliminateAlarm - 消除告警
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import DeviceMonitorLayout from '@/components/layout/DeviceMonitorLayout.vue'
import dayjs from 'dayjs'
import { getHistoryAlarmList, confirmAlarm, eliminateAlarm } from '@/api/alarm/history'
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
    loadAlarmList()
  }
}

// ==================== 状态 ====================
const filterLevel = ref<string | undefined>(undefined)
const filterConfirmStatus = ref<string | undefined>(undefined)
const filterDeviceName = ref('')
const filterAlarmName = ref('')
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const loading = ref(false)
const detailVisible = ref(false)
const selectedAlarm = ref<OperationLogItem | null>(null)
const alarmList = ref<OperationLogItem[]>([])

// ==================== 统计（从列表数据计算） ====================
const totalCount = computed(() => total.value)
const urgentCount = computed(() => alarmList.value.filter(a => String(a.level) === '3').length)
const importantCount = computed(() => alarmList.value.filter(a => String(a.level) === '2').length)
const normalCount = computed(() => alarmList.value.filter(a => String(a.level) === '1').length)

// ==================== 工具方法 ====================
const getLevelText = (level: number | string) => ({ '1': '一般', '2': '重要', '3': '紧急', 1: '一般', 2: '重要', 3: '紧急' }[level] || '未知')
const getLevelTagType = (level: number | string) => ({ '1': 'info', '2': 'warning', '3': 'danger', 1: 'info', 2: 'warning', 3: 'danger' }[level] || 'info') as any
const getConfirmText = (status: number) => ({ 0: '未确认', 1: '已确认', 2: '已消除' }[status] || '未知')
const getIndex = (index: number) => (currentPage.value - 1) * pageSize.value + index + 1

// ==================== 真实API：加载告警列表 ====================
async function loadAlarmList() {
  loading.value = true
  try {
    const result = await getHistoryAlarmList({
      pageNum: currentPage.value,
      pageSize: pageSize.value,
      isReal: 1, // 实时告警标识
      ...(filterLevel.value ? { alarmLevel: filterLevel.value } : {}),
      ...(filterConfirmStatus.value ? { confirmStatus: filterConfirmStatus.value } : {}),
      ...(filterDeviceName.value ? { deviceName: filterDeviceName.value } : {}),
      ...(filterAlarmName.value ? { alarmName: filterAlarmName.value } : {}),
    })

    if (result.code === 200) {
      alarmList.value = result.data.list
      total.value = result.data.total
    } else {
      console.error('[实时告警] 请求失败:', result.message)
    }
  } catch (error: any) {
    console.error('[实时告警] 加载失败:', error)
    ElMessage.error('获取实时告警列表失败: ' + (error.message || '网络异常'))
  } finally {
    loading.value = false
  }
}

// ==================== 事件处理 ====================
const handleSearch = () => { currentPage.value = 1; loadAlarmList() }
const handleReset = () => {
  filterLevel.value = undefined
  filterConfirmStatus.value = undefined
  filterDeviceName.value = ''
  filterAlarmName.value = ''
  selectedNode.value = ''
  currentPage.value = 1
  loadAlarmList()
}

const handleRowClick = (row: OperationLogItem) => { showDetail(row) }
const showDetail = (row: OperationLogItem) => {
  selectedAlarm.value = { ...row }
  detailVisible.value = true
}

/** 确认告警 - 调用真实API: /api/operation-logs/confirm */
const handleConfirm = async (row: OperationLogItem) => {
  if (!row.id) return
  try {
    await ElMessageBox.prompt('请输入确认意见', '确认告警', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      inputPattern: /.+/,
      inputErrorMessage: '确认意见不能为空',
    })
    .then(async ({ value }) => {
      await confirmAlarm({ id: row.id!, confirmOpinions: value })
      ElMessage.success('告警已确认')
      loadAlarmList() // 刷新列表
    })
  } catch {
    // 用户取消
  }
}

/** 消除告警 - 调用真实API: /api/operation-logs/eliminate */
const handleEliminate = async (row: OperationLogItem) => {
  if (!row.id) return
  try {
    await ElMessageBox.confirm('确认消除该告警？', '消除告警', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    await eliminateAlarm({ id: row.id! })
    ElMessage.success('告警已消除')
    loadAlarmList() // 刷新列表
  } catch {
    // 用户取消
  }
}

// ==================== 生命周期 ====================
onMounted(() => {
  loadAlarmList()
})
</script>

<style scoped lang="scss">
.alarm-realtime-wrapper {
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
}

/* ========== 统计卡片 ========== */
.stat-cards {
  display: flex;
  gap: 12px;
  padding: 10px 14px;
  flex-shrink: 0;

  .stat-card {
    flex: 1;
    background: rgba(10, 24, 45, 0.7);
    border: 1px solid rgba(0, 212, 255, 0.2);
    border-radius: 6px;
    padding: 12px 16px;
    text-align: center;
    .stat-number { font-size: 24px; font-weight: 700; margin-bottom: 2px; }
    .stat-label { font-size: 12px; color: rgba(255,255,255,0.6); }
  }
  .stat-total .stat-number { color: #00d4ff; }
  .stat-urgent .stat-number { color: #ff4444; }
  .stat-important .stat-number { color: #ffb800; }
  .stat-normal .stat-number { color: #67c23a; }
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
    .detail-value {
      flex: 1;
      color: rgba(255, 255, 255, 0.95);
    }
  }
}
</style>
