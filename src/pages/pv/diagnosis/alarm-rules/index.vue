<template>
  <DeviceMonitorLayout hideLeft>
    <!-- ========== 右侧内容区 ========== -->
    <template #right>
      <div class="alarm-rules-wrapper">
        <!-- 顶部二级导航标签栏 -->
        <div class="sub-nav-bar">
          <router-link
            v-for="tab in navTabs"
            :key="tab.path"
            :to="tab.path"
            :class="['nav-tab', { active: isActiveTab(tab.path) }]"
          >{{ tab.name }}</router-link>
        </div>

        <!-- 操作栏 -->
        <div class="action-bar">
          <el-row :gutter="12" align="middle">
            <el-col :span="8">
              <el-button type="success" size="small" @click="handleAdd">
                <el-icon><Plus /></el-icon> 添加规则
              </el-button>
            </el-col>
          </el-row>
        </div>

        <!-- 规则列表表格 -->
        <div class="table-area">
          <el-table
            :data="strategyList"
            stripe
            style="width: 100%"
            v-loading="loading"
            :header-cell-style="{ background: 'rgba(0,40,80,0.6)', color: '#00d4ff', fontSize: '12px', borderBottom: '1px solid rgba(0,212,255,0.2)' }"
            :cell-style="{ fontSize: '12px', borderBottom: '1px solid rgba(0,212,255,0.08)' }"
            max-height="calc(100vh - 240px)"
          >
            <el-table-column label="序号" width="55" align="center" type="index" :index="getIndex" />
            <el-table-column label="告警名称" min-width="180" prop="content">
              <template #default="{ row }">
                <el-link :underline="false" @click="handleEdit(row)" style="color: #00d4ff;">
                  {{ row.content }}
                </el-link>
              </template>
            </el-table-column>
            <el-table-column label="SN序列号" width="130" prop="snSerial" show-overflow-tooltip />
            <el-table-column label="逻辑名称" width="100" prop="dataType" show-overflow-tooltip />
            <el-table-column label="地址" width="80" prop="address" show-overflow-tooltip />
            <el-table-column label="告警持续时间(秒)" width="130" prop="duration" align="center" />
            <el-table-column label="告警级别" width="100" align="center" prop="level" />
            <el-table-column label="事件归类" width="120" prop="categorize" show-overflow-tooltip />
            <el-table-column label="整改建议" min-width="160" prop="suggest" show-overflow-tooltip />
            <el-table-column label="操作" width="100" align="center" fixed="right">
              <template #default="{ row }">
                <el-button type="danger" link size="small" @click="handleDelete(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>

          <!-- 分页 -->
          <div class="pagination-bar">
            <span class="total-text">共 {{ total }} 条</span>
            <el-pagination
              v-model:current-page="currentPage"
              v-model:page-size="pageSize"
              :page-sizes="[10, 20, 30]"
              :total="total"
              layout="prev, pager, next, sizes, jumper"
              small
              @current-change="loadStrategyList"
              @size-change="handleSizeChange"
            />
          </div>
        </div>

        <!-- ========== 添加/编辑规则抽屉 ========== -->
        <el-drawer
          v-model="drawerVisible"
          :title="drawerTitle"
          size="50%"
          :close-on-click-modal="false"
          destroy-on-close
        >
          <el-form ref="formRef" :model="form" :rules="rules" label-width="120px" style="padding: 0 10px;">
            <!-- 告警名称 -->
            <el-form-item label="告警名称：" prop="content">
              <el-input v-model="form.content" placeholder="请输入告警内容" maxlength="20" show-word-limit />
            </el-form-item>

            <!-- 设备信息 -->
            <el-form-item label="设备信息：" prop="deviceId">
              <el-select v-model="form.deviceId" placeholder="请选择设备" style="width: 100%" clearable @change="onDeviceChange">
                <el-option v-for="item in deviceOptions" :key="item.id" :label="item.name" :value="item.id" />
              </el-select>
            </el-form-item>

            <!-- SN序列号 -->
            <el-form-item label="SN序列号：" prop="snSerial">
              <el-input v-model="form.snSerial" placeholder="请输入SN序列号" maxlength="20" show-word-limit disabled />
            </el-form-item>

            <!-- 节点信息 -->
            <el-form-item label="节点信息：" prop="monitorId">
              <el-select v-model="form.monitorId" placeholder="请选择数据类型" style="width: 100%" clearable @change="onMonitorChange">
                <el-option v-for="item in monitorNodeOptions" :key="item.id" :label="item.name" :value="item.id" />
              </el-select>
            </el-form-item>

            <!-- 逻辑名称 -->
            <el-form-item label="逻辑名称：" prop="dataType">
              <el-input v-model="form.dataType" placeholder="请输入逻辑名称" maxlength="15" show-word-limit />
            </el-form-item>

            <!-- 地址 -->
            <el-form-item label="地址：" prop="address">
              <el-input v-model="form.address" placeholder="请输入地址" maxlength="15" show-word-limit />
            </el-form-item>

            <!-- 告警类型 -->
            <el-form-item label="告警类型：" prop="ruleType">
              <el-radio-group v-model="form.ruleType">
                <el-radio :value="1">单数值</el-radio>
                <el-radio :value="2">双数值</el-radio>
              </el-radio-group>
            </el-form-item>

            <!-- 单数值规则 -->
            <template v-if="form.ruleType === 1">
              <el-form-item label="告警规则：" prop="rule">
                <el-select v-model="form.rule" placeholder="请选择" style="width: 100%">
                  <el-option v-for="item in ruleOperatorOptions" :key="item.value" :label="item.label" :value="item.value" />
                </el-select>
              </el-form-item>
              <el-form-item label="告警数值：" prop="numerical">
                <el-input v-model="form.numerical" placeholder="请输入告警数值(限数字)" maxlength="15" show-word-limit />
              </el-form-item>
            </template>

            <!-- 双数值表达式 -->
            <el-form-item label="规则表达式：" v-if="form.ruleType === 2">
              <el-row style="display: flex; justify-content: space-between; padding: 0; width: 100%;">
                <el-col :span="4">
                  <el-select v-model="form.ruleA" placeholder="选择" style="width: 100%">
                    <el-option v-for="item in ruleOperatorOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-col>
                <el-col :span="6">
                  <el-input v-model="form.numericalA" type="number" placeholder="数值A" />
                </el-col>
                <el-col :span="4">
                  <el-select v-model="form.ruleC" placeholder="选择" style="width: 100%">
                    <el-option v-for="item in expressionOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-col>
                <el-col :span="4">
                  <el-select v-model="form.ruleB" placeholder="选择" style="width: 100%">
                    <el-option v-for="item in ruleOperatorOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-col>
                <el-col :span="6">
                  <el-input v-model="form.numericalB" type="number" placeholder="数值B" />
                </el-col>
              </el-row>
            </el-form-item>

            <!-- 持续时间 -->
            <el-form-item label="持续时间(秒)：" prop="duration">
              <el-input v-model="form.duration" placeholder="请输入告警持续时间(秒)" maxlength="15" show-word-limit />
            </el-form-item>

            <!-- 告警级别 -->
            <el-form-item label="告警级别：" prop="level">
              <el-select v-model="form.level" placeholder="请选择" style="width: 100%">
                <el-option v-for="item in levelOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>

            <!-- 事件归类 -->
            <el-form-item label="事件归类：" prop="categorize">
              <el-input v-model="form.categorize" placeholder="请输入事件归类" maxlength="20" show-word-limit />
            </el-form-item>

            <!-- 整改建议 -->
            <el-form-item label="整改建议：" prop="suggest">
              <el-input v-model="form.suggest" placeholder="请输入整改建议" maxlength="100" show-word-limit />
            </el-form-item>

            <!-- 告警通知人 -->
            <el-form-item label="告警通知人：" prop="contactList">
              <el-select v-model="form.contactList" multiple placeholder="请选择" style="width: 100%">
                <el-option v-for="item in contactOptions" :key="item.id" :label="item.notifier" :value="item.id" />
              </el-select>
            </el-form-item>

            <!-- 影响范围 -->
            <el-form-item label="影响范围：" prop="isScope">
              <el-input v-model="form.isScope" placeholder="请输入影响范围" maxlength="200" type="textarea" show-word-limit />
            </el-form-item>

            <!-- 是否启用 -->
            <el-form-item label="是否启用：">
              <el-checkbox v-model="form.isEnabled" :true-value="1" :false-value="0" />
            </el-form-item>

            <!-- 恢复不消失 -->
            <el-form-item label="恢复不消失：">
              <el-checkbox v-model="form.isAlarmConf" :true-value="1" :false-value="0" />
            </el-form-item>
          </el-form>

          <div class="drawer-footer">
            <el-button @click="drawerVisible = false">关 闭</el-button>
            <el-button type="primary" :loading="submitLoading" @click="handleSubmit">确 定</el-button>
          </div>
        </el-drawer>
      </div>
    </template>
  </DeviceMonitorLayout>
