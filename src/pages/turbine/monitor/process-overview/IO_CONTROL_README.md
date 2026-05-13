# IO 控制面板实现文档

## 概述

IO 控制面板用于实时监控和控制 DI（数字输入）和 DO（数字输出）信号。该组件已从组态编辑器项目移植，并集成了真实的 WebSocket 数据源和控制 API。

## 功能特性

### 1. DI 输入监控（Digital Input）
- **实时状态显示**：通过 WebSocket 实时接收 DI0-DI7 的状态变化
- **可视化指示灯**：绿色发光表示 ON（1），灰色表示 OFF（0）
- **数值显示**：显示当前状态值（0 或 1）

### 2. DO 输出控制（Digital Output）
- **手动控制**：点击按钮切换 DO0-DO7 的状态
- **状态回显**：通过 WebSocket 实时回显实际的 DO 状态
- **命令下发**：使用 `pushDistribution` API 发送控制命令到设备

### 3. 自动重连机制
- WebSocket 连接断开后，5秒后自动尝试重连
- 错误日志记录，便于调试

## 技术架构

### 数据流

```
┌─────────────────────────────────────────────────────────────┐
│                      IO 控制面板                              │
│                                                               │
│  ┌──────────────┐              ┌──────────────┐             │
│  │   DI 监控    │◄─────────────│  WebSocket   │             │
│  │  (只读显示)  │              │   订阅数据    │             │
│  └──────────────┘              └──────────────┘             │
│                                                               │
│  ┌──────────────┐              ┌──────────────┐             │
│  │   DO 控制    │──────────────►│ pushDistribution│          │
│  │  (可操作)    │              │   API 下发    │             │
│  └──────────────┘              └──────────────┘             │
│         │                              │                      │
│         └──────────────┬───────────────┘                     │
│                        │                                      │
│                        ▼                                      │
│              ┌──────────────────┐                            │
│              │  WebSocket 回显  │                            │
│              │   (验证状态)     │                            │
│              └──────────────────┘                            │
└─────────────────────────────────────────────────────────────┘
```

### 核心 API

#### 1. MonitorPointWs（WebSocket 数据订阅）

```typescript
import { MonitorPointWs } from '@/api/monitorPointWs'

// 创建 WebSocket 客户端
const client = new MonitorPointWs(pointValue, tenantId)

// 监听消息
client.onMessage((message) => {
  // message.data: Record<timestamp, value>
  // 取最新的时间戳对应的值
})

// 监听错误
client.onError((error) => {
  console.error('WebSocket 错误:', error)
})

// 监听关闭
client.onClose(() => {
  // 实现重连逻辑
})

// 连接
client.connect()

// 断开
client.disconnect()
```

**WebSocket 地址格式**：
```
ws://{host}/jeecg-boot/websocket/monitorPointData/{pointValue}?tenantId={tenantId}
```

**返回数据格式**：
```json
{
  "monitorId": "t_b5928122fe01137e_deviceId_DI0",
  "data": {
    "1640000000000": 1,
    "1640000001000": 0,
    "1640000002000": 1
  }
}
```

#### 2. pushDistribution（控制命令下发）

```typescript
import { pushDistribution } from '@/api/device/deviceManage'

// 发送控制命令
await pushDistribution({
  deviceId: 'b5928122fe01137e',      // 设备ID
  mqttId: '',                         // MQTT网关ID
  dataDistributionName: 'DO0控制',    // 命令名称
  dataDistributionTopic: 't_b5928122fe01137e_deviceId_DO0', // 监控点ID
  issueCommand: '1'                   // 命令值：'1' = ON, '0' = OFF
})
```

**API 端点**：
```
POST /dataDistribution/push
```

**请求参数**：
```json
{
  "deviceId": "b5928122fe01137e",
  "mqttId": "",
  "dataDistributionName": "DO0控制",
  "dataDistributionTopic": "t_b5928122fe01137e_deviceId_DO0",
  "issueCommand": "1"
}
```

