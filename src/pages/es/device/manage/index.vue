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
          <el-table-column prop="type" label="设备类型" width="120" align="center">
            <template #default="{ row }">
              {{ deviceTypeMap[row.type] || row.type || '--' }}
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
                <el-option
                  v-for="item in agreementOptions"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="设备类型" prop="type">
              <el-select v-model="deviceForm.type" placeholder="请选择设备类型" style="width: 100%;">
                <el-option
                  v-for="item in deviceTypeOptions"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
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
            <el-form-item label="SN">
              <el-input v-model="deviceForm.snSerial" disabled />
            </el-form-item>
            <el-form-item label="数据解析脚本">
              <el-input v-model="deviceForm.parseScript" type="textarea" :rows="6" placeholder="JavaScript 数据解析脚本" />
            </el-form-item>
            <!-- 固定主题列表 -->
            <div v-if="deviceForm.deviceCustomList && deviceForm.deviceCustomList.length">
              <el-form-item label="主题配置">
                <div class="custom-topic-list">
                  <div v-for="(custom, idx) in deviceForm.deviceCustomList.filter(item => item.fixed === 0)" :key="'fixed-'+idx" class="custom-item">
                    <span class="topic-label">{{ custom.leftKey }}:</span>
                    <el-input v-model="custom.rightValue" disabled class="topic-input" />
                    <el-checkbox v-model="custom.subscribed" :true-label="1" :false-label="0" disabled>订阅</el-checkbox>
                  </div>
                </div>
              </el-form-item>
              <el-form-item label="自定义主题">
                <div class="custom-topic-list">
                  <div v-for="(custom, idx) in deviceForm.deviceCustomList.filter(item => item.fixed === 1)" :key="'custom-'+idx" class="custom-item">
                    <el-input v-model="custom.leftKey" placeholder="描述" style="width:120px" />
                    <el-input v-model="custom.rightValue" placeholder="topic" class="topic-input" />
                    <el-checkbox v-model="custom.subscribed" :true-label="1" :false-label="0">订阅</el-checkbox>
                  </div>
                </div>
              </el-form-item>
            </div>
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
            <el-button size="small" type="primary" @click="distributionDialogVisible = true">数据下发</el-button>
          </div>
          <el-table :data="distributionList" size="small" :header-cell-style="headerCellStyle" :cell-style="cellStyle" max-height="350" v-loading="distributionLoading">
            <el-table-column type="index" label="#" width="50" />
            <el-table-column prop="dataDistributionName" label="操作名称" min-width="120" show-overflow-tooltip />
            <el-table-column prop="dataDistributionTopic" label="下发主题" min-width="140" show-overflow-tooltip />
            <el-table-column prop="issueCommand" label="下发命令" min-width="160" show-overflow-tooltip />
            <el-table-column prop="createTime" label="下发时间" width="170" />
          </el-table>

          <!-- 下发弹窗 -->
          <el-dialog v-model="distributionDialogVisible" title="数据下发" width="600px" append-to-body :close-on-click-modal="false">
            <el-form :model="distributionForm" label-width="100px">
              <el-form-item label="操作名称">
                <el-input v-model="distributionForm.dataDistributionName" placeholder="请输入操作名称" />
              </el-form-item>
              <el-form-item label="下发主题">
                <el-input v-model="distributionForm.dataDistributionTopic" placeholder="下发主题" />
              </el-form-item>
              <el-form-item label="下发命令">
                <el-input v-model="distributionForm.issueCommand" type="textarea" :rows="6" placeholder='输入下发 JSON，如 {"type":"changePointValue","data":{"key":"ATTR1","value":"1"}}' />
              </el-form-item>
            </el-form>
            <template #footer>
              <el-button @click="distributionDialogVisible = false">取消</el-button>
              <el-button type="primary" @click="handlePushDistribution" :loading="distributionPushing">发送</el-button>
            </template>
          </el-dialog>
        </el-tab-pane>

        <!-- ==================== 数据历史 ==================== -->
        <el-tab-pane v-if="isEditMode" label="数据历史" name="history">
          <div class="tab-toolbar">
            <span style="font-size:13px;color:rgba(255,255,255,0.6);">选择时间：</span>
            <el-date-picker v-model="historyStartDate" type="datetime" placeholder="开始时间" size="small" style="width:180px" />
            <span style="color:rgba(255,255,255,0.5);margin:0 4px;">至</span>
            <el-date-picker v-model="historyEndDate" type="datetime" placeholder="结束时间" size="small" style="width:180px" />
            <el-button type="primary" size="small" @click="loadHistoryData" style="margin-left:8px;">查询</el-button>
            <div style="display:flex;gap:4px;margin-left:16px;">
              <el-button
                v-for="range in historyTimeRanges"
                :key="range.label"
                :type="selectedTimeRange === range.label ? 'primary' : 'default'"
                size="small"
                @click="setHistoryTimeRange(range.days, range.label)"
              >{{ range.label }}</el-button>
            </div>
          </div>
          <div v-if="historyLoading" v-loading="true" style="width:100%;height:400px;display:flex;align-items:center;justify-content:center;"></div>
          <div v-else-if="historyData.length" ref="historyChartRef" style="width:100%;height:400px;margin-top:10px;"></div>
          <el-empty v-else description="请选择时间范围查询数据历史" :image-size="60" />
        </el-tab-pane>

        <!-- ==================== 告警规则 ==================== -->
        <el-tab-pane v-if="isEditMode" label="告警规则" name="alarmRule">
          <el-table :data="alarmRuleList" size="small" :header-cell-style="headerCellStyle" :cell-style="cellStyle" max-height="400" v-loading="alarmRuleLoading">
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
            <el-table-column type="index" label="序号" width="55" align="center" />
            <el-table-column prop="sn" label="设备SN" width="100" align="center" />
            <el-table-column prop="logLevel" label="告警级别" width="80" align="center">
              <template #default="{ row }">
                {{ getAlarmLevelText(row.logLevel) }}
              </template>
            </el-table-column>
            <el-table-column prop="isConfirm" label="告警状态" width="90" align="center">
              <template #default="{ row }">
                <span :style="{ color: ['0', '0'].includes(row.isConfirm + '') ? 'red' : 'green' }">
                  {{ ['0', '0'].includes(row.isConfirm + '') ? '未确认' : '已确认' }}
                </span>
              </template>
            </el-table-column>
            <el-table-column prop="time" label="产生时间" width="150" align="center" />
            <el-table-column prop="eliminationTime" label="消除时间" width="150" align="center" />
            <el-table-column prop="content" label="告警详情" min-width="180" show-overflow-tooltip />
            <el-table-column label="操作" width="220" align="center" fixed="right">
              <template #default="{ row }">
                <el-button v-if="String(row.isConfirm) !== '1'" type="primary" link size="small" @click="handleConfirmAlarm(row.id)">确认</el-button>
                <el-button v-if="!row.eliminationTime" type="warning" link size="small" @click="handleEliminateAlarm(row.id)">消除</el-button>
                <el-button type="danger" link size="small" @click="handleDeleteAlarm(row.id)">删除事件</el-button>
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
import { ref, reactive, computed, onMounted, nextTick, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Refresh, Plus } from '@element-plus/icons-vue'
import request from '@/utils/request'
import * as echarts from 'echarts'
import {
  listDevice, addDevice, editDevice, deleteDevice,
  findDeviceById, getMonitorList, addMonitor, editMonitor, deleteMonitor,
  findUnitByUser, findAllGateway, getDeviceHistoryData,
  getDistributionList, pushDistribution,
} from '@/api/device/deviceManage'
import type { DeviceItem, DeviceQueryParams } from '@/api/device/deviceManage'

