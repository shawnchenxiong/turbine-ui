# 视频播放器集成说明

## 概述

已将 rc-scada 项目中的视频播放组件移植到多能互补场景演示主页（process-overview），支持 FLV、HLS、MP4 等多种格式的视频流播放。

## 组件位置

- **页面**: `src/pages/turbine/monitor/process-overview/index.vue`
- **组件**: `src/pages/turbine/monitor/process-overview/components/VideoPlayer.vue`

## 布局结构

```
┌─────────────────────────────────────────────────────┐
│  TurbineHeader                                      │
├─────────────────────────────────────────────────────┤
│  ┌──────────────────────┐  ┌──────────────────┐   │
│  │  IO 控制面板          │  │  视频播放器       │   │
│  │  (IOControlPanel)    │  │  (VideoPlayer)   │   │
│  └──────────────────────┘  └──────────────────┘   │
├─────────────────────────────────────────────────────┤
│  水坝场景                                           │
├─────────────────────────────────────────────────────┤
│  光伏电站  │  风力发电机                            │
└─────────────────────────────────────────────────────┘
```

## 视频播放器配置

### 当前配置
```vue
<VideoPlayer
  url="https://push.r40mod.top:447/hkhkhk/haikang02.flv"
  :autoplay="true"
  :muted="true"
  :controls="true"
/>
```

### 支持的属性

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `url` | string | - | 视频流地址（必填） |
| `poster` | string | '' | 封面图片 URL |
| `autoplay` | boolean | true | 是否自动播放 |
| `muted` | boolean | true | 是否静音 |
| `controls` | boolean | true | 是否显示控制条 |
| `width` | number/string | '100%' | 播放器宽度 |
| `height` | number/string | '100%' | 播放器高度 |

## 支持的视频格式

### 1. FLV 直播流
```vue
<VideoPlayer url="https://example.com/live.flv" />
<VideoPlayer url="ws://example.com/live.flv" />
<VideoPlayer url="wss://example.com/live.flv" />
```

**特点**：
- 低延迟（1-2秒）
- 适合实时监控
- 自动重连机制

### 2. HLS 流
```vue
<VideoPlayer url="https://example.com/live.m3u8" />
```

**特点**：
- 兼容性好
- 自适应码率
- 延迟较高（5-10秒）

### 3. MP4/WebM 等原生格式
```vue
<VideoPlayer url="https://example.com/video.mp4" />
```

**特点**：
- 浏览器原生支持
- 适合点播场景

## 技术实现

### 核心依赖
- **xgplayer**: 西瓜播放器核心库（v3.0.23）
- **xgplayer-flv**: FLV 格式支持
- **xgplayer-hls**: HLS 格式支持

### 格式自动检测
播放器会根据 URL 自动检测视频格式：
```typescript
const detectFormat = (url: string): string => {
  const u = url.toLowerCase()
  if (u.includes('.flv') || u.startsWith('ws://') || u.startsWith('wss://')) return 'flv'
  if (u.includes('.m3u8')) return 'hls'
  if (/\.(mp4|webm|ogg)$/i.test(url)) return 'mp4'
  return 'flv' // 默认
}
```

### FLV 优化配置
```typescript
config.flv = {
  targetLatency: 1,      // 目标延迟 1 秒
  maxLatency: 2,         // 最大延迟 2 秒
  disconnectTime: 0,     // 断线重连
  fetchOptions: { mode: 'cors' }
}
config.mse = { liveBuffer: 0.2 }  // 直播缓冲 0.2 秒
```

## 样式定制

### 当前样式
```scss
.video-wrapper {
  width: 400px;           // 固定宽度
  height: 300px;          // 固定高度
  border: 2px solid rgba(0, 212, 255, 0.3);
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
  background: #000;
}
```

### 自定义尺寸
如需调整播放器尺寸，修改 `.video-wrapper` 的 `width` 和 `height`：

```scss
.video-wrapper {
  width: 500px;   // 更宽
  height: 375px;  // 更高（保持 4:3 比例）
}
```

或使用响应式布局：
```scss
.video-wrapper {
  flex: 1;              // 自适应宽度
  max-width: 600px;     // 最大宽度
  aspect-ratio: 16/9;   // 保持 16:9 比例
  height: auto;
}
```

## 常见问题

### 1. 视频无法播放
**可能原因**：
- CORS 跨域问题
- 视频流地址不可访问
- 浏览器不支持该格式

**解决方案**：
- 检查浏览器控制台错误信息
- 确认视频流地址可访问
- 尝试使用其他格式

### 2. 延迟过高
**FLV 流优化**：
```vue
<VideoPlayer
  url="your-flv-url"
  :autoplay="true"
  :muted="true"
/>
```
FLV 配置已优化为低延迟模式（1-2秒）

### 3. 播放器控制条不显示
设置 `controls` 属性：
```vue
<VideoPlayer :controls="true" />
```

### 4. 自动播放被浏览器阻止
现代浏览器要求静音才能自动播放：
```vue
<VideoPlayer :autoplay="true" :muted="true" />
```

## 更换视频源

修改 `index.vue` 中的 URL：
```vue
<VideoPlayer
  url="你的视频流地址"
  :autoplay="true"
  :muted="true"
  :controls="true"
/>
```

## 性能优化

### 已实施的优化
1. **硬件加速**: 使用 CSS `transform: translateZ(0)`
2. **懒加载**: 延迟 100ms 初始化播放器
3. **自动销毁**: 组件卸载时自动销毁播放器实例
4. **CORS 支持**: 配置跨域请求

### 监控性能
在浏览器控制台查看日志：
```
[VideoPlayer] 格式: flv URL: https://...
[VideoPlayer] 播放器初始化成功
```

## 扩展功能

### 添加多个视频源
```vue
<div class="video-grid">
  <VideoPlayer url="stream1.flv" />
  <VideoPlayer url="stream2.flv" />
  <VideoPlayer url="stream3.flv" />
</div>
```

### 动态切换视频源
```vue
<script setup>
import { ref } from 'vue'

const videoUrl = ref('https://stream1.flv')

const switchStream = (url: string) => {
  videoUrl.value = url
}
</script>

<template>
  <VideoPlayer :url="videoUrl" />
  <button @click="switchStream('stream2.flv')">切换到摄像头2</button>
</template>
```

## 参考资料

- [西瓜播放器官方文档](https://v3.h5player.bytedance.com/)
- [xgplayer-flv 插件](https://v3.h5player.bytedance.com/plugins/flv/)
- [xgplayer-hls 插件](https://v3.h5player.bytedance.com/plugins/hls/)

## 总结

视频播放器已成功集成到多能互补场景演示主页，支持多种视频格式，具有低延迟、自动重连等特性，适合实时监控场景使用。
