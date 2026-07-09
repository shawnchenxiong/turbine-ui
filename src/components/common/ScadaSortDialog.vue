<template>
  <el-dialog
    v-model="visible"
    title="工艺流程组态管理"
    width="880px"
    :close-on-click-modal="false"
    class="scada-sort-dialog"
    destroy-on-close
  >
    <div class="sort-container" v-loading="loading">
      <!-- 头部操作提示 -->
      <div class="sort-header-tip">
        <el-icon class="tip-icon"><InfoFilled /></el-icon>
        <span class="tip-text">通过左侧图标拖拽调整顺序，或输入序号直接排序。可将每个组态分配到“一期/二期”（默认二期）以及归属菜单分类（默认工艺流程）。启用“屏蔽”的组态将不会在导航菜单中显示。</span>
      </div>

      <!-- 搜索过滤栏 -->
      <div class="search-bar">
        <el-input
          v-model="searchKey"
          placeholder="请输入组态名称或描述搜索..."
          clearable
          class="custom-search-input"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-tag v-if="searchKey" type="warning" class="search-warning-tag" effect="dark">
          当前处于搜索过滤状态，拖拽排序已禁用
        </el-tag>
      </div>

      <!-- 排序列表主区 -->
      <div class="sort-list-wrapper">
        <div class="list-scroll-area">
          <div
            v-for="(item, index) in filteredList"
            :key="item.id"
            class="sort-item-row"
            :class="{ 'dragging': draggedIndex === index, 'is-shielded': item.isShielded }"
            :draggable="!searchKey"
            @dragstart="handleDragStart(index, $event)"
            @dragover.prevent
            @dragenter="handleDragEnter(index, $event)"
            @drop="handleDrop(index, $event)"
            @dragend="handleDragEnd"
          >
            <!-- 拖拽手柄（在非搜索状态下激活，否则呈现锁定） -->
            <div
              class="drag-handle-cell"
              :class="{ 'disabled': searchKey }"
              :title="searchKey ? '搜索过滤状态下禁止拖动' : '按住拖动排序'"
            >
              <el-icon v-if="!searchKey" class="handle-icon"><Rank /></el-icon>
              <el-icon v-else class="handle-icon-disabled"><Lock /></el-icon>
            </div>

            <!-- 序号输入框，支持失去焦点或回车直接定位 -->
            <div class="item-index-input-wrapper">
              <el-input
                size="small"
                type="number"
                :model-value="tempIndexMap[item.id] !== undefined ? tempIndexMap[item.id] : (getOriginalIndex(item.id) + 1)"
                @update:model-value="(val) => tempIndexMap[item.id] = val"
                @blur="confirmIndexChange(item.id)"
                @keyup.enter="confirmIndexChange(item.id)"
                class="index-num-input"
              />
            </div>

            <!-- 组态基本信息 -->
            <div class="scada-info-cell">
              <div class="scada-title-row">
                <span class="scada-name">{{ item.name }}</span>
                <el-tag v-if="item.isForScreen === 1" type="danger" size="small" class="screen-tag" effect="dark">
                  大屏用
                </el-tag>
              </div>
              <div class="scada-desc" v-if="item.remark">{{ item.remark }}</div>
              <div class="scada-desc empty" v-else>暂无描述信息</div>
            </div>

            <!-- 辅助移动控制按钮与本地屏蔽开关 -->
            <div class="scada-action-cell">
              <el-button-group class="position-adjust-group">
                <el-tooltip content="置顶" placement="top">
                  <el-button size="small" :icon="Upload" @click="moveToTop(item.id)" />
                </el-tooltip>
                <el-tooltip content="上移" placement="top">
                  <el-button size="small" :icon="CaretTop" @click="moveUp(item.id)" />
                </el-tooltip>
                <el-tooltip content="下移" placement="top">
                  <el-button size="small" :icon="CaretBottom" @click="moveDown(item.id)" />
                </el-tooltip>
                <el-tooltip content="置底" placement="top">
                  <el-button size="small" :icon="Download" @click="moveToBottom(item.id)" />
                </el-tooltip>
              </el-button-group>

              <div class="phase-select-box">
                <el-radio-group :model-value="item.group" @update:model-value="(v) => (item.group = v as ScadaPhase)" size="small">
                  <el-radio-button value="1">一期</el-radio-button>
                  <el-radio-button value="2">二期</el-radio-button>
                </el-radio-group>
              </div>

              <div class="category-select-box">
                <el-radio-group :model-value="item.category" @update:model-value="(v) => (item.category = v as ScadaMenuCategory)" size="small">
                  <el-radio-button value="process">工艺流程</el-radio-button>
                  <el-radio-button value="energy">节能降耗</el-radio-button>
                </el-radio-group>
              </div>

              <div class="shield-switch-box">
                <el-switch
                  v-model="item.isShielded"
                  active-text="屏蔽"
                  inactive-text="显示"
                  inline-prompt
                  style="--el-switch-on-color: var(--el-color-danger); --el-switch-off-color: var(--el-color-success);"
                />
              </div>
            </div>
          </div>

          <div v-if="filteredList.length === 0" class="empty-list-placeholder">
            <el-empty description="没有找到匹配的组态项目" />
          </div>
        </div>
      </div>
    </div>

    <!-- 自定义尾部操作按钮 -->
    <template #footer>
      <div class="dialog-footer-actions">
        <el-button type="danger" plain @click="handleReset" class="reset-btn-left">
          重置修改
        </el-button>
        <el-button @click="handleCancel">取消</el-button>
        <el-button type="primary" :loading="confirmLoading" @click="handleConfirm">
          保存修改
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { InfoFilled, Search, Rank, Lock, CaretTop, CaretBottom, Upload, Download } from '@element-plus/icons-vue'
import { getScadaList, updateScadaSort } from '@/api/scadaApi'
import { type ScadaPhase, type ScadaMenuCategory } from '@/components/layout/scadaGrouping'