// ==================== 表格样式 ====================
const headerCellStyle = {
  background: 'rgba(0, 212, 255, 0.1)',
  color: 'rgba(255, 255, 255, 0.85)',
  borderColor: 'rgba(0, 212, 255, 0.2)',
}
const cellStyle = { borderColor: 'rgba(0, 212, 255, 0.1)' }

// ==================== 字典数据 ====================
const deviceTypeMap: Record<string, string> = {
  '0': '直连设备', '1': '网关设备', '2': '电能表', '3': '流量计',
  '4': '水质传感器', '5': '液位计', '6': '压力表', '7': '温度传感器', '8': '其他',
}
const deviceTypeOptions = Object.entries(deviceTypeMap).map(([value, label]) => ({ value, label }))

const agreementOptions = [
  { value: '0', label: 'MQTT' },
  { value: '1', label: 'TCP' },
  { value: '2', label: 'UDP' },
  { value: '3', label: 'CoAP' },
]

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
    const result = res?.result ?? res?.data ?? res
    const list = result?.records ?? (Array.isArray(result) ? result : [])
    const count = result?.total ?? list.length ?? 0
    deviceList.value = list
    total.value = count
  } catch (e: any) {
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
const gatewayList = ref<any[]>([])

const deviceForm = reactive<Partial<DeviceItem>>({
  id: undefined,
  name: '',
  snSerial: '',
  sn: '',
  unitId: '',
  agreement: '0',
  type: '0',
  remark: '',
  mqttId: '',
  stationKey: '',
  parseScript: '',
  deviceCustomList: [],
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
  Object.assign(deviceForm, { id: undefined, name: '', snSerial: '', sn: '', unitId: '', agreement: '0', type: '0', remark: '', mqttId: '', stationKey: '', parseScript: '', deviceCustomList: [] })
  monitorList.value = []
  distributionList.value = []
  historyData.value = []
  alarmRuleList.value = []
  alarmDataList.value = []
  drawerVisible.value = true
}

const handleEdit = async (row: DeviceItem) => {
  drawerTitle.value = '编辑设备'
  isEditMode.value = true
  activeTab.value = 'basic'
  distributionList.value = []
  historyData.value = []
  alarmRuleList.value = []
  alarmDataList.value = []

  // 先用行数据填充表单
  Object.assign(deviceForm, {
    id: row.id,
    name: row.name || '',
    snSerial: row.snSerial || '',
    sn: row.sn || '',
    unitId: row.unitId || '',
    agreement: row.agreement || '0',
    type: String(row.type ?? '0'),
    remark: row.remark || '',
    mqttId: '',
    stationKey: '',
    parseScript: '',
    deviceCustomList: [],
  })
  drawerVisible.value = true
  loadMonitorList(row.id)

  // 异步请求详情更新完整数据
  try {
    const res: any = await findDeviceById(row.id)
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
        mqttId: detail.mqttId != null ? String(detail.mqttId) : '',
        stationKey: detail.stationKey || '',
        parseScript: detail.parseScript || '',
        deviceCustomList: detail.deviceCustomList || [],
      })
    }
  } catch {
    // 详情获取失败不影响编辑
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

// 节点搜索
const monitorSearchName = ref('')
const filteredMonitorList = computed(() => {
  if (!monitorSearchName.value) return monitorList.value
  const kw = monitorSearchName.value.toLowerCase()
  return monitorList.value.filter((m: any) => m.name?.toLowerCase().includes(kw))
})

// ==================== 数据下发 ====================
const distributionList = ref<any[]>([])
const distributionLoading = ref(false)
const distributionDialogVisible = ref(false)
const distributionPushing = ref(false)
const distributionForm = reactive({
  dataDistributionName: '',
  dataDistributionTopic: '',
  issueCommand: '',
})

const loadDistributionList = async (deviceId: string | number) => {
  distributionLoading.value = true
  try {
    const res: any = await getDistributionList({ deviceId, page: 1, pageSize: 50 })
    const result = res?.result ?? res?.data ?? res
    distributionList.value = result?.records ?? (Array.isArray(result) ? result : [])
  } catch {
    distributionList.value = []
  } finally {
    distributionLoading.value = false
  }
}

const handlePushDistribution = async () => {
  if (!distributionForm.issueCommand.trim()) {
    ElMessage.warning('请输入下发命令')
    return
  }
  distributionPushing.value = true
  try {
    await pushDistribution({
      ...distributionForm,
      deviceId: deviceForm.id,
      mqttId: deviceForm.mqttId || '',
    })
    ElMessage.success('下发指令已发送')
    distributionDialogVisible.value = false
    if (deviceForm.id) loadDistributionList(deviceForm.id)
  } catch {
    ElMessage.error('下发指令失败')
  } finally {
    distributionPushing.value = false
  }
}

// ==================== 数据历史 ====================
const historyStartDate = ref<Date>(new Date(Date.now() - 24 * 3600 * 1000))
const historyEndDate = ref<Date>(new Date())
const historyData = ref<any[]>([])
const historyChartRef = ref<HTMLElement>()
let historyChart: echarts.ECharts | null = null
const selectedTimeRange = ref('一天内')
const historyTimeRanges = [
  { label: '一天内', days: 1 },
  { label: '一周内', days: 7 },
  { label: '一个月内', days: 30 },
  { label: '三个月内', days: 90 },
  { label: '半年内', days: 180 },
]

const historyLoading = ref(false)

const setHistoryTimeRange = (days: number, label: string) => {
  historyEndDate.value = new Date()
  historyStartDate.value = new Date(Date.now() - days * 24 * 3600 * 1000)
  selectedTimeRange.value = label
}

const loadHistoryData = async () => {
  if (!deviceForm.id) return
  historyLoading.value = true
  try {
    const params = {
      id: deviceForm.id,
      _t: Date.now(),
      startDate: historyStartDate.value.toISOString(),
      endDate: historyEndDate.value.toISOString(),
    }
    const res: any = await getDeviceHistoryData(params)
    const data = res?.result ?? res?.data ?? res
    historyData.value = Array.isArray(data) ? data : (data?.records ?? [])
  } catch {
    historyData.value = []
  } finally {
    historyLoading.value = false
  }
  // loading 关闭后 DOM 才会渲染图表容器，等 nextTick 再初始化 echarts
  await nextTick()
  renderHistoryChart()
}

const renderHistoryChart = () => {
  if (!historyChartRef.value) return
  if (!historyChart) {
    historyChart = echarts.init(historyChartRef.value)
  }
  if (!historyData.value.length) {
    historyChart.clear()
    return
  }
  const legendData = Object.keys(historyData.value[0]).filter(key => key !== 'time')
  historyChart.setOption({
    backgroundColor: 'transparent',
    title: { text: '数据历史', textStyle: { color: 'rgba(255,255,255,0.85)' } },
    tooltip: { trigger: 'axis' },
    legend: { top: 30, data: legendData, textStyle: { color: 'rgba(255,255,255,0.6)' } },
    grid: { top: 80, left: 50, right: 20, bottom: 30 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: historyData.value.map((d: any) => d.time),
      axisLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 10 },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: 'rgba(255,255,255,0.6)' },
      splitLine: { lineStyle: { color: 'rgba(0,212,255,0.1)' } },
    },
    series: legendData.map(key => ({
      name: key,
      type: 'line',
      data: historyData.value.map((d: any) => d[key]),
      smooth: true,
    })),
  }, true)
}