</template>

<script setup lang="ts">
/**
 * 告警规则页面 - 对接 jeecg-boot /warn/* 接口
 * 与 ant-design-vue-jeecg 项目的告警管理-告警规则使用同一套接口
 * 保持新项目的暗色主题风格
 */
import { ref, computed, onMounted, reactive } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import DeviceMonitorLayout from '@/components/layout/DeviceMonitorLayout.vue'
import type { FormInstance, FormRules } from 'element-plus'
import {
  getStrategyList,
  addStrategy,
  editStrategy,
  deletePolicy,
  getStrategyDetail,
  getDeviceSelection,
  getMonitorNodes,
  getContacts,
} from '@/api/alarm/specialStrategy'
import type { AlarmStrategyRow, StrategyFormData, DeviceOption, MonitorNodeOption, ContactOption } from '@/api/types/alarm/specialStrategy'

const route = useRoute()
const prefix = computed(() => route.path.startsWith('/es') ? '/es' : '/pv')

// ==================== 二级导航 ====================
const navTabs = computed(() => [
  { name: '告警概览', path: `${prefix.value}/diagnosis/alarm-overview` },
  { name: '实时告警', path: `${prefix.value}/diagnosis/alarm-realtime` },
  { name: '历史告警', path: `${prefix.value}/diagnosis/alarm-history` },
  { name: '告警规则', path: `${prefix.value}/diagnosis/alarm-rules` },
  { name: '告警统计', path: `${prefix.value}/diagnosis/alarm-statistics` },
])
const isActiveTab = (path: string) => route.path === path

