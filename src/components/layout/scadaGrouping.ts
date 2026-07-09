/**
 * 工艺流程组态的「一期/二期」与「分类」数据映射处理（无 Vue 依赖的纯函数）。
 * 
 * 元数据定义：
 *  - group/phase: '1' 为一期，'2' 为二期
 *  - category: 'process' 为工艺流程，'energy' 为节能降耗
 *  - isShielded: 是否被屏蔽显示
 */

export type ScadaPhase = '1' | '2'
export type ScadaMenuCategory = 'process' | 'energy'

export const CURRENT_PHASE_KEY = 'scada_current_phase'

export interface ScadaGroupableItem {
  id: string | number
  [key: string]: any
}

export interface ProcessMenuLeaf {
  id: string
  name: string
  path: string
}

export interface ProcessMenuSortTrigger {
  id: string
  name: string
  path: string
}

export type ProcessMenuChild = ProcessMenuLeaf | ProcessMenuSortTrigger

/**
 * 从 localStorage 读取当前展示期（一期/二期），默认二期。
 * 注：这是纯前端 UI 的一/二期筛选状态，非后台组态元数据，保留为本地持久化。
 */
export function readCurrentPhase(): ScadaPhase {
  const v = localStorage.getItem(CURRENT_PHASE_KEY)
  return v === '1' || v === '2' ? v : '2'
}

/**
 * 持久化当前展示期状态。
 */
export function writeCurrentPhase(phase: ScadaPhase): void {
  localStorage.setItem(CURRENT_PHASE_KEY, phase)
}

/**
 * 将后端接口获取的数据转换并挂载规范的属性字段 (group, category, isShielded)，并根据 sort 权重排序。
 */
export function attachGroup<T extends ScadaGroupableItem>(
  list: T[],
): Array<T & { group: ScadaPhase; category: ScadaMenuCategory; isShielded: boolean }> {
  const sorted = [...list].sort((a, b) => {
    const sortA = a.sort !== undefined ? Number(a.sort) : 9999
    const sortB = b.sort !== undefined ? Number(b.sort) : 9999
    return sortA - sortB
  })

  return sorted.map((item) => {
    // period: 1 = 一期, 2 = 二期
    const periodVal = item.period !== undefined ? item.period : item.period
    const group: ScadaPhase = String(periodVal) === '1' ? '1' : '2'

    // menuState / menu_state: 1 = 工艺流程, 2 = 节能降耗
    const menuStateVal = item.menuState !== undefined ? item.menuState : item.menu_state
    const category: ScadaMenuCategory = String(menuStateVal) === '2' ? 'energy' : 'process'

    // display: 1 = 显示, 2 = 不显示
    const displayVal = item.display !== undefined ? item.display : item.display
    const isShielded = displayVal !== undefined && Number(displayVal) !== 1

    return {
      ...item,
      group,
      category,
      isShielded,
    }
  })
}

/**
 * 构造「工艺流程」菜单的扁平 children：
 * 仅包含指派为 `phase` 且分类为 `process` 的组态（顺序即展示顺序），末尾追加「菜单排序」触发项。
 */
export function buildFlatProcessChildren(
  scadaList: Array<ScadaGroupableItem & { name: string; group?: ScadaPhase; category?: ScadaMenuCategory; templeteId?: string }>,
  basePath: string,
  phase: ScadaPhase,
): ProcessMenuChild[] {
  const leaves: ProcessMenuLeaf[] = scadaList
    .filter((s) => (s.group || '2') === phase && (s.category || 'process') === 'process')
    .map((s) => ({
      id: `scada-${s.id}`,
      name: s.name,
      path: `${basePath}/${s.id}?templeteId=${s.templeteId || ''}&title=${encodeURIComponent(s.name)}`,
    }))

  return [...leaves, { id: 'scada-sort-trigger', name: '菜单排序', path: '#scada-sort' }]
}

/**
 * 构造「节能降耗」菜单的扁平 children：
 * 包含默认的能耗分析面板，以及指派为 `phase` 且分类为 `energy` 的组态，末尾配置「菜单排序」。
 */
export function buildFlatEnergyChildren(
  scadaList: Array<ScadaGroupableItem & { name: string; group?: ScadaPhase; category?: ScadaMenuCategory; templeteId?: string }>,
  basePath: string,
  phase: ScadaPhase,
  defaultPath: string,
): ProcessMenuChild[] {
  const leaves: ProcessMenuLeaf[] = scadaList
    .filter((s) => (s.group || '2') === phase && s.category === 'energy')
    .map((s) => ({
      id: `scada-${s.id}`,
      name: s.name,
      path: `${basePath}/${s.id}?templeteId=${s.templeteId || ''}&title=${encodeURIComponent(s.name)}`,
    }))

  return [
    {
      id: 'energy-consumption-dashboard',
      name: '节能降耗看板',
      path: defaultPath,
    },
    ...leaves,
    { id: 'scada-sort-trigger', name: '菜单排序', path: '#scada-sort' }
  ]
}
