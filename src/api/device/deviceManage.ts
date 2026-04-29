/**
 * 设备管理 API
 */
import { request } from '@/utils/request'

export interface DeviceQueryParams {
  page: number
  pageSize: number
  deviceName?: string
  snSerial?: string
  sn?: string
  online?: number
  active?: number
  alarm?: number
  _t?: number
}

export interface DeviceItem {
  id: string | number
  name: string
  snSerial: string
  sn: string
  factoryName?: string
  unitName?: string
  protocolName?: string
  agreement?: string
  monitorSum?: number
  online?: number
  type?: string
  remark?: string
  responsible?: string
}

/** 设备列表 */
export function listDevice(params: DeviceQueryParams) {
  return request.get('/device/list', { params })
}

/** 通过 ID 获取设备 */
export function findDeviceById(id: string | number) {
  return request.get('/device/findDeviceById', { params: { deviceId: id } })
}

/** 添加设备 */
export function addDevice(data: Partial<DeviceItem>) {
  return request.post('/device/add', data)
}

/** 编辑设备 */
export function editDevice(data: Partial<DeviceItem>) {
  return request.put('/device/edit', data)
}

/** 删除设备 */
export function deleteDevice(id: string | number) {
  return request.delete('/device/delete', { params: { id } })
}

/** 获取节点列表 */
export function getMonitorList(params: { deviceId: string | number; page?: number; pageSize?: number }) {
  return request.get('/device/getMonitorList', { params })
}

/** 添加节点 */
export function addMonitor(data: any) {
  return request.post('/device/addMonitor', data)
}

/** 编辑节点 */
export function editMonitor(data: any) {
  return request.put('/device/editMonitor', data)
}

/** 删除节点 */
export function deleteMonitor(data: { id: string | number }) {
  return request.post('/device/deleteMonitor', data)
}

/** 查询场景（单元）列表 */
export function findUnitByUser() {
  return request.get('/device/findUnitByUser')
}
