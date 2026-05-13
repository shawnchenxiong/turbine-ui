/**
 * IO 控制面板配置
 *
 * 此配置文件定义了 DI/DO 监控点的映射关系
 * 数据来源：组态编辑器的虚拟变量配置（virvarJson）
 */

export interface IOPointConfig {
  deviceId: number | string  // 数据库中的设备ID（字符串类型，如 "24150937997856"）
  tenantId: string
  mqttId: string | number
  sxDeviceId: number         // 设备ID（用于控制命令）
  points: Record<string, {
    key: string              // 监控点ID
    pointId: number          // 点位ID
  }>
}

/**
 * 默认 IO 配置
 *
 * 注意：实际项目中，这些配置应该从以下来源动态获取：
 * - deviceId: 从设备管理 API 获取（字符串类型，如 "24150937997856"）
 * - tenantId: 从用户登录信息获取
 * - mqttId: 从设备详情 API 获取
 * - sxDeviceId: 从设备详情 API 获取
 * - points: 从组态配置 API 获取（device.virvarJson 或 device.hasUsedPointJson）
 */
export const DEFAULT_IO_CONFIG: IOPointConfig = {
  // 设备ID（从设备管理 API 获取）
  deviceId: '24150937997856', // TODO: 替换为实际的设备ID

  // 租户ID（从用户信息获取）
  tenantId: '888',

  // MQTT网关ID（从设备信息获取）
  mqttId: '',

  // 设备ID（用于控制命令）
  sxDeviceId: 1524, // TODO: 替换为实际的设备ID

  // 监控点映射表
  // 格式：点位名称 => { key: 完整的监控点ID, pointId: 点位ID }
  // 监控点ID格式：t_{deviceId}_deviceId_{pointName}
  points: {
    // DI 输入点（Digital Input）
    DI0: { key: 't_b5928122fe01137e_deviceId_DI0', pointId: 12598 }, // address="0", name="开关0"
    DI1: { key: 't_b5928122fe01137e_deviceId_DI1', pointId: 12604 }, // address="1", name="开关1"
    DI2: { key: 't_b5928122fe01137e_deviceId_DI2', pointId: 12603 }, // address="2", name="开关2"
    DI3: { key: 't_b5928122fe01137e_deviceId_DI3', pointId: 12601 }, // address="3", name="开关3"
    DI4: { key: 't_b5928122fe01137e_deviceId_DI4', pointId: 18234 }, // address="4", name="开关4"
    DI5: { key: 't_b5928122fe01137e_deviceId_DI5', pointId: 18235 }, // address="5", name="DI5"
    DI6: { key: 't_b5928122fe01137e_deviceId_DI6', pointId: 18236 }, // address="6", name="DI6"
    DI7: { key: 't_b5928122fe01137e_deviceId_DI7', pointId: 18237 }, // address="7", name="DI7"

    // DO 输出点（Digital Output）
    DO0: { key: 't_b5928122fe01137e_deviceId_DO0', pointId: 12610 }, // address="0", name="DO0"
    DO1: { key: 't_b5928122fe01137e_deviceId_DO1', pointId: 12611 }, // address="1", name="DO1"
    DO2: { key: 't_b5928122fe01137e_deviceId_DO2', pointId: 12617 }, // address="2", name="DO2"
    DO3: { key: 't_b5928122fe01137e_deviceId_DO3', pointId: 18240 }, // address="3", name="DO3"
    DO4: { key: 't_b5928122fe01137e_deviceId_DO4', pointId: 18238 }, // address="4", name="DO4"
    DO5: { key: 't_b5928122fe01137e_deviceId_DO5', pointId: 18239 }, // address="5", name="DO5"
    DO6: { key: 't_b5928122fe01137e_deviceId_DO6', pointId: 18241 }, // address="6", name="DO6"
    DO7: { key: 't_b5928122fe01137e_deviceId_DO7', pointId: 12616 }, // address="7", name="DO7"
  }
}

/**
 * 从组态配置中解析 IO 点位
 *
 * @param virvarJson - 组态编辑器的虚拟变量配置 JSON 字符串
 * @returns 解析后的点位映射表
 */
export function parseIOPointsFromVirvar(virvarJson: string): Record<string, string> {
  try {
    const virvarArr = JSON.parse(virvarJson)
    const points: Record<string, string> = {}

    virvarArr.forEach((item: any) => {
      if (item && item.points && Array.isArray(item.points)) {
        item.points.forEach((pointId: string) => {
          // 从完整的点位ID中提取点位名称
          // 例如：t_b5928122fe01137e_deviceId_DI0 => DI0
          const match = pointId.match(/_([A-Z]+\d+)$/)
          if (match) {
            const pointName = match[1]
            points[pointName] = pointId
          }
        })
      }
    })

    return points
  } catch (error) {
    console.error('[IO-Config] 解析虚拟变量配置失败:', error)
    return {}
  }
}

/**
 * 从完整的监控点ID中提取设备标识符
 *
 * @param pointId - 完整的点位ID，例如：t_b5928122fe01137e_deviceId_DI0
 * @returns 设备标识符，例如：b5928122fe01137e
 *
 * 注意：这个标识符不是数据库中的设备ID（数字类型），
 * 而是用于构建监控点ID的字符串标识符。
 * 数据库中的设备ID需要通过设备管理API查询获取。
 */
export function extractDeviceIdFromPoint(pointId: string): string {
  const match = pointId.match(/^t_([^_]+)_/)
  return match ? match[1] : ''
}

/**
 * 根据设备标识符查找数据库中的设备ID
 *
 * 使用场景：
 * 1. 从组态配置的 points 中提取设备标识符（如 "b5928122fe01137e"）
 * 2. 调用此函数从设备列表中查找匹配的设备
 * 3. 获取数据库中的数字类型设备ID，用于 pushDistribution API
 *
 * @param deviceIdentifier - 设备标识符（从 points 中提取）
 * @param devices - 设备列表（从 listDevice API 获取）
 * @returns 数据库中的设备ID（数字类型），未找到返回 null
 */
export function findDeviceIdByIdentifier(
  deviceIdentifier: string,
  devices: any[]
): number | null {
  const device = devices.find((d: any) =>
    d.snSerial?.includes(deviceIdentifier) ||
    d.sn?.includes(deviceIdentifier) ||
    d.stationKey?.includes(deviceIdentifier)
  )
  return device ? device.id : null
}
