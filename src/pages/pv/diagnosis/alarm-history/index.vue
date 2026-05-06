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
          <el-form :model="filter" ref="queryForm" :inline="true" @submit.prevent>
            <el-form-item label="事件来源">
              <el-input v-model="filter.source" placeholder="请输入事件来源" clearable size="small" />
            </el-form-item>
            <el-form-item label="告警内容">
              <el-input v-model="filter.content" placeholder="请输入告警内容" clearable size="small" />
            </el-form-item>
            <el-form-item label="告警级别">
              <el-select v-model="filter.level" placeholder="请选择" clearable size="small" style="width: 120px">
                <el-option label="全部" value="" />
                <el-option label="紧急" :value="1" />
                <el-option label="严重" :value="2" />
                <el-option label="一般" :value="3" />
              </el-select>
            </el-form-item>
            <el-form-item label="确认状态">
              <el-select v-model="filter.isConfirm" placeholder="请选择" clearable size="small" style="width: 120px">
                <el-option label="全部" value="" />
                <el-option label="未确认" :value="0" />
                <el-option label="已确认" :value="1" />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" size="small" @click="handleSearch">搜索</el-button>
              <el-button size="small" @click="handleReset">重置</el-button>
              <el-button type="danger" size="small" @click="handleBatchDelete">批量删除</el-button>
              <el-button type="warning" size="small" @click="handleBatchConfirm">批量确认</el-button>
            </el-form-item>
          </el-form>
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
            <el-table-column label="设备SN" min-width="120" prop="sn" />
            <el-table-column label="创建时间" width="158" prop="time" align="center" />
            <el-table-column label="事件来源" width="120" prop="source" align="center" show-overflow-tooltip />
            <el-table-column label="事件类型" width="90" align="center">
              <template #default="{ row }">
                {{ formatType(row.type) }}
              </template>
            </el-table-column>
            <el-table-column label="告警内容" min-width="200" prop="operationalInformation" show-overflow-tooltip />
            <el-table-column label="告警级别" width="85" align="center">
              <template #default="{ row }">
                <el-tag
                  :type="String(row.logLevel) === '1' ? 'danger' : String(row.logLevel) === '2' ? 'warning' : 'info'"
                  size="small" effect="dark"
                >{{ getLevelText(row.logLevel) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="整改建议" min-width="150" prop="suggest" show-overflow-tooltip />
            <el-table-column label="事件归类" width="100" prop="categorize" align="center" />
            <el-table-column label="确认状态" width="85" align="center">
              <template #default="{ row }">
                <span :style="{ color: row.isConfirm === 1 ? '#67c23a' : '#ffb800' }">
                  {{ row.isConfirm === 1 ? '已确认' : '未确认' }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="160" align="center" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="handleDetail(row)">详情</el-button>
                <el-button 
                  v-if="row.isConfirm === 0"
                  type="warning" link size="small" 
                  @click="handleConfirmSingle(row)"
                >确认</el-button>
                <el-button type="danger" link size="small" @click="handleDelete(row)">删除事件</el-button>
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
            <div class="detail-row"><span class="detail-label">设备SN：</span><span>{{ selectedAlarm.sn }}</span></div>
            <div class="detail-row"><span class="detail-label">创建时间：</span><span>{{ selectedAlarm.time }}</span></div>
            <div class="detail-row"><span class="detail-label">事件来源：</span><span>{{ selectedAlarm.source }}</span></div>
            <div class="detail-row"><span class="detail-label">事件类型：</span><span>{{ formatType(selectedAlarm.type) }}</span></div>
            <div class="detail-row"><span class="detail-label">告警内容：</span><span>{{ selectedAlarm.operationalInformation }}</span></div>
            <div class="detail-row"><span class="detail-label">告警详情：</span><span>{{ selectedAlarm.content }}</span></div>
            <div class="detail-row"><span class="detail-label">告警级别：</span><el-tag :type="String(selectedAlarm.logLevel) === '1' ? 'danger' : String(selectedAlarm.logLevel) === '2' ? 'warning' : 'info'" size="small" effect="dark">{{ getLevelText(selectedAlarm.logLevel) }}</el-tag></div>
            <div class="detail-row"><span class="detail-label">确认状态：</span><span><span :style="{ color: selectedAlarm.isConfirm === 1 ? '#67c23a' : '#ffb800' }">{{ selectedAlarm.isConfirm === 1 ? '已确认' : '未确认' }}</span></span></div>
            <div class="detail-row"><span class="detail-label">整改建议：</span><span>{{ selectedAlarm.suggest }}</span></div>
            <div class="detail-row"><span class="detail-label">事件归类：</span><span>{{ selectedAlarm.categorize }}</span></div>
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
 * 历史告警/事件记录页面 - 对齐告警管理事件记录
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import DeviceMonitorLayout from '@/components/layout/DeviceMonitorLayout.vue'
import request from '@/utils/request'

const route = useRoute()
const prefix = computed(() => route.path.startsWith('/es') ? '/es' : '/pv')

// ==================== 数据类型 ====================
interface DeviceLogItem {
  id: string;
  sn: string;
  time: string;
  source: string; 
  type: string;
  operationalInformation: string;
  content: string;
  logLevel: number;
  suggest: string;
  categorize: string;
  isConfirm?: number;
}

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
  source: '',
  content: '',
  level: '',
  isConfirm: ''
})

// ==================== 表格状态 ====================
const currentPage = ref(1)
const pageSize = ref(40)
const total = ref(0)
const loading = ref(false)
const selectedRows = ref<DeviceLogItem[]>([])
const detailVisible = ref(false)
const selectedAlarm = ref<DeviceLogItem | null>(null)
const alarmList = ref<DeviceLogItem[]>([])

// ==================== 工具方法 ====================
const getLevelText = (level: number | string) => {
  const levelNum = typeof level === 'string' ? parseInt(level) : level;
  if (levelNum === 1) return '紧急';
  if (levelNum === 2) return '严重';
  return '一般';
};

const formatType = (type: string | number) => {
  return String(type) === '0' ? '告警' : '操作';
};

// ==================== 真实API：加载事件记录列表 ====================
async function loadHistoryAlarms() {
  loading.value = true
  try {
    const params: Record<string, any> = {
      page: currentPage.value,
      pageSize: pageSize.value,
    }
    if (filter.value.source) params.source = filter.value.source
    if (filter.value.content) params.content = filter.value.content
    if (filter.value.level) params.level = filter.value.level
    if (filter.value.isConfirm !== '') params.isConfirm = filter.value.isConfirm

    const raw: any = await request.get('/deviceLog/list', { params })
    let list: DeviceLogItem[] = [];
    let tot = 0;
    
    if (raw) {
      if (raw.code === 200) {
        if (raw.data && Array.isArray(raw.data.records)) {
          list = raw.data.records;
          tot = raw.data.total;
        } else if (Array.isArray(raw.data)) {
          list = raw.data;
          tot = raw.total || list.length;
        } else if (raw.result && Array.isArray(raw.result.data)) {
          list = raw.result.data;
          tot = raw.result.total || list.length;
        } else if (raw.result && Array.isArray(raw.result.records)) {
          list = raw.result.records;
          tot = raw.result.total || list.length;
        }
      } else if (Array.isArray(raw)) {
        list = raw;
        tot = raw.length;
      }
    }

    alarmList.value = list
    total.value = tot
  } catch (error: any) {
    console.error('[事件记录] 加载失败:', error)
    ElMessage.error('获取事件记录列表失败')
  } finally {
    loading.value = false
  }
}

// ==================== 事件处理 ====================
const handleSearch = () => { currentPage.value = 1; loadHistoryAlarms() }
const handleReset = () => {
  filter.value = { source: '', content: '', level: '', isConfirm: '' }
  selectedNode.value = ''
  currentPage.value = 1
  loadHistoryAlarms()
}
const handleSelectionChange = (rows: DeviceLogItem[]) => { selectedRows.value = rows }

const handleDetail = (row: DeviceLogItem) => {
  selectedAlarm.value = row
  detailVisible.value = true
}

// 删除记录
const handleDelete = async (row: DeviceLogItem) => {
  try {
    await ElMessageBox.confirm('是否确认删除该事件记录?', '警告', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    
    const res: any = await request.delete('/deviceLog/delete', { params: { id: row.id } })
    if (res && res.code === 200) {
      ElMessage.success('删除成功')
      if (alarmList.value.length <= 1 && currentPage.value > 1) {
        currentPage.value--
      }
      loadHistoryAlarms()
    } else {
      ElMessage.error(res?.message || '删除失败')
    }
  } catch {
    // cancelled
  }
}

// 批量删除
const handleBatchDelete = async () => {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先选择要删除的记录')
    return
  }
  try {
    await ElMessageBox.confirm(`确认删除 ${selectedRows.value.length} 条记录？`, '批量删除', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })

    // 逐条调用删除 API (由于后端只提供单条删除 /deviceLog/delete)
    let successCount = 0
    for (const row of selectedRows.value) {
      if (row.id) {
        try {
          const res: any = await request.delete('/deviceLog/delete', { params: { id: row.id } })
          if (res && res.code === 200) successCount++
        } catch { /* 单条失败继续 */ }
      }
    }
    ElMessage.success(`成功删除 ${successCount} 条记录`)
    loadHistoryAlarms()
  } catch {
    // 用户取消
  }
}

