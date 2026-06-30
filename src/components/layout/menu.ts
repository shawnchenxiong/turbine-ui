export const pvMenuList = [
  {
    id: 'pv-dashboard',
    name: '综合信息',
    path: '/pv/dashboard'
  },
  {
    id: 'pv-monitor',
    name: '工艺流程',
    children: [
      { id: 'pv-process-pre-treatment', name: '预处理', path: '/pv/monitor/pre-treatment' },
      { id: 'pv-process-stage1-aao', name: 'I段AAO', path: '/pv/monitor/stage1-aao' },
      { id: 'pv-process-secondary-clarifier', name: '二沉池及出水', path: '/pv/monitor/secondary-clarifier' },
      { id: 'pv-process-sludge-dewatering', name: '污泥脱水', path: '/pv/monitor/sludge-dewatering' },
      { id: 'pv-process-high-eff-sedimentation', name: '高效沉淀池', path: '/pv/monitor/high-eff-sedimentation' },
      { id: 'pv-process-denitrification-filter', name: '反硝化深床滤池', path: '/pv/monitor/denitrification-filter' },
      { id: 'pv-process-dosing-system', name: '加药系统', path: '/pv/monitor/dosing-system' },
      { id: 'pv-process-stage2-aao', name: 'II段AAO', path: '/pv/monitor/stage2-aao' },
      { id: 'pv-process-blower-room', name: '鼓风机房', path: '/pv/monitor/blower-room' },
    ],
  },
  {
    id: 'pv-analysis',
    name: '趋势分析',
    children: [
      { id: 'pv-data-trend-query', name: '数据趋势查询', path: '/pv/analysis/data-trend-query' },
    ],
  },
  {
    id: 'pv-energy-analysis',
    name: '能耗分析（演示）',
    path: '/pv/analysis/energy-consumption',
  },
  {
    id: 'pv-diagnosis',
    name: '告警分析',
    children: [
      { id: 'pv-alarm-overview', name: '告警概览', path: '/pv/diagnosis/alarm-overview' },
      { id: 'pv-alarm-realtime', name: '实时告警', path: '/pv/diagnosis/alarm-realtime' },
      { id: 'pv-alarm-history', name: '历史告警', path: '/pv/diagnosis/alarm-history' },
      { id: 'pv-alarm-rules', name: '告警规则', path: '/pv/diagnosis/alarm-rules' },
      { id: 'pv-alarm-statistics', name: '告警统计(演示)', path: '/pv/diagnosis/alarm-statistics' },
    ],
  },
  {
    id: 'pv-maintenance',
    name: '报表查询',
    children: [], // 动态加载
  },

]

/**
 * 鹤问湖二期工厂菜单
 *
 * 工艺流程复用一期的完整静态工艺段列表（预处理→鼓风机房），
 * 原二期后端动态加载的设备监控点菜单放在「设备数据」子项中。
 */
export const esMenuList = [
  {
    id: 'es-dashboard',
    name: '综合信息',
    path: '/es/dashboard'
  },
  {
    id: 'es-monitor',
    name: '工艺流程',
    children: [], // 前半段演示前端已移除，仅保留实时由后端加载的工艺段
  },
  {
    id: 'es-analysis',
    name: '趋势分析',
    children: [
      { id: 'es-data-trend-query', name: '数据趋势查询', path: '/es/analysis/data-trend-query' },
      {
        id: 'es-device-data',
        name: '设备数据',
        // children 在运行时由 LayoutHeader 调用 monitorApi 动态填充
        children: [] as any[]
      },
    ],
  },
  {
    id: 'es-energy-analysis',
    name: '能耗分析（演示）',
    path: '/es/analysis/energy-consumption',
  },
  {
    id: 'es-diagnosis',
    name: '告警分析',
    children: [
      { id: 'es-alarm-overview', name: '告警概览', path: '/es/diagnosis/alarm-overview' },
      { id: 'es-alarm-realtime', name: '实时告警', path: '/es/diagnosis/alarm-realtime' },
      { id: 'es-alarm-history', name: '历史告警', path: '/es/diagnosis/alarm-history' },
      { id: 'es-alarm-rules', name: '告警规则', path: '/es/diagnosis/alarm-rules' },
      { id: 'es-alarm-statistics', name: '告警统计(演示)', path: '/es/diagnosis/alarm-statistics' },
    ],
  },
  {
    id: 'es-maintenance',
    name: '报表查询',
    children: [], // 动态加载
  },

]

/**
 * 风力发电机监控平台菜单
 *
 * 菜单结构与鹤问湖二期工厂保持一致
 */
export const turbineMenuList = [
  {
    id: 'turbine-dashboard',
    name: '数据总览',
    path: '/turbine/monitor/process-overview'
  },
  {
    id: 'turbine-monitor',
    name: '风机CMS数据',
    path: '/turbine/monitor/process-overview',
    children: [
      { id: 'turbine-wind-turbine', name: '风力发电机', path: '/turbine-monitor' },
      { id: 'turbine-server-panel', name: '服务端面板', path: '/turbine/monitor/server-panel' },
      { id: 'turbine-client-panel', name: '客户端面板', path: '/turbine/monitor/client-panel' },
      { id: 'turbine-rknn-ai', name: 'RKNN AI 演示平台', path: '/turbine/monitor/rknn-ai' },
    ],
  },
];