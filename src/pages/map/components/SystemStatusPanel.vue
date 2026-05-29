<template>
  <div class="status-panel" :class="{ 'is-collapsed': isCollapsed }">
    <!-- 面板头部装饰及标题 -->
    <div class="panel-header">
      <div class="header-line"></div>
      <div class="panel-title">
        <span class="title-text">设施实时监控</span>
        <span class="title-sub">SCADA V4.0</span>
      </div>
      <div class="header-decoration">
        <span class="deco-dot"></span>
        <span class="deco-dot"></span>
        <span class="deco-dot"></span>
      </div>
    </div>

    <!-- 设施类型筛选标签栏 -->
    <div class="type-filter-tabs">
      <button
        v-for="tab in filterTabs"
        :key="tab.key"
        :class="['filter-tab', { active: activeFilter === tab.key }]"
        @click="activeFilter = tab.key"
      >
        {{ tab.label }}
        <span class="tab-count">{{ tab.count }}</span>
      </button>
    </div>

    <!-- 设施列表（可滚动） -->
    <div class="facility-list">
      <div
        v-for="facility in filteredFacilities"
        :key="facility.id"
        :class="['facility-item', { active: activeStationId === facility.id }]"
        @click="selectFacility(facility.id)"
      >
        <!-- 设施类型图标色条 -->
        <div class="item-indicator" :style="{ background: getTypeColor(facility.type) }"></div>

        <!-- 设施信息 -->
        <div class="item-info">
          <div class="item-header">
            <span class="item-name">{{ facility.name }}</span>
            <span class="item-type-badge" :style="{ color: getTypeColor(facility.type) }">
              {{ getTypeName(facility.type) }}
            </span>
          </div>
          <!-- 主要指标快览（仅显示前两个变量） -->
          <div v-if="facility.variables.length > 0" class="item-metrics">
            <div
              v-for="variable in facility.variables.slice(0, 2)"
              :key="variable.key"
              class="quick-metric"
            >
              <span class="qm-name">{{ variable.name }}:</span>
              <span class="qm-value" :style="{ color: variable.color }">
                {{ formatNumber(stationData[facility.id]?.[variable.key]) }}
              </span>
              <span class="qm-unit">{{ variable.unit }}</span>
            </div>
          </div>
        </div>

        <!-- 运行状态指示 -->
        <div class="item-status">
          <span
            v-if="stationControls[facility.id]"
            :class="['status-indicator', { running: stationControls[facility.id]?.isRunning }]"
          ></span>
        </div>
      </div>
    </div>

    <!-- 面板底部统计 -->
    <div class="panel-footer">
      <span class="footer-left">共 {{ filteredFacilities.length }} 个设施</span>
      <span class="footer-right">{{ activeStation.name }}</span>
    </div>

    <!-- 折叠把手（贴合在右侧边缘，支持点击折叠/展开） -->
    <div class="toggle-handle" title="折叠/展开监控面板" @click="isCollapsed = !isCollapsed">
      <span class="chevron-icon" :class="{ 'collapsed': isCollapsed }"></span>
      <span class="handle-text">监控面板</span>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * @fileoverview 设施实时监控面板组件（支持全部设施类型筛选）
 *
 * 功能特性：
 * - 按类型筛选：全部 / 污水厂 / 泵站 / 阀门井 / 其他
 * - 可滚动列表展示所有设施及其运行状态
 * - 点击设施自动切换选中并打开 SCADA 面板
 * - 实时数据快览（前两个指标）
 *
 * 遵循 Google 编程规范，代码自带详细中文注释。
 */

import { ref, computed } from 'vue'
import { useMapData } from '../composables/useMapData'
import type { FacilityType, FacilityConfig } from '../composables/useMapData'

/** 是否折叠收起面板 */
const isCollapsed = ref(false)

// 共享状态
const {
  facilities,
  stationData,
  activeStationId,
  activeStation,
  stationControls,
  isScadaDrawerOpen,
} = useMapData()

/** 当前筛选类型 */
const activeFilter = ref<string>('all')

/** 设施类型中文映射 */
const getTypeName = (type: FacilityType): string => {
  const names: Record<string, string> = {
    treatment_plant: '污水厂',
    pump_station: '泵站',
    valve_well: '阀门井',
    gate_well: '闸门井',
    storage_tank: '调蓄池',
    interceptor: '截流',
    integrated_pump: '一体化',
    inspection_well: '检查井',
    other: '其他',
  }
  return names[type] || '设施'
}

