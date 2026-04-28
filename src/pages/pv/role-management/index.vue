<template>
  <div class="role-management-container">
    <el-row :gutter="10">
      <!-- 左侧：角色列表 -->
      <el-col :md="leftColMd" :sm="24">
        <el-card class="content-card">
          <template #header>
            <div class="card-header">
              <span>角色管理</span>
            </div>
          </template>

          <!-- 搜索区域 -->
          <div class="filter-section">
            <el-form :inline="true" :model="queryParams" class="filter-form">
              <el-form-item label="角色名称">
                <el-input v-model="queryParams.roleName" placeholder="请输入角色名称" clearable />
              </el-form-item>
              <el-form-item>
                <el-button type="primary" @click="handleQuery">
                  <el-icon><Search /></el-icon>查询
                </el-button>
                <el-button @click="resetQuery">
                  <el-icon><Refresh /></el-icon>重置
                </el-button>
              </el-form-item>
            </el-form>
          </div>

          <!-- 操作按钮 -->
          <div class="table-operator">
            <el-button type="primary" @click="handleAdd">
              <el-icon><Plus /></el-icon>新建角色
            </el-button>
            <el-button type="primary" plain @click="handleExport">
              <el-icon><Download /></el-icon>导出
            </el-button>
          </div>

          <!-- 已选择提示 -->
          <div class="selected-info" v-if="selectedRoleIds.length > 0">
            已选择 <b>{{ selectedRoleIds.length }}</b> 项
            <el-button link type="primary" @click="clearSelectedRole">清空</el-button>
          </div>

          <!-- 数据表格 -->
          <el-table
            v-loading="loading"
            :data="roleList"
            style="width: 100%"
            border
            highlight-current-row
            @current-change="handleRoleSelect"
            ref="roleTableRef"
          >
            <el-table-column type="index" label="序号" width="60" align="center" />
            <el-table-column prop="roleCode" label="角色编码" align="center" />
            <el-table-column prop="roleName" label="角色名称" align="center" />
            <el-table-column prop="createTime" label="创建时间" align="center" sortable />
            <el-table-column label="操作" width="180" align="center">
              <template #default="scope">
                <el-button type="primary" link @click.stop="handleOpenUsers(scope.row)">
                  用户
                </el-button>
                <el-divider direction="vertical" />
                <el-button type="primary" link @click.stop="handleEdit(scope.row)">
                  编辑
                </el-button>
                <el-divider direction="vertical" />
                <el-popconfirm title="确定删除吗?" @confirm="handleDelete(scope.row)">
                  <template #reference>
                    <el-button type="danger" link @click.stop>删除</el-button>
                  </template>
                </el-popconfirm>
              </template>
            </el-table-column>
          </el-table>

          <!-- 分页 -->
          <div class="pagination-container">
            <el-pagination
              v-model:current-page="queryParams.pageNo"
              v-model:page-size="queryParams.pageSize"
              :page-sizes="[10, 20, 50, 100]"
              layout="total, sizes, prev, pager, next"
              :total="total"
              @size-change="handleSizeChange"
              @current-change="handleCurrentChange"
            />
          </div>
        </el-card>
      </el-col>

      <!-- 右侧：角色用户管理 -->
      <el-col :md="rightColMd" :sm="24" v-if="showRightPanel">
        <el-card class="content-card right-card">
          <template #header>
            <div class="card-header">
              <span>角色用户 - {{ currentRoleName }}</span>
              <el-icon class="close-icon" @click="hideUserList"><Close /></el-icon>
            </div>
          </template>

          <!-- 搜索区域 -->
          <div class="filter-section">
            <el-form :inline="true" :model="userQueryParams" class="filter-form">
              <el-form-item label="用户账号">
                <el-input v-model="userQueryParams.username" placeholder="请输入账号" clearable />
              </el-form-item>
              <el-form-item>
                <el-button type="primary" @click="handleUserQuery">
                  <el-icon><Search /></el-icon>查询
                </el-button>
                <el-button @click="resetUserQuery">
                  <el-icon><Refresh /></el-icon>重置
                </el-button>
              </el-form-item>
            </el-form>
          </div>

          <!-- 操作按钮 -->
          <div class="table-operator">
            <el-button type="primary" @click="handleAddUser">
              <el-icon><Plus /></el-icon>新增用户
            </el-button>
            <el-button type="primary" @click="handleAddExistingUser">
              <el-icon><User /></el-icon>已有用户
            </el-button>
            <el-dropdown v-if="selectedUserIds.length > 0" trigger="click">
              <el-button type="danger" plain>
                批量操作<el-icon class="el-icon--right"><ArrowDown /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item @click="handleBatchRemoveUsers">取消关联</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>

          <!-- 已选择提示 -->
          <div v-if="selectedUserIds.length > 0" class="selected-info">
            已选择 <b>{{ selectedUserIds.length }}</b> 项
            <el-button link type="primary" @click="clearSelectedUsers">清空</el-button>
          </div>

          <!-- 用户数据表格 -->
          <el-table
            v-loading="userLoading"
            :data="userList"
            style="width: 100%"
            border
            height="500px"
          >
            <el-table-column type="selection" width="55" align="center" @selection-change="handleUserSelectionChange" />
            <el-table-column type="index" label="序号" width="60" align="center" />
            <el-table-column prop="username" label="用户账号" align="center" />
            <el-table-column prop="realname" label="用户姓名" align="center" />
            <el-table-column prop="status_dictText" label="状态" width="80" align="center">
              <template #default="scope">
                <el-tag :type="scope.row.status === 1 ? 'success' : 'danger'">
                  {{ scope.row.status === 1 ? '正常' : '冻结' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="240" align="center">
              <template #default="scope">
                <el-button type="primary" link @click="handleEditUser(scope.row)">
                  编辑
                </el-button>
                <el-divider direction="vertical" />
                <el-button
                  v-if="isSCADAparticipator"
                  type="warning"
                  link
                  @click="handleConfigPermission(scope.row)"
                >
                  权限配置
                </el-button>
                <el-divider v-if="isSCADAparticipator" direction="vertical" />
                <el-popconfirm title="确定取消关联吗?" @confirm="handleRemoveUser(scope.row)">
                  <template #reference>
                    <el-button type="danger" link>取消关联</el-button>
                  </template>
                </el-popconfirm>
              </template>
            </el-table-column>
          </el-table>

          <!-- 分页 -->
          <div class="pagination-container">
            <el-pagination
              v-model:current-page="userQueryParams.pageNo"
              v-model:page-size="userQueryParams.pageSize"
              :page-sizes="[10, 20, 50]"
              layout="total, sizes, prev, pager, next"
              :total="userTotal"
              @size-change="getRoleUserList"
              @current-change="getRoleUserList"
            />
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 角色表单弹窗 -->
    <el-dialog :title="dialog.title" v-model="dialog.visible" width="600px" @close="handleDialogClose">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="角色编码" prop="roleCode">
          <el-input
            v-model="form.roleCode"
            placeholder="请输入角色编码"
            :disabled="dialog.type === 'edit'"
          />
        </el-form-item>
        <el-form-item label="角色名称" prop="roleName">
          <el-input v-model="form.roleName" placeholder="请输入角色名称" />
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="4"
            placeholder="请输入角色描述"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="dialog.visible = false">取消</el-button>
          <el-button type="primary" @click="handleSubmit" :loading="submitLoading">
            确定
          </el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 用户选择弹窗 -->
    <SelectUserModal ref="selectUserModalRef" @selectFinished="handleSelectUserFinished" />

    <!-- 组件权限配置弹窗 -->
    <ComponentPermissionDialog ref="permissionDialogRef" @success="getRoleUserList" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import { Search, Refresh, Plus, Download, Close, User, ArrowDown } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import {
  getRoleListApi,
  addRoleApi,
  editRoleApi,
  deleteRoleApi,
  getRoleUserListApi,
  addSysUserRoleApi,
  deleteUserRoleApi,
  deleteUserRoleBatchApi
} from '@/api/systemApi'
import SelectUserModal from '@/components/common/SelectUserModal.vue'
import ComponentPermissionDialog from '@/components/common/ComponentPermissionDialog.vue'

defineOptions({
  name: 'PvRoleManagement'
})

// 左侧角色列表
const queryParams = reactive({
  pageNo: 1,
  pageSize: 10,
  roleName: '',
  column: 'createTime',
  order: 'desc'
})

const loading = ref(false)
const roleList = ref([])
const total = ref(0)
const selectedRoleIds = ref<string[]>([])
const currentRoleId = ref('')
const currentRoleName = ref('')
const roleTableRef = ref()

// 右侧用户列表
const userQueryParams = reactive({
  pageNo: 1,
  pageSize: 10,
  username: ''
})

const userLoading = ref(false)
const userList = ref([])
const userTotal = ref(0)
const selectedUserIds = ref<string[]>([])

// 计算属性：左右栏宽度
const leftColMd = computed(() => selectedRoleIds.value.length === 0 ? 24 : 12)
const rightColMd = computed(() => selectedRoleIds.value.length === 0 ? 0 : 12)
const showRightPanel = computed(() => selectedRoleIds.value.length > 0)

// 角色表单
const dialog = reactive({
  visible: false,
  title: '',
  type: 'add'
})
const submitLoading = ref(false)
const formRef = ref<FormInstance>()
const form = reactive({
  id: '',
  roleCode: '',
  roleName: '',
  description: ''
})

const validateRoleCode = (rule: any, value: any, callback: any) => {
  if (/[一-龥]/g.test(value)) {
    callback(new Error('角色编码不可输入汉字!'))
  } else {
    callback()
  }
}

const rules: FormRules = {
  roleCode: [
    { required: true, message: '请输入角色编码', trigger: 'blur' },
    { validator: validateRoleCode, trigger: 'blur' }
  ],
  roleName: [
    { required: true, message: '请输入角色名称', trigger: 'blur' },
    { min: 2, max: 30, message: '长度在 2 到 30 个字符', trigger: 'blur' }
  ]
}

const selectUserModalRef = ref<InstanceType<typeof SelectUserModal>>()
const permissionDialogRef = ref<InstanceType<typeof ComponentPermissionDialog>>()

// 当前选中的角色编码
const currentRoleCode = ref('')

// 计算属性：判断当前角色是否为 SCADAparticipator
const isSCADAparticipator = computed(() => currentRoleCode.value === 'SCADAparticipator')

// 获取角色列表
const getList = async () => {
  loading.value = true
  try {
    const params = Object.entries(queryParams).reduce((acc, [key, val]) => {
      if (val !== '' && val !== null && val !== undefined) {
        acc[key] = val
      }
      return acc
    }, {} as any)

    const res = await getRoleListApi(params)
    if (res.success) {
      roleList.value = res.result.records || []
      total.value = res.result.total || 0
    } else {
      ElMessage.warning(res.message || '获取列表失败')
    }
  } catch (error: any) {
    console.error('获取列表异常:', error)
    if (error.message !== '登录失效') {
      ElMessage.error(error.message || '获取列表异常')
    }
  } finally {
    loading.value = false
  }
}

// 获取角色用户列表
const getRoleUserList = async () => {
  if (!currentRoleId.value) return
  userLoading.value = true
  try {
    const res = await getRoleUserListApi({
      roleId: currentRoleId.value,
      pageNo: userQueryParams.pageNo,
      pageSize: userQueryParams.pageSize,
      username: userQueryParams.username
    })
    if (res.success) {
      userList.value = res.result.records || []
      userTotal.value = res.result.total || 0
    } else {
      ElMessage.warning(res.message || '获取用户列表失败')
    }
  } catch (error: any) {
    console.error('获取角色用户异常:', error)
  } finally {
    userLoading.value = false
  }
}

// 角色选择
const handleRoleSelect = (row: any) => {
  if (row) {
    selectedRoleIds.value = [row.id]
    currentRoleId.value = row.id
    currentRoleName.value = row.roleName
    currentRoleCode.value = row.roleCode || row.role_code || ''
    clearSelectedUsers()
    userQueryParams.pageNo = 1
    userQueryParams.username = ''
    getRoleUserList()
  }
}

const handleOpenUsers = (row: any) => {
  handleRoleSelect(row)
}

// 清空角色选择
const clearSelectedRole = () => {
  selectedRoleIds.value = []
  currentRoleId.value = ''
  currentRoleName.value = ''
  currentRoleCode.value = ''
  userList.value = []
}

const hideUserList = () => {
  clearSelectedRole()
}

// 用户选择变化
const handleUserSelectionChange = (selection: any[]) => {
  selectedUserIds.value = selection.map(item => item.id)
}

const clearSelectedUsers = () => {
  selectedUserIds.value = []
}

// 查询操作
const handleQuery = () => {
  queryParams.pageNo = 1
  getList()
}

const resetQuery = () => {
  queryParams.roleName = ''
  handleQuery()
}

const handleUserQuery = () => {
  userQueryParams.pageNo = 1
  getRoleUserList()
}

const resetUserQuery = () => {
  userQueryParams.username = ''
  handleUserQuery()
}

// 分页操作
const handleSizeChange = (val: number) => {
  queryParams.pageSize = val
  getList()
}

const handleCurrentChange = (val: number) => {
  queryParams.pageNo = val
  getList()
}

// 新增角色
const handleAdd = () => {
  dialog.type = 'add'
  dialog.title = '新建角色'
  form.id = ''
  form.roleCode = ''
  form.roleName = ''
  form.description = ''
  dialog.visible = true
}

// 编辑角色
const handleEdit = (row: any) => {
  dialog.type = 'edit'
  dialog.title = '编辑角色'
  Object.assign(form, row)
  dialog.visible = true
}

// 删除角色
const handleDelete = async (row: any) => {
  try {
    const res = await deleteRoleApi(row.id)
    if (res.success) {
      ElMessage.success(res.message || '删除成功')
      getList()
      if (currentRoleId.value === row.id) {
        clearSelectedRole()
      }
    } else {
      ElMessage.warning(res.message || '删除失败')
    }
  } catch (error) {
    console.error('删除异常:', error)
  }
}

// 提交角色表单
const handleSubmit = async () => {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (valid) {
      submitLoading.value = true
      try {
        const api = dialog.type === 'add' ? addRoleApi : editRoleApi
        const res = await api(form)
        if (res.success) {
          ElMessage.success(res.message || '操作成功')
          dialog.visible = false
          getList()
        } else {
          ElMessage.warning(res.message || '操作失败')
        }
      } catch (error) {
        console.error('保存失败:', error)
      } finally {
        submitLoading.value = false
      }
    }
  })
}

