import { ref, reactive, onMounted, onUnmounted, computed } from 'vue'

/**
 * @fileoverview 污水处理系统全景数字孪生 — 共享数据 Composable
 *
 * 功能概述：
 * - 定义完整设施清单（污水厂、泵站、阀门井、调蓄池、截流设施等 25+ 个节点）
 * - 定义管线连接关系（30+ 条管线）
 * - 定义水体（6 条河流/湖泊）
 * - Mock 数据模拟器为所有设施提供实时遥测波动
 * - 全局单例状态，支持多组件共享
 *
 * 遵循 Google 编程规范，代码自带详细中文注释。
 */

// ============================================================
// 枚举 & 类型定义
// ============================================================

/** 设施类型枚举 */
export type FacilityType =
  | 'treatment_plant'   // 污水处理厂
  | 'pump_station'      // 泵站
  | 'valve_well'        // 阀门井
  | 'gate_well'         // 闸门井
  | 'storage_tank'      // 调蓄池
  | 'interceptor'       // 截流设施
  | 'inspection_well'   // 检查井
  | 'integrated_pump'   // 一体化泵站
  | 'other'             // 其他设施

/** 水体类型 */
export type WaterBodyType = 'river' | 'lake'

/** 单个监测变量配置 */
export interface VariableConfig {
  key: string          // 唯一标识（英文）
  name: string         // 中文名称
  unit: string         // 物理单位
  defaultValue: number // 默认/基准值
  color: string        // 主题色（用于 UI 渲染）
}

/** 设施配置（泛化的节点定义） */
export interface FacilityConfig {
  id: string              // 设施唯一 ID
  name: string            // 中文名称
  type: FacilityType      // 设施类型
  lon: number             // 经度（绝对值）
  lat: number             // 纬度（绝对值）
  icon: string            // 图标路径
  showDataCard: boolean   // 是否显示悬浮数据卡片
  variables: VariableConfig[]  // 监测变量列表（为空则不显示数据）
  /** 为兼容旧版 PumpDataCards 使用的偏移量 */
  lonOffset: number
  latOffset: number
}

/** 管线配置 */
export interface PipelineConfig {
  id: string          // 管线唯一 ID
  from: string        // 起始设施 ID
  to: string          // 终止设施 ID
  color: string       // 管线颜色（CSS 格式）
  width: number       // 管线宽度（像素）
  flowLinked: boolean  // 是否与泵站启停联动流动动画
  linkedStation?: string // 联动的泵站 ID（仅 flowLinked=true 时有效）
}

/** 水体配置 */
export interface WaterBodyConfig {
  id: string
  name: string
  type: WaterBodyType
  color: string            // 填充颜色
  outlineColor: string     // 轮廓颜色
  /** 坐标点列表 [lon, lat, lon, lat, ...] */
  coordinates: number[]
}

/** 泵站运行控制状态 */
export interface StationControlState {
  isRunning: boolean
  targetFlowRate: number
}

// ============================================================
// 工厂中心坐标常量
// ============================================================
export const FACTORY_LON = 115.932114
export const FACTORY_LAT = 29.700722

// ============================================================
// 五个监测变量的模板定义（主要设施共用）
// ============================================================
const variableTemplates: VariableConfig[] = [
  { key: 'waterLevel',    name: '液位',     unit: 'm',    defaultValue: 4.60,   color: '#00f0ff' },
  { key: 'flowRate',      name: '瞬时流量', unit: 'm\u00B3/h', defaultValue: 914.10, color: '#ffaa00' },
  { key: 'inletCOD',      name: '进水COD',  unit: 'mg/L', defaultValue: 165.17, color: '#00ff88' },
  { key: 'inletNitrogen', name: '进水总氮', unit: 'mg/L', defaultValue: 42.80,  color: '#bd93f9' },
  { key: 'inletPhosphorus', name: '进水总磷', unit: 'mg/L', defaultValue: 3.63,  color: '#ff79c6' },
]

/** 简化变量模板（仅液位和流量，用于小型设施） */
const simpleVariables: VariableConfig[] = [
  { key: 'waterLevel', name: '液位',     unit: 'm',    defaultValue: 4.60, color: '#00f0ff' },
  { key: 'flowRate',   name: '瞬时流量', unit: 'm\u00B3/h', defaultValue: 914.10, color: '#ffaa00' },
]