// 声明组件的自定义事件，以通知 LayoutHeader 菜单栏重新获取最新排序
const emit = defineEmits(['ok'])

const visible = ref(false) // 弹框可见性
const loading = ref(false) // 加载 loading
const confirmLoading = ref(false) // 提交保存 loading
const searchKey = ref('') // 模糊搜索词

// 单条组态数据的类型规范
interface ScadaItem {
  id: string
  name: string
  remark?: string
  isForScreen?: number
  isShielded?: boolean
  group?: ScadaPhase
  category?: ScadaMenuCategory
  [key: string]: any
}

const deviceList = ref<ScadaItem[]>([]) // 当前内存中的组态列表
const originalList = ref<ScadaItem[]>([]) // 打开弹框时备份的列表，用作重置
const tempIndexMap = ref<Record<string, number | string>>({}) // 临时记录用户数字输入的 Map

/**
 * 外部调用打开弹框
 */
const open = () => {
  visible.value = true
  searchKey.value = ''
  deviceList.value = []
  originalList.value = []
  tempIndexMap.value = {}
  fetchScadaData()
}

const fetchScadaData = async () => {
  loading.value = true
  try {
    const res = await getScadaList()
    if (res.data && (res.data.code === 0 || res.data.code === 200 || res.data.success)) {
      const list = res.data.data || res.data.result || []
      
      const parsedList = list.map((item: any) => {
        // period: 1 = 一期, 2 = 二期
        const group: ScadaPhase = String(item.period) === '1' ? '1' : '2'

        // menuState / menu_state: 1 = 工艺流程, 2 = 节能降耗
        const menuStateVal = item.menuState !== undefined ? item.menuState : item.menu_state
        const category: ScadaMenuCategory = String(menuStateVal) === '2' ? 'energy' : 'process'

        // display: 1 = 显示, 2 = 不显示
        const displayVal = item.display !== undefined ? item.display : item.display
        const isShielded = displayVal !== undefined && Number(displayVal) !== 1

        return {
          ...item,
          isShielded,
          group,
          category,
        }
      })

      // 根据 sort 权重升序排序
      parsedList.sort((a: any, b: any) => {
        const sortA = a.sort !== undefined ? Number(a.sort) : 9999
        const sortB = b.sort !== undefined ? Number(b.sort) : 9999
        return sortA - sortB
      })
      
      deviceList.value = parsedList
      originalList.value = JSON.parse(JSON.stringify(parsedList))
    } else {
      ElMessage.error(res.data?.msg || res.data?.message || '获取组态列表失败')
    }
  } catch (err) {
    console.error('获取组态列表失败:', err)
    ElMessage.error('加载组态列表网络异常')
  } finally {
    loading.value = false
  }
}

