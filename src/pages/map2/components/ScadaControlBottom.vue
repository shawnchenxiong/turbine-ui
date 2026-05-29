<template>
  <Transition name="slide-up">
    <div v-if="isScadaDrawerOpen" class="scada-bottom-panel glassmorphism">
      <!-- 装饰性发光边框与角落科技线 -->
      <div class="tech-corner top-left"></div>
      <div class="tech-corner top-right"></div>
      <div class="tech-corner bottom-left"></div>
      <div class="tech-corner bottom-right"></div>

      <!-- 顶栏信息与关闭按钮 -->
      <div class="panel-header">
        <div class="header-title-area">
          <span class="status-indicator-dot animate-pulse"></span>
          <h2 class="station-name">【{{ activeStation.name }}】数智 SCADA 控制</h2>
          <span class="station-tag">{{ activeStation.type === 'treatment_plant' ? '污水处理厂' : '工艺泵站' }}</span>
        </div>
        <button class="close-btn" @click="isScadaDrawerOpen = false">
          <el-icon><Close /></el-icon>
        </button>
      </div>

      <!-- 三栏内容区 -->
      <div class="panel-content">
        <!-- 左侧：三维孪生姿态 -->
        <div class="content-col col-three-d">
          <div class="col-title">
            <span class="title-text">三维孪生运行姿态</span>
            <span class="title-en">3D DIGITAL TWIN MESH</span>
          </div>
          <div class="model-viewport">
            <div ref="container" class="three-container"></div>
            <div class="viewport-overlay">
              <span>拖拽旋转 / 滚轮缩放</span>
            </div>
          </div>
        </div>

        <!-- 中间：SCADA 运行控制 -->
        <div class="content-col col-control">
          <div class="col-title">
            <span class="title-text">SCADA 运行控制</span>
            <span class="title-en">DOUBLE-WAY CONTROL</span>
          </div>
          <div class="control-actions">
            <!-- 运行状态开关 -->
            <div class="action-card state-card">
              <span class="card-label">泵机运行状态：</span>
              <div class="switch-wrapper">
                <span :class="['status-badge', { running: ctrlState.isRunning }]">
                  {{ ctrlState.isRunning ? '运 行 中' : '已 停 机' }}
                </span>
                <el-switch
                  v-model="ctrlState.isRunning"
                  active-text="启动"
                  inactive-text="停机"
                  inline-prompt
                  style="--el-switch-on-color: #00ff88; --el-switch-off-color: #ff5e5e;"
                />
              </div>
            </div>

            <!-- 流量负荷滑块 -->
            <div class="action-card slider-card">
              <div class="slider-info">
                <span class="card-label">负荷负压调节 (瞬时流量)：</span>
                <span :class="['slider-value', { disabled: !ctrlState.isRunning }]">
                  {{ ctrlState.isRunning ? ctrlState.targetFlowRate.toFixed(1) : '0.0' }}
                  <span class="unit">m³/h</span>
                </span>
              </div>
              <el-slider
                v-model="ctrlState.targetFlowRate"
                :min="100"
                :max="2000"
                :step="10"
                :disabled="!ctrlState.isRunning"
              />
              <div class="slider-markers">
                <span>MIN (100)</span>
                <span>MAX (2000)</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 右侧：实时遥测遥信 -->
        <div class="content-col col-telemetry">
          <div class="col-title">
            <span class="title-text">实时遥测遥信</span>
            <span class="title-en">REAL-TIME TELEMETRY</span>
          </div>
          <div class="telemetry-grid">
            <div
              v-for="variable in activeStation.variables"
              :key="variable.key"
              class="telemetry-item"
              :style="{ '--accent-color': variable.color }"
            >
              <span class="item-name">{{ variable.name }}</span>
              <div class="item-value-box">
                <span class="item-value">
                  {{ formatNumber(activeStationData[variable.key]) }}
                </span>
                <span class="item-unit">{{ variable.unit }}</span>
              </div>
            </div>
            <!-- 若变量列表为空（未定义变量的设施） -->
            <div v-if="activeStation.variables.length === 0" class="telemetry-empty">
              <span>该要素无可用实时遥测参数</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