/**
 * 为变量模板生成带随机偏移的副本
 * @param templates 变量模板数组
 * @param index 设施序号（用于生成差异化基准值）
 */
const makeVariables = (templates: VariableConfig[], index: number): VariableConfig[] => {
  return templates.map(v => ({
    ...v,
    defaultValue: v.defaultValue * (1 + 0.02 * index),
  }))
}

// ============================================================
// 完整设施清单 — 25+ 个节点
// ============================================================

/** 所有设施的统一注册表 */
export const facilities: FacilityConfig[] = [
  // ── 污水处理厂（4 座）──
  {
    id: 'plant_hewenhu',
    name: '鹤问湖二期污水厂',
    type: 'treatment_plant',
    lon: FACTORY_LON - 0.0145,
    lat: FACTORY_LAT + 0.002,
    lonOffset: -0.0145,
    latOffset: 0.002,
    icon: '/images/icons/treatment_plant.svg',
    showDataCard: true,
    variables: makeVariables(variableTemplates, 0),
  },
  {
    id: 'plant_lianghe',
    name: '两河污水处理厂',
    type: 'treatment_plant',
    lon: FACTORY_LON - 0.010,
    lat: FACTORY_LAT - 0.019,
    lonOffset: -0.010,
    latOffset: -0.019,
    icon: '/images/icons/treatment_plant.svg',
    showDataCard: true,
    variables: makeVariables(variableTemplates, 1),
  },
  {
    id: 'plant_baishui',
    name: '白水湖污水处理厂',
    type: 'treatment_plant',
    lon: FACTORY_LON + 0.038,
    lat: FACTORY_LAT + 0.019,
    lonOffset: 0.038,
    latOffset: 0.019,
    icon: '/images/icons/treatment_plant.svg',
    showDataCard: true,
    variables: makeVariables(variableTemplates, 2),
  },
  {
    id: 'plant_jiaotan',
    name: '蛟滩污水处理厂',
    type: 'treatment_plant',
    lon: FACTORY_LON - 0.036,
    lat: FACTORY_LAT - 0.016,
    lonOffset: -0.036,
    latOffset: -0.016,
    icon: '/images/icons/treatment_plant.svg',
    showDataCard: true,
    variables: makeVariables(variableTemplates, 3),
  },

  // ── 泵站（12 座，其中前 3 座为已有泵站）──
  {
    id: 'station1',
    name: '1号泵站',
    type: 'pump_station',
    lon: FACTORY_LON - 0.012,
    lat: FACTORY_LAT - 0.008,
    lonOffset: -0.012,
    latOffset: -0.008,
    icon: '/images/icons/pump_station.svg',
    showDataCard: true,
    variables: makeVariables(variableTemplates, 0),
  },
  {
    id: 'station2',
    name: '2号泵站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.002,
    lat: FACTORY_LAT - 0.006,
    lonOffset: 0.002,
    latOffset: -0.006,
    icon: '/images/icons/pump_station.svg',
    showDataCard: true,
    variables: makeVariables(variableTemplates, 1),
  },
  {
    id: 'station3',
    name: '3号泵站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.016,
    lat: FACTORY_LAT - 0.009,
    lonOffset: 0.016,
    latOffset: -0.009,
    icon: '/images/icons/pump_station.svg',
    showDataCard: true,
    variables: makeVariables(variableTemplates, 2),
  },
  {
    id: 'station4',
    name: '4号泵站',
    type: 'pump_station',
    lon: FACTORY_LON - 0.016,
    lat: FACTORY_LAT - 0.015,
    lonOffset: -0.016,
    latOffset: -0.015,
    icon: '/images/icons/pump_station.svg',
    showDataCard: true,
    variables: makeVariables(simpleVariables, 3),
  },
  {
    id: 'station_huanwei',
    name: '环卫泵站',
    type: 'pump_station',
    lon: FACTORY_LON - 0.014,
    lat: FACTORY_LAT + 0.010,
    lonOffset: -0.014,
    latOffset: 0.010,
    icon: '/images/icons/pump_station.svg',
    showDataCard: true,
    variables: makeVariables(simpleVariables, 4),
  },
  {
    id: 'station_longkaihe',
    name: '龙开河泵站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.006,
    lat: FACTORY_LAT + 0.008,
    lonOffset: 0.006,
    latOffset: 0.008,
    icon: '/images/icons/pump_station.svg',
    showDataCard: true,
    variables: makeVariables(simpleVariables, 5),
  },
  {
    id: 'station_balihu',
    name: '八里湖泵站',
    type: 'pump_station',
    lon: FACTORY_LON - 0.008,
    lat: FACTORY_LAT - 0.003,
    lonOffset: -0.008,
    latOffset: -0.003,
    icon: '/images/icons/pump_station.svg',
    showDataCard: true,
    variables: makeVariables(simpleVariables, 6),
  },
  {
    id: 'station_shuili',
    name: '泵九高速泵站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.012,
    lat: FACTORY_LAT + 0.004,
    lonOffset: 0.012,
    latOffset: 0.004,
    icon: '/images/icons/pump_station.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 7),
  },
  {
    id: 'station_mucai',
    name: '木材厂雨水泵站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.020,
    lat: FACTORY_LAT - 0.002,
    lonOffset: 0.020,
    latOffset: -0.002,
    icon: '/images/icons/pump_station.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 8),
  },
  {
    id: 'station_caojiujiang',
    name: '曹家山泵站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.028,
    lat: FACTORY_LAT + 0.008,
    lonOffset: 0.028,
    latOffset: 0.008,
    icon: '/images/icons/pump_station.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 9),
  },
  {
    id: 'station_qinger',
    name: '宋家牌楼站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.036,
    lat: FACTORY_LAT + 0.006,
    lonOffset: 0.036,
    latOffset: 0.006,
    icon: '/images/icons/pump_station.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 10),
  },
  {
    id: 'station_temp4',
    name: '4号临时泵站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.014,
    lat: FACTORY_LAT - 0.018,
    lonOffset: 0.014,
    latOffset: -0.018,
    icon: '/images/icons/pump_station.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 11),
  },

  // ── 阀门井（4 座）──
  {
    id: 'valve_w32',
    name: 'W32阀门井(十里河)',
    type: 'valve_well',
    lon: FACTORY_LON - 0.004,
    lat: FACTORY_LAT - 0.012,
    lonOffset: -0.004,
    latOffset: -0.012,
    icon: '/images/icons/valve_well.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 12),
  },
  {
    id: 'valve_w52',
    name: 'W52阀门井(鼓型)',
    type: 'valve_well',
    lon: FACTORY_LON - 0.006,
    lat: FACTORY_LAT - 0.014,
    lonOffset: -0.006,
    latOffset: -0.014,
    icon: '/images/icons/valve_well.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 13),
  },

  // ── 闸门井（3 座）──
  {
    id: 'gate_w1',
    name: 'W1闸门井',
    type: 'gate_well',
    lon: FACTORY_LON + 0.018,
    lat: FACTORY_LAT - 0.012,
    lonOffset: 0.018,
    latOffset: -0.012,
    icon: '/images/icons/gate_well.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 14),
  },
  {
    id: 'gate_west1',
    name: '西区1号截流井',
    type: 'gate_well',
    lon: FACTORY_LON + 0.010,
    lat: FACTORY_LAT + 0.014,
    lonOffset: 0.010,
    latOffset: 0.014,
    icon: '/images/icons/gate_well.svg',
    showDataCard: false,
    variables: [],
  },
  {
    id: 'gate_west2',
    name: '西区2号截流井',
    type: 'gate_well',
    lon: FACTORY_LON + 0.016,
    lat: FACTORY_LAT + 0.014,
    lonOffset: 0.016,
    latOffset: 0.014,
    icon: '/images/icons/gate_well.svg',
    showDataCard: false,
    variables: [],
  },

  // ── 调蓄池（3 座）──
  {
    id: 'tank_1',
    name: '1号调蓄池',
    type: 'storage_tank',
    lon: FACTORY_LON + 0.024,
    lat: FACTORY_LAT + 0.002,
    lonOffset: 0.024,
    latOffset: 0.002,
    icon: '/images/icons/storage_tank.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 15),
  },
  {
    id: 'tank_2',
    name: '2号调蓄池',
    type: 'storage_tank',
    lon: FACTORY_LON + 0.026,
    lat: FACTORY_LAT + 0.000,
    lonOffset: 0.026,
    latOffset: 0.000,
    icon: '/images/icons/storage_tank.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 16),
  },
  {
    id: 'tank_7',
    name: '7号调蓄池',
    type: 'storage_tank',
    lon: FACTORY_LON + 0.002,
    lat: FACTORY_LAT - 0.020,
    lonOffset: 0.002,
    latOffset: -0.020,
    icon: '/images/icons/storage_tank.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 17),
  },

  // ── 截流/一体化设施 ──
  {
    id: 'interceptor_longkaihe',
    name: '龙开河路一体化泵站',
    type: 'integrated_pump',
    lon: FACTORY_LON + 0.000,
    lat: FACTORY_LAT + 0.010,
    lonOffset: 0.000,
    latOffset: 0.010,
    icon: '/images/icons/interceptor.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 18),
  },
  {
    id: 'interceptor_longkaihe_end',
    name: '龙开河末端调节池',
    type: 'interceptor',
    lon: FACTORY_LON + 0.008,
    lat: FACTORY_LAT + 0.012,
    lonOffset: 0.008,
    latOffset: 0.012,
    icon: '/images/icons/interceptor.svg',
    showDataCard: false,
    variables: [],
  },
  {
    id: 'interceptor_east',
    name: '东区调蓄站',
    type: 'interceptor',
    lon: FACTORY_LON + 0.030,
    lat: FACTORY_LAT + 0.006,
    lonOffset: 0.030,
    latOffset: 0.006,
    icon: '/images/icons/interceptor.svg',
    showDataCard: false,
    variables: [],
  },

  // ── 其他设施 ──
  {
    id: 'other_heliuchi',
    name: '合流池',
    type: 'other',
    lon: FACTORY_LON + 0.006,
    lat: FACTORY_LAT - 0.020,
    lonOffset: 0.006,
    latOffset: -0.020,
    icon: '/images/icons/storage_tank.svg',
    showDataCard: false,
    variables: [],
  },
  {
    id: 'other_zonghe',
    name: '综合区制排水',
    type: 'other',
    lon: FACTORY_LON - 0.006,
    lat: FACTORY_LAT + 0.012,
    lonOffset: -0.006,
    latOffset: 0.012,
    icon: '/images/icons/interceptor.svg',
    showDataCard: false,
    variables: [],
  },
  {
    id: 'other_fangxun',
    name: '检察院泵站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.034,
    lat: FACTORY_LAT + 0.010,
    lonOffset: 0.034,
    latOffset: 0.010,
    icon: '/images/icons/pump_station.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 19),
  },
  {
    id: 'other_wulizhan',
    name: '一五里站',
    type: 'pump_station',
    lon: FACTORY_LON + 0.036,
    lat: FACTORY_LAT + 0.010,
    lonOffset: 0.036,
    latOffset: 0.010,
    icon: '/images/icons/pump_station.svg',
    showDataCard: false,
    variables: makeVariables(simpleVariables, 20),
  },
]

