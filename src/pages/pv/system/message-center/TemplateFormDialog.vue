<template>
  <el-dialog
    v-model="visible"
    :title="isEdit ? '编辑模板' : '新增模板'"
    width="650px"
    :before-close="handleClose"
    destroy-on-close
  >
    <el-form
      ref="formRef"
      :model="formData"
      :rules="rules"
      label-width="100px"
    >
      <el-form-item label="模板CODE" prop="templateCode">
        <el-input
          v-model="formData.templateCode"
          placeholder="请输入模板CODE"
          :disabled="isEdit"
        />
      </el-form-item>
      <el-form-item label="模板标题" prop="templateName">
        <el-input v-model="formData.templateName" placeholder="请输入模板标题" />
      </el-form-item>
      <el-form-item label="模板类型" prop="templateType">
        <el-select v-model="formData.templateType" placeholder="请选择模板类型" style="width: 100%">
          <el-option label="文本" value="1" />
          <el-option label="富文本" value="2" />
        </el-select>
      </el-form-item>
      <el-form-item label="模板内容" prop="templateContent">
        <el-input
          v-model="formData.templateContent"
          type="textarea"
          :rows="6"
          placeholder="请输入模板内容"
        />
      </el-form-item>
      <el-form-item label="是否应用">
        <el-switch
          v-model="formData.useStatus"
          active-value="1"
          inactive-value="0"
          active-text="是"
          inactive-text="否"
        />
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
import { addTemplate, editTemplate } from '@/api/common/messageCenterPageApi'
import type { SysMessageTemplate } from '@/api/types/message-center-page'

interface Props {
  modelValue: boolean
  editData?: SysMessageTemplate | null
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
  templateCode: '',
  templateName: '',
  templateType: '',
  templateContent: '',
  useStatus: '0',
})

const rules: FormRules = {
  templateCode: [{ required: true, message: '请输入模板CODE', trigger: 'blur' }],
  templateName: [{ required: true, message: '请输入模板标题', trigger: 'blur' }],
  templateType: [{ required: true, message: '请选择模板类型', trigger: 'change' }],
  templateContent: [{ required: true, message: '请输入模板内容', trigger: 'blur' }],
}

watch(() => props.modelValue, (val) => {
  if (val && props.editData) {
    formData.value = {
      id: props.editData.id || '',
      templateCode: props.editData.templateCode || '',
      templateName: props.editData.templateName || '',
      templateType: props.editData.templateType || '',
      templateContent: props.editData.templateContent || '',
      useStatus: props.editData.useStatus || '0',
    }
  } else if (val) {
    formData.value = {
      id: '', templateCode: '', templateName: '', templateType: '', templateContent: '', useStatus: '0',
    }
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
      await editTemplate(formData.value)
      ElMessage.success('编辑成功')
    } else {
      await addTemplate(formData.value)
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
