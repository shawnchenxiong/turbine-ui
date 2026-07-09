/* eslint-disable */
// 组件权限矩阵弹窗（opt-out 语义）：
//  - 默认全部勾选（=全部允许）；取消勾选=取消该角色对该组件的此权限。
//  - 编辑先写入工作副本；【确认】应用回 permissionState，【取消】放弃。
//  - 每行一个组件；以角色分组，每个角色下三列：可见(see)/下发(operate)/修改(edit)。
//  - 表头列宽固定、可鼠标拖拽；表头垂直吸顶。
//  - 确认后需再保存(Ctrl+S)才持久化到服务端 <ZonePolicy>。
import { permissionState } from '../utils/permissionState.js';
import { setComponentGranted } from '../utils/zonePolicyUtils.js';
import { mxUtils } from '../../core/mxgraph';

const CAPS = ['see', 'read', 'operate', 'edit'];
const CAP_LABELS = { see: '可见', read: '读取', operate: '下发', edit: '修改' };
const W_ID = 64;
const W_NAME = 140;
const W_CAP = 50;

function getVertices(graph) {
  const all = graph.model.cells;
  const out = [];
  for (const k in all) {
    const c = all[k];
    if (c && c.isVertex && c.isVertex()) out.push(c);
  }
  return out;
}
function cellName(graph, cell) {
  if (!cell) return '';
  try {
    // 控件名称：优先 style 的 title，其次 defaultTitle，再次 cell.value
    const style = graph.getCellStyle(cell);
    let name = mxUtils.getValue(style, 'title', '');
    if (!name) name = mxUtils.getValue(style, 'defaultTitle', '');
    if (!name && cell.value && typeof cell.value === 'string') name = cell.value.trim();
    if (name) return String(name);
  } catch (e) {}
  return '组件 #' + (cell.getId ? cell.getId() : '');
}
function clonePolicy(p) {
  try { return JSON.parse(JSON.stringify(p)); } catch (e) { return { version: 1, components: {} }; }
}