// ============================================================
// 向后兼容：导出 stations（仅泵站 + 污水厂，带 showDataCard 的设施）
// ============================================================
export const stations: FacilityConfig[] = facilities.filter(
  f => f.showDataCard
)

// ============================================================
// 管线连接定义 — 30+ 条管线
// ============================================================
export const pipelines: PipelineConfig[] = [
  // ── 主干管线：泵站间连接 ──
  { id: 'pipe_s1_s2',   from: 'station1',  to: 'station2',  color: '#00d4ff', width: 3, flowLinked: true, linkedStation: 'station1' },
  { id: 'pipe_s2_s3',   from: 'station2',  to: 'station3',  color: '#00d4ff', width: 3, flowLinked: true, linkedStation: 'station2' },
  { id: 'pipe_s3_p3',   from: 'station3',  to: 'plant_baishui', color: '#00d4ff', width: 3, flowLinked: true, linkedStation: 'station3' },

  // ── 泵站到污水厂 ──
  { id: 'pipe_s1_p1',   from: 'station1',       to: 'plant_hewenhu',  color: '#4fc3f7', width: 2.5, flowLinked: true, linkedStation: 'station1' },
  { id: 'pipe_s4_p4',   from: 'station4',        to: 'plant_jiaotan',  color: '#4fc3f7', width: 2.5, flowLinked: false },
  { id: 'pipe_hw_p1',   from: 'station_huanwei', to: 'plant_hewenhu',  color: '#4fc3f7', width: 2, flowLinked: false },
  { id: 'pipe_bh_p1',   from: 'station_balihu',  to: 'plant_hewenhu',  color: '#4fc3f7', width: 2, flowLinked: false },

  // ── 龙开河流域 ──
  { id: 'pipe_lkh_int', from: 'station_longkaihe',      to: 'interceptor_longkaihe', color: '#80e0ff', width: 2, flowLinked: false },
  { id: 'pipe_int_end', from: 'interceptor_longkaihe',   to: 'interceptor_longkaihe_end', color: '#80e0ff', width: 2, flowLinked: false },
  { id: 'pipe_end_p1',  from: 'interceptor_longkaihe_end', to: 'plant_hewenhu', color: '#80e0ff', width: 2, flowLinked: false },

  // ── 南部管网 ──
  { id: 'pipe_qe_lh',   from: 'station_qinger',  to: 'plant_lianghe', color: '#00bcd4', width: 2, flowLinked: false },
  { id: 'pipe_t4_lh',   from: 'station_temp4',   to: 'plant_lianghe', color: '#00bcd4', width: 2, flowLinked: false },
  { id: 'pipe_lh_tank7', from: 'plant_lianghe',  to: 'tank_7',        color: '#00bcd4', width: 2, flowLinked: false },
  { id: 'pipe_tank7_hl', from: 'tank_7',         to: 'other_heliuchi', color: '#00bcd4', width: 1.5, flowLinked: false },

  // ── 阀门井管线 ──
  { id: 'pipe_s2_v32',  from: 'station2',  to: 'valve_w32',  color: '#ff8a65', width: 2, flowLinked: false },
  { id: 'pipe_v32_v52', from: 'valve_w32', to: 'valve_w52',  color: '#ff8a65', width: 2, flowLinked: false },
  { id: 'pipe_v52_lh',  from: 'valve_w52', to: 'plant_lianghe', color: '#ff8a65', width: 2, flowLinked: false },

  // ── 东部管网 ──
  { id: 'pipe_sl_mc',   from: 'station_shuili',  to: 'station_mucai',     color: '#66bb6a', width: 2, flowLinked: false },
  { id: 'pipe_mc_gw1',  from: 'station_mucai',   to: 'gate_w1',           color: '#66bb6a', width: 2, flowLinked: false },
  { id: 'pipe_gw1_cjj', from: 'gate_w1',         to: 'station_caojiujiang', color: '#66bb6a', width: 2, flowLinked: false },
  { id: 'pipe_cjj_p3',  from: 'station_caojiujiang', to: 'plant_baishui', color: '#66bb6a', width: 2, flowLinked: false },

  // ── 调蓄池管网 ──
  { id: 'pipe_t1_t2',   from: 'tank_1',   to: 'tank_2',    color: '#ab47bc', width: 1.5, flowLinked: false },
  { id: 'pipe_t2_p3',   from: 'tank_2',   to: 'plant_baishui', color: '#ab47bc', width: 1.5, flowLinked: false },

  // ── 截流井北部连接 ──
  { id: 'pipe_gw1_gw2', from: 'gate_west1', to: 'gate_west2', color: '#fdd835', width: 1.5, flowLinked: false },
  { id: 'pipe_gw2_lkh', from: 'gate_west2', to: 'interceptor_longkaihe_end', color: '#fdd835', width: 1.5, flowLinked: false },

  // ── 东区设施 ──
  { id: 'pipe_ie_p3',   from: 'interceptor_east', to: 'plant_baishui',   color: '#26c6da', width: 1.5, flowLinked: false },
  { id: 'pipe_fx_wl',   from: 'other_fangxun',    to: 'other_wulizhan',  color: '#26c6da', width: 1.5, flowLinked: false },

  // ── 综合区 ──
  { id: 'pipe_zh_hw',   from: 'other_zonghe', to: 'station_huanwei', color: '#78909c', width: 1.5, flowLinked: false },

  // ── 补充连接 ──
  { id: 'pipe_s4_s1',   from: 'station4',  to: 'station1',  color: '#00d4ff', width: 2, flowLinked: false },
  { id: 'pipe_p4_bh',   from: 'plant_jiaotan', to: 'station_balihu', color: '#4fc3f7', width: 2, flowLinked: false },
  { id: 'pipe_wl_qe',   from: 'other_wulizhan', to: 'station_qinger', color: '#26c6da', width: 2, flowLinked: false },
]

