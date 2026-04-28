<template>
  <el-dialog
    v-model="visible"
    title="选择用户"
    width="800px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <!-- 搜索区域 -->
    <el-form :inline="true" :model="queryParams" class="filter-form">
      <el-form-item label="账号">
        <el-input v-model="queryParams.username" placeholder="请输入账号" clearable />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="handleQuery">
          <el-icon><Search /></el-icon>查询
        </el-button>
      </el-form-item>
    </el-form>

    <!-- 数据表格 -->
    <el-table
      v-loading="loading"
      :data="userList"
      style="width: 100%"
      border
      height="400px"
      @selection-change="handleSelectionChange"
    >
      <el-table-column type="selection" width="55" align="center" />
      <el-table-column prop="username" label="用户账号" width="120" align="center" />
      <el-table-column prop="realname" label="用户姓名" width="120" align="center" />
      <el-table-column prop="phone" label="手机号码" width="120" align="center" />
      <el-table-column
        prop="orgCodeTxt"
        label="部门"
        min-width="120"
        align="center"
        show-overflow-tooltip
      />
    </el-table>

    <!-- 分页 -->
    <div class="pagination-container">
      <el-pagination
        v-model:current-page="queryParams.pageNo"
        v-model:page-size="queryParams.pageSize"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        :total="total"
        @size-change="getList"
        @current-change="getList"
      />
    </div>

    <template #footer>
      <span class="dialog-footer">
        <el-button @click="handleClose">取消</el-button>
        <el-button type="primary" @click="handleConfirm">确定</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { getAllUserListApi } from '@/api/systemApi'

const visible = ref(false)
const loading = ref(false)
const userList = ref<any[]>([])
const total = ref(0)
const selectedUsers = ref<any[]>([])

const queryParams = reactive({
  pageNo: 1,
  pageSize: 10,
  username: '',
  column: 'createTime',
  order: 'desc',
})

const emit = defineEmits<{
  selectFinished: [data: string[]]
}>()

const show = () => {
  visible.value = true
  getList()
}

const getList = async () => {
  loading.value = true
  try {
    const params = Object.entries(queryParams).reduce((acc, [key, val]) => {
      if (val !== '' && val !== null && val !== undefined) {
        acc[key] = val
      }
      return acc
    }, {} as any)

    const res = await getAllUserListApi(params)
    if (res.success) {
      userList.value = res.result.records || []
      total.value = res.result.total || 0
    }
  } catch (error) {
    console.error('获取用户列表失败', error)
  } finally {
    loading.value = false
  }
}

const handleQuery = () => {
  queryParams.pageNo = 1
  getList()
}

const handleSelectionChange = (selection: any[]) => {
  selectedUsers.value = selection
}

const handleConfirm = () => {
  if (selectedUsers.value.length === 0) {
    return
  }
  const userIds = selectedUsers.value.map((item) => item.id)
  emit('selectFinished', userIds)
  handleClose()
}

const handleClose = () => {
  visible.value = false
  selectedUsers.value = []
  queryParams.username = ''
}

defineExpose({ show })
</script>

<style scoped lang="scss">
.filter-form {
  margin-bottom: 15px;
}

.pagination-container {
  margin-top: 15px;
  display: flex;
  justify-content: flex-end;
}
</style>
