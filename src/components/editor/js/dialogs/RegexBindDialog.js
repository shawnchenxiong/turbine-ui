/* eslint-disable */
import { mxUtils, mxEvent, mxEventObject, mxCodec, mxGraphModel } from '../../core/mxgraph';
import BaseDialog from './BaseDialog';
import api from '../utils/api';
import { StaticPointPropMap } from '../panels/datas/StaticPropMap';
import { strictRegexMatch } from '../utils/regexStrictMatch';
import { computeHealPlan, applyPlan, persistPlan, renderHealPreview } from '../utils/VirvarIdHeal';

// 静默控制台调试输出以清理运行时冗余日志
var console = {
    log: function () {},
    warn: function () { window.console.warn.apply(window.console, arguments); },
    error: function () { window.console.error.apply(window.console, arguments); },
    info: function () { window.console.info.apply(window.console, arguments); }
};

export default RegexBindDialog;

function RegexBindDialog(editorUi, config) {
    BaseDialog.call(this, editorUi);
    this.app = editorUi;
    this.config = config;
    this.init();
}

mxUtils.extend(RegexBindDialog, BaseDialog);

// 从 style 字符串中安全提取属性（有 graph 支持）
function getStyleProp(cell, graph, propKey, defValue) {
    if (defValue === undefined) defValue = '';
    if (!cell) return defValue;
    var styleStr = typeof cell.getStyle === 'function' ? cell.getStyle() : '';
    if (typeof styleStr === 'string' && styleStr) {
        var pairs = styleStr.split(';');
        for (var i = 0; i < pairs.length; i++) {
            var eqIdx = pairs[i].indexOf('=');
            if (eqIdx > 0 && pairs[i].substring(0, eqIdx) === propKey) {
                return pairs[i].substring(eqIdx + 1);
            }
        }
    }
    var obj = graph.getCellStyle(cell);
    if (obj) {
        var val = mxUtils.getValue(obj, propKey, null);
        if (val !== null) return val;
    }
    return defValue;
}

// 检查 cell 是否实际存在于画布上（未被删除，递归回溯至 root 判断）
function isCellOnCanvas(cell, graph) {
    if (!cell) return false;
    var model = graph.getModel();
    var parent = cell;
    while (parent != null) {
        if (model.isRoot(parent)) return true;
        parent = model.getParent(parent);
    }
    return false;
}

// 从 style 字符串中提取属性（无 graph 对象，纯字符串解析）
function getStylePropFromStr(cell, propKey, defValue) {
    if (defValue === undefined) defValue = '';
    if (!cell) return defValue;
    var styleStr = '';
    if (typeof cell.getStyle === 'function') styleStr = cell.getStyle();
    else if (typeof cell.style === 'string') styleStr = cell.style;
    if (typeof styleStr === 'string' && styleStr) {
        var pairs = styleStr.split(';');
        for (var i = 0; i < pairs.length; i++) {
            var eqIdx = pairs[i].indexOf('=');
            if (eqIdx > 0 && pairs[i].substring(0, eqIdx) === propKey) {
                return pairs[i].substring(eqIdx + 1);
            }
        }
    }
    return defValue;
}

// 安全且健壮地提取组件显示名称（支持 XML 对象及去除 HTML 标签，防范 XSS 漏洞，符合 Google 编程规范）
function getCellDisplayName(boundCell, graph) {
    if (!boundCell) return '';
    var cellVal = boundCell.getValue();
    if (cellVal && typeof cellVal === 'object' && typeof cellVal.getAttribute === 'function') {
        cellVal = cellVal.getAttribute('label') || '';
    }
    if (typeof cellVal !== 'string' || !cellVal.trim()) {
        var cStyle = graph.getCellStyle(boundCell);
        cellVal = mxUtils.getValue(cStyle, 'title', '')
            || mxUtils.getValue(cStyle, 'deviceName', '')
            || cStyle.shape || '';
    }
    if (cellVal && typeof cellVal === 'string' && cellVal.indexOf('<') >= 0) {
        cellVal = cellVal.replace(/<\/?[^>]+(>|$)/g, '');
    }
    return (cellVal || '').trim();
}