/**
 * @fileoverview /map2 底部专用 SCADA 控制与三维孪生面板
 *
 * 功能特性：
 * - 搭载三分栏水平玻璃态高精视觉仪表盘
 * - 结合 Three.js 与全局共享的 mapData 实现双向运行联动（自转动画速率联动流量）
 * - 完善的 WebGL 显存安全回收机制，规避多重渲染上下文堆积
 *
 * 遵循 Google 编程规范，自带详细中文注释。
 */

import { ref, onMounted, onUnmounted, watch, computed } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { useMapData } from '@/pages/map/composables/useMapData'
import { useThree } from '@/composables/turbine/useThree'
import * as THREE from 'three'

// 获取共享遥测数据与控制状态
const {
  activeStationId,
  activeStation,
  activeStationData,
  stationControls,
  isScadaDrawerOpen,
  getModelUrl,
} = useMapData()

// 计算当前激活设施的控制属性
const ctrlState = computed(() => {
  return stationControls[activeStationId.value] || { isRunning: true, targetFlowRate: 900 }
})

// 初始化 Three.js 孪生视口钩子
const {
  container,
  scene,
  camera,
  renderer,
  ocontrol,
  loadGltf,
  boostrap,
  renderMixins,
  destroy,
} = useThree()

let pumpModel: THREE.Group | null = null

/**
 * 格式化遥测数值，保留两位小数
 */
const formatNumber = (val: number | undefined): string => {
  if (val === undefined || isNaN(val)) return '0.00'
  return val.toFixed(2)
}

/**
 * 初始化水泵三维科技风模型及灯光相机配置
 */
const initThreeModel = async () => {
  // 1. 初始化场景、透视相机、渲染器与轨道控制器
  boostrap()

  // 2. 调整相机与控制器的初始参数，呈现完美的倾斜展示角度
  if (camera.value && ocontrol.value) {
    camera.value.position.set(0, 2.5, 4.5) // 微调俯视视角
    ocontrol.value.target.set(0, 0.2, 0)
    ocontrol.value.maxDistance = 8.0
    ocontrol.value.minDistance = 2.0
    ocontrol.value.update()
  }

  // 3. 载入 GLB 三维水泵模型（读取缓存 Blob）
  try {
    const gltf = await loadGltf(getModelUrl('/models/water_pump.glb'))
    pumpModel = gltf.scene

    // 4. 重置模型材质：应用莹光科技蓝半透明发光风格
    pumpModel.traverse((child: any) => {
      if (child.isMesh) {
        child.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#00b4ff'),
          metalness: 0.9,
          roughness: 0.1,
          transparent: true,
          opacity: 0.75,
          emissive: new THREE.Color('#001e38'),
          depthWrite: true,
        })
      }
    })

    // 5. 自动包围盒居中及等比例缩放，保证展示居中且贴合视口
    const box = new THREE.Box3().setFromObject(pumpModel)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())

    // 对齐几何中心
    pumpModel.position.x += (pumpModel.position.x - center.x)
    pumpModel.position.y += (pumpModel.position.y - center.y) + 0.1
    pumpModel.position.z += (pumpModel.position.z - center.z)

    // 等比自适应缩放 (限定最大包围盒边界为 2.2)
    const maxDim = Math.max(size.x, size.y, size.z)
    if (maxDim > 0) {
      const scale = 2.2 / maxDim
      pumpModel.scale.set(scale, scale, scale)
    }

    if (scene.value) {
      scene.value.add(pumpModel)
    }

    // 6. 注册自转渲染循环混合器，旋转速率联动 SCADA 实时控制状态
    renderMixins.set('rotate_pump_bottom', () => {
      if (pumpModel) {
        const ctrl = ctrlState.value
        if (ctrl.isRunning) {
          // 自转速度与流量大小成正比
          const baseSpeed = 0.015
          const loadMultiplier = ctrl.targetFlowRate / 1000.0
          pumpModel.rotation.y += baseSpeed * loadMultiplier
        }
      }
    })

  } catch (error) {
    console.error('[Scada Control Bottom] 3D 水泵模型加载失败:', error)
  }
}

// 侦听控制面板打开状态：延时等 DOM 稳定渲染后装载三维场景
watch(isScadaDrawerOpen, (isOpen) => {
  if (isOpen) {
    setTimeout(() => {
      if (container.value) {
        initThreeModel()
      }
    }, 150)
  } else {
    // 关闭时立即销毁 WebGL 实例以防内存泄露
    destroy()
  }
})

