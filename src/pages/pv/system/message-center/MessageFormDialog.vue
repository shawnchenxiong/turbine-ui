<template>
  <el-dialog
    v-model="visible"
    :title="isEdit ? '编辑消息' : '新增消息'"
    width="600px"
    :before-close="handleClose"
    destroy-on-close
  >
    <el-form
      ref="formRef"
      :model="formData"
      :rules="rules"
      label-width="100px"
    >
      <el-form-item label="消息标题" prop="esTitle">
        <el-input v-model="formData.esTitle" placeholder="请输入消息标题" />
      </el-form-item>
      <el-form-item label="发送内容" prop="esContent">
        <el-input
          v-model="formData.esContent"
          type="textarea"
          :rows="4"
          placeholder="请输入发送内容"
        />
      </el-form-item>
      <el-form-item label="接收人" prop="esReceiver">
        <el-input v-model="formData.esReceiver" placeholder="请输入接收人" />
      </el-form-item>
      <el-form-item label="发送方式" prop="esType">
        <el-select v-model="formData.esType" placeholder="请选择发送方式" style="width: 100%">
          <el-option label="系统消息" value="system" />
          <el-option label="邮件" value="email" />
          <el-option label="短信" value="sms" />
        </el-select>
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="formData.remark" type="textarea" :rows="2" placeholder="请输入备注" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="submitLoading" @click="handleSubmit">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { addMessage, editMessage } from '@/api/common/messageCenterPageApi'
import type { SysMessage } from '@/api/types/message-center-page'

interface Props {
  modelValue: boolean
  editData?: SysMessage | null
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: false,
  editData: null,
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'ok'): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const isEdit = computed(() => !!props.editData?.id)
const formRef = ref<FormInstance>()
const submitLoading = ref(false)

const formData = ref({
  id: '',
  esTitle: '',
  esContent: '',
  esReceiver: '',
  esType: '',
  remark: '',
})

const rules: FormRules = {
  esTitle: [{ required: true, message: '请输入消息标题', trigger: 'blur' }],
  esContent: [{ required: true, message: '请输入发送内容', trigger: 'blur' }],
}

watch(() => props.modelValue, (val) => {
  if (val && props.editData) {
    formData.value = {
      id: props.editData.id || '',
      esTitle: props.editData.esTitle || '',
      esContent: props.editData.esContent || '',
      esReceiver: props.editData.esReceiver || '',
      esType: props.editData.esType || '',
      remark: props.editData.remark || '',
    }
  } else if (val) {
    formData.value = { id: '', esTitle: '', esContent: '', esReceiver: '', esType: '', remark: '' }
  }
})

const handleClose = () => {
  visible.value = false
}

const handleSubmit = async () => {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  submitLoading.value = true
  try {
    if (isEdit.value) {
      await editMessage(formData.value)
      ElMessage.success('编辑成功')
    } else {
      await addMessage(formData.value)
      ElMessage.success('新增成功')
    }
    emit('ok')
    handleClose()
  } catch (error: any) {
    ElMessage.error(error.message || '操作失败')
  } finally {
    submitLoading.value = false
  }
}
</script>
