<template>
  <div class="user-management-container">
    <el-card class="content-card">
      <template #header>
        <div class="card-header">
          <span>用户管理</span>
        </div>
      </template>

      <!-- 搜索区域 -->
      <div class="filter-section">
        <el-form :inline="true" :model="queryParams" class="filter-form">
          <el-form-item label="账号">
            <el-input v-model="queryParams.username" placeholder="输入账号模糊查询" clearable />
          </el-form-item>
          <el-form-item label="性别">
            <el-select v-model="queryParams.sex" placeholder="请选择性别" clearable style="width: 120px">
              <el-option label="男" value="1" />
              <el-option label="女" value="2" />
            </el-select>
          </el-form-item>
          <el-form-item label="用户状态">
            <el-select v-model="queryParams.status" placeholder="请选择状态" clearable style="width: 120px">
              <el-option label="正常" value="1" />
              <el-option label="冻结" value="2" />
            </el-select>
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
          <el-icon><Plus /></el-icon>添加用户
        </el-button>
        <el-button type="primary" plain @click="handleExport">
          <el-icon><Download /></el-icon>导出
        </el-button>
      </div>

      <!-- 数据表格 -->
      <el-table
        v-loading="loading"
        :data="userList"
        style="width: 100%"
        border
      >
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column prop="username" label="用户账号" width="120" align="center" />
        <el-table-column prop="realname" label="用户姓名" width="100" align="center" />
        <el-table-column prop="sex_dictText" label="性别" width="80" align="center" />
        <el-table-column prop="birthday" label="生日" width="120" align="center" />
        <el-table-column prop="phone" label="手机号码" width="120" align="center" />
        <el-table-column prop="orgCodeTxt" label="部门" min-width="120" align="center" show-overflow-tooltip />
        <el-table-column prop="status_dictText" label="状态" width="80" align="center">
          <template #default="scope">
            <el-tag :type="scope.row.status === 1 ? 'success' : 'danger'">
              {{ scope.row.status === 1 ? '正常' : '冻结' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" align="center" fixed="right">
          <template #default="scope">
            <el-button type="primary" link @click="handleEdit(scope.row)">
              编辑
            </el-button>
            <el-divider direction="vertical" />
            <el-dropdown trigger="click" @command="(cmd) => handleCommand(cmd, scope.row)">
              <el-button type="primary" link>
                更多<el-icon class="el-icon--right"><arrow-down /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="delete">删除</el-dropdown-item>
                  <el-dropdown-item v-if="scope.row.status === 1" command="freeze">冻结</el-dropdown-item>
                  <el-dropdown-item v-if="scope.row.status === 2" command="unfreeze">解冻</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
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

    <!-- 用户表单弹窗 -->
    <el-dialog
      :title="dialog.title"
      v-model="dialog.visible"
      width="700px"
      @close="handleDialogClose"
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="100px"
      >
        <el-row>
          <el-col :span="12">
            <el-form-item label="用户账号" prop="username">
              <el-input
                v-model="form.username"
                placeholder="请输入用户账号"
                :disabled="dialog.type === 'edit'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="用户姓名" prop="realname">
              <el-input v-model="form.realname" placeholder="请输入用户姓名" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-row v-if="dialog.type === 'add'">
          <el-col :span="12">
            <el-form-item label="登录密码" prop="password">
              <el-input v-model="form.password" type="password" placeholder="请输入登录密码" show-password />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="确认密码" prop="confirmpassword">
              <el-input v-model="form.confirmpassword" type="password" placeholder="请重新输入登录密码" show-password />
            </el-form-item>
          </el-col>
        </el-row>

        <el-row>
          <el-col :span="12">
            <el-form-item label="工号" prop="workNo">
              <el-input v-model="form.workNo" placeholder="请输入工号" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="手机号码" prop="phone">
              <el-input v-model="form.phone" placeholder="请输入手机号码" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="角色分配">
          <el-select v-model="form.selectedroles" multiple placeholder="请选择角色" style="width: 100%">
            <el-option
              v-for="item in rolesOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="用户组(部门)">
          <el-tree-select
            v-model="form.selecteddeparts"
            :data="departOptions"
            multiple
            :render-after-expand="false"
            show-checkbox
            check-strictly
            check-on-click-node
            node-key="key"
            :props="{ label: 'title', children: 'children' }"
            placeholder="请选择用户组(部门)"
            style="width: 100%"
          />
        </el-form-item>

        <el-row>
          <el-col :span="12">
            <el-form-item label="生日">
              <el-date-picker
                v-model="form.birthday"
                type="date"
                placeholder="选择日期"
                format="YYYY-MM-DD"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="性别">
              <el-select v-model="form.sex" placeholder="请选择性别" style="width: 100%">
                <el-option label="男" :value="1" />
                <el-option label="女" :value="2" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="邮箱" prop="email">
          <el-input v-model="form.email" placeholder="请输入邮箱" />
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
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { Search, Refresh, Plus, Download, ArrowDown } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import {
  getUserListApi,
  addUserApi,
  editUserApi,
  deleteUserApi,
  freezeUserApi,
  queryAllRolesApi,
  queryUserRoleApi,
  queryDepartTreeListApi,
  getUserDepartListApi
} from '@/api/systemApi'

defineOptions({
  name: 'PvUserManagement'
})

// 查询参数
const queryParams = reactive({
  pageNo: 1,
  pageSize: 10,
  username: '',
  sex: '',
  status: '',
  column: 'createTime',
  order: 'desc'
})

const loading = ref(false)
const userList = ref([])
const total = ref(0)
const rolesOptions = ref<any[]>([])
const departOptions = ref<any[]>([])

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
  username: '',
  realname: '',
  password: '',
  confirmpassword: '',
  workNo: '',
  phone: '',
  email: '',
  sex: undefined as number | undefined,
  birthday: '',
  selectedroles: [] as string[],
  selecteddeparts: [] as string[]
})