const handleDialogClose = () => {
  formRef.value?.resetFields()
}

// 新增用户（跳转到用户新增页面，选中当前角色）
const handleAddUser = () => {
  if (!currentRoleId.value) {
    ElMessage.warning('请先选择一个角色!')
    return
  }
  ElMessage.info('请在用户管理中新增用户并分配该角色')
}

// 添加已有用户到角色
const handleAddExistingUser = () => {
  if (!currentRoleId.value) {
    ElMessage.warning('请先选择一个角色!')
    return
  }
  selectUserModalRef.value?.show()
}

// 用户选择完成
const handleSelectUserFinished = async (userIds: string[]) => {
  try {
    const res = await addSysUserRoleApi({
      roleId: currentRoleId.value,
      userIdList: userIds
    })
    if (res.success) {
      ElMessage.success(res.message || '添加成功')
      getRoleUserList()
    } else {
      ElMessage.warning(res.message || '添加失败')
    }
  } catch (error) {
    console.error('添加用户失败:', error)
  }
}

// 取消单个用户关联
const handleRemoveUser = async (row: any) => {
  try {
    const res = await deleteUserRoleApi({
      roleId: currentRoleId.value,
      userId: row.id
    })
    if (res.success) {
      ElMessage.success(res.message || '取消关联成功')
      getRoleUserList()
    } else {
      ElMessage.warning(res.message || '取消关联失败')
    }
  } catch (error) {
    console.error('取消关联异常:', error)
  }
}

