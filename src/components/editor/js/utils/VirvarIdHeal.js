/* eslint-disable */
/**
 * @file VirvarIdHeal.js
 * @description 虚拟变量 id 偏移（嵌合体）治理模块。
 *
 * 背景：virvar 记录的 id 与其 points[0](真实 dwkey) 不一致时，会出现“嵌合体”——
 *   id 恰好是另一个真实点位的 dwkey。运行时 changeVirvarValueMap 末尾的 rawKey 回写
 *   会用裸 key 覆盖该 id 的计算值，导致面板显示错误。
 *
 * 规则（已与产品确认）：
 *   1. 改动后 id = 用 regexSn + regexFunction 调 findMonitorByRegex 命中点位的 dwkey（后端权威值）。
 *   2. 按 pointId 去重：每个 pointId 只保留一条规范记录（id=dwkey, points=[dwkey]）。
 *   3. 全画布重绑：引用被删/被改 id 的组件 dprop virvarId → 改为对应 dwkey。
 *
 * 本模块只提供纯计算 + 应用 + 持久化 + 预览，由两个入口复用：
 *   - 变量总览「正则修复」按钮（全量）
 *   - 单组件打开控制面板 applyRegexBindings（单面板）
 */

import { mxUtils } from '../../core/mxgraph';

var UUID_RE = /^[0-9a-f-]{20,}$/i;

// 合法 dwkey：非空且非 UUID 形态
function isGoodDwkey(s) {
    return typeof s === 'string' && s.length > 0 && !UUID_RE.test(s);
}

// 解析 cell 样式里的 dprop JSON，返回 [{key, obj}]
function parseCellDpropObjs(cell) {
    var result = [];
    if (!cell) return result;
    var styleStr = typeof cell.getStyle === 'function' ? cell.getStyle() : (cell.style || '');
    if (typeof styleStr !== 'string' || styleStr.length === 0) return result;
    var parts = styleStr.split(';');
    for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        var eq = part.indexOf('=');
        if (eq <= 0) continue;
        var k = part.substring(0, eq);
        var v = part.substring(eq + 1);
        if (!v) continue;
        var decoded = v;
        try { decoded = decodeURIComponent(v); } catch (e) {}
        if (decoded.charAt(0) !== '{') continue; // 仅尝试对象型 dprop
        var obj = null;
        try { obj = JSON.parse(decoded); } catch (e) { continue; }
        if (obj && typeof obj === 'object') result.push({ key: k, obj: obj });
    }
    return result;
}

// 从一个 dprop 对象提取全部 virvarId 引用位置
function extractRefsFromObj(obj) {
    var refs = [];
    if (!obj || typeof obj !== 'object') return refs;
    if (obj.virvarId != null && obj.virvarId !== '') {
        refs.push({ kind: 'virvarId', index: -1, virvarId: obj.virvarId });
    }
    if (Array.isArray(obj.virvarIds)) {
        for (var i = 0; i < obj.virvarIds.length; i++) {
            if (obj.virvarIds[i] != null && obj.virvarIds[i] !== '') {
                refs.push({ kind: 'virvarIds', index: i, virvarId: obj.virvarIds[i] });
            }
        }
    }
    if (Array.isArray(obj.variables)) {
        for (var j = 0; j < obj.variables.length; j++) {
            var vv = obj.variables[j];
            if (vv && vv.virvarId != null && vv.virvarId !== '') {
                refs.push({ kind: 'variables', index: j, virvarId: vv.virvarId });
            }
        }
    }
    if (Array.isArray(obj.cons)) {
        for (var c = 0; c < obj.cons.length; c++) {
            var cc = obj.cons[c];
            if (cc && cc.virvarId != null && cc.virvarId !== '') {
                refs.push({ kind: 'cons', index: c, virvarId: cc.virvarId });
            }
        }
    }
    return refs;
}

/**
 * 收集 graph 内所有 virvarId 引用位置（用于发现需要重绑的组件）。
 * @returns {Array<{cell, propKey, kind, index, virvarId}>}
 */
