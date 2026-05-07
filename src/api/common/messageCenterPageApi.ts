/**
 * 消息中心页面 API
 * 对接 jeecg-boot 标准消息模块
 */

import { request } from '@/utils/request'
import type {
  SysMessage,
  SysMessageQuery,
  SysMessageTemplate,
  SysMessageTemplateQuery,
  SendTestMessageParams,
  MyMessage,
  MyMessageQuery,
  PageResult,
} from '../types/message-center-page'

// ==================== 消息管理 ====================

export async function getMessageManageList(params: SysMessageQuery): Promise<PageResult<SysMessage>> {
  const response = await request.get<any>('/sys/message/sysMessage/list', { params })
  return response.result || response.data || { records: [], total: 0, size: params.pageSize, current: params.pageNo, pages: 0 }
}

export async function addMessage(data: Partial<SysMessage>): Promise<boolean> {
  const response = await request.post<any>('/sys/message/sysMessage/add', data)
  return response.success
}

export async function editMessage(data: Partial<SysMessage>): Promise<boolean> {
  const response = await request.put<any>('/sys/message/sysMessage/edit', data)
  return response.success
}

export async function deleteSysMessage(id: string): Promise<boolean> {
  const response = await request.delete<any>('/sys/message/sysMessage/delete', { params: { id } })
  return response.success
}

export async function deleteSysMessageBatch(ids: string): Promise<boolean> {
  const response = await request.delete<any>('/sys/message/sysMessage/deleteBatch', { params: { ids } })
  return response.success
}

// ==================== 模板管理 ====================

export async function getTemplateList(params: SysMessageTemplateQuery): Promise<PageResult<SysMessageTemplate>> {
  const response = await request.get<any>('/sys/message/sysMessageTemplate/list', { params })
  return response.result || response.data || { records: [], total: 0, size: params.pageSize, current: params.pageNo, pages: 0 }
}

export async function addTemplate(data: Partial<SysMessageTemplate>): Promise<boolean> {
  const response = await request.post<any>('/sys/message/sysMessageTemplate/add', data)
  return response.success
}

export async function editTemplate(data: Partial<SysMessageTemplate>): Promise<boolean> {
  const response = await request.put<any>('/sys/message/sysMessageTemplate/edit', data)
  return response.success
}

export async function deleteTemplate(id: string): Promise<boolean> {
  const response = await request.delete<any>('/sys/message/sysMessageTemplate/delete', { params: { id } })
  return response.success
}

export async function updateTemplateStatus(id: string, useStatus: string): Promise<boolean> {
  return editTemplate({ id, useStatus })
}

export async function sendTestMessage(data: SendTestMessageParams): Promise<boolean> {
  const response = await request.post<any>('/sys/message/sysMessageTemplate/sendMsg', data)
  return response.success
}

// ==================== 我的消息 ====================

export async function getMyMessages(params: MyMessageQuery): Promise<PageResult<MyMessage>> {
  const response = await request.get<any>('/sys/sysAnnouncementSend/getMyAnnouncementSend', { params })
  return response.result || response.data || { records: [], total: 0, size: params.pageSize, current: params.pageNo, pages: 0 }
}

export async function markMyMessageRead(anntId: string): Promise<boolean> {
  const response = await request.put<any>('/sys/sysAnnouncementSend/editByAnntIdAndUserId', { anntId })
  return response.success
}

export async function markAllMyMessagesRead(): Promise<boolean> {
  const response = await request.put<any>('/sys/sysAnnouncementSend/readAll')
  return response.success
}
