/* eslint-disable */
// 组件级权限强制：edit / see / operate 三能力，按单个组件的 cellId 判定。
// 在 Graph、App 类已定义后调用 installPermissionEnforcement() 一次（见 Start.js 启动流程）。
import { Graph } from '../Graph.js';
import App from '../../App.js';
import { can, canReadCell } from './zonePolicyUtils.js';
import { permissionState } from './permissionState.js';

let installed = false;

function policyActive() {
  const comps = permissionState.zonePolicy && permissionState.zonePolicy.components;
  return !!(comps && Object.keys(comps).length > 0);
}

function cellIdOf(cell) {
  return cell && cell.getId ? String(cell.getId()) : null;
}

export function installPermissionEnforcement() {
  if (installed) return;
  installed = true;

  // ---- edit：编辑态，对无编辑权的单个组件锁定 ----
  const graphIsCellEditable = Graph.prototype.isCellEditable;
  Graph.prototype.isCellEditable = function (cell) {
    if (!graphIsCellEditable.apply(this, arguments)) return false;
    if (policyActive()) {
      const id = cellIdOf(cell);
      if (id && !can(permissionState.zonePolicy, id, 'edit', permissionState.roleCodes)) {
        return false;
      }
    }
    return true;
  };

  // ---- see：仅预览态，对无可见权的单个组件隐藏 ----
  const graphIsCellVisible = Graph.prototype.isCellVisible;
  Graph.prototype.isCellVisible = function (cell) {
    if (!graphIsCellVisible.apply(this, arguments)) return false;
    if (permissionState.chromeless && policyActive()) {
      const id = cellIdOf(cell);
      if (id && !can(permissionState.zonePolicy, id, 'see', permissionState.roleCodes)) {
        return false;
      }
    }
    return true;
  };

  // ---- operate：仅预览态，对无操作权的单个组件拦截点击下发 ----
  const appFire = App.prototype.firePreviewMouseEvent;
  App.prototype.firePreviewMouseEvent = function (type, oneCell, contextGraph, implicitInputValue) {
    if (permissionState.chromeless && policyActive() && oneCell) {
      const id = cellIdOf(oneCell);
      if (id && !can(permissionState.zonePolicy, id, 'operate', permissionState.roleCodes)) {
        return; // 静默拦截
      }
    }
    return appFire.apply(this, arguments);
  };

  // ---- read：仅预览态，读权限被拒(自身或任一祖先)的组件不回显实时数据（组件仍可见）。
  //       控制面板子组件经由同一函数路由，故在面板容器上拒绝 read 即整面板不回显。----
  const origDoMappingCellDprop = App.prototype._doMappingCellDprop;
  if (typeof origDoMappingCellDprop === 'function') {
    App.prototype._doMappingCellDprop = function (graph, oneCell) {
      if (permissionState.chromeless && policyActive() && oneCell && graph) {
        // 控制面板：触发组件读权限被拒 -> 整个面板不回显
        if (graph.__permTriggerReadDenied) return;
        // 普通组件/容器：自身或祖先读权限被拒 -> 不回显
        if (!canReadCell(permissionState.zonePolicy, oneCell, permissionState.roleCodes, graph.getModel())) return;
      }
      return origDoMappingCellDprop.apply(this, arguments);
    };
  }
}
