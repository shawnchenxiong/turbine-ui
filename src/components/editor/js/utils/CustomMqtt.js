/* eslint-disable */
/**
 * 自定义 MQTT 封装类
 * 
 * 功能特性：
 * - 自动重连机制（依赖 mqtt.js 库内置重连，带最大重连次数限制）
 * - 主题订阅管理
 * - 回调事件管理
 * 
 * 符合 Google 编程规范，并包含中文注释。
 */
import { mxUtils } from "../../core/mxgraph";
import mqtt from '../utils/mqtt';

export default class CustomMqtt {
    /**
     * 构造函数，初始化配置参数和事件监听回调队列
     * @param {Object} options MQTT 配置选项，包含 url, clientId, username, password 等
     */
    constructor(options) {
        this.client = null;
        this.options = options;
        this.connected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 10; // 最大重连次数，超过后停止重连，防止后台连接无限消耗资源
        this.onOpenCallbacks = [];
        this.onMessageCallbacks = [];
        this.onCloseCallbacks = [];
        this.onErrorCallbacks = [];
    }

    /**
     * 建立 MQTT 连接，并注册各项事件处理器
     */
    connect() {
        // 如果已有客户端实例，先彻底关闭，避免创建多个重复连接
        if (this.client) {
            try { 
                this.client.end(true); 
            } catch (e) { 
                /* ignore */ 
            }
            this.client = null;
        }

        this.client = mqtt.connect(this.options.mqttUrl, {
            clean: true,
            connectTimeout: 4000,
            // mqtt.js 库内置重连机制，每 5 秒自动触发一次重连
            reconnectPeriod: 5000,
            clientId: this.options.mqttClientId,
            username: this.options.mqttUsername,
            password: this.options.mqttPassword,
        });

        // 监听连接成功事件
        this.client.on('connect', (event) => {
            this.connected = true;
            this.reconnectAttempts = 0; // 连接成功后重置重连计数
            this.onOpenCallbacks.forEach(callback => callback(event));
        });

        // 监听消息推送事件
        this.client.on('message', (topic, message) => {
            this.onMessageCallbacks.forEach(callback => callback(topic, message.toString()));
        });

        // 监听 mqtt.js 库内置重连事件，记录重连次数并在超过限制后主动断开
        this.client.on('reconnect', () => {
            this.reconnectAttempts++;
            console.log('[CustomMqtt] 第' + this.reconnectAttempts + '次重连，URL: ' + this.options.mqttUrl);
            if (this.maxReconnectAttempts > 0 && this.reconnectAttempts >= this.maxReconnectAttempts) {
                console.warn('[CustomMqtt] 已达到最大重连次数(' + this.maxReconnectAttempts + ')，停止重连');
                this.client.end(true);
            }
        });

        // 注意：不在 error 事件中手动调用 reconnect()，
        // 因为 mqtt.js 库已通过 reconnectPeriod 自动处理重连，
        // 手动再调用 connect() 会创建新的客户端实例，导致连接数翻倍。
        this.client.on('error', (error) => {
            console.error('[CustomMqtt] MQTT error:', error);
            this.connected = false;
            this.onErrorCallbacks.forEach(callback => callback(error));
        });

        // 监听连接关闭事件
        this.client.on('close', (event) => {
            this.connected = false;
            this.onCloseCallbacks.forEach(callback => callback(event));
        });
    }

    /**
     * 已废弃：重连逻辑统一由 mqtt.js 库内置的 reconnectPeriod 处理，
     * 通过 reconnect 事件监听重连次数，超过限制后主动 end()。
     * 不再手动调用 connect() 创建新实例，避免连接数雪崩。
     */
    reconnect() {
        // 保留接口兼容性，但不再执行实际重连操作
        console.warn('[CustomMqtt] reconnect() 已废弃，重连由 mqtt.js 库自动处理');
    }

    /**
     * 发布 MQTT 消息
     * @param {string} topic 发布主题
     * @param {string|Buffer} message 消息体内容
     */
    publish(topic, message) {
        if (this.connected) {
            this.client.publish(topic, message);
        } else {
            console.error('MQTT publish error: Not connected');
        }
    }

    /**
     * 订阅 MQTT 主题
     * @param {string} topic 订阅主题
     * @param {Function} callBack 订阅成功或失败的回调函数
     */
    subscribe(topic, callBack) {
        if (this.connected) {
            this.client.subscribe(topic, callBack);
        } else {
            console.error('MQTT subscribe error: Not connected');
        }
    }

    /**
     * 取消订阅 MQTT 主题
     * @param {string} topic 取消订阅的主题
     */
    unsubscribe(topic) {
        if (this.connected) {
            this.client.unsubscribe(topic);
        } else {
            console.error('MQTT unsubscribe error: Not connected');
        }
    }

    /**
     * 彻底关闭客户端并释放相关资源句柄
     */
    close() {
        // 无论 connected 状态如何，都应关闭底层 mqtt.js 客户端
        // 修复：旧代码只在 connected=true 时才关闭，
        // 导致连接失败时旧客户端泄漏、残留重连定时器继续运行
        if (this.client) {
            try {
                this.client.end(true);
            } catch (e) { 
                /* ignore */ 
            }
            this.client = null;
        }
        this.connected = false;
    }

    /**
     * 注册连接开启时的回调
     * @param {Function} callback 
     */
    onOpen(callback) {
        this.onOpenCallbacks.push(callback);
    }

    /**
     * 注册收到消息时的回调
     * @param {Function} callback 
     */
    onMessage(callback) {
        this.onMessageCallbacks.push(callback);
    }

    /**
     * 注册连接关闭时的回调
     * @param {Function} callback 
     */
    onClose(callback) {
        this.onCloseCallbacks.push(callback);
    }

    /**
     * 注册连接发生错误时的回调
     * @param {Function} callback 
     */
    onError(callback) {
        this.onErrorCallbacks.push(callback);
    }
}