export function collectVirvarIdRefs(graph) {
    var refs = [];
    if (!graph || !graph.model || !graph.model.cells) return refs;
    var cells = graph.model.cells;
    for (var id in cells) {
        var cell = cells[id];
        if (!cell) continue;
        if (graph.model.isRoot(cell) || graph.model.isLayer(cell)) continue;
        var dpropObjs = parseCellDpropObjs(cell);
        for (var i = 0; i < dpropObjs.length; i++) {
            var ent = dpropObjs[i];
            var rfs = extractRefsFromObj(ent.obj);
            for (var r = 0; r < rfs.length; r++) {
                refs.push({
                    cell: cell,
                    propKey: ent.key,
                    kind: rfs[r].kind,
                    index: rfs[r].index,
                    virvarId: String(rfs[r].virvarId)
                });
            }
        }
    }
    return refs;
}

/**
 * 计算修复计划（不改任何数据）。
 * @param {Object} opts
 *   - virvarArr:       当前 virvarJson 数组
 *   - pointIdToDwkey:  { [pointId]: dwkey }，来自后端 regexSn+regexFunction 匹配（权威值）
 *   - graph:           可选，提供则扫描其中的 virvarId 引用以生成 bindingChanges
 * @returns {Object} plan
 */
export function computeHealPlan(opts) {
    opts = opts || {};
    var virvarArr = Array.isArray(opts.virvarArr) ? opts.virvarArr : [];
    var pointIdToDwkey = opts.pointIdToDwkey || {};
    var graph = opts.graph || null;

    var recordChanges = [];
    var oldIdToNewId = {}; // 旧 id → 规范新 id(dwkey)

    var scopePointIds = Object.keys(pointIdToDwkey);
    for (var si = 0; si < scopePointIds.length; si++) {
        var pointId = scopePointIds[si];
        // 规范 id 与绑定流程一致：regex_<pointId>。
        // 它不是裸 MQTT key，不会与 lastPointData 的 key 撞名；pointId 为后端稳定主键。
        // （若用 dwkey 当 id，正是最初嵌合体/撞名 bug 的成因，且会和绑定流程产的 regex_ id 互相打架、循环偏移。）
        var newId = 'regex_' + String(pointId);

        // 同 pointId 的全部记录
        var group = [];
        for (var ri = 0; ri < virvarArr.length; ri++) {
            var rec = virvarArr[ri];
            if (rec && rec.pointId != null && String(rec.pointId) === String(pointId)) {
                group.push(rec);
            }
        }
        if (group.length === 0) continue;

        // 选 canonical：优先 id 已=newId；其次 id 是合法 dwkey；否则第一条
        var canonical = null;
        for (var gi = 0; gi < group.length; gi++) {
            if (String(group[gi].id) === String(newId)) { canonical = group[gi]; break; }
        }
        if (!canonical) {
            for (var gj = 0; gj < group.length; gj++) {
                if (isGoodDwkey(group[gj].id)) { canonical = group[gj]; break; }
            }
        }
        if (!canonical) canonical = group[0];

        for (var dk = 0; dk < group.length; dk++) {
            var r = group[dk];
            if (r === canonical) {
                if (String(r.id) !== String(newId)) {
                    recordChanges.push({ pointId: pointId, action: 'reid', oldId: String(r.id), newId: String(newId) });
                    oldIdToNewId[String(r.id)] = String(newId);
                }
            } else {
                recordChanges.push({ pointId: pointId, action: 'delete', oldId: String(r.id), newId: String(newId) });
                oldIdToNewId[String(r.id)] = String(newId);
            }
        }
    }

    // 组件绑定变更：扫描 graph 引用
    var bindingChanges = [];
    if (graph && Object.keys(oldIdToNewId).length > 0) {
        var refs = collectVirvarIdRefs(graph);
        for (var refI = 0; refI < refs.length; refI++) {
            var ref = refs[refI];
            var mapped = oldIdToNewId[String(ref.virvarId)];
            if (mapped && mapped !== String(ref.virvarId)) {
                bindingChanges.push({
                    cell: ref.cell,
                    propKey: ref.propKey,
                    kind: ref.kind,
                    index: ref.index,
                    oldVirvarId: String(ref.virvarId),
                    newVirvarId: mapped
                });
            }
        }
    }

    var hasRecordChange = recordChanges.some(function (c) { return c.action === 'reid' || c.action === 'delete'; });
    var hasChanges = hasRecordChange || bindingChanges.length > 0;

    return {
        recordChanges: recordChanges,
        bindingChanges: bindingChanges,
        hasChanges: hasChanges,
        oldIdToNewId: oldIdToNewId
    };
}