// 侦听激活场站切换：若面板已处于开启状态，直接触发 Three 重置确保刷新
watch(activeStationId, (newId) => {
  if (isScadaDrawerOpen.value && container.value) {
    initThreeModel()
  }
})

onMounted(() => {
  if (isScadaDrawerOpen.value) {
    initThreeModel()
  }
})

onUnmounted(() => {
  destroy()
})
</script>

<style scoped lang="scss">
/* 底部 SCADA 面板主容器 */
.scada-bottom-panel {
  position: absolute;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  width: 1060px;
  height: 275px;
  border-radius: 12px;
  z-index: 45;
  padding: 16px 24px 20px 24px;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

/* 玻璃态科技质感 (Glassmorphism + Cyberpunk) */
.glassmorphism {
  background: rgba(3, 11, 26, 0.88);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(0, 212, 255, 0.28);
  box-shadow: 
    0 -10px 40px rgba(0, 0, 0, 0.85),
    0 0 25px rgba(0, 212, 255, 0.12);
}

/* 四角高亮科技刻度 */
.tech-corner {
  position: absolute;
  width: 10px;
  height: 10px;
  border-color: #00d4ff;
  border-style: solid;
  border-width: 0;
  pointer-events: none;
  opacity: 0.85;
}
.top-left { top: -1px; left: -1px; border-top-width: 3px; border-left-width: 3px; }
.top-right { top: -1px; right: -1px; border-top-width: 3px; border-right-width: 3px; }
.bottom-left { bottom: -1px; left: -1px; border-bottom-width: 3px; border-left-width: 3px; }
.bottom-right { bottom: -1px; right: -1px; border-bottom-width: 3px; border-right-width: 3px; }

/* 顶栏控制标题 */
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px dashed rgba(0, 212, 255, 0.2);
  padding-bottom: 10px;
  margin-bottom: 12px;

  .header-title-area {
    display: flex;
    align-items: center;
    gap: 8px;

    .status-indicator-dot {
      width: 8px;
      height: 8px;
      background-color: #00ff88;
      border-radius: 50%;
      box-shadow: 0 0 8px #00ff88;
    }

    .station-name {
      font-size: 15px;
      font-weight: 700;
      color: #00d4ff;
      margin: 0;
      letter-spacing: 0.5px;
      text-shadow: 0 0 8px rgba(0, 212, 255, 0.4);
    }

    .station-tag {
      font-size: 10px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.6);
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.15);
      padding: 1px 6px;
      border-radius: 3px;
    }
  }

  .close-btn {
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.5);
    font-size: 16px;
    cursor: pointer;
    transition: color 0.25s ease, transform 0.2s ease;
    display: flex;
    align-items: center;
    justify-content: center;

    &:hover {
      color: #ff5e5e;
      transform: scale(1.1);
    }
  }
}

/* 主内容三栏分区 */
.panel-content {
  display: grid;
  grid-template-columns: 280px 320px 1fr;
  gap: 20px;
  flex: 1;
}