RegexBindDialog.prototype.init = function () {
    var self = this;
    var ui = this.editorUi;
    var graph = ui.editor.graph;
    var container = this.container;

    container.style.cssText = 'background: #fff; display: flex; flex-direction: column; height: 100%;';

    // ── 标题栏 ──
    var header = document.createElement('div');
    header.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid #e8e8e8; flex-shrink: 0;';
    var titleEl = document.createElement('div');
    titleEl.style.cssText = 'font-size: 16px; font-weight: bold; color: #333;';
    titleEl.textContent = '正则绑定 - 统一匹配';
    header.appendChild(titleEl);
    container.appendChild(header);

    // ── 内容区域 ──
    var content = document.createElement('div');
    content.style.cssText = 'flex: 1; overflow: auto; padding: 16px;';
    container.appendChild(content);

    // ── 底部按钮栏 ──
    var footer = document.createElement('div');
    footer.style.cssText = 'display: flex; justify-content: flex-end; gap: 8px; padding: 12px 16px; border-top: 1px solid #e8e8e8; flex-shrink: 0;';
    var cancelBtn = document.createElement('button');
    cancelBtn.textContent = '取消';
    cancelBtn.style.cssText = 'padding: 6px 20px; border: 1px solid #d9d9d9; border-radius: 4px; cursor: pointer; font-size: 13px; background: #fff;';
    cancelBtn.addEventListener('click', function () { ui.hideDialog(); });
    footer.appendChild(cancelBtn);
    var confirmBtn = document.createElement('button');
    confirmBtn.textContent = '确认绑定';
    confirmBtn.style.cssText = 'padding: 6px 20px; border: none; border-radius: 4px; cursor: pointer; font-size: 13px; color: #fff; background: #1890ff; display: none;';
    confirmBtn.disabled = true;
    footer.appendChild(confirmBtn);
    container.appendChild(footer);

    // ============================================================
    // 阶段1: 扫描画布中的正则组件 + 通过事件绑定的控制面板
    // ============================================================
    content.innerHTML = '<div style="text-align: center; padding: 40px; color: #999;">正在扫描画布中的正则组件及绑定的控制面板...</div>';

    var regexItems = [];     // 画布上直接的正则组件
    var panelBindings = [];  // 画布设备通过事件绑定的控制面板 { cell, eventType, panelId, regexSn, eventProp }

    try {
        var cells = graph.getModel().cells;
        for (var id in cells) {
            var cell = cells[id];
            if (!cell || graph.getModel().isRoot(cell)) continue;
            // 跳过已从画布删除的 cell
            if (!isCellOnCanvas(cell, graph)) continue;

            // 检查当前 cell 是否为数据面板 (scadaDataPanel) 的子图元
            var isInsideScadaDataPanel = false;
            var scadaPanelCell = null;
            var currentP = graph.getModel().getParent(cell);
            while (currentP && !graph.getModel().isRoot(currentP)) {
                if (getStyleProp(currentP, graph, 'scadaDataPanel', '') === '1') {
                    isInsideScadaDataPanel = true;
                    scadaPanelCell = currentP;
                    break;
                }
                currentP = graph.getModel().getParent(currentP);
            }

            var cellRegexItems = []; // 临时保存当前 cell 扫描到的规则

            // --- A. 扫描画布上的直接正则组件 ---
            var cellRegexFunc = getStyleProp(cell, graph, 'regexFunction', '') || getStyleProp(cell, graph, 'regexField', '');
            var regexSn = getStyleProp(cell, graph, 'title', '') || getStyleProp(cell, graph, 'defaultTitle', '') || '';

            // 如果组件位于正则控制面板内部，regexSn 取控制面板的 title
            var parentCell = graph.getModel().getParent(cell);
            while (parentCell && !graph.getModel().isRoot(parentCell)) {
                if (getStyleProp(parentCell, graph, 'ctrlPanelType', '') === 'regex') {
                    var pTitle = getStyleProp(parentCell, graph, 'title', '') || getStyleProp(parentCell, graph, 'defaultTitle', '') || parentCell.value || '';
                    if (pTitle) regexSn = pTitle;
                    break;
                }
                parentCell = graph.getModel().getParent(parentCell);
            }

            var rcDpropStr = getStyleProp(cell, graph, 'rcDprop', '');
            var propKeys = rcDpropStr ? rcDpropStr.split(',').filter(function (k) { return k; }) : [];
            // 补充 StaticPointPropMap 中的属性：仅补充有实际属性值的
            if (StaticPointPropMap) {
                Object.keys(StaticPointPropMap).forEach(function (sk) {
                    if (!propKeys.includes(sk) && getStyleProp(cell, graph, sk, '')) {
                        propKeys.push(sk);
                    }
                });
            }
            // 补充通用数据接口（与数据面板 rcCommonDprops 逻辑一致，尊重 igDprop）
            if (cellRegexFunc) {
                var commonRegexProps = ['commonTextValues', 'commonVisible', 'commonStrokeColor', 'commonFontColor', 'commonRotateAnim', 'commonTwinkleAnim'];
                var igDpropStr = getStyleProp(cell, graph, 'igDprop', '');
                var ignoreArr = igDpropStr ? igDpropStr.split(',') : [];
                for (var cri = 0; cri < commonRegexProps.length; cri++) {
                    if (!propKeys.includes(commonRegexProps[cri]) && ignoreArr.indexOf(commonRegexProps[cri]) === -1) {
                        propKeys.push(commonRegexProps[cri]);
                    }
                }
            }
            if (propKeys.length > 0) {
                for (var pi = 0; pi < propKeys.length; pi++) {
                    var propStr = getStyleProp(cell, graph, propKeys[pi], '');
                    if (!propStr) {
                        // 属性值为空，但如果有组件级正则功能，仍然生成扫描条目
                        if (cellRegexFunc) {
                            cellRegexItems.push({ cell: cell, propKey: propKeys[pi], regexSn: regexSn, regexFunction: cellRegexFunc, propObj: null, type: 'normal', source: 'canvas' });
                        }
                        continue;
                    }
                    try {
                        var propObj = JSON.parse(decodeURIComponent(propStr));
                        if (!propObj) {
                            if (cellRegexFunc) {
                                cellRegexItems.push({ cell: cell, propKey: propKeys[pi], regexSn: regexSn, regexFunction: cellRegexFunc, propObj: null, type: 'normal', source: 'canvas' });
                            }
                            continue;
                        }
                        var propRegexFunc = propObj.regexFunction || '';
                        var finalRegexFunc = propRegexFunc || cellRegexFunc;
                        var isMultiVar = (propObj.dpropKey === 'multiVarStateImageValues');
                        var isFormula = (propObj.dpropKey === 'formulaCalculatorValues');
                        if (!isMultiVar && !isFormula && !finalRegexFunc) continue;

                        if (isMultiVar && propObj.logicMode) {
                            if (Array.isArray(propObj.variables)) {
                                for (var mvi = 0; mvi < propObj.variables.length; mvi++) {
                                    var varFunc = propObj.variables[mvi].regexFunction || finalRegexFunc;
                                    if (varFunc) {
                                        cellRegexItems.push({ cell: cell, propKey: propKeys[pi], regexSn: regexSn, regexFunction: varFunc, propObj: propObj, varIndex: mvi, type: 'logicVar', source: 'canvas' });
                                    }
                                }
                            }
                            if (finalRegexFunc && (!propObj.variables || propObj.variables.length === 0)) {
                                cellRegexItems.push({ cell: cell, propKey: propKeys[pi], regexSn: regexSn, regexFunction: finalRegexFunc, propObj: propObj, type: 'normal', source: 'canvas' });
                            }
                        } else if (isMultiVar && !propObj.logicMode) {
                            if (Array.isArray(propObj.cons)) {
                                for (var mci = 0; mci < propObj.cons.length; mci++) {
                                    var conFunc = propObj.cons[mci].regexFunction || finalRegexFunc;
                                    if (conFunc) {
                                        cellRegexItems.push({ cell: cell, propKey: propKeys[pi], regexSn: regexSn, regexFunction: conFunc, propObj: propObj, conIndex: mci, type: 'multiVar', source: 'canvas' });
                                    }
                                }
                            }
                            if (finalRegexFunc && (!propObj.cons || propObj.cons.length === 0)) {
                                cellRegexItems.push({ cell: cell, propKey: propKeys[pi], regexSn: regexSn, regexFunction: finalRegexFunc, propObj: propObj, type: 'normal', source: 'canvas' });
                            }
                        } else if (isFormula && Array.isArray(propObj.variables)) {
                            for (var fvi = 0; fvi < propObj.variables.length; fvi++) {
                                var fvFunc = propObj.variables[fvi].regexFunction || finalRegexFunc;
                                if (fvFunc) {
                                    cellRegexItems.push({ cell: cell, propKey: propKeys[pi], regexSn: regexSn, regexFunction: fvFunc, propObj: propObj, varIndex: fvi, type: 'formulaVar', source: 'canvas' });
                                }
                            }
                        } else {
                            cellRegexItems.push({ cell: cell, propKey: propKeys[pi], regexSn: regexSn, regexFunction: finalRegexFunc, propObj: propObj, type: 'normal', source: 'canvas' });
                        }
                    } catch (e) {
                        // 解析失败但有组件级正则功能时，仍然生成扫描条目
                        if (cellRegexFunc) {
                            cellRegexItems.push({ cell: cell, propKey: propKeys[pi], regexSn: regexSn, regexFunction: cellRegexFunc, propObj: null, type: 'normal', source: 'canvas' });
                        }
                    }
                }
            }
            if (cellRegexFunc && propKeys.length === 0) {
                cellRegexItems.push({ cell: cell, propKey: null, regexSn: regexSn, regexFunction: cellRegexFunc, propObj: null, type: 'cellLevel', source: 'canvas' });
            }

            // ── 处理 scadaPanelBinds 绑定所派生的多个关联组件正则规则 ──
            var scadaSns = [];
            if (isInsideScadaDataPanel && scadaPanelCell) {
                var binds = [];
                // 【资深架构师设计】先匹配，确认后再关联：如果传入了 proposedBinds 且对应的 proposedCell 与当前扫描的数据面板一致，则直接使用 proposedBinds 扫描，而不用 Cell 上已有的旧绑定
                if (self.config && self.config.proposedCell === scadaPanelCell && self.config.proposedBinds) {
                    binds = self.config.proposedBinds;
                } else {
                    var bindsStr = getStyleProp(scadaPanelCell, graph, 'scadaPanelBinds', '');
                    if (bindsStr) {
                        try {
                            binds = JSON.parse(decodeURIComponent(bindsStr));
                        } catch (e) {}
                    }
                }
                if (Array.isArray(binds)) {
                    binds.forEach(function (b) {
                        if (b && b.cellId) {
                            var boundCell = graph.getModel().getCell(b.cellId);
                            if (boundCell) {
                                var cellName = getCellDisplayName(boundCell, graph);
                                if (cellName && scadaSns.indexOf(cellName) === -1) {
                                    scadaSns.push(cellName);
                                }
                            }
                        }
                    });
                }
            }

            if (scadaSns.length > 0) {
                // 如果在数据面板内，且存在关联组件，为每个关联组件复制派生出一条正则匹配规则（变量注册核心）
                scadaSns.forEach(function (sn) {
                    cellRegexItems.forEach(function (item) {
                        var cloned = {};
                        for (var key in item) { cloned[key] = item[key]; }
                        cloned.regexSn = sn;
                        regexItems.push(cloned);
                    });
                });
            } else {
                cellRegexItems.forEach(function (item) {
                    regexItems.push(item);
                });
            }

            // --- B. 扫描通过事件绑定的控制面板 (clickType=4) ---
            ['singleClickEvent', 'doubleClickEvent'].forEach(function (eventKey) {
                var evtStr = getStyleProp(cell, graph, eventKey, '');
                if (!evtStr) return;
                try {
                    var evtObj = JSON.parse(decodeURIComponent(evtStr));
                    if (evtObj && evtObj.clickType === 4 && evtObj.controlPanelId) {
                        var sn = getStyleProp(cell, graph, 'title', '') || getStyleProp(cell, graph, 'defaultTitle', '') || cell.value || '';
                        panelBindings.push({
                            cell: cell,
                            eventType: eventKey,
                            panelId: evtObj.controlPanelId,
                            panelName: evtObj.controlPanelName || '',
                            regexSn: sn,
                            eventProp: evtObj
                        });
                    }
                } catch (e) { }
            });
        }
    } catch (e) {
        console.error('[RegexBindDialog] scan error:', e);
    }

    // 去重：相同 panelId 只加载一次
    var uniquePanelIds = {};
    panelBindings.forEach(function (pb) {
        uniquePanelIds[pb.panelId] = true;
    });
    var panelIdList = Object.keys(uniquePanelIds);

    console.log('[RegexBindDialog] 画布正则组件:', regexItems.length, '绑定的控制面板:', panelIdList.length);

    if (regexItems.length === 0 && panelIdList.length === 0) {
        content.innerHTML = '<div style="text-align: center; padding: 40px; color: #999; font-size: 14px;">当前组件或其关联组件中未发现配置正则功能点位的元器件。您可以直接确认以建立关联。</div>';
        
        // 【资深架构师设计】允许在没有匹配到点位/无正则组件的情况下，点击确定建立关联
        confirmBtn.style.display = 'inline-block';
        confirmBtn.disabled = false;
        
        confirmBtn.addEventListener('click', function () {
            if (self.config && typeof self.config.onConfirm === 'function') {
                self.config.onConfirm();
            }
            ui.hideDialog();
        });
        return;
    }

    // ============================================================
    // 阶段2: 加载绑定的控制面板 XML，解析内部正则组件
    // ============================================================
    content.innerHTML = '<div style="text-align: center; padding: 40px; color: #999;">正在加载绑定的控制面板...</div>';

    // panelId -> { content, cells[] }
    var loadedPanels = {};

    var panelLoadPromises = panelIdList.map(function (pid) {
        return api.getControlPanelByIdRemote({ id: pid }).then(function (res) {
            var panel = null;
            if (res && (res.code === 200 || res.success)) {
                panel = res.result || res.data;
            }
            if (!panel || !panel.content) return;

            try {
                var doc = mxUtils.parseXml(panel.content);
                var codec = new mxCodec(doc);
                var tempModel = new mxGraphModel();
                codec.decode(doc.documentElement, tempModel);

                // 迭代 tempModel 中的所有 cell（不限于2层深度）
                var panelCells = [];
                if (tempModel.cells) {
                    for (var cid in tempModel.cells) {
                        var c = tempModel.cells[cid];
                        if (!c || tempModel.isRoot(c)) continue;
                        panelCells.push(c);
                    }
                }

                loadedPanels[pid] = { content: panel.content, cells: panelCells, name: panel.name };
            } catch (e) {
                console.error('[RegexBindDialog] parse panel XML error:', pid, e);
            }
        }).catch(function (err) {
            console.error('[RegexBindDialog] load panel error:', pid, err);
        });
    });

    Promise.all(panelLoadPromises).then(function () {
        // 从加载的面板中扫描正则组件，生成 panelRegexItems
        var panelRegexItems = []; // { panelBinding, cellInPanel, propKey, regexFunction, ... }

        panelBindings.forEach(function (pb) {
            var panelData = loadedPanels[pb.panelId];
            if (!panelData) return;

            panelData.cells.forEach(function (cellInPanel) {
                var cellId = cellInPanel.getId ? cellInPanel.getId() : cellInPanel.id;
                var cellTitle = getStylePropFromStr(cellInPanel, 'title', '') || getStylePropFromStr(cellInPanel, 'defaultTitle', '') || cellInPanel.value || '';
                // 组件级正则功能（来自"正则功能"tab），作用于该组件的所有数据接口
                var cellRegexFunc2 = getStylePropFromStr(cellInPanel, 'regexFunction', '') || getStylePropFromStr(cellInPanel, 'regexField', '');

                var rcDprop = getStylePropFromStr(cellInPanel, 'rcDprop', '');
                var pKeys = rcDprop ? rcDprop.split(',').filter(function (k) { return k; }) : [];

                // 补充 StaticPointPropMap 中的属性：仅补充有实际属性值的
                if (StaticPointPropMap) {
                    Object.keys(StaticPointPropMap).forEach(function (sk) {
                        if (!pKeys.includes(sk) && getStylePropFromStr(cellInPanel, sk, '')) {
                            pKeys.push(sk);
                        }
                    });
                }
                // 补充通用数据接口（与数据面板 rcCommonDprops 逻辑一致，尊重 igDprop）
                if (cellRegexFunc2) {
                    var commonRegexProps = ['commonTextValues', 'commonVisible', 'commonStrokeColor', 'commonFontColor', 'commonRotateAnim', 'commonTwinkleAnim'];
                    var igDpropStr = getStylePropFromStr(cellInPanel, 'igDprop', '');
                    var ignoreArr = igDpropStr ? igDpropStr.split(',') : [];
                    for (var cri = 0; cri < commonRegexProps.length; cri++) {
                        if (!pKeys.includes(commonRegexProps[cri]) && ignoreArr.indexOf(commonRegexProps[cri]) === -1) {
                            pKeys.push(commonRegexProps[cri]);
                        }
                    }
                }

                for (var pi = 0; pi < pKeys.length; pi++) {
                    var propStr = getStylePropFromStr(cellInPanel, pKeys[pi], '');
                    if (!propStr) {
                        // 属性值为空，但如果有组件级正则功能，仍然生成扫描条目
                        if (cellRegexFunc2) {
                            panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: pKeys[pi], regexSn: pb.regexSn, regexFunction: cellRegexFunc2, propObj: null, type: 'normal' });
                        }
                        continue;
                    }
                    try {
                        var propObj = JSON.parse(decodeURIComponent(propStr));
                        if (!propObj) {
                            if (cellRegexFunc2) {
                                panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: pKeys[pi], regexSn: pb.regexSn, regexFunction: cellRegexFunc2, propObj: null, type: 'normal' });
                            }
                            continue;
                        }

                        var propRegexFunc = propObj.regexFunction || '';
                        var finalFunc = propRegexFunc || cellRegexFunc2;

                        var isMultiVar = (propObj.dpropKey === 'multiVarStateImageValues');
                        var isFormula = (propObj.dpropKey === 'formulaCalculatorValues');
                        if (!isMultiVar && !isFormula && !finalFunc) continue;

                        if (isMultiVar && propObj.logicMode) {
                            if (Array.isArray(propObj.variables)) {
                                for (var mvi = 0; mvi < propObj.variables.length; mvi++) {
                                    var varFunc = propObj.variables[mvi].regexFunction || finalFunc;
                                    if (varFunc) {
                                        panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: pKeys[pi], regexSn: pb.regexSn, regexFunction: varFunc, propObj: propObj, varIndex: mvi, type: 'logicVar' });
                                    }
                                }
                            }
                            if (finalFunc && (!propObj.variables || propObj.variables.length === 0)) {
                                panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: pKeys[pi], regexSn: pb.regexSn, regexFunction: finalFunc, propObj: propObj, type: 'normal' });
                            }
                        } else if (isMultiVar && !propObj.logicMode) {
                            if (Array.isArray(propObj.cons)) {
                                for (var mci = 0; mci < propObj.cons.length; mci++) {
                                    var conFunc = propObj.cons[mci].regexFunction || finalFunc;
                                    if (conFunc) {
                                        panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: pKeys[pi], regexSn: pb.regexSn, regexFunction: conFunc, propObj: propObj, conIndex: mci, type: 'multiVar' });
                                    }
                                }
                            }
                            if (finalFunc && (!propObj.cons || propObj.cons.length === 0)) {
                                panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: pKeys[pi], regexSn: pb.regexSn, regexFunction: finalFunc, propObj: propObj, type: 'normal' });
                            }
                        } else if (isFormula && Array.isArray(propObj.variables)) {
                            for (var fvi = 0; fvi < propObj.variables.length; fvi++) {
                                var fvFunc = propObj.variables[fvi].regexFunction || finalFunc;
                                if (fvFunc) {
                                    panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: pKeys[pi], regexSn: pb.regexSn, regexFunction: fvFunc, propObj: propObj, varIndex: fvi, type: 'formulaVar' });
                                }
                            }
                        } else if (finalFunc) {
                            panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: pKeys[pi], regexSn: pb.regexSn, regexFunction: finalFunc, propObj: propObj, type: 'normal' });
                        }
                    } catch (e) {
                        // 解析失败但有组件级正则功能时，仍然生成扫描条目
                        if (cellRegexFunc2) {
                            panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: pKeys[pi], regexSn: pb.regexSn, regexFunction: cellRegexFunc2, propObj: null, type: 'normal' });
                        }
                    }
                }

                // 组件级正则功能但无 rcDprop（没有数据接口属性）
                if (cellRegexFunc2 && !rcDprop) {
                    panelRegexItems.push({ panelBinding: pb, cellInPanel: cellInPanel, cellId: cellId, cellTitle: cellTitle, propKey: null, regexSn: pb.regexSn, regexFunction: cellRegexFunc2, propObj: null, type: 'cellLevel' });
                }
            });
        });

        // ============================================================
        // 阶段3: 调用 API 匹配点位
        // ============================================================
        content.innerHTML = '<div style="text-align: center; padding: 40px; color: #999;">正在匹配点位数据...</div>';

        var allItems = regexItems.concat(panelRegexItems);
        var uniqueSns = {};
        allItems.forEach(function (item) {
            if (item.regexSn) uniqueSns[item.regexSn] = true;
        });
        var snList = Object.keys(uniqueSns);

        var normalizeResponse = function (res) {
            if (!res) return [];
            if (Array.isArray(res)) return res;
            if (res.result) {
                if (Array.isArray(res.result)) return res.result;
                if (Array.isArray(res.result.records)) return res.result.records;
            }
            if (res.data) {
                if (Array.isArray(res.data)) return res.data;
                if (res.data && Array.isArray(res.data.records)) return res.data.records;
            }
            if (res.records && Array.isArray(res.records)) return res.records;
            return [];
        };

        var allPoints = [];
        var pointPromises = snList.map(function (sn) {
            return api.findMonitorByRegex({ regexSn: sn, regexFunction: '' }).then(function (res) {
                var pts = normalizeResponse(res);
                console.log('[RegexBindDialog] findMonitorByRegex sn:', sn, '点位数:', pts.length);
                allPoints = allPoints.concat(pts);
            }).catch(function (err) {
                console.error('[RegexBindDialog] findMonitorByRegex error:', sn, err);
            });
        });

        Promise.all(pointPromises).then(function () {
            // ============================================================
            // 阶段4: 匹配 + 展示
            // ============================================================
            var rcVarList = (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.templete && ui.GLOBAL_CONFIG.templete.rcVariableList) || [];
            var dwkeyById = {};
            rcVarList.forEach(function (v) { if (v && v.id != null && v.dwkey) dwkeyById[String(v.id)] = v.dwkey; });
            
            // [修复] 从设备的独立虚拟变量中补充 dwkey
            var virvarJsonStr = ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device && ui.GLOBAL_CONFIG.device.virvarJson;
            if (virvarJsonStr) {
                try {
                    var allVv = JSON.parse(virvarJsonStr) || [];
                    allVv.forEach(function (v) {
                        if (v && v.pointId != null && Array.isArray(v.points) && v.points.length > 0) {
                            var pt = v.points[0];
                            if (pt && !/^[0-9a-f]{20,}$/i.test(pt)) {
                                dwkeyById[String(v.pointId)] = pt;
                            }
                        }
                    });
                } catch(e) {}
            }

            allPoints.forEach(function (p) {
                if (p && !p.dwkey && dwkeyById[String(p.id)]) p.dwkey = dwkeyById[String(p.id)];
            });
            
            var rcVarByPointId = {};
            rcVarList.forEach(function (rv) { if (rv.pointId) rcVarByPointId[String(rv.pointId)] = rv; });

            var virvarList = [];
            try { 
                var vvJson = (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device && ui.GLOBAL_CONFIG.device.virvarJson) || '[]';
                virvarList = JSON.parse(vvJson); 
            } catch (e) { }
            var virvarByPointId = {};
            virvarList.forEach(function (vv) { if (vv.pointId) virvarByPointId[String(vv.pointId)] = vv; });

            var matchedCount = 0, unmatchedCount = 0;

            // 正则字段严格匹配：转发到共享工具 regexStrictMatch（禁止子串/部分匹配）
            var testRegexMatch = function (pattern, val) { return strictRegexMatch(pattern, val); };

            allItems.forEach(function (item) {
                var matched = null;
                for (var pi = 0; pi < allPoints.length; pi++) {
                    var p = allPoints[pi];
                    var pSn = p.regexSn || p.regex_sn || '';
                    var pFunc = p.regexFunction || p.regex_function || '';
                    if (testRegexMatch(pSn, item.regexSn) && testRegexMatch(pFunc, item.regexFunction)) { matched = p; break; }
                    if (String(p.remark) === String(item.regexSn + '_' + item.regexFunction)) { matched = p; break; }
                }
                if (matched) {
                    item.matchedPoint = matched;
                    var rcVar = rcVarByPointId[String(matched.id)];
                    var pk = '';
                    if (rcVar && rcVar.dwkey) pk = rcVar.dwkey;
                    if (!pk) pk = matched.pointKey || matched.dwkey || matched.key || matched.dataKey || '';
                    if (pk && /^[0-9a-f-]{20,}$/i.test(pk)) pk = '';
                    if (!pk) {
                        // [修复] 多级 fallback 获取正确的 MQTT key
                        var effectiveSn = matched.deviceSn || '';
                        if (!effectiveSn && ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device) {
                            effectiveSn = ui.GLOBAL_CONFIG.device.snSerial || ui.GLOBAL_CONFIG.device.sn || '';
                            // 从 slaveUrl 配置中解析 SN
                            if (!effectiveSn && ui.GLOBAL_CONFIG.device.slaveUrl) {
                                try {
                                    var slvJ = JSON.parse(decodeURIComponent(ui.GLOBAL_CONFIG.device.slaveUrl));
                                    if (slvJ && slvJ.sn) effectiveSn = slvJ.sn;
                                    else if (slvJ && slvJ.snSerial) effectiveSn = slvJ.snSerial;
                                } catch (e) {}
                            }
                        }
                        var hasD = matched.dataType !== undefined && matched.dataType !== null && matched.dataType !== '';
                        var hasA = matched.address !== undefined && matched.address !== null && matched.address !== '';
                        if (effectiveSn && hasD && hasA) pk = 't_' + effectiveSn + '_' + matched.dataType + matched.address;
                        else if (effectiveSn && hasA) pk = 't_' + effectiveSn + '_' + matched.address;

                        // 终极 fallback：从 lastPointData 反向匹配 MQTT key
                        if (!pk && hasD && hasA && ui.lastPointData) {
                            var sfx = '_' + matched.dataType + matched.address;
                            var lpK = Object.keys(ui.lastPointData);
                            for (var lki = 0; lki < lpK.length; lki++) {
                                if (lpK[lki].startsWith('t_') && lpK[lki].endsWith(sfx)) { pk = lpK[lki]; break; }
                            }
                        }
                        if (!pk && hasA && ui.lastPointData) {
                            var sfxA = '_' + matched.address;
                            var lpK2 = Object.keys(ui.lastPointData);
                            for (var lki2 = 0; lki2 < lpK2.length; lki2++) {
                                if (lpK2[lki2].startsWith('t_') && lpK2[lki2].endsWith(sfxA)) { pk = lpK2[lki2]; break; }
                            }
                        }
                    }
                    if (!pk) pk = String(matched.id);

                    var existing = virvarByPointId[String(matched.id)];
                    if (existing) {
                        if (pk && !/^[0-9a-f-]{20,}$/i.test(pk)) {
                            if (!existing.points || existing.points.length === 0 || /^[0-9a-f-]{20,}$/i.test(existing.points[0])) {
                                existing.points = [pk];
                                existing.dwkey = pk;
                                console.log('[RegexBindDialog] 修复已存在虚拟变量的 UUID points:', existing.id, '为:', pk);
                            }
                        }
                        item.matchedVirvar = existing;
                    } else {
                        item.matchedVirvar = {
                            id: 'regex_' + String(matched.id), name: matched.name || '', remark: matched.remark || '',
                            templeteId: matched.templeteId, valueType: matched.valueType != null ? matched.valueType : 2,
                            defaultValue: matched.defaultValue != null ? matched.defaultValue : '',
                            pointId: matched.id, sxDeviceId: matched.deviceId, points: [pk], sys: true,
                            customFunc: 'const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];'
                        };
                    }
                    matchedCount++;
                } else {
                    unmatchedCount++;
                }
            });

            // ── 渲染表格 ──
            content.innerHTML = '';

            var statsBar = document.createElement('div');
            statsBar.style.cssText = 'display: flex; gap: 16px; margin-bottom: 12px; font-size: 13px;';
            statsBar.innerHTML =
                '<span style="color: #333;">共 <b>' + allItems.length + '</b> 个正则组件</span>' +
                '<span style="color: #52c41a;">已匹配 <b>' + matchedCount + '</b></span>' +
                (unmatchedCount > 0 ? '<span style="color: #fa8c16;">未匹配 <b>' + unmatchedCount + '</b> (将跳过)</span>' : '');
            content.appendChild(statsBar);

            var table = document.createElement('table');
            table.style.cssText = 'width: 100%; border-collapse: collapse; font-size: 12px;';
            var thead = document.createElement('thead');
            thead.innerHTML = '<tr style="background: #fafafa;">' +
                '<th style="padding: 8px; text-align: left; border-bottom: 1px solid #e8e8e8;">来源</th>' +
                '<th style="padding: 8px; text-align: left; border-bottom: 1px solid #e8e8e8;">组件</th>' +
                '<th style="padding: 8px; text-align: left; border-bottom: 1px solid #e8e8e8;">属性</th>' +
                '<th style="padding: 8px; text-align: left; border-bottom: 1px solid #e8e8e8;">控件名称 (Sn)</th>' +
                '<th style="padding: 8px; text-align: left; border-bottom: 1px solid #e8e8e8;">正则功能</th>' +
                '<th style="padding: 8px; text-align: left; border-bottom: 1px solid #e8e8e8;">匹配状态</th>' +
                '<th style="padding: 8px; text-align: left; border-bottom: 1px solid #e8e8e8;">点位信息</th>' +
                '</tr>';
            table.appendChild(thead);

            var tbody = document.createElement('tbody');
            for (var ri = 0; ri < allItems.length; ri++) {
                var item = allItems[ri];
                var tr = document.createElement('tr');
                tr.style.cssText = 'border-bottom: 1px solid #f0f0f0;';
                if (ri % 2 === 1) tr.style.background = '#fafafa';

                // 来源
                var td0 = document.createElement('td');
                td0.style.cssText = 'padding: 6px 8px; max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
                if (item.panelBinding) {
                    td0.textContent = item.panelBinding.panelName || '控制面板';
                    td0.title = '设备 "' + (item.panelBinding.cell.value || '') + '" 绑定的控制面板';
                    td0.style.color = '#722ed1';
                } else {
                    td0.textContent = '画布';
                    td0.style.color = '#666';
                }
                tr.appendChild(td0);

                // 组件名
                var td1 = document.createElement('td');
                td1.style.cssText = 'padding: 6px 8px; max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
                if (item.panelBinding) {
                    td1.textContent = item.cellTitle || '-';
                } else {
                    td1.textContent = getStyleProp(item.cell, graph, 'title', '') || item.cell.value || ('Cell ' + item.cell.id);
                }
                td1.title = td1.textContent;
                tr.appendChild(td1);

                // 属性
                var td2 = document.createElement('td');
                td2.style.cssText = 'padding: 6px 8px;';
                var typeLabel = { normal: '数据', formulaVar: '公式变量', multiVar: '多变量', logicVar: '逻辑变量', cellLevel: '组件级' };
                td2.textContent = (item.propKey ? item.propKey.replace('Values', '') : '') + (typeLabel[item.type] ? '(' + typeLabel[item.type] + ')' : '');
                if (item.varIndex !== undefined) td2.textContent += ' X' + (item.varIndex + 1);
                if (item.conIndex !== undefined) td2.textContent += ' #' + (item.conIndex + 1);
                tr.appendChild(td2);

                // regexSn
                var td3 = document.createElement('td');
                td3.style.cssText = 'padding: 6px 8px; max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
                td3.textContent = item.regexSn || '-';
                td3.title = item.regexSn;
                tr.appendChild(td3);

                // regexFunction
                var td4 = document.createElement('td');
                td4.style.cssText = 'padding: 6px 8px; max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
                td4.textContent = item.regexFunction || '-';
                td4.title = item.regexFunction;
                tr.appendChild(td4);

                // 匹配状态
                var td5 = document.createElement('td');
                td5.style.cssText = 'padding: 6px 8px;';
                td5.innerHTML = item.matchedPoint
                    ? '<span style="color: #52c41a; font-weight: bold;">已匹配</span>'
                    : '<span style="color: #fa8c16;">未匹配 (跳过)</span>';
                tr.appendChild(td5);

                // 点位信息
                var td6 = document.createElement('td');
                td6.style.cssText = 'padding: 6px 8px; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
                if (item.matchedPoint) {
                    var safeName = (item.matchedPoint.name || item.matchedPoint.remark || '') + ' (' + (item.matchedVirvar ? item.matchedVirvar.points[0] : '') + ')';
                    var deviceId = item.matchedPoint.deviceId || '';
                    var pointId = item.matchedPoint.id || '';
                    var pointKey = item.matchedPoint.dwkey || item.matchedPoint.key || '';
                    var aPoint = document.createElement('a');
                    aPoint.href = 'javascript:void(0);';
                    aPoint.className = 'jump-point-btn';
                    aPoint.style.cssText = 'color: #52c41a; text-decoration: underline; cursor: pointer;';
                    aPoint.title = '点击跳转至设备管理配置: ' + safeName;
                    aPoint.textContent = safeName;
                    aPoint.setAttribute('data-device-id', deviceId);
                    aPoint.setAttribute('data-point-id', pointId);
                    aPoint.setAttribute('data-point-key', pointKey);
                    td6.appendChild(aPoint);
                } else { td6.textContent = '-'; }
                tr.appendChild(td6);

                tbody.appendChild(tr);
            }
            table.appendChild(tbody);
            
            // Attach click listeners for "jump" functionality
            var jumpBtns = table.querySelectorAll('.jump-point-btn');
            for (var btnIndex = 0; btnIndex < jumpBtns.length; btnIndex++) {
                jumpBtns[btnIndex].addEventListener('click', function (e) {
                    e.preventDefault();
                    var dataDeviceId = this.getAttribute('data-device-id');
                    var dataPointId = this.getAttribute('data-point-id');
                    var dataPointKey = this.getAttribute('data-point-key');
                    
                    var jeecgBaseUrl = 'http://localhost:3000';
                    try {
                        if (window.opener && window.opener.location && window.opener.location.origin) {
                            jeecgBaseUrl = window.opener.location.origin;
                        }
                    } catch (err) {}
                    
                    var targetUrl = jeecgBaseUrl + '/#/program/Device?action=editDevice&deviceId=' + dataDeviceId;
                    if (dataPointId) targetUrl += '&pointId=' + dataPointId;
                    if (dataPointKey) targetUrl += '&pointKey=' + dataPointKey;
                    
                    window.open(targetUrl, '_blank');
                });
            }

            content.appendChild(table);

            // 【资深架构师设计】无论是否有匹配成功的点位，都允许点击确认进行关联
            confirmBtn.style.display = 'inline-block';
            confirmBtn.disabled = false;

            confirmBtn.addEventListener('click', function () {
                confirmBtn.disabled = true;
                confirmBtn.textContent = '正在绑定...';
                self.applyBindings(regexItems, panelRegexItems, virvarList, graph).then(function () {
                    if (self.config && typeof self.config.onConfirm === 'function') {
                        self.config.onConfirm();
                    }
                    ui.hideDialog();
                });
            });
        }); // Promise.all(pointPromises)
    }); // Promise.all(panelLoadPromises)
};

