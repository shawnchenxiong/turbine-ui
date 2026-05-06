/**
 * Axios 请求封装
 */
import axios from 'axios'
import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import { ElMessage } from 'element-plus'

// 是否正在处理 token 失效跳转，防止多个请求同时失败导致多次弹窗
let isTokenExpired = false

const handleTokenExpired = () => {
  if (isTokenExpired) return
  isTokenExpired = true
  ElMessage({
    message: '登录已失效，请重新登录',
    type: 'error',
    showClose: true,
    duration: 5000
  })
  localStorage.removeItem('token')
  localStorage.removeItem('Access-Token')
  localStorage.removeItem('isLoggedIn')
  
  setTimeout(() => {
    isTokenExpired = false
    window.location.href = '#/login'
  }, 1500)
}

// 创建 axios 实例
const service: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json;charset=UTF-8',
  },
})

// 请求拦截器
service.interceptors.request.use(
  (config) => {
    const isLogin = config.url && config.url.includes('/sys/login')

    if (!isLogin) {
      // 添加 Token（优先从 localStorage 获取）
      const token = localStorage.getItem('token') || localStorage.getItem('Access-Token')
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`
        // jeecg-boot 可能还需要 X-Access-Token
        config.headers['X-Access-Token'] = token
      }
    }

    // 登录接口由于涉及到取所有的租户体系，必须传入租户ID为0
    // 此外对于普通接口，如果本地还未选定租户，也传0作为默认
    let tenantId = localStorage.getItem('tenant_id')
    if (isLogin || !tenantId) {
      tenantId = '0'
    }

    if (config.headers) {
      config.headers['tenant-id'] = tenantId
    }

    return config
  },
  (error) => {
    console.error('Request error:', error)
    return Promise.reject(error)
  }
)

// 响应拦截器
service.interceptors.response.use(
  (response: AxiosResponse) => {
    const { data } = response
    
    // 处理 token 失效 (通常后端返回特定 code, 例如 401 或某些特定的 token 失效 code)
    if (data && (data.code === 401 || data.code === 403 || data.message?.includes('token失效') || data.message?.includes('未登录'))) {
      handleTokenExpired()
      return Promise.reject(new Error(data.message || '登录失效'))
    }

    // 如果返回 code 为 200, 0 或者 success 为 true，或者返回了没有code和success的原始数据，视为成功
    if (
      data !== undefined &&
      data !== null &&
      (data.code === 200 ||
        data.code === 0 ||
        data.code === '200' ||
        data.success ||
        (data.code === undefined && data.success === undefined) ||
        Array.isArray(data) ||
        typeof data !== 'object')
    ) {
      return data
    }

    // 全局错误提示：处理业务异常
    ElMessage({
      message: data.message || '服务器处理异常',
      type: 'error',
      showClose: true,
      duration: 5000
    })

    // 拦截特定后端错误并抛出
    return Promise.reject(new Error(data.message || 'Error'))
  },
  (error) => {
    console.error('Response error:', error)

    // HTTP 状态码 401 统一处理 token 失效
    if (error.response && error.response.status === 401) {
      handleTokenExpired()
    } else if (error.response && error.response.status === 403) {
      handleTokenExpired()
    } else if (error.response && error.response.status === 500) {
      // Token失效的情况，JeecgBoot有时会返回500 + 特定信息
      if (error.response.data && error.response.data.message &&
         (error.response.data.message.includes('Token失效') || error.response.data.message.includes('token失效'))) {
        handleTokenExpired()
      } else {
        ElMessage({
          message: error.response.data?.message || '服务器内部错误',
          type: 'error',
          showClose: true,
          duration: 5000
        })
      }
    } else {
      // 网络错误等其他错误
      ElMessage({
        message: error.message || '请求失败',
        type: 'error',
        showClose: true,
        duration: 5000
      })
    }

    return Promise.reject(error)
  }
)

// 导出请求方法
export const request = {
  get<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return service.get(url, config)
  },

  post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return service.post(url, data, config)
  },

  put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return service.put(url, data, config)
  },

  delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return service.delete(url, config)
  },

  upload<T = any>(url: string, formData: FormData, config?: AxiosRequestConfig): Promise<T> {
    return service.post(url, formData, {
      ...config,
      headers: {
        'Content-Type': 'multipart/form-data',
        ...config?.headers,
      },
    })
  },
}

export default service

