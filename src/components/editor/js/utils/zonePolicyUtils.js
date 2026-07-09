/* eslint-disable */
// 组件级权限策略纯函数（无 mxGraph 依赖，可被 node 直接 import 测试）。
// opt-out 语义：默认所有角色、所有能力都允许；只记录"被取消的角色"。
// 策略 shape：{ version, components: { <cellId>: { see:[被拒roleCode], operate:[...], edit:[...] } } }
// 某组件/某能力未出现在 components 中 = 该能力对所有人开放（默认全允许，向后兼容）。

export function parseZonePolicy(jsonStr) {
  if (!jsonStr) return { version: 1, components: {} };
  try {
    const obj = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    return { version: obj.version || 1, components: obj.components || {} };
  } catch (e) {
    return { version: 1, components: {} };
  }
}

export function serializeZonePolicy(policy) {
  const p = policy || { version: 1, components: {} };
  return JSON.stringify({ version: p.version || 1, components: p.components || {} });
}

/**
 * opt-out 判定：当前用户(roleCodes)能否对 cellId 执行 capability。
 * 默认全允许；用户只要拥有任一"未被取消"的角色即允许。
 *  - capability 非字符串/空 -> 拒绝（fail closed）
 *  - roleCodes == null（身份未知）-> fail open
 *  - cellId == null / 组件未配置 / 该能力无拒绝清单 -> 允许
 *  - 否则：用户有任一角色不在拒绝清单里 -> 允许；否则拒绝
 */
export function can(policy, cellId, capability, roleCodes) {
  if (typeof capability !== 'string' || capability.length === 0) return false;
  if (roleCodes == null) return true;
  if (cellId == null) return true;
  const comps = (policy && policy.components) || {};
  const acl = comps[cellId];
  if (!acl) return true;
  if (acl[capability] === undefined) return true;
  const denied = acl[capability] || [];
  return roleCodes.some(r => denied.indexOf(r) < 0);
}

/**
 * opt-out 写入：设置某角色对一组组件的某能力是否允许。
 *  granted=false（取消勾选）-> 把该角色加入拒绝清单；
 *  granted=true（勾选）-> 从拒绝清单移除；清单空则删除该能力键（回到默认全允许）。
 */
export function setComponentGranted(policy, cellIds, capability, roleCode, granted) {
  if (!policy.components) policy.components = {};
  cellIds.forEach(id => {
    if (!policy.components[id]) policy.components[id] = {};
    const acl = policy.components[id];
    if (!Array.isArray(acl[capability])) acl[capability] = [];
    const i = acl[capability].indexOf(roleCode);
    if (granted) {
      if (i >= 0) acl[capability].splice(i, 1);
    } else {
      if (i < 0) acl[capability].push(roleCode);
    }
    if (acl[capability].length === 0) delete acl[capability];
    if (Object.keys(acl).length === 0) delete policy.components[id];
  });
}

// 该组件是否设了任何限制（任一能力的拒绝清单非空）
export function componentHasRestriction(policy, cellId) {
  const acl = (policy && policy.components && policy.components[cellId]) || null;
  if (!acl) return false;
  return Object.keys(acl).some(cap => Array.isArray(acl[cap]) && acl[cap].length > 0);
}

/**
 * 读权限：沿 cell -> 父级 -...-> 根 逐层检查 'read' 能力。
 * 任一层级把用户的所有角色都列入拒绝清单 -> 不可读。
 * 用途：组件/容器"可见但不回显数据"。把控制面板容器设为不可读，其所有子组件都不回显。
 * model 为 mxGraphModel（提供 isRoot/getParent）。
 */
export function canReadCell(policy, cell, roleCodes, model) {
  if (!cell || !model) return true;
  let c = cell;
  while (c && !model.isRoot(c)) {
    const id = c.getId ? String(c.getId()) : null;
    if (id && !can(policy, id, 'read', roleCodes)) return false;
    c = model.getParent(c);
  }
  return true;
}
