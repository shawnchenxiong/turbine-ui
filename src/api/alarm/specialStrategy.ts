/**
 * 告警规则 API
 * - /warn/* 接口：对接 jeecg-boot 告警规则 CRUD
 * - /device/*、/sxNoticeConfig/* 接口：设备选择、节点查询、联系人
 * - /api/operation-logs/* 级联下拉：旧版监控页面使用（保留兼容）
 */

import request from '@/utils/request'
import type {
  GetStrategyListParams,
  GetStrategyListResponse,
  AlarmRuleRaw,
  AlarmStrategyRow,
  StrategyFormData,
  StrategyDetailResponse,
  DeviceOption,
  MonitorNodeOption,
  ContactOption,
} from '@/api/types/alarm/specialStrategy'

// ==================== 告警级别转换 ====================

function convertLevel(level: number): string {
  switch (level) {
    case 0: return '低低报警'
    case 1: return '低报警'
    case 2: return '高报警'
    case 3: return '高高报警'
    default: return String(level)
  }
}

function convertRawToRow(raw: AlarmRuleRaw): AlarmStrategyRow {
  return {
    id: raw.id,
    content: raw.content,
    snSerial: raw.snSerial || '',
    dataType: raw.dataType || '',
    address: raw.address || '',
    duration: raw.duration || '',
    level: convertLevel(raw.level),
    categorize: raw.categorize || '',
    suggest: raw.suggest || '',
    isEnabled: raw.isEnabled,
  }
}

// ==================== /warn/* 接口 ====================

/**
 * 获取告警规则列表 GET /warn/list
 */
export async function getStrategyList(
  params: GetStrategyListParams
): Promise<GetStrategyListResponse> {
  const response = await request.get<any>('/warn/list', {
    params: {
      page: params.page,
      pageSize: params.pageSize,
    },
  })

  const list = (response.data || []).map(convertRawToRow)
  return {
    list,
    total: response.total || 0,
  }
}

/**
 * 获取规则详情 GET /warn/findRuleById
 */
export async function getStrategyDetail(id: string | number): Promise<StrategyFormData> {
  const response = await request.get<StrategyDetailResponse>('/warn/findRuleById', {
    params: { id },
  })
  return response.data
}

/**
 * 添加规则 POST /warn/add
 */
export async function addStrategy(params: StrategyFormData): Promise<void> {
  const response = await request.post<any>('/warn/add', params)
  if (response.code !== 200) {
    throw new Error(response.message || '添加规则失败')
  }
}

/**
 * 编辑规则 PUT /warn/edit
 */
export async function editStrategy(params: StrategyFormData): Promise<void> {
  const response = await request.put<any>('/warn/edit', params)
  if (response.code !== 200) {
    throw new Error(response.message || '编辑规则失败')
  }
}

/**
 * 删除规则 DELETE /warn/delete
 */
export async function deletePolicy(id: string | number): Promise<void> {
  const response = await request.delete<any>('/warn/delete', {
    params: { id },
  })
  if (response.code !== 200) {
    throw new Error(response.message || '删除规则失败')
  }
}

/**
 * 启用/停用规则（通过查询详情 + 编辑接口切换 isEnabled）
 */
export async function enablePolicy(id: string | number): Promise<void> {
  const detail = await getStrategyDetail(id)
  detail.isEnabled = 1
  await editStrategy(detail)
}

export async function deactivatePolicy(id: string | number): Promise<void> {
  const detail = await getStrategyDetail(id)
  detail.isEnabled = 0
  await editStrategy(detail)
}

// ==================== 设备 & 节点 & 联系人 ====================

/**
 * 获取设备选择列表 POST /device/deviceSelection
 */
export async function getDeviceSelection(): Promise<DeviceOption[]> {
  const response = await request.post<any>('/device/deviceSelection')
  return response.result || response.data || []
}

/**
 * 根据设备ID获取节点/监控点列表 GET /device/queryByDeviceId
 */
export async function getMonitorNodes(deviceId: string | number): Promise<MonitorNodeOption[]> {
  const response = await request.get<any>('/device/queryByDeviceId', {
    params: { deviceId },
  })
  return response.result || response.data || []
}

/**
 * 获取当前租户的告警通知联系人 GET /sxNoticeConfig/sxNoticeConfig/queryByTenantId
 */
export async function getContacts(tenantId: string | number): Promise<ContactOption[]> {
  const response = await request.get<any>('/sxNoticeConfig/sxNoticeConfig/queryByTenantId', {
    params: { tenantId },
  })
  return response.result || response.data || []
}

// ==================== 旧版级联下拉接口（监控页面使用，保留兼容）====================

export interface CascadeOption {
  value: string | number
  name: string
  [key: string]: any
}

export async function getFactoryOptions(): Promise<CascadeOption[]> {
  const response = await request.get<any>('/api/operation-logs/factory')
  if (response.success || response.code === 200 || response.code === 0) {
    return response.result || response.data || []
  }
  throw new Error(response.message || '获取厂站列表失败')
}

export async function getUnitOptions(factoryId: string | number): Promise<CascadeOption[]> {
  if (!factoryId) return []
  const response = await request.get<any>('/api/operation-logs/unit', { params: { factoryId } })
  if (response.success || response.code === 200 || response.code === 0) {
    return response.result || response.data || []
  }
  throw new Error(response.message || '获取机组列表失败')
}

export async function getDeviceOptions(unitId: string | number): Promise<CascadeOption[]> {
  if (!unitId) return []
  const response = await request.get<any>('/api/operation-logs/device', { params: { unitId } })
  if (response.success || response.code === 200 || response.code === 0) {
    return response.result || response.data || []
  }
  throw new Error(response.message || '获取设备列表失败')
}

export async function getMonitorOptions(deviceId: string | number): Promise<CascadeOption[]> {
  if (!deviceId) return []
  const response = await request.get<any>('/api/operation-logs/monitor', { params: { deviceId } })
  if (response.success || response.code === 200 || response.code === 0) {
    return response.result || response.data || []
  }
  throw new Error(response.message || '获取点位列表失败')
}
