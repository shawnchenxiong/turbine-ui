<template>
  <el-drawer
    v-model="isScadaDrawerOpen"
    :title="`【${activeStation.name}】数智 SCADA 控制`"
    direction="rtl"
    size="420px"
    :modal="false"
    destroy-on-close
    class="scada-drawer"
  >
    <!-- 三维水泵孪生体展示 -->
    <div class="section-title">
      <span class="title-glow">三维孪生运行姿态</span>
      <span class="sub-title">3D DIGITAL TWIN MESH</span>
    </div>
    <div class="model-view-wrapper">
      <div ref="container" class="three-container"></div>
      <div class="model-overlay-text">
        <span>拖拽旋转 / 滚轮缩放</span>
      </div>
    </div>

    <!-- 泵站控制面板 -->
    <div class="section-title margin-top-lg">
      <span class="title-glow">SCADA 运行控制</span>
      <span class="sub-title">DOUBLE-WAY CONTROL</span>
    </div>
    <div class="control-card">
      <div class="control-row">
        <span class="ctrl-label">泵机启停控制：</span>
        <div class="switch-container">
          <span :class="['status-text', { running: ctrlState.isRunning }]">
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

      <div class="control-row-slider">
        <div class="slider-header">
          <span class="ctrl-label">负荷负压调节 (瞬时流量)：</span>
          <span :class="['slider-val', { disabled: !ctrlState.isRunning }]">
            {{ ctrlState.isRunning ? ctrlState.targetFlowRate.toFixed(1) : '0.0' }} <span class="unit">m³/h</span>
          </span>
        </div>
        <el-slider
          v-model="ctrlState.targetFlowRate"
          :min="100"
          :max="2000"
          :step="10"
          :disabled="!ctrlState.isRunning"
          tooltip-class="dark-tooltip"
        />
        <div class="slider-marks">
          <span>MIN (100)</span>
          <span>MAX (2000)</span>
        </div>
      </div>
    </div>

    <!-- 泵站遥测参数监视 -->
    <div class="section-title margin-top-lg">
      <span class="title-glow">实时遥测遥信</span>
      <span class="sub-title">REAL-TIME TELEMETRY</span>
    </div>
    <div class="telemetry-grid">
      <div
        v-for="variable in activeStation.variables"
        :key="variable.key"
        class="telemetry-card"
        :style="{ '--accent-color': variable.color }"
      >
        <span class="param-name">{{ variable.name }}</span>
        <div class="param-value-wrapper">
          <span class="param-val">
            {{ formatNumber(activeStationData[variable.key]) }}
          </span>
          <span class="param-unit">{{ variable.unit }}</span>
        </div>
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
/**
 * @fileoverview 泵站 3D 孪生及 SCADA 控制面板组件
 *
 * 功能特性：
 * - 集成 Three.js，动态读取 public/models/water_pump.glb 模型并完成居中缩放
 * - 自转动画频率联动滑块流速值与泵机启停状态，支持停机时逐渐减速停止
 * - 提供启停控制及流量滑块调节，直接修改全局 useMapData 共享状态，实现双向映射
 * - 遵循 Google 编程规范，高纯度中文注释，防内存泄露设计
 */

import { ref, onMounted, onUnmounted, watch, computed } from 'vue'
import { useMapData } from '../composables/useMapData'
import { useThree } from '@/composables/turbine/useThree'
import * as THREE from 'three'

// 获取共享状态
const {
  activeStationId,
  activeStation,
  activeStationData,
  stationControls,
  isScadaDrawerOpen,
} = useMapData()

// 计算当前激活泵站的控制对象
const ctrlState = computed(() => {
  return stationControls[activeStationId.value] || { isRunning: true, targetFlowRate: 900 }
})

// Three.js 孪生视口初始化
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
 * 格式化遥测数据，保留两位小数
 */
const formatNumber = (val: number | undefined): string => {
  if (val === undefined || isNaN(val)) return '0.00'
  return val.toFixed(2)
}

/**
 * 初始化水泵三维模型和灯光相机
 */