// ============================================================
// 水体定义 — 6 条河流 / 湖泊
// ============================================================
export const waterBodies: WaterBodyConfig[] = [
  {
    id: 'water_changjiang',
    name: '长 江',
    type: 'river',
    color: 'rgba(0, 100, 180, 0.25)',
    outlineColor: 'rgba(0, 180, 255, 0.6)',
    coordinates: [
      FACTORY_LON - 0.025, FACTORY_LAT + 0.020,
      FACTORY_LON + 0.045, FACTORY_LAT + 0.020,
      FACTORY_LON + 0.045, FACTORY_LAT + 0.023,
      FACTORY_LON - 0.025, FACTORY_LAT + 0.023,
    ],
  },
  {
    id: 'water_shilihe',
    name: '十里河',
    type: 'river',
    color: 'rgba(0, 80, 160, 0.2)',
    outlineColor: 'rgba(0, 160, 220, 0.5)',
    coordinates: [
      FACTORY_LON - 0.020, FACTORY_LAT + 0.003,
      FACTORY_LON + 0.030, FACTORY_LAT + 0.003,
      FACTORY_LON + 0.030, FACTORY_LAT + 0.005,
      FACTORY_LON - 0.020, FACTORY_LAT + 0.005,
    ],
  },
  {
    id: 'water_lianxihe',
    name: '濂溪河',
    type: 'river',
    color: 'rgba(0, 80, 160, 0.2)',
    outlineColor: 'rgba(0, 160, 220, 0.5)',
    coordinates: [
      FACTORY_LON + 0.022, FACTORY_LAT - 0.010,
      FACTORY_LON + 0.024, FACTORY_LAT - 0.010,
      FACTORY_LON + 0.024, FACTORY_LAT + 0.015,
      FACTORY_LON + 0.022, FACTORY_LAT + 0.015,
    ],
  },
  {
    id: 'water_yilihe',
    name: '一里河',
    type: 'river',
    color: 'rgba(0, 80, 160, 0.2)',
    outlineColor: 'rgba(0, 160, 220, 0.5)',
    coordinates: [
      FACTORY_LON + 0.004, FACTORY_LAT - 0.015,
      FACTORY_LON + 0.020, FACTORY_LAT - 0.015,
      FACTORY_LON + 0.020, FACTORY_LAT - 0.013,
      FACTORY_LON + 0.004, FACTORY_LAT - 0.013,
    ],
  },
  {
    id: 'water_balihu',
    name: '八里湖',
    type: 'lake',
    color: 'rgba(0, 60, 140, 0.3)',
    outlineColor: 'rgba(0, 200, 255, 0.7)',
    coordinates: [
      FACTORY_LON - 0.014, FACTORY_LAT - 0.006,
      FACTORY_LON - 0.006, FACTORY_LAT - 0.006,
      FACTORY_LON - 0.005, FACTORY_LAT - 0.001,
      FACTORY_LON - 0.007, FACTORY_LAT + 0.002,
      FACTORY_LON - 0.013, FACTORY_LAT + 0.002,
      FACTORY_LON - 0.015, FACTORY_LAT - 0.002,
    ],
  },
  {
    id: 'water_baishuihu',
    name: '白水湖',
    type: 'lake',
    color: 'rgba(0, 60, 140, 0.3)',
    outlineColor: 'rgba(0, 200, 255, 0.7)',
    coordinates: [
      FACTORY_LON + 0.028, FACTORY_LAT + 0.010,
      FACTORY_LON + 0.038, FACTORY_LAT + 0.010,
      FACTORY_LON + 0.040, FACTORY_LAT + 0.014,
      FACTORY_LON + 0.037, FACTORY_LAT + 0.017,
      FACTORY_LON + 0.030, FACTORY_LAT + 0.017,
      FACTORY_LON + 0.027, FACTORY_LAT + 0.013,
    ],
  },
]

