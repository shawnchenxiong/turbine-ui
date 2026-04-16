import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router'
import App from './App.vue'

// Element Plus 中文语言包
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'

// UnoCSS 样式
import 'virtual:uno.css'
import '@unocss/reset/tailwind.css'

// Element Plus 自定义主题
import './styles/element-theme.scss'

// 全局样式
import './styles/global.css'

window.addEventListener('error', (event) => {
  // 忽略跨域脚本错误（通常为无关紧要的第三方脚本报错）和常见的 ResizeObserver 良性报错
  if (event.message === 'Script error.' || (event.message && event.message.includes('ResizeObserver'))) {
    return;
  }

  const errDiv = document.createElement('div');
  errDiv.style.position = 'fixed';
  errDiv.style.top = '0';
  errDiv.style.left = '0';
  errDiv.style.backgroundColor = 'red';
  errDiv.style.color = 'white';
  errDiv.style.zIndex = '999999';
  errDiv.style.padding = '20px';
  errDiv.innerText = `Error: ${event.message} at ${event.filename}:${event.lineno}:${event.colno}`;
  document.body.appendChild(errDiv);
});

window.addEventListener('unhandledrejection', (event) => {
  // 同样可以忽略某些不需要展示在界面的 Promise 报错
  if (event.reason && event.reason.message === 'Script error.') {
    return;
  }

  const errDiv = document.createElement('div');
  errDiv.style.position = 'fixed';
  errDiv.style.top = '50px';
  errDiv.style.left = '0';
  errDiv.style.backgroundColor = 'orange';
  errDiv.style.color = 'black';
  errDiv.style.zIndex = '999999';
  errDiv.style.padding = '20px';
  errDiv.innerText = `Unhandled Rejection: ${event.reason}`;
  document.body.appendChild(errDiv);
});

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(ElementPlus, {
  locale: zhCn,
})

app.mount('#app')