## 配置说明

### 配置文件位置
```
src/pages/turbine/monitor/process-overview/config/ioConfig.ts
```

### 配置结构

```typescript
export interface IOPointConfig {
  deviceId: string    // 设备ID
  tenantId: string    // 租户ID
  mqttId: string      // MQTT网关ID
  points: Record<string, string>  // 监控点映射表
}
```

### 监控点ID格式

```
t_{deviceId}_deviceId_{pointName}
```

**示例**：
- `t_b5928122fe01137e_deviceId_DI0` - DI0 输入点
- `t_b5928122fe01137e_deviceId_DO0` - DO0 输出点

### 配置来源

实际项目中，配置应该从以下来源动态获取：

1. **deviceId**：**重要！** 这是数据库中的设备ID（数字类型），不是 points 中的字符串标识符
   - 从设备管理 API (`listDevice`) 获取设备列表
   - 根据设备的 `snSerial`、`sn` 或 `stationKey` 字段匹配设备
   - 使用匹配设备的 `id` 字段（数字类型）
2. **tenantId**：从用户登录信息获取（`localStorage` 或 Vuex/Pinia）
3. **mqttId**：从设备详情 API 获取
4. **points**：从组态配置 API 获取（`device.virvarJson` 或 `device.hasUsedPointJson`）

### deviceId 说明

**常见错误**：将 points 中的字符串标识符（如 `"b5928122fe01137e"`）直接用作 deviceId

**正确做法**：
1. 从 points 中提取设备标识符：`t_b5928122fe01137e_deviceId_DI0` → `b5928122fe01137e`
2. 调用 `listDevice` API 获取设备列表
3. 在设备列表中查找包含该标识符的设备（通过 `snSerial`、`sn` 或 `stationKey` 匹配）
4. 使用找到的设备的 `id` 字段（数字类型）作为 deviceId

**示例**：
```typescript
import { listDevice } from '@/api/device/deviceManage'
import { extractDeviceIdFromPoint, findDeviceIdByIdentifier } from '../config/ioConfig'

// 1. 从 points 中提取设备标识符
const pointId = 't_b5928122fe01137e_deviceId_DI0'
const deviceIdentifier = extractDeviceIdFromPoint(pointId) // "b5928122fe01137e"

// 2. 获取设备列表
const res = await listDevice({ page: 1, pageSize: 100 })
const devices = res?.result?.records || []

// 3. 查找匹配的设备
const deviceId = findDeviceIdByIdentifier(deviceIdentifier, devices) // 返回数字类型的 ID

// 4. 使用数字类型的 deviceId 调用 pushDistribution
await pushDistribution({
  deviceId: deviceId, // 数字类型，如 123
  mqttId: device.mqttId,
  // ...
})
```

### 从组态配置解析点位

```typescript
import { parseIOPointsFromVirvar } from '../config/ioConfig'

// 从组态编辑器的虚拟变量配置中解析
const virvarJson = '...' // 从 API 获取
const points = parseIOPointsFromVirvar(virvarJson)
```

## 组件使用

### 基本用法

```vue
<template>
  <div class="page-wrapper">
    <TurbineHeader />
    
    <!-- IO 控制面板 -->
    <div class="control-panel-wrapper">
      <IOControlPanel />
    </div>
    
    <!-- 其他内容 -->
  </div>
</template>

<script setup lang="ts">
import IOControlPanel from './components/IOControlPanel.vue'
</script>
```

### 样式定制

组件使用 SCSS 编写样式，支持以下自定义：

- **面板背景**：`background: rgba(10, 25, 41, 0.8)`
- **边框颜色**：`border: 2px solid rgba(0, 212, 255, 0.3)`
- **指示灯颜色**：
  - OFF 状态：灰色 `rgba(100, 100, 100, 0.8)`
  - ON 状态：绿色 `rgba(0, 255, 136, 1)`