function addResizeHandle(th, colEl) {
  const handle = document.createElement('div');
  handle.style.cssText =
    'position:absolute;top:0;right:0;width:10px;height:100%;cursor:col-resize;' +
    'user-select:none;z-index:6;background:transparent;';
  const hover = document.createElement('div');
  hover.style.cssText = 'position:absolute;top:0;right:2px;width:1px;height:100%;background:transparent;';
  handle.appendChild(hover);
  th.appendChild(handle);
  handle.addEventListener('mouseenter', () => { hover.style.background = '#2b8cf1'; });
  handle.addEventListener('mouseleave', () => { hover.style.background = 'transparent'; });
  handle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = colEl.offsetWidth || parseInt(colEl.style.width, 10) || W_CAP;
    const onMove = (ev) => {
      const w = Math.max(30, startW + (ev.clientX - startX));
      colEl.style.width = w + 'px';
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
}

export function openProjectPermissionDialog(editorUi) {
  const old = document.getElementById('rc-project-permission-dialog');
  if (old) old.remove();

  const graph = editorUi.editor.graph;
  // 工作副本：编辑期间改它，确认才回写 permissionState
  const workingPolicy = clonePolicy(permissionState.zonePolicy);
  if (!workingPolicy.components) workingPolicy.components = {};
  const roles = permissionState.rolesCatalog || [];
  const myRoles = new Set(permissionState.roleCodes || []);
  const selectedIds = {};
  (graph.getSelectionCells() || []).forEach(c => {
    if (c && c.isVertex && c.isVertex()) selectedIds[String(c.getId())] = true;
  });

  let filterText = '';

  const backdrop = document.createElement('div');
  backdrop.id = 'rc-project-permission-dialog';
  backdrop.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);' +
    'z-index:2147483000;display:flex;align-items:center;justify-content:center;';

  const panel = document.createElement('div');
  panel.style.cssText =
    'background:#fff;border-radius:6px;width:96vw;max-width:1600px;height:88vh;display:flex;' +
    'flex-direction:column;font-size:13px;box-shadow:0 8px 30px rgba(0,0,0,0.4);';

  const head = document.createElement('div');
  head.style.cssText = 'padding:12px 16px 6px;';
  const title = document.createElement('div');
  title.style.cssText = 'font-weight:bold;font-size:15px;';
  title.innerText = '组件权限矩阵';
  head.appendChild(title);
  const desc = document.createElement('div');
  desc.style.cssText = 'color:#888;line-height:1.5;margin-top:4px;';
  desc.innerText = '默认全部勾选（全部允许）。⚠ 用户只要还拥有任一未取消的角色，就仍有该权限——要彻底限制某用户，必须取消它【所有角色】对应的能力。带“（我）”的列是你当前拥有的角色（测试自身限制时取消这些）。【确认】应用，【取消】放弃；确认后需保存(Ctrl+S)持久化。';
  head.appendChild(desc);

  const toolRow = document.createElement('div');
  toolRow.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:8px;';
  const search = document.createElement('input');
  search.type = 'text';
  search.placeholder = '按组件名称或ID搜索...';
  search.style.cssText = 'flex:1;padding:5px 10px;border:1px solid #ccc;border-radius:3px;';
  const count = document.createElement('span');
  count.style.cssText = 'color:#888;font-size:12px;';
  toolRow.appendChild(search);
  toolRow.appendChild(count);
  head.appendChild(toolRow);
  panel.appendChild(head);

  const body = document.createElement('div');
  body.style.cssText = 'flex:1;overflow:auto;padding:0 16px;';
  panel.appendChild(body);

  const foot = document.createElement('div');
  foot.style.cssText = 'padding:8px 16px;text-align:right;border-top:1px solid #eee;';
  const cancelBtn = document.createElement('button');
  cancelBtn.innerText = '取消';
  cancelBtn.style.cssText = 'padding:6px 16px;cursor:pointer;margin-right:8px;';
  cancelBtn.onclick = () => backdrop.remove();
  const confirmBtn = document.createElement('button');
  confirmBtn.innerText = '确认';
  confirmBtn.style.cssText = 'padding:6px 18px;cursor:pointer;background:#2b8cf1;color:#fff;border:none;border-radius:3px;';
  confirmBtn.onclick = () => {
    permissionState.zonePolicy = workingPolicy; // 应用回全局状态
    backdrop.remove();
  };
  foot.appendChild(cancelBtn);
  foot.appendChild(confirmBtn);
  panel.appendChild(foot);

  backdrop.appendChild(panel);

  function renderTable() {
    body.innerHTML = '';
    if (roles.length === 0) {
      const e = document.createElement('div');
      e.style.cssText = 'color:#999;padding:18px 0;';
      e.innerText = '（未取到角色目录，无法配置。请检查网络/登录态。）';
      body.appendChild(e);
      return;
    }

    const table = document.createElement('table');
    table.style.cssText = 'width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed;';

    const colgroup = document.createElement('colgroup');
    const colId = document.createElement('col'); colId.style.width = W_ID + 'px';
    const colName = document.createElement('col'); colName.style.width = W_NAME + 'px';
    colgroup.appendChild(colId); colgroup.appendChild(colName);
    const capCols = [];
    roles.forEach(() => { CAPS.forEach(() => {
      const col = document.createElement('col'); col.style.width = W_CAP + 'px';
      colgroup.appendChild(col); capCols.push(col);
    }); });
    table.appendChild(colgroup);

    const thead = document.createElement('thead');
    const r1 = document.createElement('tr');
    const thId = document.createElement('th');
    thId.rowSpan = 2; thId.innerText = '组件ID';
    thId.style.cssText = 'position:sticky;top:0;background:#f5f7fa;border:1px solid #ddd;padding:6px 6px;z-index:4;overflow:hidden;';
    const thName = document.createElement('th');
    thName.rowSpan = 2; thName.innerText = '组件名称';
    thName.style.cssText = 'position:sticky;top:0;background:#f5f7fa;border:1px solid #ddd;padding:6px 6px;z-index:4;overflow:hidden;';
    r1.appendChild(thId); r1.appendChild(thName);
    roles.forEach(r => {
      const th = document.createElement('th');
      th.colSpan = 3;
      const mine = myRoles.has(r.roleCode);
      th.title = r.roleCode + (mine ? '（你拥有此角色）' : '');
      th.innerText = r.roleName + (mine ? '（我）' : '');
      th.style.cssText = 'position:sticky;top:0;border:1px solid #ddd;padding:6px 2px;z-index:3;overflow:hidden;' + (mine ? 'background:#e6f7ff;' : 'background:#f5f7fa;');
      r1.appendChild(th);
    });
    thead.appendChild(r1);

    const r2 = document.createElement('tr');
    const subThs = [];
    let colIdx = 2;
    roles.forEach(() => {
      CAPS.forEach(cap => {
        const th = document.createElement('th');
        th.innerText = CAP_LABELS[cap];
        th.style.cssText = 'position:sticky;background:#eef1f6;border:1px solid #ddd;padding:5px 0;z-index:3;overflow:hidden;';
        r2.appendChild(th);
        subThs.push({ th, col: capCols[colIdx - 2] });
        colIdx++;
      });
    });
    thead.appendChild(r2);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    const verts = getVertices(graph);
    const kw = filterText.trim().toLowerCase();
    const filtered = verts.filter(c => {
      if (!kw) return true;
      return cellName(graph, c).toLowerCase().indexOf(kw) >= 0 || String(c.getId()).indexOf(kw) >= 0;
    });
    count.innerText = '共 ' + filtered.length + ' / ' + verts.length + ' 个组件';

    filtered.forEach((cell, idx) => {
      const id = String(cell.getId());
      const tr = document.createElement('tr');
      if (selectedIds[id]) tr.style.background = '#fff7e6';
      else if (idx % 2 === 1) tr.style.background = '#fafafa';

      const tdId = document.createElement('td');
      tdId.innerText = id;
      tdId.style.cssText = 'border:1px solid #eee;padding:4px 6px;color:#666;font-family:monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      const tdName = document.createElement('td');
      tdName.innerText = cellName(graph, cell);
      tdName.style.cssText = 'border:1px solid #eee;padding:4px 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      tr.appendChild(tdId); tr.appendChild(tdName);

      const acl = workingPolicy.components[id] || {};
      roles.forEach(r => {
        CAPS.forEach(cap => {
          const td = document.createElement('td');
          td.style.cssText = 'border:1px solid #eee;padding:3px;text-align:center;';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.dataset.cell = id;
          cb.dataset.role = r.roleCode;
          cb.dataset.cap = cap;
          // opt-out：默认勾选（允许）；在拒绝清单里才不勾
          const denied = acl[cap] || [];
          cb.checked = denied.indexOf(r.roleCode) < 0;
          td.appendChild(cb);
          tr.appendChild(td);
        });
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // 勾选变更：直接更新工作副本（opt-out 写入）
    table.addEventListener('change', (e) => {
      const cb = e.target;
      if (!cb || cb.tagName !== 'INPUT' || cb.type !== 'checkbox') return;
      setComponentGranted(workingPolicy, [cb.dataset.cell], cb.dataset.cap, cb.dataset.role, cb.checked);
    });

    body.appendChild(table);

    const r1H = thId.offsetHeight || 28;
    subThs.forEach(s => { s.th.style.top = r1H + 'px'; });

    addResizeHandle(thId, colId);
    addResizeHandle(thName, colName);
    subThs.forEach(s => addResizeHandle(s.th, s.col));
  }

  search.oninput = () => { filterText = search.value; renderTable(); };
  renderTable();
  document.body.appendChild(backdrop);
}