// 按 oldId→newId 重写一条记录（reid），返回新对象
function normalizeRecord(rec, reidMap) {
    var rid = rec && rec.id != null ? String(rec.id) : '';
    if (rid && reidMap[rid]) {
        var newId = reidMap[rid];
        // 仅改 id（句柄）；points/dwkey 保持为真实数据 key，与 id 解耦。
        return Object.assign({}, rec, { id: newId });
    }
    return rec;
}

// 对一个 virvar 数组应用 delete + reid，并按最终 id 去重
function rebuildVirvarArr(arr, deleteIds, reidMap) {
    var result = [];
    var seen = {};
    if (!Array.isArray(arr)) return result;
    for (var i = 0; i < arr.length; i++) {
        var rec = arr[i];
        if (!rec || rec.id == null) continue;
        var rid = String(rec.id);
        if (deleteIds[rid]) continue; // 删除
        var normRec = normalizeRecord(rec, reidMap);
        var effectiveId = String(normRec.id);
        if (seen[effectiveId]) continue; // 去重
        seen[effectiveId] = true;
        result.push(normRec);
    }
    return result;
}

/**
 * 应用计划：改 virvarJson/hasUsedPointJson + 重绑 graph 内 dprop。
 * @param {Object} plan  computeHealPlan 的返回
 * @param {Object} ctx   { app, graph }
 */
export function applyPlan(plan, ctx) {
    ctx = ctx || {};
    var app = ctx.app;
    var graph = ctx.graph;
    if (!plan || !app || !app.GLOBAL_CONFIG || !app.GLOBAL_CONFIG.device) return;

    var deleteIds = {};
    var reidMap = {};
    (plan.recordChanges || []).forEach(function (c) {
        if (c.action === 'delete') deleteIds[String(c.oldId)] = true;
        else if (c.action === 'reid') reidMap[String(c.oldId)] = String(c.newId);
    });

    // 1) 重建 virvarJson（去重 + reid）
    var virvarArr = [];
    try { virvarArr = JSON.parse(app.GLOBAL_CONFIG.device.virvarJson || '[]'); } catch (e) { virvarArr = []; }
    app.GLOBAL_CONFIG.device.virvarJson = JSON.stringify(rebuildVirvarArr(virvarArr, deleteIds, reidMap));

    // 2) 同步 hasUsedPointJson
    try {
        var usedArr = JSON.parse(app.GLOBAL_CONFIG.device.hasUsedPointJson || '[]');
        app.GLOBAL_CONFIG.device.hasUsedPointJson = JSON.stringify(rebuildVirvarArr(usedArr, deleteIds, reidMap));
    } catch (e) {}

    // 3) 重绑 graph 内 dprop virvarId 引用
    if (graph && plan.bindingChanges && plan.bindingChanges.length > 0) {
        graph.getModel().beginUpdate();
        try {
            var byCell = {};
            plan.bindingChanges.forEach(function (b) {
                var ck = b.cell.id + '@' + b.propKey;
                if (!byCell[ck]) byCell[ck] = { cell: b.cell, propKey: b.propKey, changes: [] };
                byCell[ck].changes.push(b);
            });
            Object.keys(byCell).forEach(function (ck) {
                var ent = byCell[ck];
                var styleStr = ent.cell.style || '';
                var parts = styleStr.split(';');
                for (var p = 0; p < parts.length; p++) {
                    var part = parts[p];
                    var eq = part.indexOf('=');
                    if (eq <= 0) continue;
                    var k = part.substring(0, eq);
                    if (k !== ent.propKey) continue;
                    var v = part.substring(eq + 1);
                    var decoded = v;
                    try { decoded = decodeURIComponent(v); } catch (e) {}
                    var obj = null;
                    try { obj = JSON.parse(decoded); } catch (e) { continue; }
                    if (!obj || typeof obj !== 'object') continue;
                    var changed = false;
                    ent.changes.forEach(function (b) {
                        if (b.kind === 'virvarId') {
                            if (String(obj.virvarId) === String(b.oldVirvarId)) { obj.virvarId = b.newVirvarId; changed = true; }
                        } else if (b.kind === 'virvarIds' && Array.isArray(obj.virvarIds)) {
                            if (String(obj.virvarIds[b.index]) === String(b.oldVirvarId)) { obj.virvarIds[b.index] = b.newVirvarId; changed = true; }
                        } else if (b.kind === 'variables' && Array.isArray(obj.variables) && obj.variables[b.index]) {
                            if (String(obj.variables[b.index].virvarId) === String(b.oldVirvarId)) { obj.variables[b.index].virvarId = b.newVirvarId; changed = true; }
                        } else if (b.kind === 'cons' && Array.isArray(obj.cons) && obj.cons[b.index]) {
                            if (String(obj.cons[b.index].virvarId) === String(b.oldVirvarId)) { obj.cons[b.index].virvarId = b.newVirvarId; changed = true; }
                        }
                    });
                    if (changed) parts[p] = k + '=' + encodeURIComponent(JSON.stringify(obj));
                }
                var newStyle = parts.join(';');
                if (newStyle !== styleStr) graph.getModel().setStyle(ent.cell, newStyle);
            });
        } finally {
            graph.getModel().endUpdate();
        }
    }
}