// ==================== 表格状态 ====================
const currentPage = ref(1)
const pageSize = ref(10)
const total = ref(0)
const loading = ref(false)
const strategyList = ref<AlarmStrategyRow[]>([])

const getIndex = (index: number) => (currentPage.value - 1) * pageSize.value + index + 1

// ==================== 下拉选项 ====================
const deviceOptions = ref<DeviceOption[]>([])
const monitorNodeOptions = ref<MonitorNodeOption[]>([])
const contactOptions = ref<ContactOption[]>([])

const ruleOperatorOptions = [
  { value: 0, label: '等于' },
  { value: 1, label: '大于' },
  { value: 2, label: '小于' },
  { value: 3, label: '小于等于' },
  { value: 4, label: '大于等于' },
]

const expressionOptions = [
  { value: 0, label: 'or' },
  { value: 1, label: 'and' },
]

const levelOptions = [
  { value: 0, label: '低低报警' },
  { value: 1, label: '低报警' },
  { value: 2, label: '高报警' },
  { value: 3, label: '高高报警' },
]

// ==================== 加载规则列表 ====================
async function loadStrategyList() {
  loading.value = true
  try {
    const result = await getStrategyList({
      page: currentPage.value,
      pageSize: pageSize.value,
    })
    strategyList.value = result.list
    total.value = result.total
  } catch (error: any) {
    console.error('[告警规则] 加载失败:', error)
    ElMessage.error('获取告警规则列表失败')
  } finally {
    loading.value = false
  }
}

const handleSizeChange = () => {
  currentPage.value = 1
  loadStrategyList()
}

// ==================== 设备选择联动 ====================
async function loadDeviceOptions() {
  try {
    deviceOptions.value = await getDeviceSelection()
  } catch { /* 静默处理 */ }
}

async function onDeviceChange(deviceId: string | number) {
  form.monitorId = ''
  form.snSerial = ''
  monitorNodeOptions.value = []

  if (!deviceId) return

  // 自动填充 SN 序列号
  const selected = deviceOptions.value.find(item => item.id === deviceId)
  if (selected) {
    form.snSerial = selected.sn || ''
  }

  // 加载该设备的节点列表
  try {
    monitorNodeOptions.value = await getMonitorNodes(deviceId)
  } catch { /* */ }
}

async function onMonitorChange(monitorId: string | number) {
  if (!monitorId) return
  // 自动填充逻辑名称和地址
  const selected = monitorNodeOptions.value.find(item => item.id === monitorId)
  if (selected) {
    form.dataType = selected.dataType || ''
    form.address = selected.address || ''
  }
}

// ==================== 加载联系人 ====================
async function loadContacts() {
  try {
    const tenantId = localStorage.getItem('tenant_id') || '0'
    contactOptions.value = await getContacts(tenantId)
  } catch { /* */ }
}

// ==================== 抽屉表单 ====================
const drawerVisible = ref(false)
const drawerTitle = ref('添加规则')
const submitLoading = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<string | number | null>(null)

