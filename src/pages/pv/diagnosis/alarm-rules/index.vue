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

        <!-- 操作栏 + 筛选 -->
        <div class="action-bar">
          <el-row :gutter="12" align="middle">
            <el-col :span="4">
              <el-select v-model="filterLevel" placeholder="告警等级" clearable size="small" style="width:100%">
                <el-option label="全部" value="" />
                <el-option label="紧急" value="0" />
                <el-option label="一般" value="1" />
                <el-option label="严重" value="2" />
              </el-select>
            </el-col>
            <el-col :span="4">
              <el-select v-model="filterStatus" placeholder="策略状态" clearable size="small" style="width:100%">
                <el-option label="全部" value="" />
                <el-option label="启用" value="1" />
                <el-option label="停用" value="0" />
              </el-select>
            </el-col>
            <el-col :span="4">
              <el-input v-model="filterKeywords" placeholder="关键字搜索" clearable size="small" />
            </el-col>
            <el-col :span="8">
              <el-button type="primary" size="small" @click="handleSearch">查询</el-button>
              <el-button size="small" @click="handleReset">重置</el-button>
              <el-button type="success" size="small" @click="handleAdd">
                <el-icon><Plus /></el-icon> 添加策略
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
            <el-table-column label="策略状态" width="90" align="center">
              <template #default="{ row }">
                <el-switch
                  :model-value="row.status === '1'"
                  :loading="row._loading"
                  @change="(val: boolean) => handleToggleStatus(row, val)"
                  active-text="启用"
                  inactive-text="停用"
                  inline-prompt
                  size="small"
                />
              </template>
            </el-table-column>
            <el-table-column label="告警名称" min-width="130" prop="alarmName" show-overflow-tooltip>
              <template #default="{ row }">
                <el-link :underline="false" @click="handleEdit(row)" style="color: #00d4ff;">
                  {{ row.alarmName }}
                </el-link>
              </template>
            </el-table-column>
            <el-table-column label="告警设备" width="120" prop="deviceName" show-overflow-tooltip />
            <el-table-column label="告警级别" width="90" align="center">
              <template #default="{ row }">
                <el-tag
                  :type="row.alarmLevel === '紧急' ? 'danger' : row.alarmLevel === '严重' ? 'warning' : 'info'"
                  size="small" effect="dark"
                >{{ row.alarmLevel }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="设备类型" width="100" prop="deviceType" align="center" />
            <el-table-column label="监测点位" width="120" prop="meteName" show-overflow-tooltip />
            <el-table-column label="整改建议" min-width="160" prop="advice" show-overflow-tooltip />
            <el-table-column label="创建人" width="80" prop="createUser" align="center" />
            <el-table-column label="创建时间" width="158" prop="createTime" align="center" />
            <el-table-column label="操作" width="120" align="center" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="handleEdit(row)">编辑</el-button>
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
              @size-change="loadStrategyList"
            />
          </div>
        </div>

        <!-- ========== 添加/编辑策略抽屉 ========== -->
        <el-drawer
          v-model="drawerVisible"
          :title="drawerTitle"
          size="42%"
          :close-on-click-modal="false"
          destroy-on-close
        >
          <el-form ref="formRef" :model="form" :rules="rules" label-width="110px" style="padding: 0 10px;">
            <!-- 厂站 → 机组 → 设备 → 点位 级联下拉 -->
            <el-form-item label="厂站：" prop="factoryId">
              <el-select v-model="form.factoryId" placeholder="请选择厂站" style="width: 100%" clearable @change="onFactoryChange">
                <el-option v-for="item in factoryOptions" :key="item.value" :label="item.name" :value="item.value" />
              </el-select>
            </el-form-item>
            <el-form-item label="机组：" prop="unitId">
              <el-select v-model="form.unitId" placeholder="请选择机组" style="width: 100%" clearable @change="onUnitChange">
                <el-option v-for="item in unitOptions" :key="item.value" :label="item.name" :value="item.value" />
              </el-select>
            </el-form-item>
            <el-form-item label="设备：" prop="deviceId">
              <el-select v-model="form.deviceId" placeholder="请选择设备" style="width: 100%" clearable @change="onDeviceChange">
                <el-option v-for="item in deviceOptions" :key="item.value" :label="item.name" :value="item.value" />
              </el-select>
            </el-form-item>
            <el-form-item label="监测点位：" prop="monitorId">
              <el-select v-model="form.monitorId" placeholder="请选择点位" style="width: 100%" clearable>
                <el-option v-for="item in monitorOptions" :key="item.value" :label="item.name" :value="item.value" />
              </el-select>
            </el-form-item>

            <!-- 告警名称 -->
            <el-form-item label="告警名称：" prop="alarmName">
              <el-input v-model="form.alarmName" placeholder="请输入告警名称" maxlength="30" show-word-limit />
            </el-form-item>

            <!-- 告警规则类型 -->
            <el-form-item label="规则类型：" prop="ruleType">
              <el-radio-group v-model="form.ruleType">
                <el-radio :value="1">单数值</el-radio>
                <el-radio :value="2">双数值</el-radio>
                <el-radio :value="3">高级表达式</el-radio>
              </el-radio-group>
            </el-form-item>

            <!-- 单数值规则 -->
            <template v-if="form.ruleType === 1">
              <el-form-item label="告警规则：" prop="rule">
                <el-select v-model="form.rule" placeholder="请选择" style="width: 100%">
                  <el-option v-for="item in ruleOptions" :key="item.value" :label="item.label" :value="item.value" />
                </el-select>
              </el-form-item>
              <el-form-item label="告警数值：" prop="numerical">
                <el-input v-model="form.numerical" placeholder="请输入告警数值" maxlength="15" />
              </el-form-item>
            </template>

            <!-- 持续时间 -->
            <el-form-item label="持续时间(秒)：" prop="duration">
              <el-input v-model="form.duration" placeholder="请输入持续时间" maxlength="15" />
            </el-form-item>

            <!-- 告警级别 -->
            <el-form-item label="告警级别：" prop="alarmLevel">
              <el-select v-model="form.alarmLevel" placeholder="请选择" style="width: 100%">
                <el-option label="一般" value="1" />
                <el-option label="严重" value="2" />
                <el-option label="紧急" value="0" />
              </el-select>
            </el-form-item>

            <!-- 可能原因 -->
            <el-form-item label="可能原因：">
              <el-input v-model="form.categorize" placeholder="请输入可能原因" maxlength="50" show-word-limit />
            </el-form-item>

            <!-- 整改建议 -->
            <el-form-item label="整改建议：">
              <el-input v-model="form.suggest" placeholder="请输入整改建议" maxlength="100" show-word-limit />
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
 * 告警规则页面 - 对接真实告警策略 API
 * 布局：左侧工艺流程树 + 顶部二级Tab导航 + 规则表格 + 添加/编辑抽屉
 *
 * 真实API接口：
 * 1. getStrategyList - 获取告警策略列表
 * 2. addStrategy - 添加策略
 * 3. editStrategy - 编辑策略
 * 4. deletePolicy - 删除策略
 * 5. enablePolicy / deactivatePolicy - 启用/停用策略
 * 6. getFactoryOptions / getUnitOptions / getDeviceOptions / getMonitorOptions - 级联下拉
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
  enablePolicy,
  deactivatePolicy,
  getFactoryOptions,
  getUnitOptions,
  getDeviceOptions,
  getMonitorOptions,
  type CascadeOption,
} from '@/api/alarm/specialStrategy'
import type { AlarmStrategyRow, StrategyFormData } from '@/api/types/alarm/specialStrategy'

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
  if (node.id) selectedNode.value = node.id
}