// 批量取消用户关联
const handleBatchRemoveUsers = () => {
  if (selectedUserIds.value.length === 0) {
    ElMessage.warning('请选择要取消关联的用户!')
    return
  }
  ElMessageBox.confirm('确定取消选中用户与该角色的关联吗?', '提示', {
    type: 'warning'
  }).then(async () => {
    try {
      const userIds = selectedUserIds.value.join(',')
      const res = await deleteUserRoleBatchApi({
        roleId: currentRoleId.value,
        userIds
      })
      if (res.success) {
        ElMessage.success(res.message || '批量取消关联成功')
        getRoleUserList()
        clearSelectedUsers()
      } else {
        ElMessage.warning(res.message || '批量取消关联失败')
      }
    } catch (error) {
      console.error('批量取消关联异常:', error)
    }
  })
}

// 编辑用户
const handleEditUser = (row: any) => {
  ElMessage.info('请在用户管理中编辑用户信息')
}

// 配置组件权限（仅 SCADAparticipator 角色）
const handleConfigPermission = (row: any) => {
  console.log('[权限配置] 点击触发，currentRoleCode:', currentRoleCode.value)
  console.log('[权限配置] 判断结果:', currentRoleCode.value === 'SCADAparticipator')

  const userRoleCodesStr = localStorage.getItem('userRoleCodes')
  if (!userRoleCodesStr) {
    ElMessage.warning('无法获取当前用户角色信息')
    return
  }

  try {
    const userRoleCodes = JSON.parse(userRoleCodesStr)
    const canConfig = userRoleCodes.includes('admin') || userRoleCodes.includes('SuperAdmin')
    if (!canConfig) {
      ElMessage.warning('只有 admin 或 SuperAdmin 角色可以配置组件权限')
      return
    }
  } catch (e) {
    ElMessage.warning('角色信息解析失败')
    return
  }

  permissionDialogRef.value?.show(row, currentRoleId.value)
}

// 导出操作
const handleExport = () => {
  const token = localStorage.getItem('token')
  const baseUrl = import.meta.env.VITE_API_URL
  const url = `${baseUrl}/sys/role/exportXls`

  const a = document.createElement('a')
  a.href = `${url}?token=${token}`
  a.click()
}

onMounted(() => {
  getList()
})
</script>

<style scoped lang="scss">
.role-management-container {
  padding: 20px;
  height: 100%;
}

.content-card {
  min-height: calc(100vh - 120px);
  margin-bottom: 10px;
}

.right-card {
  position: relative;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: bold;
  font-size: 16px;

  .close-icon {
    cursor: pointer;
    font-size: 18px;

    &:hover {
      color: var(--el-color-danger);
    }
  }
}

.filter-section {
  margin-bottom: 20px;
}

.table-operator {
  margin-bottom: 16px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.selected-info {
  margin-bottom: 15px;
  padding: 8px 12px;
  background: var(--el-color-primary-light-9);
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: 4px;
  font-size: 14px;

  b {
    color: var(--el-color-primary);
  }
}

.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
