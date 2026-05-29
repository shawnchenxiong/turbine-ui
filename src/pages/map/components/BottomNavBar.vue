<template>
  <div class="bottom-nav">
    <div
      v-for="tab in tabs"
      :key="tab.key"
      :class="['nav-item', { active: activeTab === tab.key }]"
      @click="activeTab = tab.key"
    >
      <el-icon :size="18"><component :is="tab.icon" /></el-icon>
      <span class="nav-text">{{ tab.label }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Monitor, Lightning, SetUp, Bell, Setting } from '@element-plus/icons-vue'

const activeTab = ref('overview')

const tabs = [
  { key: 'overview', label: '全景监测', icon: Monitor },
  { key: 'energy', label: '能耗监测', icon: Lightning },
  { key: 'equipment', label: '设备管理', icon: SetUp },
  { key: 'alarm', label: '告警中心', icon: Bell },
  { key: 'settings', label: '系统设置', icon: Setting },
]
</script>

<style scoped lang="scss">
.bottom-nav {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 60;
  display: flex;
  gap: 8px;
  padding: 8px 16px;
  background: rgba(5, 20, 40, 0.92);
  border: 1px solid rgba(0, 212, 255, 0.25);
  border-radius: 24px;
  backdrop-filter: blur(12px);
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border-radius: 16px;
  cursor: pointer;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.7);
  background: rgba(22, 52, 96, 0.4);
  border: 1px solid rgba(0, 212, 255, 0.1);
  transition: all 0.25s ease;
  user-select: none;

  &:hover {
    background: rgba(0, 160, 233, 0.2);
    color: #fff;
  }

  &.active {
    background: rgba(0, 212, 255, 0.2);
    color: #00d4ff;
    border-color: rgba(0, 212, 255, 0.5);
    box-shadow: 0 0 12px rgba(0, 212, 255, 0.3);
  }
}

.nav-text {
  white-space: nowrap;
}
</style>