/** 批量确认事件（如果后端支持单条或批量）*/
const handleBatchConfirm = async () => {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先选择要确认的事件')
    return
  }
  const unconfirmedRows = selectedRows.value.filter(r => r.isConfirm === 0)
  if (unconfirmedRows.length === 0) {
    ElMessage.warning('选中的事件均已确认')
    return
  }

  try {
    await ElMessageBox.confirm(`确认批量确认 ${unconfirmedRows.length} 条事件？`, '批量确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })

    // 调用事件确认 API (需后端提供 /deviceLog/confirm 接口，或者复用之前的机制)
    // 假设存在 /deviceLog/confirm 接口支持单条确认
    let successCount = 0
    for (const row of unconfirmedRows) {
      if (row.id) {
        try {
          const res: any = await request.post('/deviceLog/confirm', { id: row.id })
          if (res && res.code === 200) successCount++
        } catch { /* 单条失败继续 */ }
      }
    }
    ElMessage.success(`成功确认 ${successCount} 条事件`)
    loadHistoryAlarms()
  } catch {
    // 用户取消
  }
}

/** 单条确认告警 */
const handleConfirmSingle = async (row: DeviceLogItem) => {
  if (!row.id) return
  try {
    await ElMessageBox.confirm('是否确认该告警事件?', '确认告警', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const res: any = await request.post('/deviceLog/confirm', { id: row.id })
    if (res && res.code === 200) {
      ElMessage.success('告警已确认')
      loadHistoryAlarms()
    } else {
      ElMessage.error(res?.message || '确认失败')
    }
  } catch {
    // 用户取消
  }
}

// ==================== 生命周期 ====================
onMounted(() => {
  loadHistoryAlarms()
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
