import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { RouteLocationNormalized } from 'vue-router'

export interface TagView extends Partial<RouteLocationNormalized> {
  title?: string
  fullPath?: string
  name?: any
  path: string
  meta?: any
}

/**
 * 标签关闭事件的回调函数类型。
 * @param closedView - 被关闭的标签信息
 */
type TagCloseCallback = (closedView: TagView) => void

export const useTagsViewStore = defineStore('tagsView', () => {
  const visitedViews = ref<TagView[]>([])
  const cachedViews = ref<string[]>([])

  // ==================== 标签关闭事件订阅机制 ====================
  /**
   * 标签关闭事件的订阅者集合。
   * 用于通知 SCADA 预览组件等需要在标签关闭时执行清理操作的消费者。
   */
  const _tagCloseCallbacks = new Set<TagCloseCallback>()

  /**
   * 订阅标签关闭事件。
   * @param callback - 标签关闭时的回调函数
   * @returns 取消订阅的函数
   */
  function onTagClose(callback: TagCloseCallback): () => void {
    _tagCloseCallbacks.add(callback)
    return () => { _tagCloseCallbacks.delete(callback) }
  }

  /**
   * 触发标签关闭事件，通知所有订阅者。
   * @param view - 被关闭的标签信息
   */
  function _emitTagClose(view: TagView) {
    _tagCloseCallbacks.forEach(cb => {
      try { cb(view) } catch (e) { console.error('[tagsView] 标签关闭回调执行异常:', e) }
    })
  }

  // 根据路由路径判断一期/二期后缀
  const getPhaseSuffix = (path: string): string => {
    if (path.startsWith('/es')) return '（二期）'
    if (path.startsWith('/pv')) return '（一期）'
    return ''
  }

  // 根据路由对象获取显示标题
  const getTitle = (view: RouteLocationNormalized) => {
    const phaseSuffix = getPhaseSuffix(view.path)
    // 优先从查询参数中获取标题，这样动态SCADA和流程页面可以显示真实名称
    if (view.query && view.query.title) {
      return (view.query.title as string) + phaseSuffix
    }
    if (view.meta?.title) {
      return (view.meta.title as string) + phaseSuffix
    }
    const breadcrumb = view.meta?.breadcrumb as string[] | undefined
    if (breadcrumb && breadcrumb.length > 0) {
      return breadcrumb[breadcrumb.length - 1] + phaseSuffix
    }
    // 特殊处理一些常见路径
    if (view.path.includes('/dashboard')) {
      return view.path.includes('es') ? '综合信息（二期）' : '综合信息（一期）'
    }
    // 如果都没有，取路径最后一段
    const pathParts = view.path.split('/').filter(Boolean)
    const baseName = pathParts.length > 0 ? pathParts[pathParts.length - 1] : '首页'
    return baseName + phaseSuffix
  }

  function addView(view: RouteLocationNormalized) {
    addVisitedView(view)
    addCachedView(view)
  }

  function addVisitedView(view: RouteLocationNormalized) {
    if (visitedViews.value.some(v => v.path === view.path)) return
    
    visitedViews.value.push({
      ...view,
      title: getTitle(view),
      fullPath: view.fullPath,
      name: view.name,
      path: view.path,
      meta: view.meta
    })
  }

  function addCachedView(view: RouteLocationNormalized) {
    if (view.name && !cachedViews.value.includes(view.name as string)) {
      if (!view.meta?.noCache) {
        cachedViews.value.push(view.name as string)
      }
    }
  }

  function delView(view: TagView) {
    return new Promise<{visitedViews: TagView[], cachedViews: string[]}>((resolve) => {
      // 触发标签关闭事件，通知 iframe 等资源执行清理
      _emitTagClose(view)
      delVisitedView(view)
      delCachedView(view)
      resolve({
        visitedViews: [...visitedViews.value],
        cachedViews: [...cachedViews.value]
      })
    })
  }

  function delVisitedView(view: TagView) {
    return new Promise((resolve) => {
      for (const [i, v] of visitedViews.value.entries()) {
        if (v.path === view.path) {
          visitedViews.value.splice(i, 1)
          break
        }
      }
      resolve([...visitedViews.value])
    })
  }

  function delCachedView(view: TagView) {
    return new Promise((resolve) => {
      if (!view.name) {
        resolve([...cachedViews.value])
        return
      }
      const index = cachedViews.value.indexOf(view.name as string)
      if (index > -1) {
        cachedViews.value.splice(index, 1)
      }
      resolve([...cachedViews.value])
    })
  }

  function delOthersViews(view: TagView) {
    return new Promise((resolve) => {
      // 通知所有被关闭的标签
      visitedViews.value.forEach(v => {
        if (!v.meta?.affix && v.path !== view.path) {
          _emitTagClose(v)
        }
      })
      delOthersVisitedViews(view)
      resolve({
        visitedViews: [...visitedViews.value],
        cachedViews: [...cachedViews.value]
      })
    })
  }

  function delOthersVisitedViews(view: TagView) {
    return new Promise((resolve) => {
      visitedViews.value = visitedViews.value.filter(v => {
        return v.meta?.affix || v.path === view.path
      })
      resolve([...visitedViews.value])
    })
  }

  function delAllViews() {
    return new Promise((resolve) => {
      // 通知所有被关闭的标签
      visitedViews.value.forEach(v => {
        if (!v.meta?.affix) {
          _emitTagClose(v)
        }
      })
      delAllVisitedViews()
      cachedViews.value = []
      resolve({
        visitedViews: [...visitedViews.value],
        cachedViews: [...cachedViews.value]
      })
    })
  }

  function delAllVisitedViews() {
    return new Promise((resolve) => {
      const affixTags = visitedViews.value.filter(tag => tag.meta?.affix)
      visitedViews.value = affixTags
      resolve([...visitedViews.value])
    })
  }

  return {
    visitedViews,
    cachedViews,
    addView,
    addVisitedView,
    addCachedView,
    delView,
    delVisitedView,
    delCachedView,
    delOthersViews,
    delAllViews,
    onTagClose
  }
})
