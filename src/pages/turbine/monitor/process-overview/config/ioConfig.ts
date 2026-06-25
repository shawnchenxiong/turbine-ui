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
  sxDeviceId: string         // 设备 oldId（组态 bundle sx_devices.json 中该 sx 设备的 oldId UUID，用于控制命令）
  points: Record<string, {
    key: string              // 监控点ID
    pointId: string          // 点位 oldId（组态 bundle sx_devices.json 中该点位的 oldId UUID 字符串）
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

  // 设备 oldId（用于控制命令，取自组态 bundle sx_devices.json 中该 sx 设备 b5928122fe01137e 的 oldId）
  sxDeviceId: '482f982455bf11f1a11300163e148186',

  // 监控点映射表
  // 格式：点位名称 => { key: 完整的监控点ID, pointId: 点位 oldId }
  // - key 监控点ID格式：t_{snSerial}_{sn}_{pointName}，snSerial=b5928122fe01137e、sn=deviceId
  // - pointId 取自 sx_devices.json 中对应点位的 oldId（UUID 字符串），后端 changePointValue 据此分发
  points: {
    // DI 回显点（WS推送数据）— 上方指示灯回显
    DI0: { key: 't_b5928122fe01137e_deviceId_DI0', pointId: '484191ca55bf11f1a11300163e148186' },
    DI1: { key: 't_b5928122fe01137e_deviceId_DI1', pointId: '484192d555bf11f1a11300163e148186' },
    DI2: { key: 't_b5928122fe01137e_deviceId_DI2', pointId: '4841927b55bf11f1a11300163e148186' },
    DI3: { key: 't_b5928122fe01137e_deviceId_DI3', pointId: '4841922355bf11f1a11300163e148186' },
    DI4: { key: 't_b5928122fe01137e_deviceId_DI4', pointId: '484198dd55bf11f1a11300163e148186' },
    DI5: { key: 't_b5928122fe01137e_deviceId_DI5', pointId: '4841993455bf11f1a11300163e148186' },
    DI6: { key: 't_b5928122fe01137e_deviceId_DI6', pointId: '4841998e55bf11f1a11300163e148186' },
    DI7: { key: 't_b5928122fe01137e_deviceId_DI7', pointId: '48419a4a55bf11f1a11300163e148186' },

    // DO 控制点（下发命令）— 下方按钮下发
    DO0: { key: 't_b5928122fe01137e_deviceId_DO0', pointId: '4841961355bf11f1a11300163e148186' },
    DO1: { key: 't_b5928122fe01137e_deviceId_DO1', pointId: '4841966d55bf11f1a11300163e148186' },
    DO2: { key: 't_b5928122fe01137e_deviceId_DO2', pointId: '4841982c55bf11f1a11300163e148186' },
    DO3: { key: 't_b5928122fe01137e_deviceId_DO3', pointId: '48419bff55bf11f1a11300163e148186' },
    DO4: { key: 't_b5928122fe01137e_deviceId_DO4', pointId: '48419b5055bf11f1a11300163e148186' },
    DO5: { key: 't_b5928122fe01137e_deviceId_DO5', pointId: '48419ba955bf11f1a11300163e148186' },
    DO6: { key: 't_b5928122fe01137e_deviceId_DO6', pointId: '4841b6d255bf11f1a11300163e148186' },
    DO7: { key: 't_b5928122fe01137e_deviceId_DO7', pointId: '484197d355bf11f1a11300163e148186' },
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