// ==================== 筛选状态 ====================
const filterLevel = ref('')
const filterStatus = ref('')
const filterKeywords = ref('')

// ==================== 表格状态 ====================
const currentPage = ref(1)
const pageSize = ref(10)
const total = ref(0)
const loading = ref(false)
const strategyList = ref<AlarmStrategyRow[]>([])

const getIndex = (index: number) => (currentPage.value - 1) * pageSize.value + index + 1

// ==================== 真实API：加载策略列表 ====================
async function loadStrategyList() {
  loading.value = true
  try {
    const result = await getStrategyList({
      pageNum: currentPage.value,
      pageSize: pageSize.value,
      ...(filterLevel.value ? { alarmLevel: filterLevel.value } : {}),
      ...(filterStatus.value ? { policyStatus: filterStatus.value } : {}),
      ...(filterKeywords.value ? { keywords: filterKeywords.value } : {}),
    })
    strategyList.value = result.list
    total.value = result.total
  } catch (error: any) {
    console.error('[告警规则] 加载失败:', error)
    ElMessage.error('获取告警策略列表失败')
  } finally {
    loading.value = false
  }
}

// ==================== 启用/停用切换 ====================
async function handleToggleStatus(row: AlarmStrategyRow, val: boolean) {
  row._loading = true
  try {
    if (val) {
      await enablePolicy(row.id)
      row.status = '1'
      ElMessage.success('策略已启用')
    } else {
      await deactivatePolicy(row.id)
      row.status = '0'
      ElMessage.success('策略已停用')
    }
  } catch (error: any) {
    ElMessage.error(error.message || '操作失败')
  } finally {
    row._loading = false
  }
}