/** 设施类型主题色映射 */
const getTypeColor = (type: FacilityType): string => {
  const colors: Record<string, string> = {
    treatment_plant: '#00f0ff',
    pump_station: '#00d4ff',
    valve_well: '#ff4444',
    gate_well: '#00ff88',
    storage_tank: '#ab47bc',
    interceptor: '#ffaa00',
    integrated_pump: '#4fc3f7',
    inspection_well: '#90a4ae',
    other: '#78909c',
  }
  return colors[type] || '#78909c'
}

/** 筛选标签页配置 */
const filterTabs = computed(() => [
  { key: 'all',             label: '全部',   count: facilities.length },
  { key: 'treatment_plant', label: '污水厂', count: facilities.filter((f: FacilityConfig) => f.type === 'treatment_plant').length },
  { key: 'pump_station',    label: '泵站',   count: facilities.filter((f: FacilityConfig) => f.type === 'pump_station').length },
  { key: 'other_types',     label: '其他',   count: facilities.filter((f: FacilityConfig) => !['treatment_plant', 'pump_station'].includes(f.type)).length },
])

/** 按筛选条件过滤后的设施列表 */
const filteredFacilities = computed(() => {
  if (activeFilter.value === 'all') return facilities
  if (activeFilter.value === 'other_types') {
    return facilities.filter((f: FacilityConfig) => !['treatment_plant', 'pump_station'].includes(f.type))
  }
  return facilities.filter((f: FacilityConfig) => f.type === activeFilter.value)
})

/**
 * 选中设施并打开控制面板
 */
const selectFacility = (id: string) => {
  activeStationId.value = id
  isScadaDrawerOpen.value = true
}

/**
 * 格式化数值
 */
const formatNumber = (val: number | undefined): string => {
  if (val === undefined || isNaN(val)) return '0.00'
  return val.toFixed(2)
}
</script>

<style scoped lang="scss">
.status-panel {
  position: absolute;
  top: 84px;
  left: 20px;
  z-index: 60;
  width: 300px;
  max-height: calc(100vh - 200px);
  display: flex;
  flex-direction: column;
  background: linear-gradient(135deg, rgba(8, 18, 38, 0.92) 0%, rgba(4, 10, 24, 0.96) 100%);
  border: 1px solid rgba(0, 212, 255, 0.25);
  box-shadow:
    0 10px 30px rgba(0, 0, 0, 0.5),
    inset 0 1px 0 rgba(255, 255, 255, 0.05),
    0 0 15px rgba(0, 212, 255, 0.08);
  border-radius: 8px;
  padding: 14px;
  backdrop-filter: blur(12px);
  user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  transition: border-color 0.3s ease, box-shadow 0.3s ease, transform 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);

  &:hover {
    border-color: rgba(0, 212, 255, 0.45);
    box-shadow:
      0 12px 35px rgba(0, 0, 0, 0.6),
      inset 0 1px 0 rgba(255, 255, 255, 0.08),
      0 0 25px rgba(0, 212, 255, 0.15);
  }
}

/* 面板头部 */
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  position: relative;
}

.header-line {
  position: absolute;
  bottom: -6px;
  left: 0;
  width: 100%;
  height: 2px;
  background: linear-gradient(90deg, rgba(0, 212, 255, 0.6) 0%, rgba(0, 136, 255, 0.1) 100%);
}

.panel-title {
  display: flex;
  flex-direction: column;
  gap: 2px;

  .title-text {
    font-size: 15px;
    font-weight: 700;
    color: #ffffff;
    letter-spacing: 1px;
    text-shadow: 0 0 8px rgba(255, 255, 255, 0.3);
  }

  .title-sub {
    font-size: 11px;
    font-weight: 500;
    color: rgba(0, 212, 255, 0.8);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
}

.header-decoration {
  display: flex;
  gap: 3px;

  .deco-dot {
    width: 4px;
    height: 4px;
    background-color: rgba(0, 212, 255, 0.6);
    border-radius: 50%;

    &:nth-child(2) { opacity: 0.7; }
    &:nth-child(3) { opacity: 0.4; }
  }
}

/* 类型筛选标签栏 */
.type-filter-tabs {
  display: flex;
  gap: 3px;
  margin-bottom: 10px;
  background: rgba(0, 0, 0, 0.25);
  border-radius: 5px;
  padding: 3px;
}

.filter-tab {
  flex: 1;
  padding: 5px 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: rgba(255, 255, 255, 0.5);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;

  .tab-count {
    font-size: 9px;
    color: rgba(255, 255, 255, 0.3);
    background: rgba(255, 255, 255, 0.06);
    padding: 1px 4px;
    border-radius: 3px;
  }

  &:hover {
    color: rgba(255, 255, 255, 0.8);
    background: rgba(0, 212, 255, 0.08);
  }

  &.active {
    color: #ffffff;
    background: rgba(0, 212, 255, 0.2);
    box-shadow: 0 0 8px rgba(0, 212, 255, 0.25);

    .tab-count {
      color: #00d4ff;
      background: rgba(0, 212, 255, 0.15);
    }
  }
}

/* 设施列表（可滚动） */
.facility-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 400px;

  scrollbar-width: thin;
  scrollbar-color: rgba(0, 212, 255, 0.2) transparent;

  &::-webkit-scrollbar {
    width: 3px;
  }
  &::-webkit-scrollbar-thumb {
    background: rgba(0, 212, 255, 0.2);
    border-radius: 2px;
  }
}

