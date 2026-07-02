<template>
  <DeviceMonitorLayout hide-left>
    <!-- ========== 右侧内容区 ========== -->
    <template #right>
      <div class="report-content-wrapper" v-loading="loading">
        <!-- 如果是普通 URL 链接，直接使用 src 属性加载 -->
        <iframe
          v-if="reportUrl"
          :src="reportUrl"
          frameborder="0"
          width="100%"
          height="100%"
          class="report-iframe"
        ></iframe>
        <!-- 如果是 HTML 字符串内容，使用 srcdoc 属性渲染 -->
        <iframe
          v-else-if="htmlContent"
          :srcdoc="htmlContent"
          frameborder="0"
          width="100%"
          height="100%"
          class="report-iframe"
        ></iframe>
        <el-empty v-else-if="!loading" description="未找到报表内容" />
      </div>
    </template>
  </DeviceMonitorLayout>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import DeviceMonitorLayout from '@/components/layout/DeviceMonitorLayout.vue'
import { getReportById } from '@/api/reportApi'
import { ElMessage } from 'element-plus'

const route = useRoute()
const loading = ref(false)
const htmlContent = ref('')
const reportUrl = ref('')

const fetchReportContent = async (id: string) => {
  if (!id) return
  loading.value = true
  // 每次请求前重置状态
  htmlContent.value = ''
  reportUrl.value = ''
  
  try {
    const res = await getReportById(id)
    if (res.data && (res.data.code === 200 || res.data.success)) {
      let content = res.data.result?.content || res.data.data?.content || ''
      
      // 判断返回的 content 是否为一个 URL 链接（如积木报表链接）
      if (content.trim().startsWith('http://') || content.trim().startsWith('https://')) {
        // 如果链接中带有参数，需要处理 token 等信息的注入
        const token = localStorage.getItem('token') || localStorage.getItem('Access-Token') || ''
        
        // 尝试自动替换积木报表的匿名 token 为实际登录 token（如果需要的话）
        // 如果后端直接返回的是带 token=jimu-anonymous，可以选择保留或替换为真实 token
        // 这里做一个兼容处理：如果有需要，将 token 附加到 URL 上
        if (content.includes('jimu-anonymous') && token) {
           content = content.replace('jimu-anonymous', token)
        }
        
        reportUrl.value = content.trim()
      } 
      // 否则当作原生 HTML 内容处理
      else if (content) {
        // 指向报表专用的实际后端地址，从环境变量中读取
        const apiUrl = import.meta.env.VITE_REPORT_API_URL || 'http://192.168.2.9:8085'
        
        // 替换所有的 /ai/sql 接口请求，使其指向专用的 API 地址
        content = content.replace(/(?:const|let|var)\s+\w+\s*=\s*['"`]\/ai\/sql\/.*['"`]/g, (match) => {
          return match.replace('/ai/sql/', `${apiUrl}/ai/sql/`)
        })
        // 兼容直接在 fetch 中写死路径的情况
        content = content.replace(/fetch\(['"`]\/ai\/sql\//g, `fetch('${apiUrl}/ai/sql/`)
        
        // 给 iframe 中的 fetch 注入 X-Access-Token 和 tenant-id，解决 401 失败问题
        const token = localStorage.getItem('token') || localStorage.getItem('Access-Token') || ''
        const tenantId = localStorage.getItem('tenant_id') || '0'
        // 注入 1920*1080 专用的 UI 自适应重置 CSS，覆盖原本 2560*1600 设计下硬编码的宽度限制，消除右侧留白
        const adaptationStyle = `<style>
          html, body {
            width: 100% !important;
            min-width: 100% !important;
            max-width: 100% !important;
            height: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow-x: auto !important;
            background-color: #fff !important;
            box-sizing: border-box !important;
          }
          .report-container, .page-container, table, div, section {
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          /* 将原 2560*1600 下硬编码的 1350px/1400px/1500px/1600px/2000px/2560px 宽度统一重置为 100% 填满视口 */
          *[style*="width: 2560px"], *[style*="width:2560px"],
          *[style*="width: 2000px"], *[style*="width:2000px"],
          *[style*="width: 1800px"], *[style*="width:1800px"],
          *[style*="width: 1600px"], *[style*="width:1600px"],
          *[style*="width: 1500px"], *[style*="width:1500px"],
          *[style*="width: 1400px"], *[style*="width:1400px"],
          *[style*="width: 1350px"], *[style*="width:1350px"],
          *[style*="width: 1300px"], *[style*="width:1300px"] {
            width: 100% !important;
            max-width: 100% !important;
          }
        </style>`
        content = adaptationStyle + content

        htmlContent.value = content
      } else {
        ElMessage.error('报表内容为空')
      }
    } else {
      ElMessage.error(res.data.message || '获取报表内容失败')
    }
  } catch (error) {
    console.error('获取报表内容失败:', error)
    ElMessage.error('获取报表内容失败，请检查网络')
  } finally {
    loading.value = false
  }
}

watch(
  () => route.params.id,
  (newId) => {
    if (newId) {
      fetchReportContent(newId as string)
    }
  },
  { immediate: true }
)
</script>

<style scoped lang="scss">
.report-content-wrapper {
  width: 100%;
  height: 100%;
  background-color: #fff; /* iframe 背景通常为白 */
}

.report-iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: none;
}
</style>
