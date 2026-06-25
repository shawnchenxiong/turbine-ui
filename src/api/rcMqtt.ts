/**
 * RC-MQTT 组态实时数据通道
 *
 * 回显协议（依据能正常回显的原项目 HAR 实测）：
 * - 连接 ${VITE_APP_RC_MQTT_URL}（wss://zt.ccswkj.cn/mqtt），username/password 来自 env
 *   （VITE_APP_RC_MQTT_USERNAME / VITE_APP_RC_MQTT_PASSWORD）
 * - 订阅主题：rc/{deviceId}/realtime（deviceId 即 ioConfig.deviceId，如 24150937997856）
 * - 服务端推送 JSON：{ "<pointKey>": <value>, ... }
 *   例如 { "t_b5928122fe01137e_deviceId_DI5": 0, "t_b5928122fe01137e_deviceId_DO3": 1 }
 *   key 为完整监控点 key，value 为点位值（DI/DO 为 0/1）。
 *
 * 注：sxDeviceData WebSocket 在该后端不推数据（HAR 中订阅后 0 帧），DI/DO 回显实际走 MQTT。
 *
 * 复用编辑器已打包的 mqtt.js（src/components/editor/js/utils/mqtt.js），其仅依赖独立的
 * core/chunk（esbuild CommonJS 互操作 helper），无编辑器图形耦合，故可直接复用，避免新增依赖。
 */
import mqtt from '@/components/editor/js/utils/mqtt'

/** 一帧合并后的「pointKey → 数值」记录 */
export type RcDataRecord = Record<string, number | string | boolean>

/** 连接状态 */
export type RcConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error'

/** 数据回调 */
export type RcDataCallback = (record: RcDataRecord) => void

/** 状态变化回调 */
export type RcStateCallback = (state: RcConnectionState) => void

/**
 * RC-MQTT 客户端
 *
 * 用法：
 *   const client = new RcMqtt(deviceId, onData, onState)
 *   client.connect()
 *   // ...
 *   client.disconnect()
 */
export class RcMqtt {
  /** 设备ID（用于构造订阅主题 rc/{deviceId}/realtime） */
  private deviceId: string
  /** 数据回调 */
  private onData: RcDataCallback
  /** 状态回调 */
  private onState?: RcStateCallback
  /** mqtt.js 客户端实例 */
  private client: any = null
  /** 是否由用户主动关闭 */
  private manualClose = false

  constructor(deviceId: string, onData: RcDataCallback, onState?: RcStateCallback) {
    this.deviceId = deviceId
    this.onData = onData
    this.onState = onState
  }

  /** 建立 MQTT 连接并订阅 */
  connect(): void {
    const url = import.meta.env.VITE_APP_RC_MQTT_URL || ''
    const username = import.meta.env.VITE_APP_RC_MQTT_USERNAME || ''
    const password = import.meta.env.VITE_APP_RC_MQTT_PASSWORD || ''
    if (!url) {
      console.warn('[RcMqtt] 未配置 VITE_APP_RC_MQTT_URL，跳过连接')
      return
    }

    const topic = `rc/${this.deviceId}/realtime`
    this.manualClose = false
    this._setState('connecting')
    console.log('[RcMqtt] 连接:', url, '订阅:', topic)

    this.client = mqtt.connect(url, {
      clean: true,
      connectTimeout: 4000,
      // mqtt.js 内置重连，每 5s 一次
      reconnectPeriod: 5000,
      keepalive: 60,
      clientId: `rc_preview_${this.deviceId}_${Math.random().toString(16).slice(2, 10)}`,
      username,
      password,
    })

    this.client.on('connect', () => {
      console.log('[RcMqtt] 连接成功，订阅:', topic)
      this._setState('connected')
      this.client.subscribe(topic, (err: any) => {
        if (err) {
          console.error('[RcMqtt] 订阅失败:', err)
        }
      })
    })

    this.client.on('message', (_topic: string, message: { toString: () => string }) => {
      try {
        const obj = JSON.parse(message.toString())
        if (obj && typeof obj === 'object') {
          this.onData(obj)
        }
      } catch (error) {
        console.error('[RcMqtt] 解析消息失败:', error)
      }
    })

    this.client.on('error', (error: any) => {
      console.error('[RcMqtt] 连接错误:', error)
      this._setState('error')
    })

    this.client.on('close', () => {
      if (!this.manualClose) {
        this._setState('disconnected')
      }
    })
  }

  /** 断开连接 */
  disconnect(): void {
    this.manualClose = true
    if (this.client) {
      try {
        this.client.end(true)
      } catch (error) {
        console.error('[RcMqtt] 断开失败:', error)
      }
      this.client = null
    }
    this._setState('disconnected')
  }

  private _setState(state: RcConnectionState): void {
    this.onState?.(state)
  }
}