/**
 * 应用绑定结果
 * - regexItems: 画布上直接的正则组件，写回 cell style
 * - panelRegexItems: 控制面板内的正则组件，写回设备 cell 的 singleClickEvent/doubleClickEvent 中的 controlPanelBindings
 */
RegexBindDialog.prototype.applyBindings = function (regexItems, panelRegexItems, virvarList, graph) {
    var ui = this.editorUi;
    var newVirvars = virvarList.slice();
    var virvarById = {};
    newVirvars.forEach(function (vv) { virvarById[vv.id] = vv; });

    // 1. 收集新 virvar
    var allItems = regexItems.concat(panelRegexItems);
    for (var i = 0; i < allItems.length; i++) {
        if (!allItems[i].matchedVirvar) continue;
        if (!virvarById[allItems[i].matchedVirvar.id]) {
            newVirvars.push(allItems[i].matchedVirvar);
            virvarById[allItems[i].matchedVirvar.id] = allItems[i].matchedVirvar;
        }
    }

    // 2. 写回画布上直接的正则组件 cell style
    var updates = {};
    for (var i = 0; i < regexItems.length; i++) {
        var item = regexItems[i];
        if (!item.matchedVirvar || !item.propKey) continue;
        var key = item.cell.id + '|' + item.propKey;
        if (!updates[key]) {
            // propObj 为空时创建一个最小对象用于写入 virvarId
            var basePropObj = item.propObj ? JSON.parse(JSON.stringify(item.propObj)) : { dpropKey: item.propKey, virvarId: null, virvarIds: [], regexFunction: item.regexFunction || '' };
            updates[key] = { cell: item.cell, propKey: item.propKey, propObj: basePropObj };
        }
    }
    for (var i = 0; i < regexItems.length; i++) {
        var item = regexItems[i];
        if (!item.matchedVirvar || !item.propKey) continue;
        if (!updates[item.cell.id + '|' + item.propKey]) continue;
        var key = item.cell.id + '|' + item.propKey;
        var propObj = updates[key].propObj;
        var vid = item.matchedVirvar.id;
        if (item.type === 'formulaVar' || item.type === 'logicVar') {
            propObj.variables[item.varIndex].virvarId = vid;
            propObj.virvarIds = propObj.variables.map(function (v) { return v.virvarId; }).filter(function (id) { return id && id !== '' && id !== 'null'; });
        } else if (item.type === 'multiVar') {
            propObj.cons[item.conIndex].virvarId = vid;
            propObj.virvarIds = (propObj.cons || []).map(function (c) { return c.virvarId; }).filter(function (id) { return id && id !== '' && id !== 'null'; });
        } else {
            propObj.virvarId = vid;
            if (propObj.dpropKey === 'multiVarStateImageValues' && propObj.logicMode) {
                propObj.virvarIds = propObj.variables.map(function (v) { return v.virvarId; }).filter(function (id) { return id && id !== '' && id !== 'null'; });
            } else if (propObj.dpropKey === 'multiVarStateImageValues' && !propObj.logicMode) {
                propObj.virvarIds = (propObj.cons || []).map(function (c) { return c.virvarId; }).filter(function (id) { return id && id !== '' && id !== 'null'; });
            } else {
                propObj.virvarIds = vid ? [vid] : [];
            }
        }
    }
    graph.getModel().beginUpdate();
    try {
        for (var key in updates) {
            var u = updates[key];
            graph.setCellStyles(u.propKey, encodeURIComponent(JSON.stringify(u.propObj)), [u.cell]);
        }
    } finally {
        graph.getModel().endUpdate();
    }

    // 3. 写回面板绑定的 controlPanelBindings（更新到设备 cell 的事件属性中）
    // 按 cell+eventType 分组
    var eventUpdates = {}; // key: cell.id + '|' + eventType
    for (var i = 0; i < panelRegexItems.length; i++) {
        var item = panelRegexItems[i];
        if (!item.matchedVirvar) continue;
        var pb = item.panelBinding;
        var eKey = pb.cell.id + '|' + pb.eventType;
        if (!eventUpdates[eKey]) {
            eventUpdates[eKey] = { cell: pb.cell, eventType: pb.eventType, eventProp: JSON.parse(JSON.stringify(pb.eventProp)), bindings: [] };
        }
        var eu = eventUpdates[eKey];
        // 构建 binding 条目（与 CustomDynamicEventClickBody 的 controlPanelBindings 格式一致）
        var pointKey = '';
        var pts = item.matchedVirvar.points;
        if (pts && pts.length > 0) pointKey = pts[0];

        eu.bindings.push({
            cellId: item.cellId,
            cellTitle: item.cellTitle || '',
            propKey: item.propKey,
            regexFunction: item.regexFunction,
            matched: true,
            pointKey: pointKey,
            rawPoint: {
                id: item.matchedPoint.id,
                name: item.matchedPoint.name || '',
                remark: item.matchedPoint.remark || '',
                valueType: item.matchedPoint.valueType != null ? item.matchedPoint.valueType : 2,
                defaultValue: item.matchedPoint.defaultValue != null ? item.matchedPoint.defaultValue : '',
                deviceId: item.matchedPoint.deviceId,
                pointKey: pointKey,
                dwkey: (item.matchedPoint.dwkey && !/^[0-9a-f-]{20,}$/i.test(item.matchedPoint.dwkey)) ? item.matchedPoint.dwkey : pointKey,
                key: (item.matchedPoint.key && !/^[0-9a-f-]{20,}$/i.test(item.matchedPoint.key)) ? item.matchedPoint.key : pointKey,
                dataKey: (item.matchedPoint.dataKey && !/^[0-9a-f-]{20,}$/i.test(item.matchedPoint.dataKey)) ? item.matchedPoint.dataKey : pointKey,
                deviceSn: item.matchedPoint.deviceSn || '',
                dataType: item.matchedPoint.dataType,
                address: item.matchedPoint.address || '',
                pointType: item.matchedPoint.pointType,
                rwType: item.matchedPoint.rwType,
                readAndWrite: item.matchedPoint.readAndWrite,
                regexSn: item.matchedPoint.regexSn || item.matchedPoint.regex_sn || '',
                regexFunction: item.matchedPoint.regexFunction || item.matchedPoint.regex_function || '',
                writable: item.matchedPoint.writable
            },
            variableName: (item.varIndex !== undefined) ? 'X' + (item.varIndex + 1) : null
        });
    }

    // 将 bindings 合并回 eventProp.controlPanelBindings（追加/覆盖匹配项）
    graph.getModel().beginUpdate();
    try {
        for (var eKey in eventUpdates) {
            var eu = eventUpdates[eKey];
            var existing = eu.eventProp.controlPanelBindings || [];

            // 用新的 matched binding 覆盖同 cellId+propKey 的旧条目
            eu.bindings.forEach(function (newB) {
                var replaced = false;
                for (var j = 0; j < existing.length; j++) {
                    if (existing[j].cellId === newB.cellId && existing[j].propKey === newB.propKey) {
                        existing[j] = newB;
                        replaced = true;
                        break;
                    }
                }
                if (!replaced) existing.push(newB);
            });

            eu.eventProp.controlPanelBindings = existing;
            graph.setCellStyles(eu.eventType, encodeURIComponent(JSON.stringify(eu.eventProp)), [eu.cell]);
            console.log('[RegexBindDialog] 更新设备事件绑定:', eu.eventType, '绑定数:', existing.length);
        }
    } finally {
        graph.getModel().endUpdate();
    }

    // 4. 更新 virvarJson + hasUsedPointJson
    var oldVirvars = [];
    try {
        if (ui.GLOBAL_CONFIG.device && ui.GLOBAL_CONFIG.device.virvarJson) {
            oldVirvars = JSON.parse(ui.GLOBAL_CONFIG.device.virvarJson) || [];
        }
    } catch(e) {}
    
    var virvarMap = {};
    oldVirvars.forEach(function(vv) {
        if (vv && vv.id) virvarMap[String(vv.id)] = vv;
    });
    newVirvars.forEach(function(vv) {
        if (vv && vv.id) virvarMap[String(vv.id)] = vv;
    });
    var mergedVirvars = Object.keys(virvarMap).map(function(key) { return virvarMap[key]; });
    if (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device) {
        ui.GLOBAL_CONFIG.device.virvarJson = JSON.stringify(mergedVirvars);
    }

    try {
        var oldUsedPoints = [];
        if (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device && ui.GLOBAL_CONFIG.device.hasUsedPointJson) {
            oldUsedPoints = JSON.parse(ui.GLOBAL_CONFIG.device.hasUsedPointJson) || [];
        }
        var usedMap = {};
        oldUsedPoints.forEach(function(vv) {
            if (vv && vv.id) usedMap[String(vv.id)] = vv;
        });
        mergedVirvars.forEach(function (vv) {
            if (vv && vv.id && vv.points && vv.points.length > 0) {
                usedMap[String(vv.id)] = vv;
            }
        });
        var mergedUsedPoints = Object.keys(usedMap).map(function(key) { return usedMap[key]; });
        if (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device) {
            ui.GLOBAL_CONFIG.device.hasUsedPointJson = JSON.stringify(mergedUsedPoints);
        }
    } catch (e) { }
    // ============================================================
    // [嵌合体 id 治理] 编辑态绑定正则控制面板时，用后端权威 dwkey 修正 virvar id 偏移
    // 规则：id 取该 pointId 的后端 dwkey；按 pointId 去重；引用被删/被改 id 的组件重绑。
    // 检测到改动则弹窗(改动前→改动后)确认后应用，无改动静默。
    // 注：此为编辑态绑定流程；运行态(预览)不会进入本对话框，故运行态只显示不修复。
    // ============================================================
    try {
        var _healPid2Dwkey = {};
        var _allBindItems = regexItems.concat(panelRegexItems);
        for (var _hi = 0; _hi < _allBindItems.length; _hi++) {
            var _hit = _allBindItems[_hi];
            if (_hit && _hit.matchedPoint && _hit.matchedPoint.id != null) {
                var _hdw = _hit.matchedPoint.dwkey;
                if (_hdw && !/^[0-9a-f-]{20,}$/i.test(_hdw)) {
                    _healPid2Dwkey[String(_hit.matchedPoint.id)] = String(_hdw);
                }
            }
        }
        var _healPlan = computeHealPlan({
            virvarArr: mergedVirvars,
            pointIdToDwkey: _healPid2Dwkey,
            graph: graph
        });
        if (_healPlan.hasChanges) {
            window.console.log('[RegexBindDialog-id治理] 检测到 id 偏移, 记录变更:', _healPlan.recordChanges.length, '绑定变更:', _healPlan.bindingChanges.length);
            renderHealPreview(_healPlan, {
                onConfirm: async function (plan) {
                    try {
                        applyPlan(plan, { app: ui, graph: graph });
                        await persistPlan(plan, ui);
                    } catch (e3) {
                        window.console.error('[RegexBindDialog-id治理] 应用失败:', e3);
                    }
                },
                onCancel: function () {}
            });
        }
    } catch (_healErr) {
        window.console.warn('[RegexBindDialog-id治理] 异常, 已跳过:', _healErr);
    }

    // 统一持久化入口（全画布重扫 + 防覆盖丢失守卫 + 保存）。
    // 注：旧的 ui.saveVirvarJson 已不在当前代码中（仅存于历史 .tmp），改走统一入口，
    // 既补齐持久化、又保证写入的是所有面板引用点位的并集。
    if (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device && typeof ui.persistUsedPoints === 'function') {
        ui.persistUsedPoints().catch(function (e) {
            console.error('[RegexBindDialog] 点位持久化失败:', e);
        });
    } else if (typeof ui.updateHasUsedPointJson === 'function') {
        ui.updateHasUsedPointJson();
    }

    // 5. 刷新面板
    try { ui.fireEvent(new mxEventObject('styleChanged', 'keys', [], 'values', [], 'cells', [])); } catch (e) { }

    var boundCanvas = regexItems.filter(function (x) { return x.matchedVirvar; }).length;
    var boundPanel = panelRegexItems.filter(function (x) { return x.matchedVirvar; }).length;
    console.log('[RegexBindDialog] 绑定完成. 画布:', boundCanvas, '面板:', boundPanel);

    return Promise.resolve();
};