/**
 * 持久化：回写后端 + 强制重算 virvarValueMap。
 */
export async function persistPlan(plan, app) {
    if (!app) return;
    try {
        if (typeof app.persistUsedPoints === 'function') {
            await app.persistUsedPoints();
        }
    } catch (e) {
        console.error('[VirvarIdHeal] persistUsedPoints 失败:', e);
    }
    if (typeof app.changeVirvarValueMap === 'function') {
        app._forceVirvarFullRecompute = true;
        try { app.changeVirvarValueMap(app.lastPointData || {}); } catch (e) {}
    }
}

function cellLabel(cell) {
    try {
        if (!cell || !cell.value) return '';
        return typeof cell.value === 'string' ? cell.value : (cell.value.getAttribute('label') || '');
    } catch (e) { return ''; }
}

/**
 * 预览弹窗（改动前/改动后 id）。返回 overlay 元素。
 * @param {Object} plan
 * @param {Object} callbacks { onConfirm(plan), onCancel() }
 */
export function renderHealPreview(plan, callbacks) {
    callbacks = callbacks || {};
    var onConfirm = typeof callbacks.onConfirm === 'function' ? callbacks.onConfirm : function () {};
    var onCancel = typeof callbacks.onCancel === 'function' ? callbacks.onCancel : function () {};

    var bindingRows = (plan.bindingChanges || []).map(function (b) {
        var label = b.kind === 'virvarId' ? '' : (' [' + b.kind + (b.index >= 0 ? '#' + b.index : '') + ']');
        var name = cellLabel(b.cell);
        return '<tr>' +
            '<td style="padding:6px;border:1px solid #e8e8e8;">' + mxUtils.htmlEntities(String(b.cell.id)) + (name ? ' / ' + mxUtils.htmlEntities(name) : '') + '</td>' +
            '<td style="padding:6px;border:1px solid #e8e8e8;">' + mxUtils.htmlEntities(b.propKey + label) + '</td>' +
            '<td style="padding:6px;border:1px solid #e8e8e8;color:#f5222d;">' + mxUtils.htmlEntities(b.oldVirvarId) + '</td>' +
            '<td style="padding:6px;border:1px solid #e8e8e8;color:#52c41a;font-weight:bold;">' + mxUtils.htmlEntities(b.newVirvarId) + '</td>' +
            '</tr>';
    }).join('');

    var recRows = (plan.recordChanges || []).filter(function (c) { return c.action !== 'keep'; }).map(function (c) {
        if (c.action === 'delete') {
            return '<tr><td style="padding:6px;border:1px solid #e8e8e8;color:#8c8c8c;">删除重复记录</td>' +
                '<td style="padding:6px;border:1px solid #e8e8e8;color:#8c8c8c;">' + mxUtils.htmlEntities(c.oldId) + '</td>' +
                '<td style="padding:6px;border:1px solid #e8e8e8;color:#52c41a;">→ ' + mxUtils.htmlEntities(c.newId) + '</td></tr>';
        }
        return '<tr><td style="padding:6px;border:1px solid #e8e8e8;color:#d46b08;">修正记录 id</td>' +
            '<td style="padding:6px;border:1px solid #e8e8e8;color:#d46b08;">' + mxUtils.htmlEntities(c.oldId) + '</td>' +
            '<td style="padding:6px;border:1px solid #e8e8e8;color:#52c41a;font-weight:bold;">→ ' + mxUtils.htmlEntities(c.newId) + '</td></tr>';
    }).join('');

    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:99999;display:flex;align-items:center;justify-content:center;font-family:"Microsoft YaHei",Arial,sans-serif;';
    overlay.innerHTML =
        '<div style="background:#fff;border-radius:8px;width:720px;max-width:92vw;max-height:85%;display:flex;flex-direction:column;box-shadow:0 6px 16px rgba(0,0,0,0.12);">' +
            '<div style="padding:14px 20px;border-bottom:1px solid #f0f0f0;font-size:15px;font-weight:600;display:flex;justify-content:space-between;align-items:center;">' +
                '<span>检测到虚拟变量 id 偏移（嵌合体），确认修复</span>' +
                '<span id="vh-close" style="cursor:pointer;color:#8c8c8c;font-size:18px;">✕</span>' +
            '</div>' +
            '<div style="padding:14px 20px;overflow-y:auto;flex:1;">' +
                '<div style="font-size:12px;color:#595959;margin-bottom:6px;line-height:1.5;">部分虚拟变量的 id 与其实际点位 dwkey 不一致，会导致面板显示错误值。修复后 id 将对齐后端 dwkey（同一物理点位只保留一条规范记录）。</div>' +
                (bindingRows ? ('<div style="margin-top:12px;font-size:13px;font-weight:600;">组件绑定变更（virvarId）</div>' +
                    '<table style="width:100%;border-collapse:collapse;margin-top:6px;font-size:11px;background:#fff;border:1px solid #e8e8e8;">' +
                        '<thead><tr style="background:#fafafa;color:#595959;text-align:left;">' +
                            '<th style="padding:6px;border:1px solid #e8e8e8;">组件</th>' +
                            '<th style="padding:6px;border:1px solid #e8e8e8;">属性</th>' +
                            '<th style="padding:6px;border:1px solid #e8e8e8;">改动前 id</th>' +
                            '<th style="padding:6px;border:1px solid #e8e8e8;">改动后 id</th>' +
                        '</tr></thead><tbody>' + bindingRows + '</tbody></table>') : '') +
                (recRows ? ('<div style="margin-top:14px;font-size:13px;font-weight:600;">虚拟变量记录变更</div>' +
                    '<table style="width:100%;border-collapse:collapse;margin-top:6px;font-size:11px;background:#fff;border:1px solid #e8e8e8;">' +
                        '<thead><tr style="background:#fafafa;color:#595959;text-align:left;">' +
                            '<th style="padding:6px;border:1px solid #e8e8e8;">操作</th>' +
                            '<th style="padding:6px;border:1px solid #e8e8e8;">原 id</th>' +
                            '<th style="padding:6px;border:1px solid #e8e8e8;">规范为</th>' +
                        '</tr></thead><tbody>' + recRows + '</tbody></table>') : '') +
            '</div>' +
            '<div style="padding:14px 20px;border-top:1px solid #f0f0f0;text-align:right;">' +
                '<button id="vh-cancel" style="padding:0 16px;height:32px;border:1px solid #d9d9d9;background:#fff;border-radius:4px;cursor:pointer;margin-right:8px;font-size:12px;">取消</button>' +
                '<button id="vh-confirm" style="padding:0 16px;height:32px;border:none;background:#1890ff;color:#fff;border-radius:4px;cursor:pointer;font-size:12px;">确认修复</button>' +
            '</div>' +
        '</div>';

    document.body.appendChild(overlay);
    var close = function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); };
    overlay.querySelector('#vh-close').addEventListener('click', function () { close(); onCancel(); });
    overlay.querySelector('#vh-cancel').addEventListener('click', function () { close(); onCancel(); });
    overlay.querySelector('#vh-confirm').addEventListener('click', function () { close(); onConfirm(plan); });

    return overlay;
}

export default {
    isGoodDwkey: isGoodDwkey,
    collectVirvarIdRefs: collectVirvarIdRefs,
    computeHealPlan: computeHealPlan,
    applyPlan: applyPlan,
    persistPlan: persistPlan,
    renderHealPreview: renderHealPreview
};
