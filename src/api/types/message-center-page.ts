/**
 * 消息中心页面 - 类型定义
 * 对接 jeecg-boot 标准消息模块
 */

// ==================== 消息管理 ====================

export interface SysMessage {
  id: string
  esTitle: string
  esContent: string
  esReceiver: string
  esSendNum: number
  esSendStatus: string
  esSendStatus_dictText: string
  esSendTime: string
  esType: string
  esType_dictText: string
  esParam: string
  esResult: string
  remark: string
}

export interface SysMessageQuery {
  esTitle?: string
  esContent?: string
  esReceiver?: string
  pageNo: number
  pageSize: number
}

// ==================== 模板管理 ====================

export interface SysMessageTemplate {
  id: string
  templateCode: string
  templateName: string
  templateContent: string
  templateType: string // 1=文本, 2=富文本
  useStatus: string // 1=使用中, 0=未使用
}

export interface SysMessageTemplateQuery {
  templateCode?: string
  templateContent?: string
  templateName?: string
  templateType?: string
  pageNo: number
  pageSize: number
}

export interface SendTestMessageParams {
  templateCode?: string
  testData?: string
  msgType?: string
  receiver?: string
}

// ==================== 我的消息 ====================

export interface MyMessage {
  id: string
  anntId: string
  titile: string
  msgContent: string
  msgCategory: string // 1=通知公告, 2=系统消息
  sender: string
  sendTime: string
  priority: string // L=低, M=中, H=高
  readFlag: string // 0=未读, 1=已读
  openType: string | null
  openPage: string | null
  busId: string | null
}

export interface MyMessageQuery {
  titile?: string
  sender?: string
  pageNo: number
  pageSize: number
}

// ==================== 通用分页响应 ====================

export interface PageResult<T> {
  records: T[]
  total: number
  size: number
  current: number
  pages: number
}