- **按钮颜色**：
  - OFF 状态：红色 `linear-gradient(135deg, #ff4444, #cc0000)`
  - ON 状态：绿色 `linear-gradient(135deg, #00ff88, #00cc66)`

## 调试指南

### 启用调试日志

组件已内置详细的控制台日志：

```javascript
console.log('[IO-Panel] 初始化 IO 控制面板')
console.log('[IO-Panel] DI0 WebSocket 已连接')
console.log('[IO-Panel] DO0 控制命令已发送: ON')
```

### 常见问题

#### 1. WebSocket 连接失败

**症状**：控制台显示 `WebSocket 错误` 或 `连接关闭`

**排查步骤**：
1. 检查 `tenantId` 是否正确
2. 检查 `pointValue` 格式是否正确
3. 检查后端 WebSocket 服务是否运行
4. 检查网络连接和防火墙设置

#### 2. 控制命令无响应

**症状**：点击按钮后状态不变化

**排查步骤**：
1. 检查 `deviceId` 和 `mqttId` 是否正确
2. 检查 `pushDistribution` API 是否返回成功
3. 检查设备是否在线
4. 检查 MQTT 网关是否正常工作

#### 3. 状态回显延迟

**症状**：控制命令发送后，状态更新有延迟

**原因**：这是正常现象，因为：
1. 命令需要通过 MQTT 发送到设备
2. 设备执行命令需要时间
3. 状态通过 WebSocket 回传需要时间

**解决方案**：
- 组件已实现乐观更新（立即更新 UI）
- WebSocket 回显会覆盖乐观更新，确保最终一致性

## 性能优化

### 1. WebSocket 连接复用
- 每个监控点使用独立的 WebSocket 连接
- 避免单个连接处理过多数据导致阻塞

### 2. 自动重连机制
- 连接断开后 5 秒自动重连
- 避免频繁重连导致服务器压力

### 3. 内存管理
- 组件卸载时自动清理所有 WebSocket 连接
- 避免内存泄漏

## 扩展建议

### 1. 动态配置加载

```typescript
import { ref, onMounted } from 'vue'
import { getDeviceConfig } from '@/api/device'

const ioConfig = ref(DEFAULT_IO_CONFIG)

onMounted(async () => {
  try {
    const config = await getDeviceConfig(deviceId)
    ioConfig.value = {
      deviceId: config.id,
      tenantId: config.tenantId,
      mqttId: config.mqttId,
      points: parseIOPointsFromVirvar(config.virvarJson)
    }
    initWebSocketConnections()
  } catch (error) {
    console.error('加载配置失败:', error)
  }
})
```

### 2. 批量控制

```typescript
const toggleAllDO = async (state: boolean) => {
  const promises = []
  for (let i = 0; i < 8; i++) {
    promises.push(toggleDO(i, state))
  }
  await Promise.all(promises)
}
```

### 3. 历史数据查询

```typescript
import { getDeviceHistoryData } from '@/api/device/deviceManage'

const loadHistory = async (pointId: string) => {
  const data = await getDeviceHistoryData({
    id: pointId,
    startDate: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    endDate: new Date().toISOString()
  })
  // 绘制历史趋势图
}
```

## 相关文件

- **组件**：`src/pages/turbine/monitor/process-overview/components/IOControlPanel.vue`
- **配置**：`src/pages/turbine/monitor/process-overview/config/ioConfig.ts`
- **页面**：`src/pages/turbine/monitor/process-overview/index.vue`
- **API**：
  - `src/api/monitorPointWs.ts` - WebSocket 数据订阅
  - `src/api/device/deviceManage.ts` - 设备管理和控制命令

## 参考资料

- 组态编辑器源码：`src/components/editor/App.js`
- WebSocket 实现：`src/api/monitorPointWs.ts`
- 设备管理 API：`src/api/device/deviceManage.ts`