// ============================================================
// 全局单例响应式状态
// ============================================================

/** 所有设施的实时遥测数据 */
const stationData = reactive<Record<string, Record<string, number>>>({})

// 初始化数据结构（遍历所有带变量的设施）
facilities.forEach(facility => {
  if (facility.variables.length > 0) {
    stationData[facility.id] = {}
    facility.variables.forEach(v => {
      stationData[facility.id][v.key] = v.defaultValue
    })
  }
})

/** 泵站运行控制状态（仅泵站类型设施） */
const stationControls = reactive<Record<string, StationControlState>>({})

// 为所有泵站、一体化泵站及污水处理厂初始化控制状态
facilities
  .filter(f => f.type === 'pump_station' || f.type === 'treatment_plant' || f.type === 'integrated_pump')
  .forEach((f, index) => {
    stationControls[f.id] = {
      isRunning: true,
      targetFlowRate: 914.10 * (1 + 0.02 * index),
    }
  })

/** 当前左侧面板选中的设施 ID */
const activeStationId = ref<string>('station1')

/** 全局 SCADA 控制抽屉的开启状态 */
const isScadaDrawerOpen = ref<boolean>(false)

/** 已被点击并展开数据卡片的设施 ID 列表 */
const revealedStationIds = ref<string[]>([])