// ==================== 拖拽排序逻辑 (HTML5 原生拖放API，免依赖编译极速) ====================
const draggedIndex = ref<number | null>(null)

const handleDragStart = (index: number, event: DragEvent) => {
  if (searchKey.value) return // 过滤状态下禁止拖动
  draggedIndex.value = index
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
  }
}

const handleDragEnter = (index: number, event: DragEvent) => {
  event.preventDefault()
}

const handleDrop = (index: number, event: DragEvent) => {
  if (draggedIndex.value === null) return
  const fromIndex = draggedIndex.value
  if (fromIndex === index) return
  
  const item = deviceList.value[fromIndex]
  deviceList.value.splice(fromIndex, 1) // 移出原位
  deviceList.value.splice(index, 0, item) // 塞入新位置
}

const handleDragEnd = () => {
  draggedIndex.value = null
}

// ==================== 搜索过滤计算属性 ====================
const filteredList = computed(() => {
  if (!searchKey.value) return deviceList.value
  const query = searchKey.value.trim().toLowerCase()
  return deviceList.value.filter(item => 
    (item.name && item.name.toLowerCase().includes(query)) ||
    (item.remark && item.remark.toLowerCase().includes(query))
  )
})

/**
 * 快速获取某个 ID 当前在设备队列里的顺序 index
 */
const getOriginalIndex = (id: string) => {
  return deviceList.value.findIndex(item => item.id === id)
}

/**
 * 接收数字键盘输入排序改变
 */
const confirmIndexChange = (id: string) => {
  const valStr = tempIndexMap.value[id]
  if (valStr === undefined || valStr === '') return
  
  delete tempIndexMap.value[id] // 移除临时状态
  
  let targetIndex = parseInt(String(valStr), 10) - 1
  if (isNaN(targetIndex)) return
  
  // 限值约束
  if (targetIndex < 0) targetIndex = 0
  if (targetIndex >= deviceList.value.length) targetIndex = deviceList.value.length - 1
  
  const currentIndex = getOriginalIndex(id)
  if (currentIndex === targetIndex) return
  
  const targetItem = deviceList.value[currentIndex]
  deviceList.value.splice(currentIndex, 1) // 移除
  deviceList.value.splice(targetIndex, 0, targetItem) // 移入目标位
  
  ElMessage.success(`已将组态【${targetItem.name.trim()}】移动至第 ${targetIndex + 1} 位`)
}

// ==================== 辅助方向按键调整顺序 ====================
const moveToTop = (id: string) => {
  const idx = getOriginalIndex(id)
  if (idx <= 0) return
  const item = deviceList.value[idx]
  deviceList.value.splice(idx, 1)
  deviceList.value.unshift(item)
  ElMessage.success(`已置顶组态【${item.name}】`)
}

const moveToBottom = (id: string) => {
  const idx = getOriginalIndex(id)
  if (idx === -1 || idx === deviceList.value.length - 1) return
  const item = deviceList.value[idx]
  deviceList.value.splice(idx, 1)
  deviceList.value.push(item)
  ElMessage.success(`已置底组态【${item.name}】`)
}

const moveUp = (id: string) => {
  const idx = getOriginalIndex(id)
  if (idx <= 0) return
  const item = deviceList.value[idx]
  const prevItem = deviceList.value[idx - 1]
  deviceList.value[idx - 1] = item
  deviceList.value[idx] = prevItem
}

const moveDown = (id: string) => {
  const idx = getOriginalIndex(id)
  if (idx === -1 || idx === deviceList.value.length - 1) return
  const item = deviceList.value[idx]
  const nextItem = deviceList.value[idx + 1]
  deviceList.value[idx + 1] = item
  deviceList.value[idx] = nextItem
}

/**
 * 重置回退到最初打开弹框时的队列状态
 */
const handleReset = () => {
  ElMessageBox.confirm('确定要放弃当前的所有排序与屏蔽改动，恢复至初始状态吗？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  }).then(() => {
    deviceList.value = JSON.parse(JSON.stringify(originalList.value))
    tempIndexMap.value = {}
    ElMessage.success('已恢复初始值')
  })
}

/**
 * 确认保存修改：本地保存屏蔽名单，后端提交排序图谱
 */
