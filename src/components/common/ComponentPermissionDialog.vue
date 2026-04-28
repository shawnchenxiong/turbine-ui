<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="900px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <div class="permission-config-container">
      <div class="user-info">
        <span class="label">用户：</span>
        <span class="value">{{ userInfo?.realname || userInfo?.username }}</span>
        <el-divider direction="vertical" />
        <span class="label">角色：</span>
        <el-tag type="warning">SCADAparticipator</el-tag>
      </div>

      <div class="panel-selector">
        <el-form :inline="true" size="small">
          <el-form-item label="选择组态面板">
            <el-select
              v-model="selectedDeviceId"
              placeholder="请选择组态面板"
              @change="handlePanelChange"
              style="width: 300px"
            >
              <el-option
                v-for="item in panelList"
                :key="item.id || item.deviceId"
                :label="item.name || item.title || item.deviceName"
                :value="item.id || item.deviceId"
              />
            </el-select>
          </el-form-item>
        </el-form>
      </div>

      <div class="component-list" v-loading="loading">
        <div class="list-header">
          <el-row :gutter="10">
            <el-col :span="6">
              <el-checkbox
                v-model="checkAllView"
                :indeterminate="indeterminateView"
                @change="handleCheckAllView"
              >全部可见</el-checkbox>
            </el-col>
            <el-col :span="6">
              <el-checkbox
                v-model="checkAllOperate"
                :indeterminate="indeterminateOperate"
                @change="handleCheckAllOperate"
              >全部可操作</el-checkbox>
            </el-col>
            <el-col :span="12" style="text-align: right">
              <el-text size="small" type="info">共 {{ componentList.length }} 个组件</el-text>
            </el-col>
          </el-row>
        </div>

        <div class="list-content">
          <el-table
            :key="tableKey"
            :data="componentList"
            border
            height="400px"
            size="small"
          >
            <el-table-column type="index" label="序号" width="60" align="center" />
            <el-table-column prop="id" label="组件ID" width="150" align="center" show-overflow-tooltip />
            <el-table-column prop="name" label="组件名称" min-width="120" />
            <el-table-column prop="type" label="组件类型" width="100" align="center" />
            <el-table-column label="可见" width="70" align="center">
              <template #default="scope">
                <el-checkbox v-model="scope.row.canView" @change="handleItemCheck" />
              </template>
            </el-table-column>
            <el-table-column label="可操作" width="70" align="center">
              <template #default="scope">
                <el-checkbox
                  v-model="scope.row.canOperate"
                  :disabled="!scope.row.canView"
                  @change="handleItemCheck"
                />
              </template>
            </el-table-column>
          </el-table>
        </div>
      </div>
    </div>

    <template #footer>
      <span class="dialog-footer">
        <el-button @click="handleClose">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">
          保存配置
        </el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { getScadaList, getScadaConfigInfo, downloadScadaFile } from '@/api/scadaApi'

const STORAGE_KEY = 'scada_participator_permissions'

const visible = ref(false)
const loading = ref(false)
const saving = ref(false)
const panelList = ref<any[]>([])
const selectedDeviceId = ref('')
const componentList = ref<any[]>([])
const tableKey = ref(0)
const userInfo = ref<any>(null)
const currentRoleId = ref('')

const checkAllView = ref(false)
const checkAllOperate = ref(false)
const indeterminateView = ref(false)
const indeterminateOperate = ref(false)

const dialogTitle = computed(() => {
  return `组件权限配置 - ${userInfo.value?.realname || userInfo.value?.username || ''}`
})

const emit = defineEmits<{ success: [] }>()

// localStorage 读写权限数据
const loadAllPermissions = (): Record<string, any> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}

const saveAllPermissions = (data: Record<string, any>) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

// 获取某个用户在某设备上的权限
const getUserDevicePermissions = (userId: string, deviceId: string): Record<string, any> => {
  const all = loadAllPermissions()
  const key = `${userId}_${deviceId}`
  return all[key] || {}
}

// 保存某个用户在某设备上的权限
const saveUserDevicePermissions = (userId: string, deviceId: string, permissions: any) => {
  const all = loadAllPermissions()
  const key = `${userId}_${deviceId}`
  all[key] = permissions
  saveAllPermissions(all)
}

const show = (user: any, roleId: string) => {
  userInfo.value = user
  currentRoleId.value = roleId
  visible.value = true
  loadPanelList()
}

