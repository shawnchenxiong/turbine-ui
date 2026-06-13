/* eslint-disable */
/**
 * 自定义 WebSocket 封装类
 * 
 * 功能特性：
 * - 自动重连机制（带指数退避策略，避免连接风暴）
 * - 心跳保活
 * - 回调事件管理
 */
export default class CustomWebSocket {
    constructor(url, protocols) {
        this.url = url;
        this.socket = null;
        this.connected = false;
        this.protocols = protocols ? protocols : null;
        this.reconnectInterval = 5000; // 基础重连间隔时间，单位：毫秒
        this.maxReconnectInterval = 60000; // 最大重连间隔时间，单位：毫秒（指数退避上限）
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 10; // 最大重连次数（0 表示无限重连，建议设置有限值避免资源耗尽）
        this.onOpenCallbacks = [];
        this.onMessageCallbacks = [];
        this.onCloseCallbacks = [];
        this.onErrorCallbacks = [];
        this.heartbeat_timer = null;
        this.reconnect_timer = null; // 重连定时器句柄，防止重复触发
        this.active_close = false;
    }

    connect() {
        this.socket = this.protocols ? new WebSocket(this.url, this.protocols) : new WebSocket(this.url);

        this.socket.onopen = (event) => {
            this.connected = true;
            this.reconnectAttempts = 0;
            this.onOpenCallbacks.forEach(callback => callback(event));
            this.heartbeat();
        };

        this.socket.onmessage = (event) => {
            this.onMessageCallbacks.forEach(callback => callback(event.data));
        };

        this.socket.onclose = (event) => {
            this.connected = false;
            if (event.code !== 4000) {
                this.onCloseCallbacks.forEach(callback => callback(event));
                clearInterval(this.heartbeat_timer);
                if (this.active_close) {
                    // 手动关闭，不重连
                } else {
                    this.reconnect();
                }
            }
        };

        // 注意：WebSocket 连接失败时 onerror 和 onclose 都会被触发，
        // 重连逻辑统一由 onclose 处理，onerror 仅负责日志和回调通知，
        // 避免双重重连导致连接数雪崩（Insufficient resources）。
        this.socket.onerror = (error) => {
            this.connected = false;
            console.error('WebSocket error:', error);
            this.onErrorCallbacks.forEach(callback => callback(error));
            clearInterval(this.heartbeat_timer);
            // 不在此处调用 reconnect()，由 onclose 统一处理
        };
    }

    heartbeat() {
        if (this.heartbeat_timer) {
            clearInterval(this.heartbeat_timer);
        }
        this.heartbeat_timer = setInterval(() => {
            if (this.socket && this.socket.readyState === WebSocket.OPEN) {
                this.socket.send('heartbeat');
            }
        }, 10000);
    }

    reconnect() {
        // 防止重复触发重连（onerror + onclose 可能短时间内连续调用）
        if (this.reconnect_timer) {
            return;
        }
        this.active_close = false;
        if (this.socket) {
            this.active_close = true;
            try {
                this.socket.close(4000, '用户断开连接');
            } catch (e) { /* ignore */ }
            this.socket = null;
        }
        if (this.reconnectAttempts < this.maxReconnectAttempts || this.maxReconnectAttempts === 0) {
            // 指数退避策略：每次重连间隔翻倍，但不超过 maxReconnectInterval
            var delay = Math.min(
                this.reconnectInterval * Math.pow(2, this.reconnectAttempts),
                this.maxReconnectInterval
            );
            console.log('[CustomWebSocket] 第' + (this.reconnectAttempts + 1) + '次重连，' + (delay / 1000) + '秒后执行，URL: ' + this.url);
            this.reconnect_timer = setTimeout(() => {
                this.reconnect_timer = null;
                this.connect();
                this.reconnectAttempts++;
            }, delay);
        } else {
            console.warn('[CustomWebSocket] 已达到最大重连次数(' + this.maxReconnectAttempts + ')，停止重连，URL: ' + this.url);
        }
    }

    publish(message) {
        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(message);
        } else {
            console.error('WebSocket is not open');
        }
    }

    close() {
        clearInterval(this.heartbeat_timer);
        // 清除重连定时器，防止关闭后仍触发重连
        if (this.reconnect_timer) {
            clearTimeout(this.reconnect_timer);
            this.reconnect_timer = null;
        }
        this.active_close = true;
        if (this.socket) {
            try {
                this.socket.close();
            } catch (e) { /* ignore */ }
        }
        // 清空回调数组，释放闭包中引用的外部对象
        this.onOpenCallbacks = [];
        this.onMessageCallbacks = [];
        this.onCloseCallbacks = [];
        this.onErrorCallbacks = [];
    }

    onOpen(callback) {
        this.onOpenCallbacks.push(callback);
    }

    onMessage(callback) {
        this.onMessageCallbacks.push(callback);
    }

    onClose(callback) {
        this.onCloseCallbacks.push(callback);
    }

    onError(callback) {
        this.onErrorCallbacks.push(callback);
    }
}