/** 当前选中设施的配置（计算属性） */
const activeStation = computed(() => {
  return facilities.find(f => f.id === activeStationId.value) || facilities[0]
})

/** 当前选中设施的实时数据（计算属性） */
const activeStationData = computed(() => {
  return stationData[activeStationId.value] || {}
})

// ============================================================
// Mock 数据波动模拟器（支持全量设施）
// ============================================================
let mockTimer: ReturnType<typeof setInterval> | null = null
let useCount = 0

/**
 * 启动模拟数据波动
 * 每 1.5 秒对所有设施的所有变量施加随机浮动
 * 联动启停状态：如果泵停机，流量归零
 */
const startMockFluctuation = () => {
  if (mockTimer) return
  mockTimer = setInterval(() => {
    facilities.forEach(facility => {
      if (facility.variables.length === 0) return

      const ctrl = stationControls[facility.id]
      facility.variables.forEach(v => {
        if (v.key === 'flowRate' && ctrl) {
          if (!ctrl.isRunning) {
            // 停机状态下瞬时流量强制归零
            stationData[facility.id][v.key] = 0
          } else {
            // 在设定值附近做正常工况浮动
            const base = ctrl.targetFlowRate
            const fluctuation = (Math.random() - 0.5) * 2 * (base * 0.01)
            stationData[facility.id][v.key] = Math.max(0, base + fluctuation)
          }
        } else {
          // 其它物理量维持正常波动
          const base = v.defaultValue
          const fluctuation = (Math.random() - 0.5) * 2 * (base * 0.01)
          if (stationData[facility.id]) {
            stationData[facility.id][v.key] = Math.max(0, base + fluctuation)
          }
        }
      })
    })
  }, 1500)
}