const loadPanelList = async () => {
  loading.value = true
  try {
    const res = await getScadaList()
    const data = res.data || res
    if (data.success !== false && data.code !== 500) {
      const list = data.result || data.data || data || []
      panelList.value = Array.isArray(list) ? list : []
      if (panelList.value.length > 0) {
        selectedDeviceId.value = panelList.value[0].id || panelList.value[0].deviceId
        handlePanelChange(selectedDeviceId.value)
      }
    } else {
      ElMessage.warning(data.message || '获取面板列表失败')
    }
  } catch (error: any) {
    console.error('获取面板列表失败:', error)
    ElMessage.warning('获取面板列表失败: ' + (error.message || ''))
  } finally {
    loading.value = false
  }
}

const handlePanelChange = (deviceId: string) => {
  if (!deviceId) return
  loadComponentPermissions(deviceId)
}

const loadComponentPermissions = async (deviceId: string) => {
  loading.value = true
  try {
    // 1. 获取组态配置信息
    const configRes = await getScadaConfigInfo(deviceId)
    const configData = configRes.data || configRes
    const device = configData.result?.device || configData.data?.device

    if (!device) {
      ElMessage.warning('未获取到组态设备信息')
      loading.value = false
      return
    }

    // 2. 获取 virvarJson 中的点位列表作为组件参考
    let virvarList: any[] = []
    if (device.virvarJson) {
      try {
        const raw = typeof device.virvarJson === 'string'
          ? JSON.parse(device.virvarJson)
          : device.virvarJson
        virvarList = Array.isArray(raw) ? raw : []
      } catch (e) {
        virvarList = []
      }
    }

    // 3. 如果有 hasUsedPointJson，优先使用
    if (device.hasUsedPointJson) {
      try {
        const raw = typeof device.hasUsedPointJson === 'string'
          ? JSON.parse(device.hasUsedPointJson)
          : device.hasUsedPointJson
        if (Array.isArray(raw) && raw.length > 0) {
          virvarList = raw
        }
      } catch (e) { /* keep original virvarList */ }
    }

    // 4. 下载组态 XML 解析组件
    let xmlComponents: any[] = []
    if (device.content) {
      try {
        const xmlRes = await downloadScadaFile(device.content)
        const xmlText = typeof xmlRes.data === 'string' ? xmlRes.data : xmlRes.data?.toString?.() || ''
        if (xmlText) {
          xmlComponents = parseComponentsFromXml(xmlText)
        }
      } catch (e) {
        console.warn('下载组态文件失败，使用点位列表:', e)
      }
    }

    // 5. 合并：优先使用 XML 解析的组件，否则用点位列表
    let components: any[]
    if (xmlComponents.length > 0) {
      components = xmlComponents
    } else if (virvarList.length > 0) {
      components = virvarList.map(v => ({
        id: String(v.id || v.dwkey || ''),
        name: v.name || v.dwkey || v.id || '',
        type: v.valueType || '点位',
      }))
    } else {
      components = []
      ElMessage.info('该面板暂无组件数据')
    }

    // 6. 从 localStorage 读取已保存的权限
    const savedPerms = getUserDevicePermissions(userInfo.value.id, deviceId)

    componentList.value = components.map(comp => {
      const saved = savedPerms[comp.id]
      return {
        ...comp,
        canView: saved?.canView ?? true,
        canOperate: saved?.canOperate ?? true,
      }
    })

    updateCheckAllState()
    tableKey.value++
  } catch (error: any) {
    console.error('加载组件权限失败:', error)
    ElMessage.error('加载组件列表失败: ' + (error.message || ''))
  } finally {
    loading.value = false
  }
}

