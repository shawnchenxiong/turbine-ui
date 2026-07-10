import { createRouter, createWebHashHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { pvRouter } from './pv-router'
import { esRouter } from './es-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/es/dashboard',
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/pages/login/index.vue'),
    meta: {
      title: '用户登录',
      requiresAuth: false,
    },
  },
  pvRouter,
  esRouter,
  {
    path: '/404',
    name: 'NotFound',
    component: () => import('@/pages/404.vue'),
    meta: {
      title: '页面未找到',
      requiresAuth: false,
    },
  },
  {
    path: '/scada/editor',
    name: 'ScadaEditor',
    component: () => import('@/pages/scada/editor/index.vue'),
    meta: {
      title: 'Scada编辑器',
      requiresAuth: false,
    },
  },
  {
    path: '/scada/preview',
    name: 'ScadaPreview',
    component: () => import('@/pages/scada/preview/index.vue'),
    meta: {
      title: 'Scada预览器',
      requiresAuth: false,
    },
  },
  {
    path: '/map',
    name: 'SimCityMap',
    component: () => import('@/pages/map/index.vue'),
    meta: {
      title: '三维地图',
      // 需要用户登录授权后才能访问，以获取真实的 Access Token 接入 SCADA 数据
      requiresAuth: true,
    },
  },
  {
    path: '/map2',
    name: 'TechCityMap',
    component: () => import('@/pages/map2/index.vue'),
    meta: {
      title: '科技感建筑地图',
      requiresAuth: false,
    },
  },
  {
    path: '/turbine-monitor',
    name: 'TurbineMonitor',
    component: () => import('@/pages/turbine-monitor/index.vue'),
    meta: {
      title: '多能互补场景演示',
      requiresAuth: false,
      breadcrumb: ['风机CMS数据', '风力发电机'],
    },
  },
  {
    path: '/turbine/monitor/process-overview',
    name: 'TurbineProcessOverview',
    component: () => import('@/pages/turbine/monitor/process-overview/index.vue'),
    meta: {
      title: '数据总览',
      requiresAuth: false,
      breadcrumb: ['数据总览', '主窗口'],
    },
  },
  {
    path: '/turbine/monitor/solar-farm',
    name: 'TurbineSolarFarm',
    component: () => import('@/pages/turbine/monitor/solar-farm/index.vue'),
    meta: {
      title: '光伏电站',
      requiresAuth: false,
      breadcrumb: ['风机CMS数据', '光伏电站'],
    },
  },
  {
    path: '/turbine/monitor/water-dam',
    name: 'TurbineWaterDam',
    component: () => import('@/pages/turbine/monitor/water-dam/index.vue'),
    meta: {
      title: '水坝',
      requiresAuth: false,
      breadcrumb: ['风机CMS数据', '水坝'],
    },
  },
  {
    // 服务端面板路由，嵌入两个服务端相关的 Web 服务页面
    path: '/turbine/monitor/server-panel',
    name: 'TurbineServerPanel',
    component: () => import('@/pages/turbine/monitor/server-panel/index.vue'),
    meta: {
      title: '服务端面板',
      requiresAuth: false,
      breadcrumb: ['风机CMS数据', '服务端面板'],
    },
  },
  {
    // 客户端面板路由，嵌入两个客户端相关的 Web 服务页面
    path: '/turbine/monitor/client-panel',
    name: 'TurbineClientPanel',
    component: () => import('@/pages/turbine/monitor/client-panel/index.vue'),
    meta: {
      title: '客户端面板',
      requiresAuth: false,
      breadcrumb: ['风机CMS数据', '客户端面板'],
    },
  },
  {
    // RKNN AI 演示平台路由，嵌入 RKNN AI 演示服务的 Web 页面
    path: '/turbine/monitor/rknn-ai',
    name: 'TurbineRknnAi',
    component: () => import('@/pages/turbine/monitor/rknn-ai/index.vue'),
    meta: {
      title: 'RKNN AI 演示平台',
      requiresAuth: false,
      breadcrumb: ['风机CMS数据', 'RKNN AI 演示平台'],
    },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/404',
  },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
})

// 应用标题（来自 .env 的 VITE_APP_TITLE，未配置时回退默认值）
const APP_TITLE = import.meta.env.VITE_APP_TITLE || '鹤问湖水质净化厂'

// 路由守卫
router.beforeEach((to, _from, next) => {
  if (to.path.startsWith('/pv')) {
    next({
      path: to.path.replace(/^\/pv/, '/es'),
      query: to.query,
      hash: to.hash,
      replace: true,
    })
    return
  }

  // 根据环境变量配置决定是否屏蔽风力发电机监控平台路由（包括大屏及各分监控页面）
  if (import.meta.env.VITE_SHOW_TURBINE === 'false') {
    if (to.path === '/turbine-monitor' || to.path.startsWith('/turbine')) {
      next({
        path: '/es/dashboard',
        replace: true,
      })
      return
    }
  }

  // 设置页面标题
  const isTurbine = to.path.startsWith('/turbine')
  if (isTurbine) {
    document.title = '多能互补场景演示'
  } else {
    const phaseLabel = to.path.startsWith('/es') ? '（二期）' : ''
    document.title = `${to.meta.title || APP_TITLE}${phaseLabel} - ${APP_TITLE}`
  }

  // 权限验证（使用 localStorage 的登录标记或 token）
  const isLoggedIn =
    localStorage.getItem('isLoggedIn') === 'true' || !!localStorage.getItem('token')
  // requiresAuth 默认为 true，只有明确设置为 false 时才不需要登录
  const requiresAuth = to.meta.requiresAuth !== false

  // 白名单：不需要登录的页面，在此处移除 '/map' 以启用鉴权拦截
  const whiteList = ['/login', '/404', '/scada/editor', '/scada/preview']

  if (whiteList.includes(to.path)) {
    // 白名单页面，直接通过
    if (to.path === '/login' && isLoggedIn) {
      // 已登录用户访问登录页，跳转到首页
      const redirect = (_from.query?.redirect as string) || '/es/dashboard'
      next(redirect)
    } else {
      next()
    }
  } else if (requiresAuth && !isLoggedIn) {
    // 需要登录但未登录，跳转到登录页，并保存原始路径用于登录后跳转
    next({
      path: '/login',
      query: { redirect: to.fullPath },
    })
  } else {
    next()
  }
})

// 处理路由懒加载错误
router.onError((error) => {
  console.error('Router error:', error)
  // 如果是动态导入模块失败，尝试刷新页面
  if (
    error.message.includes('Failed to fetch dynamically imported module') ||
    error.message.includes('error loading dynamically imported module')
  ) {
    window.location.reload()
  }
})

export default router
