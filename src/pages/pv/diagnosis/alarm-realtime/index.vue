<template>
  <DeviceMonitorLayout hideLeft>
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
            <el-form-item>
              <el-button type="primary" size="small" @click="handleSearch">搜索</el-button>
              <el-button size="small" @click="handleReset">重置</el-button>
              <el-button type="warning" size="small" @click="handleBatchConfirm">批量确认</el-button>
              <el-button type="danger" size="small" @click="handleConfirmAll">全部确认</el-button>
            </el-form-item>
          </el-form>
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
            <div class="stat-label">严重告警</div>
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
            @selection-change="handleSelectionChange"
            :header-cell-style="{ background: 'rgba(0,40,80,0.6)', color: '#00d4ff', fontSize: '12px', borderBottom: '1px solid rgba(0,212,255,0.2)' }"
            :cell-style="{ fontSize: '12px', borderBottom: '1px solid rgba(0,212,255,0.08)' }"
            max-height="calc(100vh - 340px)"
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
            <el-table-column label="操作" width="120" align="center" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click.stop="showDetail(row)">详情</el-button>
                <el-button
                  v-if="row.isConfirm === 0"
                  type="warning" link size="small"
                  @click.stop="handleConfirm(row)"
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
              :page-sizes="[10, 20, 50]"
              :total="total"
              layout="prev, pager, next, sizes, jumper"
              small
              @current-change="handlePageChange"
              @size-change="handleSizeChange"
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
            <div class="detail-row"><span class="detail-label">设备SN：</span><span class="detail-value">{{ selectedAlarm.sn }}</span></div>
            <div class="detail-row"><span class="detail-label">创建时间：</span><span class="detail-value">{{ selectedAlarm.time }}</span></div>
            <div class="detail-row"><span class="detail-label">事件来源：</span><span class="detail-value">{{ selectedAlarm.source }}</span></div>
            <div class="detail-row"><span class="detail-label">事件类型：</span><span class="detail-value">{{ formatType(selectedAlarm.type) }}</span></div>
            <div class="detail-row"><span class="detail-label">告警内容：</span><span class="detail-value">{{ selectedAlarm.operationalInformation }}</span></div>
            <div class="detail-row"><span class="detail-label">告警详情：</span><span class="detail-value">{{ selectedAlarm.content }}</span></div>
            <div class="detail-row"><span class="detail-label">告警级别：</span><el-tag :type="String(selectedAlarm.logLevel) === '1' ? 'danger' : String(selectedAlarm.logLevel) === '2' ? 'warning' : 'info'" size="small" effect="dark">{{ getLevelText(selectedAlarm.logLevel) }}</el-tag></div>
            <div class="detail-row"><span class="detail-label">确认状态：</span><span class="detail-value"><span :style="{ color: selectedAlarm.isConfirm === 1 ? '#67c23a' : '#ffb800' }">{{ selectedAlarm.isConfirm === 1 ? '已确认' : '未确认' }}</span></span></div>
            <div class="detail-row"><span class="detail-label">整改建议：</span><span class="detail-value">{{ selectedAlarm.suggest }}</span></div>
            <div class="detail-row"><span class="detail-label">事件归类：</span><span class="detail-value">{{ selectedAlarm.categorize }}</span></div>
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
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox, ElLoading } from 'element-plus'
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

// ==================== 状态 ====================
const filter = ref({
  source: '',
  content: '',
  level: ''
})
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const loading = ref(false)
const selectedRows = ref<DeviceLogItem[]>([])
const detailVisible = ref(false)
const selectedAlarm = ref<DeviceLogItem | null>(null)
const alarmList = ref<DeviceLogItem[]>([])

// ==================== 分页缓存与自适应策略 ====================
// 是否为前端分页（当后端未进行正确的分页，一次性返回大量数据时开启）
const isClientSidePagination = ref(false)
// 缓存的完整未确认告警列表（在前端分页模式下使用）
const allAlarmsCache = ref<DeviceLogItem[]>([])

// ==================== 统计（从列表数据计算） ====================
const totalCount = computed(() => total.value)
const urgentCount = computed(() => {
  // 如果是前端分页，从完整缓存中统计；否则从当前页列表中统计
  const list = isClientSidePagination.value ? allAlarmsCache.value : alarmList.value
  return list.filter(a => String(a.logLevel) === '1').length
})
const importantCount = computed(() => {
  const list = isClientSidePagination.value ? allAlarmsCache.value : alarmList.value
  return list.filter(a => String(a.logLevel) === '2').length
})
const normalCount = computed(() => {
  const list = isClientSidePagination.value ? allAlarmsCache.value : alarmList.value
  return list.filter(a => String(a.logLevel) === '3').length
})

// ==================== 工具方法 ====================
const getLevelText = (level: number | string) => {
  const levelNum = typeof level === 'string' ? parseInt(level) : level;
  if (levelNum === 1) return '紧急';
  if (levelNum === 2) return '严重';
  return '一般';
};
const formatType = (type: string | number) => String(type) === '0' ? '告警' : '操作';

