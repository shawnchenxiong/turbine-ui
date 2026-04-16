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

export const useTagsViewStore = defineStore('tagsView', () => {
  const visitedViews = ref<TagView[]>([])
  const cachedViews = ref<string[]>([])

  // 根据路由对象获取显示标题
  const getTitle = (view: RouteLocationNormalized) => {
    // 优先从查询参数中获取标题，这样动态SCADA和流程页面可以显示真实名称
    if (view.query && view.query.title) {
      return view.query.title as string
    }
    if (view.meta?.title) {
      return view.meta.title as string
    }
    const breadcrumb = view.meta?.breadcrumb as string[] | undefined
    if (breadcrumb && breadcrumb.length > 0) {
      return breadcrumb[breadcrumb.length - 1]
    }
    // 特殊处理一些常见路径
    if (view.path.includes('/dashboard')) {
      return view.path.includes('pv') ? '光伏工作台' : '储能工作台'
    }
    // 如果都没有，取路径最后一段
    const pathParts = view.path.split('/').filter(Boolean)
    return pathParts.length > 0 ? pathParts[pathParts.length - 1] : '首页'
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
    delAllViews
  }
})
