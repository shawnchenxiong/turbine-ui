/* eslint-disable */
import api from './api.js';
import { permissionState } from './permissionState.js';

// 从 JWT（X-Access-Token）payload 里解析 userId。jeecg 的 token 通常含 id / username。
function getUserIdFromJwt() {
  try {
    const token = localStorage.getItem('Access-Token');
    if (!token || token.indexOf('.') < 0) return null;
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(payload).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
    );
    const obj = JSON.parse(json);
    return obj.id || obj.userid || obj.userId || obj.username || null;
  } catch (e) {
    return null;
  }
}

// 从 jeecg 现有只读接口取当前用户的角色码 + 全量角色目录。
// 失败时返回 null（roleCodes 保持 null -> fail open），不抛错打断主流程。
export async function fetchCurrentUserRoles() {
  try {
    // ---- 1. 拿 userId：优先 getUserPermissionByToken，回退解码 JWT ----
    let userId = null;
    let userIdSource = 'none';
    try {
      const permRes = await api.getUserPermissionByToken();
      const result = (permRes && typeof permRes === 'object' && (permRes.result || permRes.data)) || {};
      const userInfo = (result && (result.userInfo || result.user)) || {};
      userId = userInfo.id || userInfo.userId || userInfo.username || null;
      if (userId) userIdSource = 'permApi';
      else console.warn('[perm] getUserPermissionByToken result keys:', result ? Object.keys(result) : 'none');
    } catch (e) {
      console.warn('[perm] getUserPermissionByToken 调用失败', e);
    }
    if (!userId) {
      userId = getUserIdFromJwt();
      if (userId) userIdSource = 'jwt';
    }
    if (!userId) {
      console.warn('[perm] 无法获取 userId (source:', userIdSource + ')，权限按 fail-open 处理');
      return null;
    }

    // ---- 2. 并行取角色目录 + 当前用户的角色 ----
    const [userRolesRes, allRolesRes] = await Promise.all([
      api.queryUserRole(userId),
      api.queryAllRoles(),
    ]);

    // 角色目录：{ result: [ { id, roleCode, roleName }, ... ] }
    const allResult = allRolesRes && (allRolesRes.result || allRolesRes.data) || [];
    const allRoles = Array.isArray(allResult) ? allResult : (allResult.records || []);
    permissionState.rolesCatalog = allRoles.map(r => ({
      id: r.id,
      roleCode: r.roleCode,
      roleName: r.roleName || r.roleCode,
    }));

    // 当前用户角色：queryUserRole 可能返回 { result: "id1,id2" } 或 { result: [{id,...}] }
    const urResult = userRolesRes && (userRolesRes.result || userRolesRes.data);
    let userRoleIds = [];
    if (typeof urResult === 'string') {
      userRoleIds = urResult.split(',').map(s => s.trim()).filter(Boolean);
    } else if (Array.isArray(urResult)) {
      userRoleIds = urResult.map(r => (r && (r.id || r.roleId)) || r);
    }
    const idToCode = {};
    permissionState.rolesCatalog.forEach(r => { idToCode[String(r.id)] = r.roleCode; });
    const roleCodes = userRoleIds.map(id => idToCode[String(id)]).filter(Boolean);
    console.warn('[perm] resolved roleCodes:', roleCodes, 'catalog size:', permissionState.rolesCatalog.length);
    permissionState.zonesFetched = true;
    return roleCodes;
  } catch (e) {
    console.warn('[perm] 角色获取失败，权限按 fail-open 处理', e);
    return null;
  }
}
