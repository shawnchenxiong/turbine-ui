/**
 * 工艺流程组态的「一期/二期」分组与当前期切换（纯函数，无 Vue 依赖）。
 *
 * 三份本地存储：
 *  - scada_group_map      每个组态指派的期 { [id]: '1'|'2' }，默认二期
 *  - scada_menu_category_map 每个组态指派的分类 { [id]: 'process'|'energy' }，默认工艺流程
 *  - scada_current_phase  当前展示的期 '1'|'2'，默认二期
 * 与既有屏蔽名单 scada_shielded_ids 同模式（每浏览器本地）。
 */

/** 阶段：'1' = 一期，'2' = 二期 */
export type ScadaPhase = '1' | '2'

/** 分类：'process' = 工艺流程，'energy' = 节能降耗 (原能耗分析) */
export type ScadaMenuCategory = 'process' | 'energy'

export const GROUP_STORAGE_KEY = 'scada_group_map'
export const CATEGORY_STORAGE_KEY = 'scada_menu_category_map'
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
 * 从 localStorage 读取分组指派表。解析失败或为空时返回空对象。
 */
export function readScadaGroupMap(): Record<string, ScadaPhase> {
  try {
    const raw = localStorage.getItem(GROUP_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

/**
 * 把分组指派表写入 localStorage。
 */
export function writeScadaGroupMap(map: Record<string, ScadaPhase>): void {
  localStorage.setItem(GROUP_STORAGE_KEY, JSON.stringify(map))
}

/**
 * 从 localStorage 读取分类指派表。解析失败或为空时返回空对象。
 */
export function readScadaCategoryMap(): Record<string, ScadaMenuCategory> {
  try {
    const raw = localStorage.getItem(CATEGORY_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

/**
 * 把分类指派表写入 localStorage。
 */
export function writeScadaCategoryMap(map: Record<string, ScadaMenuCategory>): void {
  localStorage.setItem(CATEGORY_STORAGE_KEY, JSON.stringify(map))
}

/**
 * 读取当前展示期，默认二期。
 */
export function readCurrentPhase(): ScadaPhase {
  const v = localStorage.getItem(CURRENT_PHASE_KEY)
  return v === '1' || v === '2' ? v : '2'
}

/**
 * 持久化当前展示期。
 */
export function writeCurrentPhase(phase: ScadaPhase): void {
  localStorage.setItem(CURRENT_PHASE_KEY, phase)
}

/**
 * 给每个组态挂上 `group` 字段（默认 '2' = 二期）与 `category` 字段（默认 'process' = 工艺流程）。不修改原对象。
 */
export function attachGroup<T extends ScadaGroupableItem>(
  list: T[],
  groupMap: Record<string, ScadaPhase> = readScadaGroupMap(),
  categoryMap: Record<string, ScadaMenuCategory> = readScadaCategoryMap(),
): Array<T & { group: ScadaPhase; category: ScadaMenuCategory }> {
  return list.map((item) => ({
    ...item,
    group: groupMap[String(item.id)] || '2',
    category: categoryMap[String(item.id)] || 'process',
  }))
}

/**
 * 构造「工艺流程」菜单的扁平 children：
 * 仅包含指派为 `phase` 且分类为 `process` 的组态（顺序即展示顺序），末尾追加「菜单排序」触发项。
 *
 * @param scadaList  已挂 group 和 category 字段的组态列表
 * @param basePath   例如 '/es/monitor/scada'
 * @param phase      当前展示期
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
 *
 * @param scadaList    已挂 group 和 category 字段的组态列表
 * @param basePath     例如 '/es/monitor/scada'
 * @param phase        当前展示期
 * @param defaultPath  默认的能耗分析面板页面路径，例如 '/es/analysis/energy-consumption'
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