// ==================== 告警规则 ====================
const alarmRuleList = ref<any[]>([])
const alarmRuleLoading = ref(false)

const loadAlarmRules = async () => {
  alarmRuleLoading.value = true
  try {
    alarmRuleList.value = []
  } finally {
    alarmRuleLoading.value = false
  }
}

// ==================== 告警数据 ====================
const alarmDataList = ref<any[]>([])
const alarmDataLoading = ref(false)

const getAlarmLevelText = (level: number | string) => {
  const levelNum = typeof level === 'string' ? parseInt(level) : level
  if (levelNum === 1) return '紧急'
  if (levelNum === 2) return '严重'
  return '一般'
}

const loadAlarmData = async () => {
  if (!deviceForm.id) return
  alarmDataLoading.value = true
  try {
    const params = {
      page: 1,
      pageSize: 1000, // 查询该设备下的全量事件进行聚类展示
      deviceId: deviceForm.id
    }
    
    let res: any
    try {
      res = await request.get('/deviceLog/list', { params })
    } catch {
      // 容错处理：若 /deviceLog/list 接口失效，则尝试调用通用接口
      res = await request.get('/api/operation-logs/alarmList', { params })
    }

    let list: any[] = []
    if (res) {
      if (res.code === 200) {
        if (res.data && Array.isArray(res.data.records)) {
          list = res.data.records
        } else if (Array.isArray(res.data)) {
          list = res.data
        } else if (res.result && Array.isArray(res.result.data)) {
          list = res.result.data
        } else if (res.result && Array.isArray(res.result.records)) {
          list = res.result.records
        }
      } else if (Array.isArray(res)) {
        list = res
      }
    }
    alarmDataList.value = list
  } catch (error) {
    console.error('加载设备告警数据失败:', error)
  } finally {
    alarmDataLoading.value = false
  }
}