/* 列通用标题 */
.content-col {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.col-title {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding-bottom: 3px;
  margin-bottom: 8px;

  .title-text {
    font-size: 12px;
    font-weight: 700;
    color: #ffffff;
    letter-spacing: 0.5px;
    text-shadow: 0 0 6px rgba(255, 255, 255, 0.2);
  }

  .title-en {
    font-size: 8.5px;
    font-weight: 700;
    color: rgba(0, 212, 255, 0.55);
  }
}

/* 左侧：3D视口 */
.col-three-d {
  .model-viewport {
    position: relative;
    flex: 1;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid rgba(0, 212, 255, 0.15);
    border-radius: 6px;
    overflow: hidden;
    box-shadow: inset 0 0 12px rgba(0, 0, 0, 0.6);

    .three-container {
      width: 100%;
      height: 100%;
    }

    .viewport-overlay {
      position: absolute;
      bottom: 6px;
      right: 8px;
      pointer-events: none;
      font-size: 9px;
      color: rgba(255, 255, 255, 0.35);
      background: rgba(0, 0, 0, 0.55);
      padding: 1px 5px;
      border-radius: 3px;
      border: 1px solid rgba(255, 255, 255, 0.05);
    }
  }
}

/* 中间：控制区 */
.col-control {
  .control-actions {
    display: flex;
    flex-direction: column;
    gap: 10px;
    flex: 1;
    justify-content: center;

    .action-card {
      background: rgba(255, 255, 255, 0.025);
      border: 1px solid rgba(255, 255, 255, 0.05);
      border-radius: 6px;
      padding: 10px 12px;
      box-shadow: 0 4px 10px rgba(0, 0, 0, 0.15);
    }

    .card-label {
      font-size: 11px;
      color: rgba(255, 255, 255, 0.7);
    }

    .state-card {
      display: flex;
      justify-content: space-between;
      align-items: center;

      .switch-wrapper {
        display: flex;
        align-items: center;
        gap: 12px;

        .status-badge {
          font-size: 10px;
          font-weight: 700;
          color: #ff5e5e;
          background: rgba(255, 94, 94, 0.08);
          border: 1px solid rgba(255, 94, 94, 0.2);
          padding: 2px 6px;
          border-radius: 4px;
          letter-spacing: 0.5px;

          &.running {
            color: #00ff88;
            background: rgba(0, 255, 136, 0.08);
            border: 1px solid rgba(0, 255, 136, 0.2);
            box-shadow: 0 0 6px rgba(0, 255, 136, 0.15);
          }
        }
      }
    }

    .slider-card {
      display: flex;
      flex-direction: column;
      gap: 5px;

      .slider-info {
        display: flex;
        justify-content: space-between;
        align-items: center;

        .slider-value {
          font-size: 14px;
          font-weight: 700;
          color: #00d4ff;
          font-family: 'Courier New', Courier, monospace;
          text-shadow: 0 0 6px rgba(0, 212, 255, 0.35);

          &.disabled {
            color: rgba(255, 255, 255, 0.35);
            text-shadow: none;
          }

          .unit {
            font-size: 9px;
            color: rgba(255, 255, 255, 0.45);
          }
        }
      }

      :deep(.el-slider) {
        --el-slider-main-bg-color: #00d4ff;
        --el-slider-runway-bg-color: rgba(255, 255, 255, 0.1);
        --el-slider-button-size: 11px;
        --el-slider-button-wrapper-size: 26px;
        height: 18px;
      }

      .slider-markers {
        display: flex;
        justify-content: space-between;
        font-size: 8px;
        color: rgba(255, 255, 255, 0.3);
        font-family: 'Courier New', Courier, monospace;
      }
    }
  }
}

/* 右侧：遥测指标区 */
.col-telemetry {
  .telemetry-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
    flex: 1;
    overflow-y: auto;
    padding-right: 4px;
    scrollbar-width: thin;
    scrollbar-color: rgba(0, 212, 255, 0.2) transparent;

    &::-webkit-scrollbar { width: 3px; }
    &::-webkit-scrollbar-thumb { background: rgba(0, 212, 255, 0.2); border-radius: 2px; }

    .telemetry-item {
      background: rgba(255, 255, 255, 0.025);
      border: 1px solid rgba(255, 255, 255, 0.05);
      border-left: 3px solid var(--accent-color);
      border-radius: 4px;
      padding: 6px 10px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 2px;
      transition: all 0.2s ease;

      &:hover {
        transform: translateY(-1px);
        background: rgba(255, 255, 255, 0.045);
        border-color: rgba(0, 212, 255, 0.15);
      }

      .item-name {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.5);
      }

      .item-value-box {
        display: flex;
        align-items: baseline;
        gap: 3px;

        .item-value {
          font-size: 13px;
          font-weight: 700;
          color: var(--accent-color);
          font-family: 'Courier New', Courier, monospace;
          text-shadow: 0 0 6px rgba(var(--accent-color), 0.25);
        }

        .item-unit {
          font-size: 8px;
          color: rgba(255, 255, 255, 0.35);
        }
      }
    }

    .telemetry-empty {
      grid-column: span 2;
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      font-size: 11px;
      color: rgba(255, 255, 255, 0.4);
      border: 1px dashed rgba(255, 255, 255, 0.1);
      border-radius: 4px;
    }
  }
}

/* 过渡动效：底部面板滑入滑出 */
.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);
}
.slide-up-enter-from,
.slide-up-leave-to {
  opacity: 0;
  transform: translate(-50%, 40px);
}
</style>
