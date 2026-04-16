<template>
  <div class="scada-preview-container">
    <template v-for="iframe in iframeList" :key="iframe.id">
      <iframe
        v-show="iframe.id === currentDeviceId"
        :src="iframe.src"
        frameborder="0"
        width="100%"
        height="100%"
      ></iframe>
    </template>
    <div v-show="!iframeList.length" class="loading-state">
      <el-empty description="组态加载中..." />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { useTenantStore } from '@/stores/tenant'

defineOptions({
  name: 'PvMonitorScadaPreview'
})

const route = useRoute()
const userStore = useUserStore()
const tenantStore = useTenantStore()

const currentDeviceId = ref('')
const iframeList = ref<{ id: string, src: string }[]>([])

const generateIframeSrc = (routeObj: any) => {
  const deviceId = routeObj.params.id ? routeObj.params.id.toString() : ''
  const templeteId = routeObj.query.templeteId ? routeObj.query.templeteId.toString() : ''
  
  if (!deviceId) return ''

  const apiUrl = import.meta.env.VITE_APP_API_URL
  const wsUrl = import.meta.env.VITE_APP_WS_API_URL
  
  const token = localStorage.getItem('token') || userStore.token || ''
  const tenantId = tenantStore.currentTenantId || localStorage.getItem('tenant_id') || '1'
  
  let url = `${window.location.origin}${window.location.pathname}#/scada/preview?deviceId=${deviceId}`
  if (templeteId) {
    url += `&templeteId=${templeteId}`
  }
  url += `&tt=${token}&tenantId=${tenantId}`
  
  // 透传用于自我配置的真实后端URL
  if (apiUrl) url += `&api_url=${encodeURIComponent(apiUrl)}`
  if (wsUrl) url += `&ws_url=${encodeURIComponent(wsUrl)}`
  
  return url
}

const addIframe = (routeObj: any) => {
  const deviceId = routeObj.params.id ? routeObj.params.id.toString() : ''
  if (!deviceId) return
  currentDeviceId.value = deviceId
  
  if (!iframeList.value.find(item => item.id === deviceId)) {
    iframeList.value.push({
      id: deviceId,
      src: generateIframeSrc(routeObj)
    })
  }
}

// 监听路由变化动态添加 iframe 并使用 v-show 切换，避免 iframe DOM 销毁带来的重载
watch(() => route.params.id, (newId) => {
  // 只在匹配我们当前的组件路由时才处理，因为复用了该组件
  if ((route.name === 'PvMonitorScadaPreview' || route.name === 'EsMonitorScadaPreview') && newId) {
    addIframe(route)
  }
}, { immediate: true })
</script>

<style scoped lang="scss">
.scada-preview-container {
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: #000;
  
  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: none;
  }
  
  .loading-state {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: #fff;
  }
}
</style>
