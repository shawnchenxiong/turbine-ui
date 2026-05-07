<template>
  <el-drawer
    v-model="visible"
    title="消息详情"
    size="500px"
    :before-close="handleClose"
    destroy-on-close
  >
    <div v-if="message" class="detail-content">
      <div class="detail-field">
        <span class="field-label">标题</span>
        <span class="field-value">{{ message.titile }}</span>
      </div>
      <div class="detail-field">
        <span class="field-label">消息类型</span>
        <el-tag :type="categoryTagType" size="small">{{ categoryLabel }}</el-tag>
      </div>
      <div class="detail-field">
        <span class="field-label">发布人</span>
        <span class="field-value">{{ message.sender || '系统' }}</span>
      </div>
      <div class="detail-field">
        <span class="field-label">发布时间</span>
        <span class="field-value">{{ message.sendTime }}</span>
      </div>
      <div class="detail-field">
        <span class="field-label">优先级</span>
        <el-tag :type="priorityTagType" size="small">{{ priorityLabel }}</el-tag>
      </div>
      <div class="detail-field">
        <span class="field-label">阅读状态</span>
        <el-tag :type="message.readFlag === '1' ? 'success' : 'danger'" size="small">
          {{ message.readFlag === '1' ? '已读' : '未读' }}
        </el-tag>
      </div>
      <el-divider />
      <div class="detail-body">
        <div class="field-label">消息内容</div>
        <div class="body-text">{{ message.msgContent }}</div>
      </div>
    </div>
    <el-empty v-else description="暂无数据" />
  </el-drawer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MyMessage } from '@/api/types/message-center-page'

interface Props {
  modelValue: boolean
  message?: MyMessage | null
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: false,
  message: null,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const categoryTagType = computed(() => {
  const map: Record<string, string> = { '1': '', '2': 'info' }
  return map[props.message?.msgCategory || ''] || 'info'
})

const categoryLabel = computed(() => {
  const map: Record<string, string> = { '1': '通知公告', '2': '系统消息' }
  return map[props.message?.msgCategory || ''] || '未知'
})

const priorityTagType = computed(() => {
  const map: Record<string, string> = { L: 'info', M: 'warning', H: 'danger' }
  return map[props.message?.priority || ''] || 'info'
})

const priorityLabel = computed(() => {
  const map: Record<string, string> = { L: '低', M: '中', H: '高' }
  return map[props.message?.priority || ''] || '未知'
})

const handleClose = () => {
  visible.value = false
}
</script>

<style scoped lang="scss">
.detail-content {
  padding: 0 10px;

  .detail-field {
    display: flex;
    align-items: center;
    padding: 10px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);

    .field-label {
      width: 80px;
      flex-shrink: 0;
      color: var(--el-text-color-secondary);
      font-size: 14px;
    }

    .field-value {
      font-size: 14px;
      color: var(--el-text-color-primary);
    }
  }

  .detail-body {
    .field-label {
      color: var(--el-text-color-secondary);
      font-size: 14px;
      margin-bottom: 10px;
    }

    .body-text {
      font-size: 14px;
      line-height: 1.8;
      color: var(--el-text-color-primary);
      word-break: break-all;
    }
  }
}
</style>