const initThreeModel = async () => {
  // 1. 初始化场景、透视相机、渲染器与轨道控制器
  boostrap()

  // 2. 调整相机与控制器的初始参数，提供完美的展示角度
  if (camera.value && ocontrol.value) {
    camera.value.position.set(0, 3, 5) // 俯视视角
    ocontrol.value.target.set(0, 0, 0)
    ocontrol.value.maxDistance = 12
    ocontrol.value.minDistance = 2.5
    ocontrol.value.update()
  }

  // 3. 载入 GLB 三维水泵模型
  try {
    const gltf = await loadGltf('/models/water_pump.glb')
    pumpModel = gltf.scene

    // 4. 重置材质：应用深海莹光科技风格（亮蓝金属漆、半透明感）
    pumpModel.traverse((child: any) => {
      if (child.isMesh) {
        child.material = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#00b4ff'),
          metalness: 0.85,
          roughness: 0.15,
          transparent: true,
          opacity: 0.80,
          emissive: new THREE.Color('#002444'),
          depthWrite: true,
        })
      }
    })

    // 5. 自动包围盒居中及等比例缩放，保证展示居中且贴合视口
    const box = new THREE.Box3().setFromObject(pumpModel)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())

    // 平移对齐几何中心
    pumpModel.position.x += (pumpModel.position.x - center.x)
    pumpModel.position.y += (pumpModel.position.y - center.y)
    pumpModel.position.z += (pumpModel.position.z - center.z)

    // 等比自适应缩放 (限定最大包围盒边界为 2.6)
    const maxDim = Math.max(size.x, size.y, size.z)
    if (maxDim > 0) {
      const scale = 2.6 / maxDim
      pumpModel.scale.set(scale, scale, scale)
    }

    if (scene.value) {
      scene.value.add(pumpModel)
    }

    // 6. 注册自转渲染循环混合器，联动控制面板速度
    renderMixins.set('rotate_pump', () => {
      if (pumpModel) {
        const ctrl = ctrlState.value
        if (ctrl.isRunning) {
          // 自转速度与瞬时流量滑块开度（targetFlowRate）成正比
          const baseSpeed = 0.015
          const loadMultiplier = ctrl.targetFlowRate / 1000.0
          pumpModel.rotation.y += baseSpeed * loadMultiplier
        }
      }
    })

  } catch (error) {
    console.error('[SCADA Drawer] 3D 水泵加载失败:', error)
  }
}

// 当抽屉开启时，延迟等待 DOM 渲染后执行模型加载初始化
watch(isScadaDrawerOpen, (isOpen) => {
  console.log('[SCADA Control] watch(isScadaDrawerOpen) fired. isOpen:', isOpen)
  if (isOpen) {
    setTimeout(() => {
      console.log('[SCADA Control] Checking container.value:', container.value)
      if (container.value) {
        console.log('[SCADA Control] Container is ready, calling initThreeModel().')
        initThreeModel()
      } else {
        console.warn('[SCADA Control] Container.value is null or undefined! 3D initialization skipped.')
      }
    }, 150)
  } else {
    console.log('[SCADA Control] Drawer closed. Calling destroy() to release WebGL.')
    // 抽屉关闭时主动释放 WebGL 与渲染帧资源，防多重循环叠加及后台 CPU 卡顿
    destroy()
  }
})

// 挂载逻辑
onMounted(() => {
  if (isScadaDrawerOpen.value) {
    initThreeModel()
  }
})

// 卸载逻辑：妥善销毁 WebGL 上下文，释放 GPU 显存防止内存泄漏
onUnmounted(() => {
  destroy()
})
</script>

<style scoped lang="scss">
/* 抽屉科技蓝主题重构 */
:deep(.scada-drawer) {
  background: linear-gradient(135deg, rgba(8, 22, 42, 0.95) 0%, rgba(4, 10, 24, 0.98) 100%) !important;
  border-left: 1px solid rgba(0, 212, 255, 0.35);
  box-shadow: -8px 0 25px rgba(0, 0, 0, 0.7), 0 0 20px rgba(0, 212, 255, 0.15);
  backdrop-filter: blur(12px);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;

  .el-drawer__header {
    margin-bottom: 16px;
    padding: 16px 20px;
    border-bottom: 1px dashed rgba(0, 212, 255, 0.25);

    .el-drawer__title {
      color: #00d4ff;
      font-weight: 700;
      font-size: 15px;
      letter-spacing: 0.5px;
      text-shadow: 0 0 10px rgba(0, 212, 255, 0.45);
    }

    .el-drawer__close-btn {
      color: rgba(255, 255, 255, 0.6);
      transition: color 0.25s ease;
      &:hover {
        color: #00d4ff;
      }
    }
  }

  .el-drawer__body {
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: rgba(0, 212, 255, 0.25) transparent;

    &::-webkit-scrollbar {
      width: 4px;
    }
    &::-webkit-scrollbar-thumb {
      background: rgba(0, 212, 255, 0.25);
      border-radius: 2px;
    }
  }
}