const getEmptyForm = (): StrategyFormData => ({
  content: '',
  deviceId: '',
  snSerial: '',
  monitorId: '',
  dataType: '',
  address: '',
  ruleType: 1,
  rule: undefined,
  numerical: '',
  ruleA: undefined,
  numericalA: '',
  ruleC: undefined,
  ruleB: undefined,
  numericalB: '',
  duration: '',
  level: '',
  categorize: '',
  suggest: '',
  contactList: [],
  isScope: '',
  isEnabled: 1,
  isAlarmConf: 0,
})

const form = reactive<StrategyFormData>(getEmptyForm())

const rules = reactive<FormRules>({
  content: [{ required: true, message: '告警内容不能为空', trigger: 'blur' }],
  deviceId: [{ required: true, message: '请选择对应的设备', trigger: 'change' }],
  snSerial: [{ required: true, message: 'SN序列号不能为空', trigger: 'blur' }],
  dataType: [{ required: true, message: '逻辑名称不能为空', trigger: 'blur' }],
  address: [{ required: true, message: '地址不能为空', trigger: 'blur' }],
  duration: [{ required: true, message: '告警持续时间不能为空', trigger: 'blur' }],
  level: [{ required: true, message: '告警级别不能为空', trigger: 'change' }],
  categorize: [{ required: true, message: '事件归类不能为空', trigger: 'blur' }],
  contactList: [{ required: true, message: '告警通知人不能为空', trigger: 'change' }],
  rule: [{ required: true, message: '告警规则不能为空', trigger: 'change' }],
  numerical: [{ required: true, message: '告警数值不能为空', trigger: 'blur' }],
})

// ==================== 事件处理 ====================
const handleAdd = () => {
  Object.assign(form, getEmptyForm())
  editingId.value = null
  drawerTitle.value = '添加规则'
  drawerVisible.value = true
  monitorNodeOptions.value = []
  loadDeviceOptions()
  loadContacts()
}

const handleEdit = async (row: AlarmStrategyRow) => {
  Object.assign(form, getEmptyForm())
  editingId.value = row.id
  drawerTitle.value = '修改规则'
  drawerVisible.value = true
  monitorNodeOptions.value = []

  await loadDeviceOptions()
  await loadContacts()

  try {
    const detail = await getStrategyDetail(row.id)
    Object.assign(form, {
      ...detail,
      contactList: typeof detail.contactList === 'string'
        ? JSON.parse(detail.contactList as any)
        : detail.contactList || [],
    })
    // 加载该设备的节点列表以便下拉可选
    if (detail.deviceId) {
      try {
        monitorNodeOptions.value = await getMonitorNodes(detail.deviceId)
      } catch { /* */ }
    }
  } catch (error: any) {
    ElMessage.error('获取规则详情失败')
  }
}

/** 提交规则 */
const handleSubmit = async () => {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    submitLoading.value = true
    try {
      const submitData = {
        ...form,
        contactList: JSON.stringify(form.contactList) as any,
      }
      if (editingId.value) {
        await editStrategy(submitData)
        ElMessage.success('修改成功')
      } else {
        await addStrategy(submitData)
        ElMessage.success('新增成功')
      }
      drawerVisible.value = false
      loadStrategyList()
    } catch (error: any) {
      ElMessage.error(error.message || '操作失败')
    } finally {
      submitLoading.value = false
    }
  })
}

/** 删除规则 */
const handleDelete = async (row: AlarmStrategyRow) => {
  try {
    await ElMessageBox.confirm('是否确认删除该规则?', '警告', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    await deletePolicy(row.id)
    ElMessage.success('删除成功')
    // 如果当前页只剩一条，回到上一页
    if (strategyList.value.length <= 1 && currentPage.value > 1) {
      currentPage.value--
    }
    loadStrategyList()
  } catch {
    // 用户取消
  }
}

// ==================== 生命周期 ====================
onMounted(() => {
  loadStrategyList()
})
</script>

<style scoped lang="scss">
.alarm-rules-wrapper {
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

/* ========== 操作栏 ========== */
.action-bar {
  padding: 10px 14px;
  background: rgba(10, 24, 45, 0.6);
  border-bottom: 1px solid rgba(0, 212, 255, 0.15);
  flex-shrink: 0;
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

/* ========== 抽屉底部 ========== */
.drawer-footer {
  display: flex;
  justify-content: center;
  gap: 16px;
  padding: 16px 0;
  border-top: 1px solid rgba(0, 212, 255, 0.15);
}
</style>
