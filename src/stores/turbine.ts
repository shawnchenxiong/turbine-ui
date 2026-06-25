import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * 表示一条控制命令的历史记录接口
 */
export interface CommandLog {
  // 唯一标识符
  id: string
  // 命令下发时间，格式为 yyyy-MM-dd HH:mm:ss
  time: string
  // 命令具体内容描述
  command: string
  // 当前执行状态：pending(已下发/处理中), success(已完成), failed(失败)
  status: 'pending' | 'success' | 'failed'
  // 状态对应的中文文本
  statusText: string
}

/**
 * 风力发电机监测页面的状态管理 Store
 */
export const useTurbineStore = defineStore('turbine', () => {
  // 命令历史记录列表，使用响应式 ref
  const commandHistory = ref<CommandLog[]>([])

  /**
   * 记录并添加一条新命令到历史记录中（最旧的在后，最新的在最前）
   * @param command 命令描述内容
   * @param status 初始状态，默认为 'success'
   * @returns 生成的唯一命令 ID
   */
  const addCommand = (command: string, status: 'pending' | 'success' | 'failed' = 'success'): string => {
    const id = Math.random().toString(36).substring(2, 9)
    const now = new Date()
    
    // 格式化当前时间为 yyyy-MM-dd HH:mm:ss 格式
    const year = now.getFullYear()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const date = String(now.getDate()).padStart(2, '0')
    const hours = String(now.getHours()).padStart(2, '0')
    const minutes = String(now.getMinutes()).padStart(2, '0')
    const seconds = String(now.getSeconds()).padStart(2, '0')
    const timeStr = `${year}-${month}-${date} ${hours}:${minutes}:${seconds}`

    // 翻译状态为中文
    const statusText = status === 'pending' ? '已下发' : status === 'success' ? '已完成' : '失败'

    // 将新日志记录插入到列表首位
    commandHistory.value.unshift({
      id,
      time: timeStr,
      command,
      status,
      statusText,
    })

    return id
  }

  /**
   * 更新指定 ID 的命令状态
   * @param id 命令的唯一 ID
   * @param status 新的执行状态
   */
  const updateCommandStatus = (id: string, status: 'pending' | 'success' | 'failed') => {
    const log = commandHistory.value.find((item) => item.id === id)
    if (log) {
      log.status = status
      log.statusText = status === 'pending' ? '已下发' : status === 'success' ? '已完成' : '失败'
    }
  }

  return {
    commandHistory,
    addCommand,
    updateCommandStatus,
  }
})