/** 确认告警事件 */
const handleConfirmAlarm = async (id: any) => {
  try {
    const { value } = await ElMessageBox.prompt('请输入确认意见', '确认操作', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputPlaceholder: '请输入确认意见（选填）'
    })
    
    const res: any = await request.put('/api/operation-logs/confirm', {
      id: id,
      confirmOpinions: value || ''
    })
    
    if (res && (res.code === 200 || res.success === true)) {
      ElMessage.success('确认成功')
      loadAlarmData()
    } else {
      ElMessage.error(res?.message || '确认失败')
    }
  } catch {
    // 取消
  }
}

/** 消除告警事件 */
const handleEliminateAlarm = async (id: any) => {
  try {
    await ElMessageBox.confirm('是否确认消除该告警事件?', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    
    const res: any = await request.put('/api/operation-logs/eliminate', { id })
    if (res && (res.code === 200 || res.success === true)) {
      ElMessage.success('消除成功')
      loadAlarmData()
    } else {
      ElMessage.error(res?.message || '消除失败')
    }
  } catch {
    // 取消
  }
}

/** 删除告警事件 */
const handleDeleteAlarm = async (id: any) => {
  try {
    await ElMessageBox.confirm('是否确认删除该告警记录?', '警告', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    
    const res: any = await request.delete('/deviceLog/delete', { params: { id } })
    if (res && (res.code === 200 || res.success === true)) {
      ElMessage.success('删除成功')
      loadAlarmData()
    } else {
      ElMessage.error(res?.message || '删除失败')
    }
  } catch {
    // 取消
  }
}

// ==================== Tab 切换加载 ====================
watch(activeTab, (tab) => {
  if (!isEditMode.value || !deviceForm.id) return
  if (tab === 'distribution') loadDistributionList(deviceForm.id!)
  if (tab === 'history') {
    // 只设置默认时间范围，不自动发请求
    historyEndDate.value = new Date()
    historyStartDate.value = new Date(Date.now() - 24 * 3600 * 1000)
    selectedTimeRange.value = '一天内'
    historyData.value = []
  }
  if (tab === 'alarmRule') loadAlarmRules()
  if (tab === 'alarmData') loadAlarmData()
})

// ==================== 初始化 ====================
const loadUnitList = async () => {
  try {
    const res: any = await findUnitByUser()
    const result = res?.result ?? res
    unitList.value = result?.data || result || []
  } catch { /* ignore */ }
}

const loadGatewayList = async () => {
  try {
    const res: any = await findAllGateway()
    const result = res?.result ?? res?.data ?? res
    gatewayList.value = Array.isArray(result) ? result : (result?.records ?? [])
  } catch { /* ignore */ }
}

onMounted(() => {
  loadDeviceList()
  loadUnitList()
  loadGatewayList()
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

.custom-topic-list {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.custom-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.topic-label {
  min-width: 120px;
  color: rgba(255,255,255,0.7);
  font-size: 13px;
}

.topic-input {
  flex: 1;
}
</style>