const handleConfirm = async () => {
  confirmLoading.value = true
  
  // 构造后端需要的分组、分类与排序批量更新参数
  const payload: Record<string, { sort: number; menuState: number; display: number; period: number }> = {}
  deviceList.value.forEach((item, index) => {
    payload[String(item.id)] = {
      sort: index + 1,
      menuState: item.category === 'energy' ? 2 : 1, // menuState 1为工艺流程，2为节能降耗
      display: item.isShielded ? 2 : 1, // display 1为显示，2为不显示
      period: item.group === '1' ? 1 : 2, // period 1为一期，2为二期
    }
  })
  
  try {
    const res = await updateScadaSort(payload)
    if (res.data?.success || res.data?.code === 200 || res.data?.code === 0) {
      ElMessage.success(res.data?.msg || res.data?.message || '工艺流程组态配置保存成功')
      emit('ok')
      handleCancel()
    } else {
      ElMessage.error(res.data?.msg || res.data?.message || '保存配置失败')
    }
  } catch (err) {
    console.error('保存组态配置失败:', err)
    ElMessage.error('保存请求发生网络异常，请重试')
  } finally {
    confirmLoading.value = false
  }
}

/**
 * 取消关闭弹窗
 */
const handleCancel = () => {
  visible.value = false
}

// 暴露 open 打开弹窗事件供 LayoutHeader 调用
defineExpose({
  open
})
</script>

<style lang="scss" scoped>
/* 深度绑定定制对话框样式，体现三峡蓝科幻/玻璃拟物科技感风格 */
.scada-sort-dialog {
  :deep(.el-dialog) {
    background: rgba(10, 27, 51, 0.95) !important;
    border: 1px solid rgba(0, 243, 255, 0.35) !important;
    box-shadow: 0 0 25px rgba(0, 243, 255, 0.25) !important;
    backdrop-filter: blur(8px);
    border-radius: 8px;

    .el-dialog__title {
      color: #00f3ff !important;
      font-size: 18px;
      font-weight: bold;
      text-shadow: 0 0 10px rgba(0, 243, 255, 0.5);
    }

    .el-dialog__close {
      color: #00f3ff !important;
      &:hover {
        color: #fff !important;
      }
    }
  }
}

.sort-container {
  display: flex;
  flex-direction: column;
  height: 58vh;
  color: #fff;
}

.sort-header-tip {
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(0, 243, 255, 0.05);
  border: 1px dashed rgba(0, 243, 255, 0.2);
  padding: 10px 14px;
  border-radius: 4px;
  margin-bottom: 12px;

  .tip-icon {
    color: #00f3ff;
    font-size: 16px;
  }

  .tip-text {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.85);
  }
}

.search-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  gap: 12px;

  .custom-search-input {
    width: 320px;
    
    :deep(.el-input__wrapper) {
      background-color: rgba(13, 39, 72, 0.6) !important;
      border: 1px solid rgba(0, 243, 255, 0.2) !important;
      box-shadow: none !important;
      
      &.is-focus, &:hover {
        border-color: #00f3ff !important;
      }
      
      .el-input__inner {
        color: #fff !important;
        &::placeholder {
          color: rgba(255, 255, 255, 0.4);
        }
      }

      .el-input__icon {
        color: #00f3ff;
      }
    }
  }

  .search-warning-tag {
    font-size: 12px;
  }
}

.sort-list-wrapper {
  flex: 1;
  overflow: hidden;
  background: rgba(8, 20, 39, 0.8);
  border: 1px solid rgba(0, 243, 255, 0.15);
  border-radius: 6px;
}

