import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import App from './App.vue'

// Element Plus 中文语言包
import ElementPlus, { ElMessage } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'

// 全局配置 ElMessage.error，添加关闭按钮
const originalError = ElMessage.error;
ElMessage.error = function(options: any) {
  if (typeof options === 'string') {
    return originalError({ message: options, showClose: true, duration: 5000 });
  }
  return originalError({ ...options, showClose: true, duration: 5000 });
};

// UnoCSS 样式
import 'virtual:uno.css'
import '@unocss/reset/tailwind.css'

// Element Plus 自定义主题
import './styles/element-theme.scss'

// 全局样式
import './styles/global.css'

// Turbine 字体
import './styles/turbine-fonts.scss'

// xgplayer 播放器样式
import '../public/static/rcscada/xgplayer.css'

window.addEventListener('error', (event) => {
  // 静默处理，不在界面显示错误
  console.warn('[Error]', event.message, event.filename, event.lineno)
});

window.addEventListener('unhandledrejection', (event) => {
  // 静默处理，不在界面显示错误
  console.warn('[UnhandledRejection]', event.reason)
});

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(ElementPlus, {
  locale: zhCn,
})

app.mount('#app')

