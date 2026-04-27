<template>
  <div class="role-management-container">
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
        <el-button type="primary" plain>
          <el-icon><Upload /></el-icon>导入
        </el-button>
      </div>

      <!-- 数据表格 -->
      <el-table
        v-loading="loading"
        :data="roleList"
        style="width: 100%"
        border
      >
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="roleCode" label="角色编码" align="center" />
        <el-table-column prop="roleName" label="角色名称" align="center" />
        <el-table-column prop="createTime" label="创建时间" align="center" sortable />
        <el-table-column label="操作" width="200" align="center">
          <template #default="scope">
            <el-button type="primary" link @click="handleViewUsers(scope.row)">
              用户列表
            </el-button>
            <el-divider direction="vertical" />
            <el-button type="primary" link @click="handleEdit(scope.row)">
              编辑
            </el-button>
            <el-divider direction="vertical" />
            <el-popconfirm
              title="确定删除吗?"
              @confirm="handleDelete(scope.row)"
            >
              <template #reference>
                <el-button type="danger" link>
                  删除
                </el-button>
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
          layout="total, sizes, prev, pager, next, jumper"
          :total="total"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </el-card>

    <!-- 角色表单弹窗 -->
    <el-dialog
      :title="dialog.title"
      v-model="dialog.visible"
      width="600px"
      @close="handleDialogClose"
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="100px"
      >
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

    <!-- 角色下的用户列表弹窗 -->
    <el-dialog
      title="角色分配用户"
      v-model="userDialog.visible"
      width="800px"
    >
      <el-table
        v-loading="userDialog.loading"
        :data="userDialog.list"
        style="width: 100%"
        border
        height="400px"
      >
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="username" label="用户账号" align="center" />
        <el-table-column prop="realname" label="用户姓名" align="center" />
        <el-table-column prop="status_dictText" label="状态" width="100" align="center">
          <template #default="scope">
            <el-tag :type="scope.row.status === 1 ? 'success' : 'danger'">
              {{ scope.row.status === 1 ? '正常' : '冻结' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-container" style="margin-top: 15px;">
        <el-pagination
          v-model:current-page="userDialog.pageNo"
          v-model:page-size="userDialog.pageSize"
          layout="total, prev, pager, next"
          :total="userDialog.total"
          @current-change="handleUserPageChange"
        />
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { Search, Refresh, Plus, Download, Upload } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { getRoleListApi, addRoleApi, editRoleApi, deleteRoleApi, getRoleUserListApi } from '@/api/systemApi'

defineOptions({
  name: 'PvRoleManagement'
})

// 查询参数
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

// 表单相关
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
    callback(new Error("角色编码不可输入汉字!"))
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

// 获取列表数据
const getList = async () => {
  loading.value = true
  try {
    // 过滤掉空参数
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

// 查询操作
const handleQuery = () => {
  queryParams.pageNo = 1
  getList()
}

// 重置查询
const resetQuery = () => {
  queryParams.roleName = ''
  handleQuery()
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

// 新增操作
const handleAdd = () => {
  dialog.type = 'add'
  dialog.title = '新建角色'
  form.id = ''
  form.roleCode = ''
  form.roleName = ''
  form.description = ''
  dialog.visible = true
}

// 编辑操作
const handleEdit = (row: any) => {
  dialog.type = 'edit'
  dialog.title = '编辑角色'
  Object.assign(form, row)
  dialog.visible = true
}

// 弹窗关闭
const handleDialogClose = () => {
  formRef.value?.resetFields()
}

// 提交表单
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

// 删除操作
const handleDelete = async (row: any) => {
  try {
    const res = await deleteRoleApi(row.id)
    if (res.success) {
      ElMessage.success(res.message || '删除成功')
      getList()
    } else {
      ElMessage.warning(res.message || '删除失败')
    }
  } catch (error) {
    console.error('删除异常:', error)
  }
}

// 角色用户弹窗
const userDialog = reactive({
  visible: false,
  loading: false,
  roleId: '',
  list: [],
  pageNo: 1,
  pageSize: 10,
  total: 0
})

// 获取角色关联的用户列表
const getRoleUserList = async () => {
  userDialog.loading = true
  try {
    const res = await getRoleUserListApi({
      roleId: userDialog.roleId,
      pageNo: userDialog.pageNo,
      pageSize: userDialog.pageSize
    })
    if (res.success) {
      userDialog.list = res.result.records || []
      userDialog.total = res.result.total || 0
    } else {
      ElMessage.warning(res.message || '获取用户列表失败')
    }
  } catch (error: any) {
    console.error('获取角色关联用户异常:', error)
  } finally {
    userDialog.loading = false
  }
}

// 查看该角色下的用户
const handleViewUsers = (row: any) => {
  userDialog.roleId = row.id
  userDialog.pageNo = 1
  userDialog.visible = true
  getRoleUserList()
}

// 角色用户列表翻页
const handleUserPageChange = (val: number) => {
  userDialog.pageNo = val
  getRoleUserList()
}

// 导出操作
const handleExport = () => {
  const token = localStorage.getItem('token')
  const baseUrl = import.meta.env.VITE_APP_API_URL
  const url = `${baseUrl}/sys/role/exportXls`

  // Create a temporary form to submit the request with authorization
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
}
.card-header {
  font-weight: bold;
  font-size: 16px;
}
.filter-section {
  margin-bottom: 20px;
}
.table-operator {
  margin-bottom: 16px;
  display: flex;
  gap: 8px;
}
.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