.list-scroll-area {
  height: 100%;
  overflow-y: auto;
  padding: 8px;

  /* 滚动条细化，符合暗色主题 */
  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-thumb {
    background: rgba(0, 243, 255, 0.25);
    border-radius: 3px;
    &:hover {
      background: rgba(0, 243, 255, 0.5);
    }
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
}

.sort-item-row {
  display: flex;
  align-items: center;
  padding: 10px 14px;
  margin-bottom: 8px;
  background: rgba(16, 38, 67, 0.45);
  border: 1px solid rgba(0, 243, 255, 0.1);
  border-radius: 6px;
  transition: all 0.3s ease;

  &:hover {
    background: rgba(16, 38, 67, 0.85);
    border-color: rgba(0, 243, 255, 0.4);
    box-shadow: 0 2px 10px rgba(0, 243, 255, 0.15);
  }

  &.dragging {
    opacity: 0.45;
    border: 1px dashed #00f3ff;
    background: rgba(0, 243, 255, 0.15);
  }

  &.is-shielded {
    opacity: 0.6;
    background: rgba(22, 28, 36, 0.4);
    border-color: rgba(245, 108, 108, 0.25);

    &:hover {
      border-color: rgba(245, 108, 108, 0.5);
      box-shadow: 0 2px 10px rgba(245, 108, 108, 0.15);
    }
    
    .scada-name {
      text-decoration: line-through;
      color: rgba(255, 255, 255, 0.4);
    }
    .scada-desc {
      color: rgba(255, 255, 255, 0.3);
    }
  }
}

.drag-handle-cell {
  padding: 6px;
  margin-right: 8px;
  cursor: grab;
  display: flex;
  align-items: center;
  color: rgba(0, 243, 255, 0.6);
  transition: color 0.3s;

  &:hover:not(.disabled) {
    color: #00f3ff;
  }

  &.disabled {
    cursor: not-allowed;
    color: rgba(255, 255, 255, 0.2);
  }

  .handle-icon {
    font-size: 16px;
  }
  .handle-icon-disabled {
    font-size: 14px;
  }
}

.item-index-input-wrapper {
  margin-right: 16px;
  width: 52px;

  .index-num-input {
    :deep(.el-input__wrapper) {
      background-color: rgba(10, 27, 51, 0.8) !important;
      border: 1px solid rgba(0, 243, 255, 0.2) !important;
      box-shadow: none !important;
      padding: 0 4px;

      &.is-focus, &:hover {
        border-color: #00f3ff !important;
      }

      .el-input__inner {
        text-align: center;
        font-weight: bold;
        color: #00f3ff !important;
        /* 隐藏输入框滚轮/加减的原生微调箭头 */
        &::-webkit-outer-spin-button,
        &::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
      }
    }
  }
}

.scada-info-cell {
  flex: 1;
  min-width: 0;

  .scada-title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 3px;

    .scada-name {
      font-size: 14px;
      font-weight: 500;
      color: #ffffff;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    
    .screen-tag {
      font-size: 11px;
      height: 18px;
      line-height: 16px;
      padding: 0 4px;
    }
  }

  .scada-desc {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.5);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &.empty {
      color: rgba(255, 255, 255, 0.3);
      font-style: italic;
    }
  }
}

.scada-action-cell {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-left: 16px;

  .position-adjust-group {
    .el-button {
      background-color: rgba(10, 27, 51, 0.6) !important;
      border: 1px solid rgba(0, 243, 255, 0.2) !important;
      color: rgba(0, 243, 255, 0.8) !important;
      
      &:hover {
        background-color: rgba(0, 243, 255, 0.15) !important;
        border-color: #00f3ff !important;
        color: #ffffff !important;
      }
    }
  }

  .shield-switch-box {
    width: 60px;
    display: flex;
    align-items: center;
  }

  .phase-select-box,
  .category-select-box {
    display: flex;
    align-items: center;

    :deep(.el-radio-button__inner) {
      background-color: rgba(10, 27, 51, 0.6) !important;
      border-color: rgba(0, 243, 255, 0.25) !important;
      color: rgba(0, 243, 255, 0.8) !important;
      box-shadow: none !important;
    }
    :deep(.el-radio-button__original-radio:checked + .el-radio-button__inner) {
      background-color: rgba(0, 243, 255, 0.18) !important;
      border-color: #00f3ff !important;
      color: #ffffff !important;
      box-shadow: -1px 0 0 0 #00f3ff !important;
    }
  }
}

.empty-list-placeholder {
  padding: 64px 0;
  
  :deep(.el-empty__description) {
    p {
      color: rgba(255, 255, 255, 0.4);
    }
  }
}

.dialog-footer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;

  .reset-btn-left {
    margin-right: auto;
  }

  .el-button:not(.el-button--primary):not(.el-button--danger) {
    background-color: rgba(10, 27, 51, 0.6) !important;
    border: 1px solid rgba(255, 255, 255, 0.15) !important;
    color: rgba(255, 255, 255, 0.8) !important;

    &:hover {
      background-color: rgba(255, 255, 255, 0.1) !important;
      border-color: rgba(255, 255, 255, 0.4) !important;
      color: #fff !important;
    }
  }
}
</style>
