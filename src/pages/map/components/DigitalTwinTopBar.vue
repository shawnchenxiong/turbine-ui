<template>
  <header class="top-bar">
    <div class="bar-left">
      <img src="/images/layout/logo.svg" alt="logo" class="bar-logo" />
      <img src="/images/layout/hewenhu_logo.png" alt="hewenhu" class="bar-brand" />
    </div>
    <div class="bar-center">
      <h1 class="bar-title gradient-text">智慧水务数字孪生平台</h1>
    </div>
    <div class="bar-right">
      <span class="bar-time">{{ currentTime }}</span>
      <div class="bar-actions">
        <el-tooltip content="返回主系统" placement="bottom" effect="dark">
          <el-button class="action-btn" circle @click="goHome">
            <el-icon><HomeFilled /></el-icon>
          </el-button>
        </el-tooltip>
        <el-tooltip content="安全退出" placement="bottom" effect="dark">
          <el-button class="action-btn logout-btn" circle @click="handleLogout">
            <el-icon><SwitchButton /></el-icon>
          </el-button>
        </el-tooltip>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { HomeFilled, SwitchButton } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { ElMessageBox } from 'element-plus'

// 初始化路由与用户状态 Store
const router = useRouter()
const userStore = useUserStore()

const currentTime = ref('')
let timer: ReturnType<typeof setInterval> | null = null

/**
 * 格式化并更新当前系统时间
 */
const updateTime = () => {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  currentTime.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

/**
 * 跳转回系统主门户综合信息页面
 */
const goHome = () => {
  router.push('/pv/dashboard')
}

/**
 * 安全注销登录，弹出警告框并清空所有会话数据
 */
const handleLogout = () => {
  ElMessageBox.confirm(
    '确定要退出当前账号并返回登录界面吗？',
    '安全退出提示',
    {
      confirmButtonText: '确定退出',
      cancelButtonText: '取消',
      type: 'warning',
      background: true
    }
  ).then(async () => {
    // 调用全局用户状态管理模块的安全注销 Action，清除本地凭证并硬跳转
    await userStore.logout()
  }).catch(() => {
    // 用户取消退出
  })
}

onMounted(() => {
  updateTime()
  timer = setInterval(updateTime, 1000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped lang="scss">
.top-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  background: linear-gradient(180deg, rgba(8, 20, 40, 0.95) 0%, rgba(6, 14, 26, 0.85) 100%);
  border-bottom: 1px solid rgba(0, 212, 255, 0.2);
  backdrop-filter: blur(12px);
  z-index: 100;
}

.bar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 200px;
}

.bar-logo {
  width: 36px;
  height: 36px;
  object-fit: contain;
}

.bar-brand {
  height: 1.4em;
  width: auto;
  object-fit: contain;
}

.bar-center {
  flex: 1;
  text-align: center;
}

.bar-title {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 4px;
  margin: 0;
}

.bar-right {
  min-width: 280px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
}

.bar-time {
  font-size: 15px;
  font-family: 'DM Mono', monospace;
  color: #00d4ff;
  letter-spacing: 1px;
}

.bar-actions {
  display: flex;
  align-items: center;
  gap: 10px;

  .action-btn {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(0, 212, 255, 0.3);
    color: rgba(255, 255, 255, 0.85);
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    backdrop-filter: blur(4px);

    &:hover {
      background: rgba(0, 212, 255, 0.2);
      border-color: #00d4ff;
      color: #ffffff;
      box-shadow: 0 0 10px rgba(0, 212, 255, 0.5);
      transform: translateY(-1px);
    }

    &:active {
      transform: translateY(1px);
    }
  }

  .logout-btn {
    &:hover {
      background: rgba(245, 108, 108, 0.2);
      border-color: #f56c6c;
      color: #ffffff;
      box-shadow: 0 0 10px rgba(245, 108, 108, 0.5);
    }
  }
}
</style>
