/**
 * Axios 请求封装
 */
import axios from 'axios'
import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import { ElMessage } from 'element-plus'
import CryptoJS from 'crypto-js'

// 接口签名密钥（需与后端一致，从原项目中提取）
const SIGNATURE_SECRET = 'dd05f1c54d63749eda95f9fa6d49v442a'

/**
 * 判断是否为数值型
 */
function isNumber(value: any): boolean {
  return typeof value === 'number' && !isNaN(value)
}

/**
 * 对象升序字典排序
 */
function sortAsc(jsonObj: any): any {
  const arr = Object.keys(jsonObj).sort()
  const sortObj: any = {}
  for (const key of arr) {
    sortObj[key] = jsonObj[key]
  }
  return sortObj
}

/**
 * 解析 URL 查询参数和路径参数并封装成 JSON 对象
 */
function parseQueryString(url: string): any {
  const result: any = {}
  
  // 提取 URL 中的路径和查询字符串部分
  const qIndex = url.indexOf('?')
  let queryString = ''
  let cleanUrl = url
  if (qIndex !== -1) {
    queryString = url.substring(qIndex + 1)
    cleanUrl = url.substring(0, qIndex)
  }
  
  // 解析路径参数中的逗号变量，如 sys/dict/getDictItems/sys_user,realname,username
  const lastPathVariable = cleanUrl.substring(cleanUrl.lastIndexOf('/') + 1)
  if (lastPathVariable.includes(',')) {
    result['x-path-variable'] = decodeURIComponent(lastPathVariable)
  }
  
  // 解析 ? 后面的查询参数
  if (queryString) {
    const pairs = queryString.split('&')
    for (const pair of pairs) {
      const parts = pair.split('=')
      if (parts.length >= 2) {
        let value = decodeURIComponent(parts[1])
        const numVal = Number(value)
        if (isNumber(numVal)) {
          value = numVal.toString()
        }
        result[parts[0]] = value
      }
    }
  }
  return result
}

/**
 * 生成 JeecgBoot 要求的 API 签名 X-Sign 
 */
function getSign(url: string, params: any): string {
  const urlParams = parseQueryString(url)
  const merged: any = { ...urlParams }
  
  if (params && typeof params === 'object') {
    for (const key in params) {
      if (params.hasOwnProperty(key)) {
        let val = params[key]
        if (isNumber(val)) {
          val = val.toString()
        }
        merged[key] = val
      }
    }
  }
  
  const sorted = sortAsc(merged)
  const md5Str = CryptoJS.MD5(JSON.stringify(sorted) + SIGNATURE_SECRET).toString()
  return md5Str.toUpperCase()
}

// 是否正在处理 token 失效跳转，防止多个请求同时失败导致多次弹窗
let isTokenExpired = false

// 防重复弹窗机制：同一条错误消息 10 秒内不重复弹出
const recentErrorMessages = new Map<string, number>()
const ERROR_DEDUP_INTERVAL = 10000 // 10 秒去重间隔

/**
 * 带去重功能的错误提示，避免轮询接口超时导致界面被大量相同错误消息轰炸
 */
const showDedupedError = (message: string) => {
  const now = Date.now()
  const lastShown = recentErrorMessages.get(message)
  if (lastShown && now - lastShown < ERROR_DEDUP_INTERVAL) {
    return // 10 秒内已弹过相同消息，跳过
  }
  recentErrorMessages.set(message, now)
  // 清理过期条目，防止内存泄漏
  if (recentErrorMessages.size > 50) {
    for (const [key, time] of recentErrorMessages) {
      if (now - time > ERROR_DEDUP_INTERVAL) {
        recentErrorMessages.delete(key)
      }
    }
  }
  ElMessage({
    message,
    type: 'error',
    showClose: true,
    duration: 5000
  })
}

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
    // 登录接口和验证码接口等无需携带 Token
    const isLogin = config.url && config.url.includes('/sys/login')
    const isCaptcha = config.url && config.url.includes('/sys/randomImage')
    const noTokenNeeded = isLogin || isCaptcha

    if (!noTokenNeeded) {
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

    // 接口防篡改签名机制（FormData 类型如上传文件不参与签名）
    const isFormData = config.data instanceof FormData
    if (!isFormData) {
      const timestamp = new Date().getTime()
      const requestParams = config.method === 'get' ? config.params : config.data
      const sign = getSign(config.url || '', requestParams)
      
      if (config.headers) {
        config.headers['X-Sign'] = sign
        config.headers['X-TIMESTAMP'] = timestamp.toString()
      }
    }

    // 在签名计算完成之后，再为 GET 请求默认注入时间戳以防缓存（对齐原项目，且不干扰签名计算）
    if (config.method === 'get') {
      const hasDictItems = config.url && config.url.includes('sys/dict/getDictItems')
      if (!hasDictItems) {
        config.params = {
          _t: Math.floor(Date.now() / 1000),
          ...config.params
        }
      }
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
      // 网络错误 / 超时等其他错误：使用去重弹窗，防止轮询接口不可达时的消息轰炸
      showDedupedError(error.message || '请求失败')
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