// ==================== 级联下拉选项 ====================
const factoryOptions = ref<CascadeOption[]>([])
const unitOptions = ref<CascadeOption[]>([])
const deviceOptions = ref<CascadeOption[]>([])
const monitorOptions = ref<CascadeOption[]>([])

const ruleOptions = [
  { value: 0, label: '等于' }, { value: 1, label: '大于' },
  { value: 2, label: '小于' }, { value: 3, label: '小于等于' }, { value: 4, label: '大于等于' }
]

async function loadFactoryOptions() {
  try {
    factoryOptions.value = await getFactoryOptions()
  } catch { /* 静默处理 */ }
}

async function onFactoryChange(val: string) {
  form.unitId = ''
  form.deviceId = ''
  form.monitorId = ''
  unitOptions.value = []
  deviceOptions.value = []
  monitorOptions.value = []
  if (val) {
    try { unitOptions.value = await getUnitOptions(val) } catch { /* */ }
  }
}

async function onUnitChange(val: string) {
  form.deviceId = ''
  form.monitorId = ''
  deviceOptions.value = []
  monitorOptions.value = []
  if (val) {
    try { deviceOptions.value = await getDeviceOptions(val) } catch { /* */ }
  }
}

async function onDeviceChange(val: string) {
  form.monitorId = ''
  monitorOptions.value = []
  if (val) {
    try { monitorOptions.value = await getMonitorOptions(val) } catch { /* */ }
  }
}

// ==================== 抽屉表单 ====================
const drawerVisible = ref(false)
const drawerTitle = ref('添加策略')
const submitLoading = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<string | null>(null)

const getEmptyForm = (): StrategyFormData => ({
  alarmName: '', alarmLevel: '', factoryId: '', unitId: '', deviceId: '', monitorId: '',
  ruleType: 1, rule: undefined, numerical: '', duration: '', categorize: '', suggest: '',
})

const form = reactive<StrategyFormData>(getEmptyForm())

const rules = reactive<FormRules>({
  alarmName: [{ required: true, message: '告警名称不能为空', trigger: 'blur' }],
  alarmLevel: [{ required: true, message: '告警级别不能为空', trigger: 'change' }],
  duration: [{ required: true, message: '持续时间不能为空', trigger: 'blur' }],
})

// ==================== 事件处理 ====================
const handleSearch = () => { currentPage.value = 1; loadStrategyList() }
const handleReset = () => {
  filterLevel.value = ''
  filterStatus.value = ''
  filterKeywords.value = ''
  currentPage.value = 1
  loadStrategyList()
}

const handleAdd = () => {
  Object.assign(form, getEmptyForm())
  editingId.value = null
  drawerTitle.value = '添加策略'
  drawerVisible.value = true
  loadFactoryOptions()
}

const handleEdit = async (row: AlarmStrategyRow) => {
  Object.assign(form, getEmptyForm())
  editingId.value = row.id
  drawerTitle.value = '编辑策略'
  form.alarmName = row.alarmName
  form.alarmLevel = row.alarmLevel === '紧急' ? '0' : row.alarmLevel === '严重' ? '2' : '1'
  drawerVisible.value = true
  await loadFactoryOptions()
}

/** 提交策略 - 调用真实API */
const handleSubmit = async () => {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    submitLoading.value = true
    try {
      if (editingId.value) {
        await editStrategy(editingId.value, form)
        ElMessage.success('修改成功')
      } else {
        await addStrategy(form)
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

/** 删除策略 - 调用真实API */
const handleDelete = async (row: AlarmStrategyRow) => {
  try {
    await ElMessageBox.confirm('是否确认删除该策略?', '警告', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    await deletePolicy(row.id)
    ElMessage.success('删除成功')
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
