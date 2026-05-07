<template>
  <div class="system-container">
    <el-card class="content-card">
      <template #header>
        <div class="card-header">
          <span>消息中心</span>
        </div>
      </template>

      <el-tabs v-model="activeTab" type="border-card" class="message-center-tabs">
        <!-- ==================== 消息管理 ==================== -->
        <el-tab-pane label="消息管理" name="message">
          <div class="tab-toolbar">
            <div class="toolbar-left">
              <el-input
                v-model="msgQuery.esTitle"
                placeholder="消息标题"
                clearable
                style="width: 180px"
                @keyup.enter="searchMessage"
              />
              <el-input
                v-model="msgQuery.esContent"
                placeholder="发送内容"
                clearable
                style="width: 180px"
                @keyup.enter="searchMessage"
              />
              <el-input
                v-model="msgQuery.esReceiver"
                placeholder="接收人"
                clearable
                style="width: 180px"
                @keyup.enter="searchMessage"
              />
              <el-button type="primary" @click="searchMessage">
                <el-icon><Search /></el-icon>查询
              </el-button>
              <el-button @click="resetMessageQuery">
                <el-icon><Refresh /></el-icon>重置
              </el-button>
              <el-button type="success" @click="msgEditData = null; msgDialogVisible = true">新增</el-button>
            </div>
          </div>

          <el-table :data="messageList" v-loading="msgLoading" stripe border row-key="id" style="width: 100%">
            <el-table-column type="index" label="#" width="60" align="center" />
            <el-table-column prop="esTitle" label="消息标题" min-width="160" show-overflow-tooltip />
            <el-table-column prop="esContent" label="发送内容" min-width="140" show-overflow-tooltip />
            <el-table-column prop="esReceiver" label="接收人" width="120" align="center" show-overflow-tooltip />
            <el-table-column prop="esSendNum" label="发送次数" width="90" align="center" />
            <el-table-column prop="esSendStatus_dictText" label="发送状态" width="100" align="center" />
            <el-table-column prop="esSendTime" label="发送时间" width="160" align="center" />
            <el-table-column prop="esType_dictText" label="发送方式" width="100" align="center" />
            <el-table-column label="操作" width="120" align="center" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" text size="small" @click="viewMessage(row)">详情</el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="pagination-wrap">
            <el-pagination
              v-model:current-page="msgPagination.pageNo"
              v-model:page-size="msgPagination.pageSize"
              :total="msgPagination.total"
              :page-sizes="[10, 20, 50]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="loadMessageList"
              @current-change="loadMessageList"
            />
          </div>
        </el-tab-pane>

        <!-- ==================== 模板管理 ==================== -->
        <el-tab-pane label="模板管理" name="template">
          <div class="tab-toolbar">
            <div class="toolbar-left">
              <el-input
                v-model="tplQuery.templateCode"
                placeholder="模板CODE"
                clearable
                style="width: 160px"
                @keyup.enter="searchTemplate"
              />
              <el-input
                v-model="tplQuery.templateContent"
                placeholder="模板内容"
                clearable
                style="width: 160px"
                @keyup.enter="searchTemplate"
              />
              <el-input
                v-model="tplQuery.templateName"
                placeholder="模板标题"
                clearable
                style="width: 160px"
                @keyup.enter="searchTemplate"
              />
              <el-select v-model="tplQuery.templateType" placeholder="模板类型" clearable style="width: 120px">
                <el-option label="文本" value="1" />
                <el-option label="富文本" value="2" />
              </el-select>
              <el-button type="primary" @click="searchTemplate">
                <el-icon><Search /></el-icon>查询
              </el-button>
              <el-button @click="resetTemplateQuery">
                <el-icon><Refresh /></el-icon>重置
              </el-button>
              <el-button type="success" @click="openTemplateDialog(null)">新增</el-button>
            </div>
          </div>

          <el-table :data="templateList" v-loading="tplLoading" stripe border row-key="id" style="width: 100%">
            <el-table-column type="index" label="#" width="60" align="center" />
            <el-table-column prop="templateCode" label="模板CODE" min-width="130" show-overflow-tooltip />
            <el-table-column prop="templateName" label="模板标题" min-width="130" show-overflow-tooltip />
            <el-table-column prop="templateContent" label="模板内容" min-width="160" show-overflow-tooltip />
            <el-table-column label="模板类型" width="100" align="center">
              <template #default="{ row }">
                {{ row.templateType === '1' ? '文本' : row.templateType === '2' ? '富文本' : row.templateType }}
              </template>
            </el-table-column>
            <el-table-column label="是否应用" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="row.useStatus === '1' ? 'success' : 'info'" size="small">
                  {{ row.useStatus === '1' ? '是' : '否' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="200" align="center" fixed="right">
              <template #default="{ row }">
                <el-button
                  type="primary"
                  text
                  size="small"
                  :disabled="row.useStatus === '1'"
                  @click="openTemplateDialog(row)"
                >编辑</el-button>
                <el-button
                  v-if="row.useStatus !== '1'"
                  type="success"
                  text
                  size="small"
                  @click="handleApplyTemplate(row, '1')"
                >应用</el-button>
                <el-button
                  v-if="row.useStatus === '1'"
                  type="warning"
                  text
                  size="small"
                  @click="handleApplyTemplate(row, '0')"
                >停用</el-button>
                <el-button
                  type="danger"
                  text
                  size="small"
                  :disabled="row.useStatus === '1'"
                  @click="handleDeleteTemplate(row)"
                >删除</el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="pagination-wrap">
            <el-pagination
              v-model:current-page="tplPagination.pageNo"
              v-model:page-size="tplPagination.pageSize"
              :total="tplPagination.total"
              :page-sizes="[10, 20, 50]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="loadTemplateList"
              @current-change="loadTemplateList"
            />
          </div>
        </el-tab-pane>

        <!-- ==================== 我的消息 ==================== -->
        <el-tab-pane label="我的消息" name="mymessage">
          <div class="tab-toolbar">
            <div class="toolbar-left">
              <el-input
                v-model="myQuery.titile"
                placeholder="标题"
                clearable
                style="width: 180px"
                @keyup.enter="searchMyMessage"
              />
              <el-input
                v-model="myQuery.sender"
                placeholder="发布人"
                clearable
                style="width: 180px"
                @keyup.enter="searchMyMessage"
              />
              <el-button type="primary" @click="searchMyMessage">
                <el-icon><Search /></el-icon>查询
              </el-button>
              <el-button @click="resetMyMessageQuery">
                <el-icon><Refresh /></el-icon>重置
              </el-button>
              <el-button type="success" @click="handleReadAll">全部标记已读</el-button>
            </div>
          </div>

          <el-table :data="myMessageList" v-loading="myLoading" stripe border row-key="id" style="width: 100%">
            <el-table-column prop="titile" label="标题" min-width="200" show-overflow-tooltip>
              <template #default="{ row }">
                <span :class="{ 'font-bold': row.readFlag === '0' }">{{ row.titile }}</span>
              </template>
            </el-table-column>
            <el-table-column label="消息类型" width="120" align="center">
              <template #default="{ row }">
                {{ row.msgCategory === '1' ? '通知公告' : row.msgCategory === '2' ? '系统消息' : '未知' }}
              </template>
            </el-table-column>
            <el-table-column prop="sender" label="发布人" width="120" align="center" />
            <el-table-column prop="sendTime" label="发布时间" width="160" align="center" />
            <el-table-column label="优先级" width="80" align="center">
              <template #default="{ row }">
                <el-tag
                  :type="row.priority === 'H' ? 'danger' : row.priority === 'M' ? 'warning' : 'info'"
                  size="small"
                >{{ row.priority === 'H' ? '高' : row.priority === 'M' ? '中' : '低' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="阅读状态" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="row.readFlag === '1' ? 'success' : 'danger'" size="small">
                  {{ row.readFlag === '1' ? '已读' : '未读' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" align="center" fixed="right">
              <template #default="{ row }">
                <el-button type="primary" text size="small" @click="viewMyMessage(row)">查看</el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="pagination-wrap">
            <el-pagination
              v-model:current-page="myPagination.pageNo"
              v-model:page-size="myPagination.pageSize"
              :total="myPagination.total"
              :page-sizes="[10, 20, 50]"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="loadMyMessageList"
              @current-change="loadMyMessageList"
            />
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <!-- 弹窗 -->
    <MessageFormDialog v-model="msgDialogVisible" :edit-data="msgEditData" @ok="onMessageDialogOk" />
    <TemplateFormDialog v-model="tplDialogVisible" :edit-data="tplEditData" @ok="onTemplateDialogOk" />
    <MessageDetailDrawer v-model="detailVisible" :message="detailData" />

    <!-- 消息详情弹窗（消息管理的详情查看） -->
    <el-dialog v-model="msgDetailVisible" title="消息详情" width="650px" destroy-on-close>
      <div v-if="msgDetailData" class="msg-detail-content">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="消息标题" :span="2">{{ msgDetailData.esTitle }}</el-descriptions-item>
          <el-descriptions-item label="接收人">{{ msgDetailData.esReceiver }}</el-descriptions-item>
          <el-descriptions-item label="发送次数">{{ msgDetailData.esSendNum }}</el-descriptions-item>
          <el-descriptions-item label="发送状态">{{ msgDetailData.esSendStatus_dictText }}</el-descriptions-item>
          <el-descriptions-item label="发送方式">{{ msgDetailData.esType_dictText }}</el-descriptions-item>
          <el-descriptions-item label="发送时间" :span="2">{{ msgDetailData.esSendTime }}</el-descriptions-item>
          <el-descriptions-item label="发送内容" :span="2">{{ msgDetailData.esContent }}</el-descriptions-item>
        </el-descriptions>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Refresh } from '@element-plus/icons-vue'
import {
  getMessageManageList,
  getTemplateList,
  deleteTemplate,
  updateTemplateStatus,
  getMyMessages,
  markMyMessageRead,
  markAllMyMessagesRead,
} from '@/api/common/messageCenterPageApi'
import type {
  SysMessage,
  SysMessageTemplate,
  MyMessage,
} from '@/api/types/message-center-page'
import MessageFormDialog from './MessageFormDialog.vue'
import TemplateFormDialog from './TemplateFormDialog.vue'
import MessageDetailDrawer from './MessageDetailDrawer.vue'

const activeTab = ref('message')

// ==================== 消息管理 ====================

const msgQuery = reactive({ esTitle: '', esContent: '', esReceiver: '' })
const msgLoading = ref(false)
const messageList = ref<SysMessage[]>([])
const msgPagination = reactive({ pageNo: 1, pageSize: 10, total: 0 })

const msgDialogVisible = ref(false)
const msgEditData = ref<SysMessage | null>(null)
const msgDetailVisible = ref(false)
const msgDetailData = ref<SysMessage | null>(null)

const searchMessage = () => {
  msgPagination.pageNo = 1
  loadMessageList()
}

const resetMessageQuery = () => {
  msgQuery.esTitle = ''
  msgQuery.esContent = ''
  msgQuery.esReceiver = ''
  searchMessage()
}

const loadMessageList = async () => {
  msgLoading.value = true
  try {
    const result = await getMessageManageList({
      ...msgQuery,
      pageNo: msgPagination.pageNo,
      pageSize: msgPagination.pageSize,
    })
    messageList.value = result.records || []
    msgPagination.total = result.total || 0
  } catch {
    ElMessage.error('加载消息列表失败')
  } finally {
    msgLoading.value = false
  }
}

const viewMessage = (row: SysMessage) => {
  msgDetailData.value = row
  msgDetailVisible.value = true
}

const onMessageDialogOk = () => {
  loadMessageList()
}

// ==================== 模板管理 ====================

const tplQuery = reactive({ templateCode: '', templateContent: '', templateName: '', templateType: '' })
const tplLoading = ref(false)
const templateList = ref<SysMessageTemplate[]>([])
const tplPagination = reactive({ pageNo: 1, pageSize: 10, total: 0 })

const tplDialogVisible = ref(false)
const tplEditData = ref<SysMessageTemplate | null>(null)

const searchTemplate = () => {
  tplPagination.pageNo = 1
  loadTemplateList()
}

const resetTemplateQuery = () => {
  tplQuery.templateCode = ''
  tplQuery.templateContent = ''
  tplQuery.templateName = ''
  tplQuery.templateType = ''
  searchTemplate()
}

const loadTemplateList = async () => {
  tplLoading.value = true
  try {
    const result = await getTemplateList({
      ...tplQuery,
      pageNo: tplPagination.pageNo,
      pageSize: tplPagination.pageSize,
    })
    templateList.value = result.records || []
    tplPagination.total = result.total || 0
  } catch {
    ElMessage.error('加载模板列表失败')
  } finally {
    tplLoading.value = false
  }
}

const openTemplateDialog = (row: SysMessageTemplate | null) => {
  tplEditData.value = row
  tplDialogVisible.value = true
}

const handleApplyTemplate = async (row: SysMessageTemplate, useStatus: string) => {
  try {
    await updateTemplateStatus(row.id, useStatus)
    ElMessage.success(useStatus === '1' ? '应用成功' : '停用成功')
    loadTemplateList()
  } catch {
    ElMessage.error('操作失败')
  }
}

const handleDeleteTemplate = async (row: SysMessageTemplate) => {
  try {
    await ElMessageBox.confirm('确定删除该模板吗？', '确认', { type: 'warning' })
    await deleteTemplate(row.id)
    ElMessage.success('删除成功')
    loadTemplateList()
  } catch {
    // cancelled or error
  }
}

const onTemplateDialogOk = () => {
  loadTemplateList()
}

// ==================== 我的消息 ====================

const myQuery = reactive({ titile: '', sender: '' })
const myLoading = ref(false)
const myMessageList = ref<MyMessage[]>([])
const myPagination = reactive({ pageNo: 1, pageSize: 10, total: 0 })

const detailVisible = ref(false)
const detailData = ref<MyMessage | null>(null)

const searchMyMessage = () => {
  myPagination.pageNo = 1
  loadMyMessageList()
}

const resetMyMessageQuery = () => {
  myQuery.titile = ''
  myQuery.sender = ''
  searchMyMessage()
}

const loadMyMessageList = async () => {
  myLoading.value = true
  try {
    const result = await getMyMessages({
      ...myQuery,
      pageNo: myPagination.pageNo,
      pageSize: myPagination.pageSize,
    })
    myMessageList.value = result.records || []
    myPagination.total = result.total || 0
  } catch {
    ElMessage.error('加载我的消息失败')
  } finally {
    myLoading.value = false
  }
}

const viewMyMessage = async (row: MyMessage) => {
  if (row.readFlag === '0') {
    try {
      await markMyMessageRead(row.anntId)
    } catch {
      // 标记失败不影响查看
    }
  }
  detailData.value = row
  detailVisible.value = true
  loadMyMessageList()
}

const handleReadAll = async () => {
  try {
    await ElMessageBox.confirm('确定将所有消息标记为已读吗？', '确认', { type: 'warning' })
    await markAllMyMessagesRead()
    ElMessage.success('操作成功')
    loadMyMessageList()
  } catch {
    // cancelled or error
  }
}

// ==================== 初始化 ====================

watch(activeTab, (val) => {
  if (val === 'message') loadMessageList()
  else if (val === 'template') loadTemplateList()
  else if (val === 'mymessage') loadMyMessageList()
})

onMounted(() => {
  loadMessageList()
})
</script>

<style scoped lang="scss">
.system-container {
  padding: 20px;
}

.content-card {
  height: calc(100vh - 120px);
  overflow: auto;
}

.card-header {
  font-weight: bold;
  font-size: 16px;
}

.message-center-tabs {
  border: none;
}

.tab-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;

  .toolbar-left {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }
}

.pagination-wrap {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}

.font-bold {
  font-weight: bold;
}

.msg-detail-content {
  padding: 10px;
}
</style>