/* 单个设施项 */
.facility-item {
  display: flex;
  align-items: stretch;
  gap: 8px;
  padding: 7px 8px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(255, 255, 255, 0.04);
  border-radius: 5px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(0, 212, 255, 0.06);
    border-color: rgba(0, 212, 255, 0.15);
    transform: translateX(2px);
  }

  &.active {
    background: rgba(0, 212, 255, 0.1);
    border-color: rgba(0, 212, 255, 0.3);
    box-shadow: 0 0 10px rgba(0, 212, 255, 0.1);
  }
}

/* 类型色条 */
.item-indicator {
  width: 3px;
  border-radius: 2px;
  flex-shrink: 0;
}

/* 设施信息 */
.item-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.item-header {
  display: flex;
  justify-content: space-between;
  align-items: center;

  .item-name {
    font-size: 12px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.9);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .item-type-badge {
    font-size: 9px;
    font-weight: 600;
    opacity: 0.7;
  }
}

/* 指标快览 */
.item-metrics {
  display: flex;
  gap: 8px;
}

.quick-metric {
  display: flex;
  align-items: baseline;
  gap: 2px;

  .qm-name {
    font-size: 9px;
    color: rgba(255, 255, 255, 0.4);
  }

  .qm-value {
    font-size: 11px;
    font-weight: 700;
    font-family: 'DM Mono', monospace;
  }

  .qm-unit {
    font-size: 8px;
    color: rgba(255, 255, 255, 0.25);
  }
}

/* 运行状态 */
.item-status {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  flex-shrink: 0;
}

.status-indicator {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ff5e5e;
  box-shadow: 0 0 4px rgba(255, 94, 94, 0.5);

  &.running {
    background: #00ff88;
    box-shadow: 0 0 4px rgba(0, 255, 136, 0.5);
    animation: pulse-green 2s ease-in-out infinite;
  }
}

@keyframes pulse-green {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
}

/* 底部 */
.panel-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed rgba(255, 255, 255, 0.08);
  font-size: 10px;
  color: rgba(255, 255, 255, 0.45);
  letter-spacing: 0.5px;

  .footer-right {
    color: rgba(0, 212, 255, 0.6);
    font-weight: 600;
  }
}

/* 折叠后的定位与拉手样式 */
.status-panel.is-collapsed {
  transform: translateX(-350px);
}

.toggle-handle {
  position: absolute;
  top: 50%;
  right: -24px;
  transform: translateY(-50%);
  width: 24px;
  height: 84px;
  background: linear-gradient(135deg, rgba(8, 22, 48, 0.95) 0%, rgba(4, 10, 24, 0.98) 100%);
  border: 1px solid rgba(0, 212, 255, 0.35);
  border-left: none;
  border-radius: 0 6px 6px 0;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: #00d4ff;
  box-shadow: 4px 0 10px rgba(0, 0, 0, 0.4);
  transition: all 0.3s ease;
  z-index: 10;
  pointer-events: auto;

  &:hover {
    background: rgba(0, 212, 255, 0.15);
    color: #ffffff;
    box-shadow: 4px 0 15px rgba(0, 212, 255, 0.3);
  }

  .handle-text {
    font-size: 10px;
    font-weight: 600;
    writing-mode: vertical-lr;
    letter-spacing: 1px;
    color: rgba(255, 255, 255, 0.85);
    text-shadow: 0 0 4px rgba(0, 212, 255, 0.5);
  }
}

.chevron-icon {
  width: 6px;
  height: 6px;
  border-left: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(45deg); /* 指向左 */
  transition: transform 0.3s ease;

  &.collapsed {
    transform: rotate(-135deg); /* 指向右 */
  }
}
</style>