/** 停止模拟器 */
const stopMockFluctuation = () => {
  if (mockTimer) {
    clearInterval(mockTimer)
    mockTimer = null
  }
}

// ============================================================
// 全局模型 Blob URL 缓存单例，防止重复下载并复用内存缓存
// ============================================================
const modelBlobUrls = reactive<Record<string, string>>({})

/**
 * 获取本地缓存的模型 URL。如果已缓存则返回 blob: URL，否则返回原始 URL。
 */
export const getModelUrl = (originalUrl: string): string => {
  return modelBlobUrls[originalUrl] || originalUrl
}

// ============================================================
// 导出的 Composable 入口
// ============================================================
export function useMapData() {
  onMounted(() => {
    useCount++
    if (useCount === 1) {
      startMockFluctuation()
    }
  })

  onUnmounted(() => {
    useCount--
    if (useCount === 0) {
      stopMockFluctuation()
    }
  })

  return {
    // 设施相关
    facilities,
    stations,
    stationData,
    activeStationId,
    activeStation,
    activeStationData,
    stationControls,
    isScadaDrawerOpen,
    revealedStationIds,
    // 管线与水体
    pipelines,
    waterBodies,
    // 全局模型 Blob 缓存
    modelBlobUrls,
    getModelUrl,
    // 常量
    FACTORY_LON,
    FACTORY_LAT,
  }
}
