/**
 * 设备控制 API
 */
import { request } from '@/utils/request'

/**
 * 设备控制消息接口
 */
export interface DeviceControlMessage {
  deviceId: string | number  // 设备ID
  type: 'changePointValue'   // 消息类型
  data: {
    key: string              // 监控点ID，如 "t_b5928122fe01137e_deviceId_DO0"
    value: number | string   // 设定值，如 1 或 0
    pointId: number          // 点位ID
    sxDeviceId: number       // 设备ID
  }
}

/**
 * 上传数据/控制命令
 *
 * 用于向设备下发控制命令，如修改 DO 输出状态
 *
 * @param message - 控制消息对象
 * @returns Promise
 *
 * @example
 * ```typescript
 * await upData({
 *   deviceId: '24150937997856',
 *   type: 'changePointValue',
 *   data: {
 *     key: 't_b5928122fe01137e_deviceId_DO0',
 *     value: 1,
 *     pointId: 12610,
 *     sxDeviceId: 1524
 *   }
 * })
 * ```
 */
export function upData(message: DeviceControlMessage) {
  return request.get('/configuration/device/upData', {
    params: {
      message: JSON.stringify(message)
    }
  })
}

/**
 * 简化的 DO 控制函数
 *
 * @param params - 控制参数
 * @returns Promise
 */
export async function controlDO(params: {
  deviceId: string | number
  pointKey: string      // 监控点ID，如 "t_b5928122fe01137e_deviceId_DO0"
  value: number         // 0 或 1
  pointId: number       // 点位ID
  sxDeviceId: number    // 设备ID
}) {
  const message: DeviceControlMessage = {
    deviceId: params.deviceId,
    type: 'changePointValue',
    data: {
      key: params.pointKey,
      value: params.value,
      pointId: params.pointId,
      sxDeviceId: params.sxDeviceId
    }
  }

  return upData(message)
}