// ==================== 真实API：加载实时告警列表 ====================
/**
 * 加载实时告警列表数据
 * @param options.isPageChange 是否仅是翻页操作。如果是前端分页且仅是翻页，则直接从本地缓存中读取数据
 */
async function loadAlarmList(options: { isPageChange?: boolean } = {}) {
  // 在前端分页模式下，如果只是翻页，直接使用本地缓存进行裁剪渲染，避免重复请求
  if (options.isPageChange && isClientSidePagination.value) {
    const start = (currentPage.value - 1) * pageSize.value
    const end = currentPage.value * pageSize.value
    alarmList.value = allAlarmsCache.value.slice(start, end)
    return
  }

  loading.value = true
  try {
    // 构造请求参数，传入多种可能的分页参数名，最大程度争取后端分页支持
    const params: Record<string, any> = {
      page: currentPage.value,
      pageNo: currentPage.value,
      pageNum: currentPage.value,
      pageSize: pageSize.value,
      isConfirm: 0 // 实时告警强制查询未确认状态
    }
    if (filter.value.source) params.source = filter.value.source
    if (filter.value.content) params.content = filter.value.content
    if (filter.value.level) params.level = filter.value.level

    const raw: any = await request.get('/api/operation-logs/alarmList', { params })
    let list: DeviceLogItem[] = []
    let tot = 0
    
    if (raw) {
      if (raw.code === 200) {
        if (raw.data && Array.isArray(raw.data.records)) {
          list = raw.data.records
          tot = raw.data.total
        } else if (Array.isArray(raw.data)) {
          list = raw.data
          tot = raw.total || list.length
        } else if (raw.result && Array.isArray(raw.result.data)) {
          list = raw.result.data
          tot = raw.result.total || list.length
        } else if (raw.result && Array.isArray(raw.result.records)) {
          list = raw.result.records
          tot = raw.result.total || list.length
        }
      } else if (Array.isArray(raw)) {
        list = raw
        tot = raw.length
      }
    }

    // 自适应判定：若返回的数据长度大于请求的每页条数，说明后端未做真正的分页过滤，返回了全量数据
    if (list.length > pageSize.value) {
      isClientSidePagination.value = true
      
      // 在前端应用过滤条件，防止后端忽略参数导致筛选失效
      let filtered = list
      // 实时告警强制过滤未确认状态（isConfirm === 0）
      filtered = filtered.filter(item => String(item.isConfirm) !== '1')
      
      if (filter.value.source) {
        filtered = filtered.filter(item => 
          item.source && item.source.toLowerCase().includes(filter.value.source.toLowerCase())
        )
      }
      if (filter.value.content) {
        filtered = filtered.filter(item => 
          (item.operationalInformation && item.operationalInformation.toLowerCase().includes(filter.value.content.toLowerCase())) ||
          (item.content && item.content.toLowerCase().includes(filter.value.content.toLowerCase()))
        )
      }
      if (filter.value.level) {
        filtered = filtered.filter(item => 
          String(item.logLevel) === String(filter.value.level)
        )
      }

      allAlarmsCache.value = filtered
      total.value = filtered.length
      
      // 前端进行裁剪分页，避免一次性向 DOM 树插入成千上万条数据导致浏览器崩溃
      const start = (currentPage.value - 1) * pageSize.value
      const end = currentPage.value * pageSize.value
      alarmList.value = filtered.slice(start, end)
    } else {
      // 若返回的数据长度小于等于单页大小，视为后端支持并正确执行了分页，或者总数据量较少
      isClientSidePagination.value = false
      allAlarmsCache.value = []
      alarmList.value = list
      total.value = tot
    }
  } catch (error: any) {
    console.error('[实时告警] 加载失败:', error)
    ElMessage.error('获取实时告警列表失败')
  } finally {
    loading.value = false
  }
}

/**
 * 翻页事件处理
 */
const handlePageChange = () => {
  loadAlarmList({ isPageChange: true })
}

/**
 * 单页容量改变事件处理
 */
const handleSizeChange = () => {
  currentPage.value = 1
  loadAlarmList({ isPageChange: false })
}

// ==================== 事件处理 ====================
const handleSearch = () => { currentPage.value = 1; loadAlarmList() }
const handleReset = () => {
  filter.value = { source: '', content: '', level: '' }
  currentPage.value = 1
  loadAlarmList()
}
const handleSelectionChange = (rows: DeviceLogItem[]) => { selectedRows.value = rows }

const showDetail = (row: DeviceLogItem) => {
  selectedAlarm.value = { ...row }
  detailVisible.value = true
}

/**
 * 高并发分批异步确认告警算法（并发数控制为 10，防止并发风暴）
 * @param targetRows 待确认的告警列表
 * @param confirmOpinions 确认意见
 * @returns 成功确认的数据条数
 */
