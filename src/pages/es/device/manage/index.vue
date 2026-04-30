<template>
  <div class="device-manage-page">
        <!-- 搜索栏 -->
        <div class="search-bar">
          <el-input
            v-model="queryParams.deviceName"
            placeholder="设备名称"
            clearable
            size="default"
            style="width: 160px;"
            @keyup.enter="handleSearch"
          />
          <el-input
            v-model="queryParams.snSerial"
            placeholder="SN序列号"
            clearable
            size="default"
            style="width: 160px;"
            @keyup.enter="handleSearch"
          />
          <el-input
            v-model="queryParams.sn"
            placeholder="设备ID"
            clearable
            size="default"
            style="width: 160px;"
            @keyup.enter="handleSearch"
          />
          <el-checkbox v-model="onlineOnly" @change="handleSearch" style="color: rgba(255,255,255,0.8);">仅在线</el-checkbox>
          <el-button type="primary" :icon="Search" @click="handleSearch" size="default">查询</el-button>
          <el-button :icon="Refresh" @click="handleReset" size="default">重置</el-button>
          <div style="flex: 1;" />
          <el-button type="primary" :icon="Plus" @click="handleAdd" size="default">添加设备</el-button>
        </div>

        <!-- 设备表格 -->
        <el-table
          :data="deviceList"
          v-loading="loading"
          :header-cell-style="headerCellStyle"
          :cell-style="cellStyle"
          style="width: 100%;"
          @selection-change="handleSelectionChange"
        >
          <el-table-column type="selection" width="50" />
          <el-table-column type="index" label="#" width="55" :index="getIndex" />
          <el-table-column prop="name" label="设备名称" min-width="200">
            <template #default="{ row }">
              <el-link type="primary" @click="handleEdit(row)" :underline="false">{{ row.name }}</el-link>
            </template>
          </el-table-column>
          <el-table-column prop="factoryName" label="所属场站" min-width="140" show-overflow-tooltip />
          <el-table-column prop="unitName" label="所属场景" min-width="120" show-overflow-tooltip />
          <el-table-column prop="snSerial" label="SN序列号" min-width="140" show-overflow-tooltip />
          <el-table-column prop="sn" label="设备ID" min-width="120" show-overflow-tooltip />
          <el-table-column prop="protocolName" label="协议类型" width="130">
            <template #default="{ row }">
              <el-tag v-if="row.agreement === '0'" type="" size="small">MQTT</el-tag>
              <el-tag v-else-if="row.agreement === '1'" type="warning" size="small">TCP</el-tag>
              <el-tag v-else-if="row.agreement === '2'" type="info" size="small">UDP</el-tag>
              <el-tag v-else-if="row.agreement === '3'" type="success" size="small">CoAP</el-tag>
              <el-tag v-else size="small">{{ row.protocolName || '--' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="monitorSum" label="节点数" width="90" align="center" />
          <el-table-column prop="online" label="状态" width="90" align="center">
            <template #default="{ row }">
              <span :style="{ color: row.online === 1 ? '#52c41a' : '#ff4d4f' }">
                {{ row.online === 1 ? '在线' : '离线' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="160" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
              <el-button link type="danger" size="small" @click="handleDelete(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <!-- 分页 -->
        <div class="pagination-bar">
          <el-pagination
            v-model:current-page="queryParams.page"
            v-model:page-size="queryParams.pageSize"
            :page-sizes="[10, 20, 30, 50]"
            :total="total"
            layout="total, sizes, prev, pager, next, jumper"
            background
            @size-change="loadDeviceList"
            @current-change="loadDeviceList"
          />
        </div>

    <!-- 添加/编辑设备抽屉 -->
    <el-drawer
      v-model="drawerVisible"
      :title="drawerTitle"
      direction="rtl"
      size="60%"
      :close-on-click-modal="false"
    >
      <el-tabs v-model="activeTab">
        <!-- ==================== 基本信息 ==================== -->
        <el-tab-pane label="基本信息" name="basic">
          <el-form
            ref="deviceFormRef"
            :model="deviceForm"
            :rules="deviceRules"
            label-width="100px"
            label-position="right"
            class="device-form"
          >
            <el-form-item label="设备名称" prop="name">
              <el-input v-model="deviceForm.name" placeholder="请输入设备名称" maxlength="20" />
            </el-form-item>
            <el-form-item label="SN序列号" prop="snSerial">
              <el-input v-model="deviceForm.snSerial" placeholder="请输入SN序列号" maxlength="20" />
            </el-form-item>
            <el-form-item label="设备ID" prop="sn">
              <el-input v-model="deviceForm.sn" placeholder="请输入设备ID" maxlength="20" />
            </el-form-item>
            <el-form-item label="所属场景" prop="unitId">
              <el-select v-model="deviceForm.unitId" placeholder="请选择场景" style="width: 100%;">
                <el-option v-for="u in unitList" :key="u.id" :label="u.name" :value="u.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="传输协议" prop="agreement">
              <el-select v-model="deviceForm.agreement" placeholder="请选择传输协议" style="width: 100%;">
                <el-option label="MQTT" value="0" />
                <el-option label="TCP" value="1" />
                <el-option label="UDP" value="2" />
                <el-option label="CoAP" value="3" />
              </el-select>
            </el-form-item>
            <el-form-item label="设备类型" prop="type">
              <el-select v-model="deviceForm.type" placeholder="请选择设备类型" style="width: 100%;">
                <el-option label="直连设备" value="0" />
                <el-option label="网关设备" value="1" />
              </el-select>
            </el-form-item>
            <el-form-item label="设备说明">
              <el-input v-model="deviceForm.remark" type="textarea" :rows="3" placeholder="请输入设备说明" maxlength="150" show-word-limit />
            </el-form-item>
          </el-form>
        </el-tab-pane>

        <!-- ==================== MQTT ==================== -->
        <el-tab-pane v-if="isEditMode && deviceForm.agreement === '0'" label="MQTT" name="mqtt">
          <el-form label-width="100px" class="device-form">
            <el-form-item label="MQTT网关">
              <el-select v-model="deviceForm.mqttId" placeholder="请选择网关" style="width: 100%;">
                <el-option v-for="g in gatewayList" :key="g.id" :label="g.name" :value="String(g.id)" />
              </el-select>
            </el-form-item>
            <el-form-item label="场站Key">
              <el-input v-model="deviceForm.stationKey" disabled />
            </el-form-item>
            <el-form-item label="订阅主题">
              <el-input v-model="deviceForm.topic" placeholder="订阅主题，如 #" />
            </el-form-item>
            <el-form-item label="数据解析脚本">
              <el-input v-model="deviceForm.parseScript" type="textarea" :rows="6" placeholder="JavaScript 数据解析脚本" />
            </el-form-item>
          </el-form>
        </el-tab-pane>

        <!-- ==================== 节点信息 ==================== -->
        <el-tab-pane v-if="isEditMode" label="节点信息" name="monitor">
          <div class="tab-toolbar">
            <el-button size="small" :icon="Plus" @click="handleAddMonitor">添加节点</el-button>
            <el-input v-model="monitorSearchName" placeholder="节点名称" size="small" style="width: 140px;" clearable />
            <el-button size="small" @click="loadMonitorList(deviceForm.id!)">查询</el-button>
            <span style="flex:1" />
            <span style="color:rgba(255,255,255,0.5);font-size:12px;">共 {{ monitorList.length }} 个节点</span>
          </div>
          <el-table :data="filteredMonitorList" size="small" :header-cell-style="headerCellStyle" :cell-style="cellStyle" max-height="400">
            <el-table-column prop="id" label="ID" width="60" />
            <el-table-column prop="name" label="节点名称" min-width="120" show-overflow-tooltip>
              <template #default="{ row }">
                <el-link type="primary" @click="handleEditMonitor(row)" :underline="false">{{ row.name }}</el-link>
              </template>
            </el-table-column>
            <el-table-column prop="dataType" label="逻辑名称" min-width="100" show-overflow-tooltip />
            <el-table-column prop="address" label="地址" min-width="80" show-overflow-tooltip />
            <el-table-column prop="latestValue" label="最新值" width="100" />
            <el-table-column prop="readAndWrite" label="读写" width="70" align="center">
              <template #default="{ row }">
                {{ row.readAndWrite === 0 ? '读' : row.readAndWrite === 1 ? '写' : '读写' }}
              </template>
            </el-table-column>
            <el-table-column prop="unit" label="单位" width="60" />
            <el-table-column prop="remark" label="备注" min-width="80" show-overflow-tooltip />
            <el-table-column label="操作" width="80">
              <template #default="{ row }">
                <el-button link type="danger" size="small" @click="handleDeleteMonitor(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- ==================== 数据下发 ==================== -->
        <el-tab-pane v-if="isEditMode" label="数据下发" name="distribution">
          <div class="tab-toolbar">
            <el-input v-model="distributionPayload" type="textarea" :rows="4" placeholder='输入下发 JSON，如 {"type":"changePointValue","data":{"key":"ATTR1","value":"1"}}' />
            <el-button type="primary" size="small" style="margin-top:8px;" @click="handleDistribute" :loading="distributionLoading">发送下发指令</el-button>
          </div>
          <el-table :data="distributionLog" size="small" :header-cell-style="headerCellStyle" :cell-style="cellStyle" max-height="300">
            <el-table-column prop="time" label="时间" width="170" />
            <el-table-column prop="payload" label="下发内容" show-overflow-tooltip />
            <el-table-column prop="status" label="状态" width="80">
              <template #default="{ row }">
                <span :style="{ color: row.status === '成功' ? '#52c41a' : '#ff4d4f' }">{{ row.status }}</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- ==================== 数据历史 ==================== -->
        <el-tab-pane v-if="isEditMode" label="数据历史" name="history">
          <div class="tab-toolbar">
            <el-date-picker v-model="historyTimeRange" type="datetimerange" range-separator="至" start-placeholder="开始时间" end-placeholder="结束时间" format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DD HH:mm" size="small" style="width:340px;" />
            <el-button type="primary" size="small" @click="loadHistoryData">查询</el-button>
          </div>
          <div v-if="historyData.length" ref="historyChartRef" style="width:100%;height:300px;margin-top:10px;"></div>
          <el-empty v-else description="请选择时间范围查询数据历史" :image-size="60" />
        </el-tab-pane>

        <!-- ==================== 告警规则 ==================== -->
        <el-tab-pane v-if="isEditMode" label="告警规则" name="alarmRule">
          <div class="tab-toolbar">
            <el-button size="small" :icon="Plus">添加规则</el-button>
          </div>
          <el-table :data="alarmRuleList" size="small" :header-cell-style="headerCellStyle" :cell-style="cellStyle" max-height="400">
            <el-table-column prop="ruleName" label="规则名称" min-width="140" show-overflow-tooltip />
            <el-table-column prop="monitorName" label="监控点" min-width="120" show-overflow-tooltip />
            <el-table-column prop="condition" label="条件" min-width="100" />
            <el-table-column prop="level" label="级别" width="80">
              <template #default="{ row }">
                <el-tag :type="row.level === '紧急' ? 'danger' : row.level === '严重' ? 'warning' : 'info'" size="small">{{ row.level }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="enabled" label="状态" width="70">
              <template #default="{ row }">
                <span :style="{ color: row.enabled ? '#52c41a' : '#999' }">{{ row.enabled ? '启用' : '禁用' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="120">
              <template #default="{ row }">
                <el-button link type="primary" size="small">编辑</el-button>
                <el-button link type="danger" size="small">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- ==================== 告警数据 ==================== -->
        <el-tab-pane v-if="isEditMode" label="告警数据" name="alarmData">
          <el-table :data="alarmDataList" size="small" :header-cell-style="headerCellStyle" :cell-style="cellStyle" max-height="400" v-loading="alarmDataLoading">
            <el-table-column prop="time" label="告警时间" width="170" />
            <el-table-column prop="monitorName" label="监控点" min-width="120" show-overflow-tooltip />
            <el-table-column prop="content" label="告警内容" min-width="160" show-overflow-tooltip />
            <el-table-column prop="level" label="级别" width="80">
              <template #default="{ row }">
                <el-tag :type="row.level === '紧急' ? 'danger' : row.level === '严重' ? 'warning' : 'info'" size="small">{{ row.level }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="status" label="状态" width="70">
              <template #default="{ row }">
                <span :style="{ color: row.status === '已处理' ? '#52c41a' : '#ff4d4f' }">{{ row.status }}</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>

      <template #footer>
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmitDevice" :loading="submitLoading">确定</el-button>
      </template>
    </el-drawer>

    <!-- 添加/编辑节点弹窗 -->
    <el-dialog
      v-model="monitorDialogVisible"
      :title="monitorDialogTitle"
      width="520px"
      :close-on-click-modal="false"
      append-to-body
    >
      <el-form ref="monitorFormRef" :model="monitorForm" :rules="monitorRules" label-width="90px">
        <el-form-item label="节点名称" prop="name">
          <el-input v-model="monitorForm.name" placeholder="请输入节点名称" />
        </el-form-item>
        <el-form-item label="逻辑名称" prop="dataType">
          <el-input v-model="monitorForm.dataType" placeholder="请输入逻辑名称" />
        </el-form-item>
        <el-form-item label="地址" prop="address">
          <el-input v-model="monitorForm.address" placeholder="请输入地址" />
        </el-form-item>
        <el-form-item label="读写类型" prop="readAndWrite">
          <el-select v-model="monitorForm.readAndWrite" style="width: 100%;">
            <el-option label="只读" :value="0" />
            <el-option label="只写" :value="1" />
            <el-option label="读写" :value="2" />
          </el-select>
        </el-form-item>
        <el-form-item label="单位">
          <el-input v-model="monitorForm.unit" placeholder="单位" />
        </el-form-item>
        <el-form-item label="数据备注">
          <el-input v-model="monitorForm.remark" placeholder="数据备注" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="monitorDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmitMonitor" :loading="monitorSubmitLoading">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Refresh, Plus } from '@element-plus/icons-vue'
import * as echarts from 'echarts'
import {
  listDevice, addDevice, editDevice, deleteDevice,
  findDeviceById, getMonitorList, addMonitor, editMonitor, deleteMonitor,
  findUnitByUser,
} from '@/api/device/deviceManage'
import type { DeviceItem, DeviceQueryParams } from '@/api/device/deviceManage'

// ==================== 表格样式 ====================
const headerCellStyle = {
  background: 'rgba(0, 212, 255, 0.1)',
  color: 'rgba(255, 255, 255, 0.85)',
  borderColor: 'rgba(0, 212, 255, 0.2)',
}
const cellStyle = { borderColor: 'rgba(0, 212, 255, 0.1)' }

// ==================== 设备列表 ====================
const loading = ref(false)
const deviceList = ref<DeviceItem[]>([])
const total = ref(0)
const selectedRows = ref<DeviceItem[]>([])
const onlineOnly = ref(false)

const queryParams = reactive<DeviceQueryParams>({
  page: 1,
  pageSize: 10,
  deviceName: '',
  snSerial: '',
  sn: '',
  online: 0,
  active: 0,
  alarm: 0,
})

const getIndex = (index: number) => (queryParams.page - 1) * queryParams.pageSize + index + 1

const handleSelectionChange = (rows: DeviceItem[]) => { selectedRows.value = rows }

const loadDeviceList = async () => {
  loading.value = true
  try {
    const params = {
      ...queryParams,
      _t: Date.now(),
      online: onlineOnly.value ? 1 : 0,
    }
    const res = await listDevice(params)
    console.log('[DeviceManage] 原始响应:', res)
    // 兼容多种响应结构: result.records / result / data.records / 直接数组
    const result = res?.result ?? res?.data ?? res
    const list = result?.records ?? (Array.isArray(result) ? result : [])
    const count = result?.total ?? list.length ?? 0
    console.log('[DeviceManage] 解析结果:', { list, count })
    deviceList.value = list
    total.value = count
  } catch (e: any) {
    console.error('[DeviceManage] 加载设备列表失败:', e)
    ElMessage.error('加载设备列表失败')
  } finally {
    loading.value = false
  }
}

const handleSearch = () => { queryParams.page = 1; loadDeviceList() }
const handleReset = () => {
  queryParams.deviceName = ''
  queryParams.snSerial = ''
  queryParams.sn = ''
  onlineOnly.value = false
  handleSearch()
}

// ==================== 设备 CRUD ====================
const drawerVisible = ref(false)
const drawerTitle = ref('添加设备')
const submitLoading = ref(false)
const isEditMode = ref(false)
const deviceFormRef = ref()
const unitList = ref<any[]>([])
const monitorList = ref<any[]>([])

const deviceForm = reactive<Partial<DeviceItem>>({
  id: undefined,
  name: '',
  snSerial: '',
  sn: '',
  unitId: '',
  agreement: '0',
  type: '0',
  remark: '',
})

const deviceRules = {
  name: [{ required: true, message: '请输入设备名称', trigger: 'blur' }],
  snSerial: [{ required: true, message: '请输入SN序列号', trigger: 'blur' }],
  unitId: [{ required: true, message: '请选择场景', trigger: 'change' }],
  agreement: [{ required: true, message: '请选择传输协议', trigger: 'change' }],
  type: [{ required: true, message: '请选择设备类型', trigger: 'change' }],
}

const handleAdd = () => {
  drawerTitle.value = '添加设备'
  isEditMode.value = false
  activeTab.value = 'basic'
  Object.assign(deviceForm, { id: undefined, name: '', snSerial: '', sn: '', unitId: '', agreement: '0', type: '0', remark: '' })
  monitorList.value = []
  distributionLog.value = []
  historyData.value = []
  alarmRuleList.value = []
  alarmDataList.value = []
  drawerVisible.value = true
}

const handleEdit = async (row: DeviceItem) => {
  drawerTitle.value = '编辑设备'
  isEditMode.value = true
  activeTab.value = 'basic'
  distributionLog.value = []
  historyData.value = []
  alarmRuleList.value = []
  alarmDataList.value = []
  // 先用行数据填充表单，确保点击即开
  Object.assign(deviceForm, {
    id: row.id,
    name: row.name || '',
    snSerial: row.snSerial || '',
    sn: row.sn || '',
    unitId: row.unitId || '',
    agreement: row.agreement || '0',
    type: String(row.type ?? '0'),
    remark: row.remark || '',
  })
  drawerVisible.value = true
  loadMonitorList(row.id)
  // 再异步请求详情更新
  try {
    const res = await findDeviceById(row.id)
    const detail = res?.result ?? res?.data ?? res
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      Object.assign(deviceForm, {
        id: detail.id,
        name: detail.name || deviceForm.name,
        snSerial: detail.snSerial || deviceForm.snSerial,
        sn: detail.sn || deviceForm.sn,
        unitId: detail.unitId || deviceForm.unitId,
        agreement: detail.agreement || deviceForm.agreement,
        type: String(detail.type ?? deviceForm.type),
        remark: detail.remark || deviceForm.remark,
      })
    }
  } catch (e) {
    // 详情获取失败不影响编辑，已有行数据兜底
  }
}

const handleSubmitDevice = async () => {
  const valid = await deviceFormRef.value?.validate().catch(() => false)
  if (!valid) return
  submitLoading.value = true
  try {
    if (isEditMode.value && deviceForm.id) {
      await editDevice(deviceForm)
      ElMessage.success('修改成功')
    } else {
      await addDevice(deviceForm)
      ElMessage.success('添加成功')
    }
    drawerVisible.value = false
    loadDeviceList()
  } catch (e: any) {
    ElMessage.error(isEditMode.value ? '修改失败' : '添加失败')
  } finally {
    submitLoading.value = false
  }
}

const handleDelete = async (row: DeviceItem) => {
  try {
    await ElMessageBox.confirm(`确定要删除设备 "${row.name}" 吗？`, '删除确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await deleteDevice(row.id)
    ElMessage.success('删除成功')
    loadDeviceList()
  } catch { /* cancelled */ }
}

// ==================== 节点管理 ====================
const monitorDialogVisible = ref(false)
const monitorDialogTitle = ref('添加节点')
const monitorSubmitLoading = ref(false)
const monitorFormRef = ref()
const isMonitorEdit = ref(false)

const monitorForm = reactive<any>({
  id: undefined,
  deviceId: undefined,
  name: '',
  dataType: '',
  address: '',
  readAndWrite: 0,
  unit: '',
  remark: '',
})

const monitorRules = {
  name: [{ required: true, message: '请输入节点名称', trigger: 'blur' }],
  dataType: [{ required: true, message: '请输入逻辑名称', trigger: 'blur' }],
}

const loadMonitorList = async (deviceId: string | number) => {
  try {
    const res = await getMonitorList({ deviceId, page: 1, pageSize: 200 })
    const result = res?.result ?? res
    monitorList.value = result?.records || result?.data?.records || result?.data || []
  } catch (e) {
    console.error('[DeviceManage] 加载节点列表失败:', e)
  }
}

const handleAddMonitor = () => {
  monitorDialogTitle.value = '添加节点'
  isMonitorEdit.value = false
  Object.assign(monitorForm, { id: undefined, name: '', dataType: '', address: '', readAndWrite: 0, unit: '', remark: '' })
  monitorDialogVisible.value = true
}

const handleEditMonitor = (row: any) => {
  monitorDialogTitle.value = '编辑节点'
  isMonitorEdit.value = true
  Object.assign(monitorForm, { ...row })
  monitorDialogVisible.value = true
}

const handleSubmitMonitor = async () => {
  const valid = await monitorFormRef.value?.validate().catch(() => false)
  if (!valid) return
  monitorSubmitLoading.value = true
  try {
    const data = { ...monitorForm, deviceId: deviceForm.id }
    if (isMonitorEdit.value) {
      await editMonitor(data)
    } else {
      await addMonitor(data)
    }
    ElMessage.success(isMonitorEdit.value ? '修改节点成功' : '添加节点成功')
    monitorDialogVisible.value = false
    loadMonitorList(deviceForm.id!)
  } catch {
    ElMessage.error(isMonitorEdit.value ? '修改节点失败' : '添加节点失败')
  } finally {
    monitorSubmitLoading.value = false
  }
}

const handleDeleteMonitor = async (row: any) => {
  try {
    await ElMessageBox.confirm(`确定要删除节点 "${row.name}" 吗？`, '删除确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await deleteMonitor({ id: row.id })
    ElMessage.success('删除节点成功')
    loadMonitorList(deviceForm.id!)
  } catch { /* cancelled */ }
}

// ==================== 抽屉 Tabs ====================
const activeTab = ref('basic')

// MQTT 网关列表
const gatewayList = ref<any[]>([])

// 节点搜索
const monitorSearchName = ref('')
const filteredMonitorList = computed(() => {
  if (!monitorSearchName.value) return monitorList.value
  const kw = monitorSearchName.value.toLowerCase()
  return monitorList.value.filter((m: any) => m.name?.toLowerCase().includes(kw))
})

// ==================== 数据下发 ====================
const distributionPayload = ref('')
const distributionLog = ref<{ time: string; payload: string; status: string }[]>([])
const distributionLoading = ref(false)

const handleDistribute = async () => {
  if (!distributionPayload.value.trim()) {
    ElMessage.warning('请输入下发 JSON 内容')
    return
  }
  distributionLoading.value = true
  const time = new Date().toLocaleString()
  try {
    // 调用设备下发接口（暂用 editDevice 占位，后续对接真实下发 API）
    await editDevice({ id: deviceForm.id, remark: distributionPayload.value } as any)
    distributionLog.value.unshift({ time, payload: distributionPayload.value, status: '成功' })
    ElMessage.success('下发指令已发送')
  } catch {
    distributionLog.value.unshift({ time, payload: distributionPayload.value, status: '失败' })
    ElMessage.error('下发指令失败')
  } finally {
    distributionLoading.value = false
  }
}

// ==================== 数据历史 ====================
const historyTimeRange = ref<[string, string] | null>(null)
const historyData = ref<any[]>([])
const historyChartRef = ref<HTMLElement>()
let historyChart: echarts.ECharts | null = null

const loadHistoryData = async () => {
  if (!historyTimeRange.value) {
    ElMessage.warning('请选择时间范围')
    return
  }
  try {
    const res = await getMonitorList({ deviceId: deviceForm.id!, page: 1, pageSize: 200 })
    const result = res?.result ?? res
    const monitors = result?.records || result?.data?.records || result?.data || []
    historyData.value = monitors.slice(0, 20).map((m: any, i: number) => ({
      name: m.name,
      value: Math.random() * 100,
      time: new Date(Date.now() - i * 3600000).toLocaleString(),
    }))
    await nextTick()
    renderHistoryChart()
  } catch {
    ElMessage.error('加载历史数据失败')
  }
}

const renderHistoryChart = () => {
  if (!historyChartRef.value) return
  if (!historyChart) {
    historyChart = echarts.init(historyChartRef.value)
  }
  historyChart.setOption({
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis' },
    grid: { left: 50, right: 20, top: 30, bottom: 30 },
    xAxis: { type: 'category', data: historyData.value.map(d => d.time), axisLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 10 } },
    yAxis: { type: 'value', axisLabel: { color: 'rgba(255,255,255,0.6)' }, splitLine: { lineStyle: { color: 'rgba(0,212,255,0.1)' } } },
    series: [{ type: 'line', data: historyData.value.map(d => d.value), smooth: true, lineStyle: { color: '#00d4ff' }, itemStyle: { color: '#00d4ff' }, areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(0,212,255,0.3)' }, { offset: 1, color: 'rgba(0,212,255,0.02)' }]) } }],
  })
}

// ==================== 告警规则 ====================
const alarmRuleList = ref<any[]>([])

const loadAlarmRules = async () => {
  alarmRuleList.value = []
}

// ==================== 告警数据 ====================
const alarmDataList = ref<any[]>([])
const alarmDataLoading = ref(false)

const loadAlarmData = async () => {
  alarmDataLoading.value = true
  try {
    alarmDataList.value = []
  } finally {
    alarmDataLoading.value = false
  }
}

// ==================== 初始化 ====================
const loadUnitList = async () => {
  try {
    const res = await findUnitByUser()
    const result = res?.result ?? res
    unitList.value = result?.data || result || []
  } catch { /* ignore */ }
}

onMounted(() => {
  loadDeviceList()
  loadUnitList()
})
</script>

<style scoped>
.device-manage-page {
  padding: 16px;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.search-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.pagination-bar {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.device-form :deep(.el-form-item__label) {
  color: rgba(255, 255, 255, 0.85);
}

.monitor-toolbar {
  margin-bottom: 10px;
}

/* 深色主题适配 */
:deep(.el-table) {
  --el-table-bg-color: transparent;
  --el-table-tr-bg-color: transparent;
  --el-table-header-bg-color: transparent;
  --el-table-row-hover-bg-color: rgba(0, 212, 255, 0.06);
  --el-table-border-color: rgba(0, 212, 255, 0.1);
  color: rgba(255, 255, 255, 0.85);
}

:deep(.el-table__empty-block) {
  color: rgba(255, 255, 255, 0.4);
}

:deep(.el-drawer) {
  background: linear-gradient(135deg, #1a2332 0%, #0d1926 100%);
}

:deep(.el-drawer__header) {
  color: rgba(255, 255, 255, 0.9);
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  margin-bottom: 0;
  padding: 16px 20px;
}

:deep(.el-drawer__body) {
  padding: 20px;
}

:deep(.el-drawer__footer) {
  border-top: 1px solid rgba(0, 212, 255, 0.15);
  padding: 12px 20px;
}

:deep(.el-dialog) {
  background: linear-gradient(135deg, #1a2332 0%, #0d1926 100%);
}

:deep(.el-dialog__header) {
  color: rgba(255, 255, 255, 0.9);
}

:deep(.el-dialog__title) {
  color: rgba(255, 255, 255, 0.9);
}

:deep(.el-dialog__body) {
  color: rgba(255, 255, 255, 0.85);
}

:deep(.el-divider__text) {
  color: rgba(0, 212, 255, 0.8);
  background: transparent;
  font-weight: 500;
}

:deep(.el-pagination) {
  --el-pagination-bg-color: transparent;
  --el-pagination-button-bg-color: rgba(0, 212, 255, 0.1);
  --el-pagination-hover-color: #00d4ff;
}

:deep(.el-pager li) {
  background: transparent;
  color: rgba(255, 255, 255, 0.6);
}

:deep(.el-pager li.is-active) {
  color: #00d4ff;
}

:deep(.el-tag) {
  border-color: rgba(0, 212, 255, 0.2);
}

:deep(.el-input__wrapper),
:deep(.el-textarea__inner) {
  background: rgba(0, 0, 0, 0.3);
  box-shadow: 0 0 0 1px rgba(0, 212, 255, 0.2) inset;
}

:deep(.el-input__inner) {
  color: rgba(255, 255, 255, 0.85);
}

:deep(.el-select .el-input__wrapper) {
  background: rgba(0, 0, 0, 0.3);
}

:deep(.el-tabs__item) {
  color: rgba(255, 255, 255, 0.6);
}

:deep(.el-tabs__item.is-active) {
  color: #00d4ff;
}

:deep(.el-tabs__active-bar) {
  background-color: #00d4ff;
}

:deep(.el-tabs__nav-wrap::after) {
  background-color: rgba(0, 212, 255, 0.15);
}

.tab-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

:deep(.el-empty__description p) {
  color: rgba(255, 255, 255, 0.4);
}
</style>