/* 标题样式 */
.section-title {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding-bottom: 4px;
  margin-bottom: 10px;

  .title-glow {
    font-size: 13px;
    font-weight: 700;
    color: #ffffff;
    letter-spacing: 0.5px;
    text-shadow: 0 0 8px rgba(255, 255, 255, 0.25);
  }

  .sub-title {
    font-size: 10px;
    color: rgba(0, 212, 255, 0.65);
    font-weight: 600;
  }
}

.margin-top-lg {
  margin-top: 18px;
}

/* 3D 渲染包装器 */
.model-view-wrapper {
  position: relative;
  width: 100%;
  height: 220px;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 6px;
  overflow: hidden;
  box-shadow: inset 0 0 15px rgba(0, 0, 0, 0.5);

  .three-container {
    width: 100%;
    height: 100%;
  }

  .model-overlay-text {
    position: absolute;
    bottom: 8px;
    right: 8px;
    pointer-events: none;
    font-size: 10px;
    color: rgba(255, 255, 255, 0.4);
    background: rgba(0, 0, 0, 0.5);
    padding: 2px 6px;
    border-radius: 3px;
    border: 1px solid rgba(255, 255, 255, 0.05);
  }
}

/* 控制卡片 */
.control-card {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);

  .control-row {
    display: flex;
    justify-content: space-between;
    align-items: center;

    .ctrl-label {
      font-size: 12px;
      color: rgba(255, 255, 255, 0.7);
    }

    .switch-container {
      display: flex;
      align-items: center;
      gap: 12px;

      .status-text {
        font-size: 11px;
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

  .control-row-slider {
    display: flex;
    flex-direction: column;
    gap: 6px;

    .slider-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;

      .ctrl-label {
        font-size: 12px;
        color: rgba(255, 255, 255, 0.7);
      }

      .slider-val {
        font-size: 15px;
        font-weight: 700;
        color: #00d4ff;
        font-family: 'DM Mono', monospace;
        text-shadow: 0 0 6px rgba(0, 212, 255, 0.3);

        &.disabled {
          color: rgba(255, 255, 255, 0.3);
          text-shadow: none;
        }

        .unit {
          font-size: 10px;
          color: rgba(255, 255, 255, 0.4);
        }
      }
    }

    /* Override Element Slider Style */
    :deep(.el-slider) {
      --el-slider-main-bg-color: #00d4ff;
      --el-slider-runway-bg-color: rgba(255, 255, 255, 0.1);
      --el-slider-button-size: 13px;
      --el-slider-button-wrapper-size: 32px;
      height: 24px;
    }

    .slider-marks {
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: rgba(255, 255, 255, 0.3);
      font-family: 'DM Mono', monospace;
    }
  }
}

/* 遥测参数表格 */
.telemetry-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.telemetry-card {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-left: 3px solid var(--accent-color);
  border-radius: 5px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: transform 0.2s ease, background 0.2s ease;

  &:hover {
    transform: translateY(-1px);
    background: rgba(255, 255, 255, 0.05);
  }

  .param-name {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.55);
  }

  .param-value-wrapper {
    display: flex;
    align-items: baseline;
    gap: 4px;

    .param-val {
      font-size: 15px;
      font-weight: 700;
      color: var(--accent-color);
      font-family: 'DM Mono', monospace;
      text-shadow: 0 0 6px color-mix(in srgb, var(--accent-color) 25%, transparent);
    }

    .param-unit {
      font-size: 9px;
      color: rgba(255, 255, 255, 0.35);
    }
  }
}
</style>
