/**
 * DeviceMonitorLayout 组件的模块级共享状态。
 *
 * 该文件作为独立模块存在，在 Vue 模块系统中只初始化一次。
 * 所有 DeviceMonitorLayout 实例（包括路由切换后重新挂载的实例）
 * 共享同一份 `shared` 对象，从而避免：
 *   - 切换趋势分析子页面时左侧面板被意外收起
 *   - 每次进入页面都需要手动展开菜单树
 */
import { reactive } from 'vue'

/** 全局共享的面板收起/展开状态 */
export const shared = reactive({
  /** false = 展开（默认）；true = 收起 */
  isCollapsed: false,
})