// 验证两次密码一致
const validateConfirmPassword = (rule: any, value: any, callback: any) => {
  if (value && value !== form.password) {
    callback(new Error('两次输入的密码不一致！'))
  } else {
    callback()
  }
}

// 验证手机号
const validatePhone = (rule: any, value: any, callback: any) => {
  if (value && !/^1[3-9]\d{9}$/.test(value)) {
    callback(new Error('请输入正确格式的手机号码!'))
  } else {
    callback()
  }
}

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户账号', trigger: 'blur' }
  ],
  realname: [
    { required: true, message: '请输入用户姓名', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入登录密码', trigger: 'blur' },
    { pattern: /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[~!@#$%^&*()_+`\-={}:";'<>?,./]).{8,}$/, message: '密码由8位数字、大小写字母和特殊符号组成!', trigger: 'blur' }
  ],
  confirmpassword: [
    { required: true, message: '请重新输入登录密码', trigger: 'blur' },
    { validator: validateConfirmPassword, trigger: 'blur' }
  ],
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { validator: validatePhone, trigger: 'blur' }
  ],
  workNo: [
    { required: true, message: '请输入工号', trigger: 'blur' }
  ]
}

// 初始化角色列表
const initRoles = async () => {
  try {
    const res = await queryAllRolesApi()
    if (res.success) {
      rolesOptions.value = res.result.map((item: any) => ({
        label: item.roleName,
        value: item.id
      }))
    }
  } catch (error) {
    console.error('获取角色列表失败', error)
  }
}

// 初始化部门树
const initDeparts = async () => {
  try {
    const res = await queryDepartTreeListApi()
    if (res.success) {
      departOptions.value = res.result || []
    }
  } catch (error) {
    console.error('获取部门树失败', error)
  }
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

    const res = await getUserListApi(params)
    if (res.success) {
      userList.value = res.result.records || []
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
  queryParams.username = ''
  queryParams.sex = ''
  queryParams.status = ''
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
  dialog.title = '添加用户'
  Object.keys(form).forEach(key => {
    (form as any)[key] = (key === 'selectedroles' || key === 'selecteddeparts') ? [] : (key === 'sex' ? undefined : '')
  })
  dialog.visible = true
}

// 编辑操作
const handleEdit = async (row: any) => {
  dialog.type = 'edit'
  dialog.title = '编辑用户'
  Object.assign(form, row)

  // 获取用户的角色
  try {
    const res = await queryUserRoleApi({ userid: row.id })
    if (res.success) {
      form.selectedroles = res.result || []
    }
  } catch (error) {
    console.error('获取用户角色失败', error)
  }

  // 获取用户的部门
  try {
    const res = await getUserDepartListApi({ userId: row.id })
    if (res.success) {
      form.selecteddeparts = res.result.map((item: any) => item.key)
    }
  } catch (error) {
    console.error('获取用户部门失败', error)
  }

  dialog.visible = true
}

// 下拉菜单操作
const handleCommand = (command: string, row: any) => {
  if (row.username === 'admin') {
    ElMessage.warning('管理员账号不允许此操作！')
    return
  }

  if (command === 'delete') {
    ElMessageBox.confirm('确定要删除吗?', '提示', {
      type: 'warning'
    }).then(async () => {
      const res = await deleteUserApi(row.id)
      if (res.success) {
        ElMessage.success(res.message || '删除成功')
        getList()
      } else {
        ElMessage.warning(res.message || '删除失败')
      }
    })
  } else if (command === 'freeze' || command === 'unfreeze') {
    const status = command === 'freeze' ? 2 : 1
    const text = command === 'freeze' ? '冻结' : '解冻'
    ElMessageBox.confirm(`确定要${text}该账号吗?`, '提示', {
      type: 'warning'
    }).then(async () => {
      const res = await freezeUserApi({ ids: row.id, status })
      if (res.success) {
        ElMessage.success(res.message || `${text}成功`)
        getList()
      } else {
        ElMessage.warning(res.message || `${text}失败`)
      }
    })
  }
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
        const api = dialog.type === 'add' ? addUserApi : editUserApi
        const submitData = { ...form }
        // 转换角色数组为字符串
        if (submitData.selectedroles && submitData.selectedroles.length > 0) {
          (submitData as any).selectedroles = submitData.selectedroles.join(',')
        } else {
          (submitData as any).selectedroles = ''
        }

        // 转换部门数组为字符串
        if (submitData.selecteddeparts && submitData.selecteddeparts.length > 0) {
          (submitData as any).selecteddeparts = submitData.selecteddeparts.join(',')
        } else {
          (submitData as any).selecteddeparts = ''
        }

        const res = await api(submitData)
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

// 导出操作
const handleExport = () => {
  const token = localStorage.getItem('token')
  const baseUrl = import.meta.env.VITE_APP_API_URL
  const url = `${baseUrl}/sys/user/exportXls`

  const a = document.createElement('a')
  a.href = `${url}?token=${token}`
  a.click()
}

onMounted(() => {
  initRoles()
  initDeparts()
  getList()
})
</script>

<style scoped lang="scss">
.user-management-container {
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
