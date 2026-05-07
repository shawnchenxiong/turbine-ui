/**
 * 告警规则类型定义 - 对接 jeecg-boot /warn/* 接口
 */

// 告警规则行（API返回的原始数据）
export interface AlarmRuleRaw {
  id: string | number
  content: string           // 告警名称
  deviceId: string | number
  snSerial: string          // SN序列号
  monitorId: string | number
  dataType: string          // 逻辑名称
  address: string           // 地址
  ruleType: number          // 告警类型: 1单数值 2双数值 3高级表达式
  rule: number              // 单数值运算符: 0等于 1大于 2小于 3小于等于 4大于等于
  numerical: string         // 单数值的值
  ruleA?: number            // 双数值第一个运算符
  numericalA?: string       // 双数值第一个的值
  ruleC?: number            // 双数值连接符: 0=or 1=and
  ruleB?: number            // 双数值第二个运算符
  numericalB?: string       // 双数值第二个的值
  ruleExpression?: string   // 高级表达式
  duration: string          // 持续时间(秒)
  level: number             // 告警级别: 0低低 1低 2高 3高高
  categorize: string        // 事件归类
  suggest: string           // 整改建议
  contactList: string       // 告警通知人(JSON数组)
  isScope: string           // 影响范围
  isEnabled: number         // 是否启用: 1启用 0停用
  isAlarmConf: number       // 恢复不消失: 1是 0否
}

// 告警规则行（页面展示用）
export interface AlarmStrategyRow {
  id: string | number
  content: string           // 告警名称
  snSerial: string          // SN序列号
  dataType: string          // 逻辑名称
  address: string           // 地址
  duration: string          // 持续时间
  level: string             // 告警级别显示文本
  categorize: string        // 事件归类
  suggest: string           // 整改建议
  isEnabled: number         // 是否启用
  _loading?: boolean        // 内部loading状态
}

// 列表查询参数
export interface GetStrategyListParams {
  page: number
  pageSize: number
}

// 列表API响应（/warn/list 返回格式）
export interface GetStrategyListApiResponse {
  code: number
  success: boolean
  message: string
  total: number
  data: AlarmRuleRaw[]
}

// 列表响应（转换后的数据）
export interface GetStrategyListResponse {
  list: AlarmStrategyRow[]
  total: number
}

// 添加/编辑规则请求参数
export interface StrategyFormData {
  id?: string | number
  content: string           // 告警名称
  deviceId: string | number | ''
  snSerial?: string         // SN序列号
  monitorId: string | number | ''
  dataType?: string         // 逻辑名称
  address?: string          // 地址
  ruleType: number          // 告警类型: 1单数值 2双数值 3高级表达式
  rule?: number             // 单数值运算符
  numerical?: string        // 单数值的值
  ruleA?: number            // 双数值第一个运算符
  numericalA?: string       // 双数值第一个的值
  ruleC?: number            // 双数值连接符
  ruleB?: number            // 双数值第二个运算符
  numericalB?: string       // 双数值第二个的值
  ruleExpression?: string   // 高级表达式
  duration: string          // 持续时间(秒)
  level: number | ''        // 告警级别
  categorize: string        // 事件归类
  suggest: string           // 整改建议
  contactList?: number[]    // 告警通知人ID数组
  isScope?: string          // 影响范围
  isEnabled?: number        // 是否启用: 1启用 0停用
  isAlarmConf?: number      // 恢复不消失: 1是 0否
}

// 策略详情API响应
export interface StrategyDetailResponse {
  code: number
  success: boolean
  message: string
  data: StrategyFormData
}

// 设备选项
export interface DeviceOption {
  id: string | number
  name: string
  sn?: string
}

// 节点/监控点选项
export interface MonitorNodeOption {
  id: string | number
  name: string
  dataType?: string
  address?: string
}

// 联系人选项
export interface ContactOption {
  id: string | number
  notifier: string          // 手机号或邮箱
  distinction: number       // 1短信 2邮箱
  isEnable: number          // 1启用 2停用
}