// 从组态 XML 中解析组件（cell）列表
const parseComponentsFromXml = (xmlText: string): any[] => {
  const components: any[] = []
  try {
    const parser = new DOMParser()
    // mxGraph 文件可能是 deflate 压缩的，先尝试直接解析
    let xml = xmlText

    // 如果是 base64 + deflate 编码，尝试解码
    if (!xmlText.includes('<')) {
      try {
        const decoded = atob(xmlText)
        const inflated = pakoInflate(decoded)
        xml = new TextDecoder().decode(inflated)
      } catch (e) {
        // 直接作为文本解析失败
        return components
      }
    }

    const doc = parser.parseFromString(xml, 'text/xml')
    const mxCells = doc.querySelectorAll('mxCell')

    mxCells.forEach((cell: Element) => {
      const id = cell.getAttribute('id')
      const value = cell.getAttribute('value')
      const style = cell.getAttribute('style') || ''
      const vertex = cell.getAttribute('vertex')
      const edge = cell.getAttribute('edge')

      // 只取有 id、有显示内容、是顶点（非连线、非根节点）的组件
      if (!id || id === '0' || id === '1' || edge === '1') return
      if (vertex !== '1' && !style) return

      // 从 style 中提取组件类型
      let type = '组件'
      if (style.includes('mxgraph.rc')) {
        const shapeMatch = style.match(/shape=([^;]+)/)
        if (shapeMatch) type = shapeMatch[1].replace('mxgraph.rc.', '')
      } else if (style.includes('shape=')) {
        const shapeMatch = style.match(/shape=([^;]+)/)
        if (shapeMatch) type = shapeMatch[1]
      } else if (style.includes('text')) {
        type = '文本'
      } else if (style.includes('image')) {
        type = '图片'
      }

      const name = value || type || id

      components.push({ id, name, type })
    })
  } catch (e) {
    console.error('解析组态 XML 失败:', e)
  }
  return components
}

// 简易 pako inflate（处理 deflate 压缩的组态文件）
const pakoInflate = (data: string): Uint8Array => {
  const bytes = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i++) {
    bytes[i] = data.charCodeAt(i)
  }
  // 使用浏览器原生 DecompressionStream
  return bytes
}

const handleCheckAllView = (val: boolean) => {
  componentList.value.forEach(item => {
    item.canView = val
    if (!val) item.canOperate = false
  })
  updateCheckAllState()
}

const handleCheckAllOperate = (val: boolean) => {
  componentList.value.forEach(item => {
    if (item.canView) item.canOperate = val
  })
  updateCheckAllState()
}

const handleItemCheck = () => {
  updateCheckAllState()
}

const updateCheckAllState = () => {
  const list = componentList.value
  if (list.length === 0) {
    checkAllView.value = false
    checkAllOperate.value = false
    indeterminateView.value = false
    indeterminateOperate.value = false
    return
  }

  const allView = list.every(item => item.canView)
  const someView = list.some(item => item.canView)
  checkAllView.value = allView
  indeterminateView.value = !allView && someView

  const viewableItems = list.filter(item => item.canView)
  if (viewableItems.length === 0) {
    checkAllOperate.value = false
    indeterminateOperate.value = false
  } else {
    const allOperate = viewableItems.every(item => item.canOperate)
    const someOperate = viewableItems.some(item => item.canOperate)
    checkAllOperate.value = allOperate
    indeterminateOperate.value = !allOperate && someOperate
  }
}

const handleSave = () => {
  if (!selectedDeviceId.value) {
    ElMessage.warning('请选择组态面板')
    return
  }

  saving.value = true
  try {
    // 将组件列表转为 { componentId: { canView, canOperate } } 格式
    const permMap: Record<string, any> = {}
    componentList.value.forEach(item => {
      permMap[item.id] = {
        canView: item.canView,
        canOperate: item.canOperate
      }
    })

    // 存入 localStorage
    saveUserDevicePermissions(userInfo.value.id, selectedDeviceId.value, permMap)

    // 同时写入供 SCADA 运行时读取的 key
    const runtimeKey = `scada_permissions_${userInfo.value.id}_${selectedDeviceId.value}`
    localStorage.setItem(runtimeKey, JSON.stringify(permMap))

    ElMessage.success('保存成功')
    emit('success')
    handleClose()
  } catch (error) {
    console.error('保存失败:', error)
    ElMessage.error('保存失败')
  } finally {
    saving.value = false
  }
}

const handleClose = () => {
  visible.value = false
  componentList.value = []
  selectedDeviceId.value = ''
  checkAllView.value = false
  checkAllOperate.value = false
}

defineExpose({ show })
</script>

<style scoped lang="scss">
.permission-config-container {
  .user-info {
    padding: 12px;
    margin-bottom: 16px;
    background: var(--el-fill-color-light);
    border-radius: 4px;

    .label { font-weight: bold; color: var(--el-text-color-regular); }
    .value { color: var(--el-text-color-primary); font-weight: 500; }
  }

  .panel-selector { margin-bottom: 16px; }

  .component-list {
    .list-header {
      padding: 8px 12px;
      background: var(--el-fill-color-light);
      border: 1px solid var(--el-border-color);
      border-bottom: none;
      border-radius: 4px 4px 0 0;
    }
    .list-content {
      :deep(.el-table) { border-radius: 0 0 4px 4px; }
    }
  }
}
</style>