const executeBatchConfirm = async (targetRows: DeviceLogItem[], confirmOpinions: string): Promise<number> => {
  if (!targetRows || targetRows.length === 0) return 0

  const CHUNK_SIZE = 10
  let successCount = 0
  const loadingInstance = ElLoading.service({
    lock: true,
    text: `正在批量确认告警中 (0/${targetRows.length})...`,
    background: 'rgba(0, 0, 0, 0.7)'
  })

  try {
    for (let i = 0; i < targetRows.length; i += CHUNK_SIZE) {
      const chunk = targetRows.slice(i, i + CHUNK_SIZE)
      const promises = chunk.map(async (row) => {
        if (!row.id) return false
        try {
          // 调用 PUT /api/operation-logs/confirm 接口，携带确认意见
          const res: any = await request.put('/api/operation-logs/confirm', {
            id: row.id,
            confirmOpinions: confirmOpinions || ''
          })
          return !!(res && (res.code === 200 || res.success === true))
        } catch (error) {
          console.error(`[告警确认] 单条确认失败 ID: ${row.id}`, error)
          return false
        }
      })

      const results = await Promise.all(promises)
      const batchSuccess = results.filter(Boolean).length
      successCount += batchSuccess

      const currentProcessed = Math.min(i + CHUNK_SIZE, targetRows.length)
      loadingInstance.setText(`正在批量确认告警中 (${currentProcessed}/${targetRows.length})...`)
    }
  } finally {
    loadingInstance.close()
  }

  return successCount
}

/** 批量确认事件（确认勾选选中的告警） */
const handleBatchConfirm = async () => {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先在列表中勾选要确认的事件；如需确认全部未确认告警，请点击【全部确认】')
    return
  }
  const unconfirmedRows = selectedRows.value.filter(r => String(r.isConfirm) !== '1')
  if (unconfirmedRows.length === 0) {
    ElMessage.warning('勾选的事件均已确认')
    return
  }

  try {
    const { value } = await ElMessageBox.prompt(
      `确认批量确认勾选的 ${unconfirmedRows.length} 条告警事件吗？请输入确认意见：`,
      '批量确认告警',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        inputPlaceholder: '请输入确认意见（选填）',
      }
    )

    const successCount = await executeBatchConfirm(unconfirmedRows, value || '')
    ElMessage.success(`成功确认 ${successCount} 条告警事件`)
    loadAlarmList()
  } catch {
    // 用户取消操作
  }
}

/** 全部确认事件（一键确认所有符合条件的未确认告警） */
const handleConfirmAll = async () => {
  try {
    let unconfirmedList: DeviceLogItem[] = []

    // 1. 如果当前为前端全量分页，直接从本地全量缓存中获取所有未确认告警
    if (isClientSidePagination.value) {
      unconfirmedList = allAlarmsCache.value.filter(r => String(r.isConfirm) !== '1')
    } else {
      // 2. 如果为后端分页模式，拉取符合当前筛选条件的所有未确认告警
      loading.value = true
      try {
        const params: Record<string, any> = {
          page: 1,
          pageNo: 1,
          pageNum: 1,
          pageSize: 9999, // 大页码拉取全量未确认告警
          isConfirm: 0
        }
        if (filter.value.source) params.source = filter.value.source
        if (filter.value.content) params.content = filter.value.content
        if (filter.value.level) params.level = filter.value.level

        const raw: any = await request.get('/api/operation-logs/alarmList', { params })
        let list: DeviceLogItem[] = []
        if (raw) {
          if (raw.code === 200) {
            if (raw.data && Array.isArray(raw.data.records)) {
              list = raw.data.records
            } else if (Array.isArray(raw.data)) {
              list = raw.data
            } else if (raw.result && Array.isArray(raw.result.records)) {
              list = raw.result.records
            }
          } else if (Array.isArray(raw)) {
            list = raw
          }
        }
        unconfirmedList = list.filter(r => String(r.isConfirm) !== '1')
      } finally {
        loading.value = false
      }
    }

    if (unconfirmedList.length === 0) {
      ElMessage.warning('当前暂无未确认的告警记录')
      return
    }

    const { value } = await ElMessageBox.prompt(
      `确认要全部确认符合条件的 ${unconfirmedList.length} 条告警事件吗？（通讯断联等产生的海量告警将一键被确认）`,
      '全部确认告警',
      {
        confirmButtonText: '确定全部确认',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger',
        inputPlaceholder: '请输入确认意见（选填）',
      }
    )

    const successCount = await executeBatchConfirm(unconfirmedList, value || '')
    ElMessage.success(`已成功全部确认 ${successCount} 条告警事件`)
    loadAlarmList()
  } catch (error) {
    // 用户取消或报错处理
  }
}

/** 确认单条告警 */
const handleConfirm = async (row: DeviceLogItem) => {
  if (!row.id) return
  try {
    const { value } = await ElMessageBox.prompt(
      '请输入对该告警事件的确认意见：',
      '确认告警',
      {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        inputPlaceholder: '请输入确认意见（选填）',
      }
    )
    
    // 调用正确的 PUT /api/operation-logs/confirm 接口，携带确认意见
    const res: any = await request.put('/api/operation-logs/confirm', {
      id: row.id,
      confirmOpinions: value || ''
    })
    
    if (res && (res.code === 200 || res.success === true)) {
      ElMessage.success('告警确认成功')
      loadAlarmList()
    } else {
      ElMessage.error(res?.message || '确认失败')
    }
  } catch {
    // 用户取消操作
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
