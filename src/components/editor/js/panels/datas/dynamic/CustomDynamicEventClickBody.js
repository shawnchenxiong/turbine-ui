/* eslint-disable */

import BaseFormatPanel from "../../BaseFormatPanel";
import { mxEventObject, mxUtils, mxEvent, mxCodec } from "../../../../core/mxgraph";
import { Graph } from "../../../Graph";
import api from '../../../utils/api';
import CustomDynamicConditionCompareBody from "./CustomDynamicConditionCompareBody";
import ControlPanelSelectDialog from "../../../dialogs/ControlPanelSelectDialog";

export default CustomDynamicEventClickBody;

function CustomDynamicEventClickBody(format, prop) {
    BaseFormatPanel.call(this, format, format.editorUi, this.createTag('div', 'rcui-dynamic-data-panel-custom'));
    this.prop = prop;
    this.container.style.padding = '0 10px';
    this.container.style.boxSizing = 'border-box';
    this.container.style.marginTop = '5px';
    const json = this.editorUi.GLOBAL_CONFIG.device.virvarJson;
    this.virvarList = json && json.length > 0 ? JSON.parse(json) : [];
    this.init();
}

mxUtils.extend(CustomDynamicEventClickBody, BaseFormatPanel);

CustomDynamicEventClickBody.prototype.init = function () {
    this.setClickTypeRow = this.createLabelCellRowSelect('事件行为', {
        options: [
            { key: null, title: '请选择' },
            { key: 0, title: '反向控制点位' },
            { key: 1, title: '反向控制指令' },
            { key: 2, title: '切面页面' },
            { key: 3, title: '跳转外部网页' },
            { key: 4, title: '打开控制面板' },
        ]
    }, mxUtils.bind(this, function () {
        return this.prop.clickType;
    }), mxUtils.bind(this, function (val, evt) {
        this.prop.clickType = val.key;
        this.showHideRowView();
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setClickTypeRow.root);

    let list = this.editorUi.GLOBAL_CONFIG.templete.rcVariableList ? this.editorUi.GLOBAL_CONFIG.templete.rcVariableList : [];
    const virJson = this.editorUi.GLOBAL_CONFIG.device && this.editorUi.GLOBAL_CONFIG.device.virvarJson ? this.editorUi.GLOBAL_CONFIG.device.virvarJson : null;
    const virList = virJson && virJson.length > 0 ? JSON.parse(virJson) : [];
    const allowKeys = new Set();
    if (virList && virList.length > 0) {
        for (let i = 0; i < virList.length; i++) {
            const v = virList[i];
            if (v && Array.isArray(v.points)) {
                for (let j = 0; j < v.points.length; j++) {
                    allowKeys.add(v.points[j]);
                }
            }
        }
    }
    const filteredList = list.filter(item => allowKeys.size === 0 ? false : allowKeys.has(item.dwkey));
    this.setChooseDataPoints = this.createLabelCellRowSelect('被控点位', {
        options: filteredList.map(item => { return { key: item.dwkey, title: item.name } })
    }, mxUtils.bind(this, function () {
        return this.prop.pointKey;
    }), mxUtils.bind(this, function (val, evt) {
        this.prop.pointKey = val.key;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setChooseDataPoints.root);

    this.setCtrlTypeRow = this.createLabelCellRowSelect('控制值类型', {
        options: [
            { key: null, title: '请选择' },
            { key: 0, title: '输入设置值' },
            { key: 1, title: '变量条件设置值' },
            { key: 2, title: '输入框控件的值' },
        ]
    }, mxUtils.bind(this, function () {
        return this.prop.ctrlType;
    }), mxUtils.bind(this, function (val, evt) {
        this.prop.ctrlType = val.key;
        this.showHideRowView();
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setCtrlTypeRow.root);

    this.setPointValueDirectInputRow = this.createLabelCellRowInput('输入控制值', {
        type: 'text',
    }, mxUtils.bind(this, function () {
        return this.prop.pointValueDirect;
    }), mxUtils.bind(this, function (value) {
        this.prop.pointValueDirect = value;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setPointValueDirectInputRow.root);

    this.setPointValueVirvarRoow = this.createLabelCellRowSelect('条件控制变量', {
        options: this.virvarList.map((item, i) => {
            return { key: item.id, title: item.name };
        }),
    }, mxUtils.bind(this, function () {
        return this.prop.pointValueVirvarId;
    }), mxUtils.bind(this, function (val, evt) {
        this.prop.pointValueVirvarId = val.key;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setPointValueVirvarRoow.root);
    this.customDynamicConditionCompareBody = new CustomDynamicConditionCompareBody(this.format, this.prop.pointValueConsProp);
    this.container.appendChild(this.customDynamicConditionCompareBody.container);

    const inputCells = [];
    const graph = this.editorUi.editor.graph;
    const allCells = graph.model.cells;
    if (allCells && Object.keys(allCells).length > 0) {
        for (let i in allCells) {
            let oneCell = allCells[i];
            if (!graph.getModel().isRoot(oneCell)) {
                let cellStyle = mxUtils.getCellStyleWithStr(oneCell.style);
                if (cellStyle.shape === 'mxgraph.rc.mxRc_htmlTextarea' || cellStyle.shape === 'mxgraph.rc.mxRc_htmlInput') {
                    let title;
                    if (cellStyle) {
                        title = cellStyle.title;
                        if (!title) {
                            title = cellStyle.defaultTitle;
                        }
                    }
                    title = title ? title : '无名节点';
                    inputCells.push({
                        title: title,
                        key: oneCell.id,
                    });
                }
            }
        }
    }
    this.setChooseInputCellRoow = this.createLabelCellRowSelect('选择输入控件', {
        options: inputCells,
    }, mxUtils.bind(this, function () {
        return this.prop.pointValueCellId;
    }), mxUtils.bind(this, function (val, evt) {
        this.prop.pointValueCellId = val.key;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setChooseInputCellRoow.root);

    this.setCommandContentRow = this.createLabelCellRowInput('输入指令内容', {
        type: 'text',
    }, mxUtils.bind(this, function () {
        return this.prop.commandContent;
    }), mxUtils.bind(this, function (value) {
        this.prop.commandContent = value;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setCommandContentRow.root);

    const pages = this.editorUi.pages.filter((item) => {
        return this.editorUi.currentPage.getId() !== item.getId()
    })
    this.setChangePageRoow = this.createLabelCellRowSelect('选择页面', {
        options: pages.map((item, i) => {
            return { key: item.getId(), title: item.getName() };
        }),
    }, mxUtils.bind(this, function () {
        return this.prop.changePageId;
    }), mxUtils.bind(this, function (val, evt) {
        this.prop.changePageId = val.key;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setChangePageRoow.root);

    this.setOuterLinkRow = this.createLabelCellRowInput('输入外部链接', {
        type: 'text',
    }, mxUtils.bind(this, function () {
        return this.prop.outerLink;
    }), mxUtils.bind(this, function (value) {
        this.prop.outerLink = value;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setOuterLinkRow.root);

    this.setControlPanelRow = this.createLabelCellRowInput('选择控制面板', {
        type: 'text',
        readonly: true,
        placeholder: '点击选择控制面板',
        style: 'cursor: pointer; background: #fff;'
    }, mxUtils.bind(this, function () {
        // Find the name from local/remote if possible, but usually we just show the ID or a cached name
        // For better UX, we'd need to store the name in this.prop.controlPanelName
        return this.prop.controlPanelName || (this.prop.controlPanelId ? '已选择 (ID: ' + this.prop.controlPanelId + ')' : '');
    }), mxUtils.bind(this, function (value) {
        // Input is readonly, so this won't be called directly by user typing
    }));

    // Add click listener to the input to open dialog
    const cpInput = this.setControlPanelRow.root.querySelector('input');
    if (cpInput) {
        mxEvent.addListener(cpInput, 'click', mxUtils.bind(this, function () {
            const dlg = new ControlPanelSelectDialog(this.editorUi, {
                width: 600,
                height: 600,
                sureFn: mxUtils.bind(this, function (panel) {
                    // 选择控制面板后，先展示绑定预览确认框
                    this.showPanelBindingPreview(panel, cpInput);
                })
            });
            this.editorUi.showDialog(dlg.container, 600, 600, true, true);
        }));
    }
    this.container.appendChild(this.setControlPanelRow.root);

    this.showHideRowView();
};
CustomDynamicEventClickBody.prototype.showHideRowView = function () {
    mxUtils.hideElement(this.setChooseDataPoints.root);
    mxUtils.hideElement(this.setCtrlTypeRow.root);
    mxUtils.hideElement(this.setPointValueDirectInputRow.root);
    mxUtils.hideElement(this.setChooseInputCellRoow.root);
    mxUtils.hideElement(this.setPointValueVirvarRoow.root);
    mxUtils.hideElement(this.customDynamicConditionCompareBody.container);
    mxUtils.hideElement(this.setCommandContentRow.root);
    mxUtils.hideElement(this.setChangePageRoow.root);
    mxUtils.hideElement(this.setOuterLinkRow.root);
    mxUtils.hideElement(this.setControlPanelRow.root);

    if (this.prop.clickType === 0) {
        mxUtils.showElement(this.setChooseDataPoints.root);
        mxUtils.showElement(this.setCtrlTypeRow.root);
        if (this.prop.ctrlType === 0) {
            mxUtils.showElement(this.setPointValueDirectInputRow.root);
        } else if (this.prop.ctrlType === 1) {
            mxUtils.showElement(this.setPointValueVirvarRoow.root);
            mxUtils.showElement(this.customDynamicConditionCompareBody.container);
        } else if (this.prop.ctrlType === 2) {
            mxUtils.showElement(this.setChooseInputCellRoow.root);
        }
    } else if (this.prop.clickType === 1) {
        mxUtils.showElement(this.setCommandContentRow.root);
    } else if (this.prop.clickType === 2) {
        mxUtils.showElement(this.setChangePageRoow.root);
    } else if (this.prop.clickType === 3) {
        mxUtils.showElement(this.setOuterLinkRow.root);
    } else if (this.prop.clickType === 4) {
        mxUtils.showElement(this.setControlPanelRow.root);
    }
}

// ============================================
// 编辑时：选择控制面板后展示绑定预览确认框
// ============================================

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function normalizeListResponse(res) {
    var list = [];
    if (res) {
        if (Array.isArray(res)) list = res;
        else if (res.result) {
            if (Array.isArray(res.result)) list = res.result;
            else if (Array.isArray(res.result.records)) list = res.result.records;
        } else if (res.data) {
            if (Array.isArray(res.data)) list = res.data;
            else if (Array.isArray(res.data.records)) list = res.data.records;
        }
    }
    return Array.isArray(list) ? list : [];
}

function getStylePropFromCell(cell, graph, propKey, defValue) {
    if (!cell) return defValue || '';
    var styleStr = typeof cell.getStyle === 'function' ? cell.getStyle() : '';
    if (typeof styleStr === 'string' && styleStr) {
        var pairs = styleStr.split(';');
        for (var i = 0; i < pairs.length; i++) {
            var pair = pairs[i];
            var eqIdx = pair.indexOf('=');
            if (eqIdx > 0 && pair.substring(0, eqIdx) === propKey) {
                return pair.substring(eqIdx + 1);
            }
        }
    }
    var obj = graph.getCellStyle(cell);
    if (obj) {
        var val = mxUtils.getValue(obj, propKey, null);
        if (val !== null) return val;
    }
    return defValue || '';
}

/**
 * 选择控制面板后，解析面板XML，获取所有regexField组件，
 * 结合当前编辑组件的点位名称，预览绑定关系并展示确认框
 */
CustomDynamicEventClickBody.prototype.showPanelBindingPreview = async function (panel, cpInput) {
    var self = this;
    var ui = this.editorUi;
    var graph = ui.editor.graph;
    var ss = ui.getSelectionState();

    // 获取当前编辑的组件（触发控件）的名称
    var triggerControlName = '';
    if (ss.cells.length > 0) {
        var triggerCell = ss.cells[0];
        var triggerCellStyle = graph.getCellStyle(triggerCell);

        // 优先读取 style 中的 title（即"控件名称"）
        triggerControlName = mxUtils.getValue(triggerCellStyle, 'title', '');
        if (!triggerControlName) {
            triggerControlName = mxUtils.getValue(triggerCellStyle, 'defaultTitle', '');
        }

        // 降级：从 hasUsedPointJson 中查找 virvar name
        if (!triggerControlName) {
            triggerControlName = this.getTriggerControlNameFromCell(triggerCell, graph);
        }
    }

    // 解析面板 XML 获取 regexField 组件列表
    var regexFields = [];
    if (panel.content) {
        try {
            var tempContainer = document.createElement('div');
            tempContainer.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;';
            document.body.appendChild(tempContainer);

            var mainGraph = graph;
            var tempGraph = new Graph(tempContainer, null, null, mainGraph.getStylesheet(), mainGraph.themes);
            var doc = mxUtils.parseXml(panel.content);
            var codec = new mxCodec(doc);
            codec.decode(doc.documentElement, tempGraph.getModel());
            tempGraph.setDefaultParent(null);

            var allCells = tempGraph.model.cells;
            for (var id in allCells) {
                var cell = allCells[id];
                if (!tempGraph.getModel().isRoot(cell)) {
                    var rf = getStylePropFromCell(cell, tempGraph, 'regexField', '');
                    if (rf) {
                        regexFields.push(rf);
                    }
                }
            }

            tempGraph.destroy();
            document.body.removeChild(tempContainer);
        } catch (e) {
            console.error('解析控制面板XML失败:', e);
        }
    }

    // 如果面板内没有任何 regexField 组件（即普通面板），无需弹窗，直接默认绑定并输出原值
    if (regexFields.length === 0) {
        console.log('[自定义组件绑定] 选择了普通控制面板，已无感直接绑定');
        this.prop.controlPanelId = panel.id;
        this.prop.controlPanelName = panel.name;
        cpInput.value = panel.name;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
        return;
    }

    // 获取所有设备的点位列表 (针对有正则匹配需求的面板)
    var allPoints = [];
    try {
        var deviceRes = await api.getDeviceList({
            page: 1, pageSize: 9999,
            deviceName: '', snSerial: '', sn: '',
            online: 0, active: 0, alarm: 0
        });
        var deviceList = normalizeListResponse(deviceRes);
        for (var i = 0; i < deviceList.length; i++) {
            var device = deviceList[i];
            if (!device || !device.id) continue;
            try {
                var pointRes = await api.getMonitorList({ deviceId: device.id, pageNo: 1, page: 1, pageSize: 9999 });
                var pointList = normalizeListResponse(pointRes);
                pointList.forEach(function (point) {
                    if (point) allPoints.push(point);
                });
            } catch (e) {
                console.error('获取设备点位失败:', device.id, e);
            }
        }
    } catch (e) {
        console.error('获取设备列表失败:', e);
    }

    // 构建绑定预览信息
    var bindingInfoList = [];
    for (var j = 0; j < regexFields.length; j++) {
        var field = regexFields[j];
        var targetRemark = triggerControlName ? (triggerControlName + '_' + field) : '(未知控件名)_' + field;
        var matchedPoint = null;
        if (triggerControlName && allPoints.length > 0) {
            matchedPoint = allPoints.find(function (p) { return p && p.remark === targetRemark; });
        }
        bindingInfoList.push({
            regexField: field,
            targetRemark: targetRemark,
            matched: !!matchedPoint,
            pointName: matchedPoint ? (matchedPoint.name || matchedPoint.remark || '') : '',
            pointKey: matchedPoint ? (matchedPoint.dwkey || matchedPoint.key || '') : ''
        });
    }

    // 显示确认弹窗
    var confirmed = await this.showBindingConfirmDialog(panel, bindingInfoList, {
        triggerControlName: triggerControlName,
        totalPoints: allPoints.length,
        regexCellCount: regexFields.length
    });

    if (confirmed) {
        // 用户确认，保存控制面板选择
        this.prop.controlPanelId = panel.id;
        this.prop.controlPanelName = panel.name;
        cpInput.value = panel.name;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }
};

/**
 * 降级获取触发控件名称：从当前组件绑定的 virvar 中获取 name
 */
CustomDynamicEventClickBody.prototype.getTriggerControlNameFromCell = function (cell, graph) {
    var usedArr = [];
    var usedJson = this.editorUi.GLOBAL_CONFIG?.device?.hasUsedPointJson;
    if (Array.isArray(usedJson)) {
        usedArr = usedJson;
    } else if (typeof usedJson === 'string' && usedJson.length > 0) {
        try { usedArr = JSON.parse(usedJson); } catch (e) { usedArr = []; }
    }

    var getVirvarName = function (virvarId) {
        if (!virvarId || virvarId === '') return '';
        var matched = usedArr.find(function (item) { return String(item.id) === String(virvarId); });
        return matched && matched.name ? matched.name : '';
    };

    var cellStyle = graph.getCellStyle(cell);
    var rcDprop = mxUtils.getValue(cellStyle, 'rcDprop', '');
    if (!rcDprop) return '';

    var propKeys = rcDprop.split(',');
    for (var j = 0; j < propKeys.length; j++) {
        var propStr = mxUtils.getValue(cellStyle, propKeys[j], '');
        if (!propStr) continue;
        try {
            var propObj = JSON.parse(decodeURIComponent(propStr));
            var virvarIds = [];
            if (propObj.virvarId != null && propObj.virvarId !== '') virvarIds.push(propObj.virvarId);
            if (Array.isArray(propObj.virvarIds)) {
                propObj.virvarIds.forEach(function (id) {
                    if (id != null && id !== '') virvarIds.push(id);
                });
            }
            for (var k = 0; k < virvarIds.length; k++) {
                var name = getVirvarName(virvarIds[k]);
                if (name) return name;
            }
        } catch (e) { }
    }

    var dataTitle = mxUtils.getValue(cellStyle, 'dataTitle', '');
    if (dataTitle) return dataTitle;

    return '';
};

/**
 * 编辑时的绑定预览确认弹窗
 */
CustomDynamicEventClickBody.prototype.showBindingConfirmDialog = function (panel, bindingInfoList, diagnosticInfo) {
    return new Promise(function (resolve) {
        var overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:99999;display:flex;align-items:center;justify-content:center;';

        var dialog = document.createElement('div');
        dialog.style.cssText = 'background:#fff;border-radius:6px;box-shadow:0 4px 20px rgba(0,0,0,0.3);min-width:460px;max-width:680px;max-height:80vh;display:flex;flex-direction:column;font-family:Arial,sans-serif;';

        // 标题
        var header = document.createElement('div');
        header.style.cssText = 'padding:14px 20px;border-bottom:1px solid #e8e8e8;font-size:15px;font-weight:bold;color:#333;';
        header.innerText = '控制面板绑定预览 - ' + escapeHtml(panel.name);
        dialog.appendChild(header);

        // 诊断信息
        var diagDiv = document.createElement('div');
        diagDiv.style.cssText = 'padding:10px 20px;background:#f6f8fa;border-bottom:1px solid #e8e8e8;font-size:12px;color:#555;line-height:1.8;';
        diagDiv.innerHTML = '<b>选择的面板：</b>' + escapeHtml(panel.name) + ' (ID: ' + escapeHtml(panel.id) + ')'
            + '<br><b>当前组件点位名称：</b>' + (diagnosticInfo.triggerControlName ? escapeHtml(diagnosticInfo.triggerControlName) : '<span style="color:#ff4d4f;">(未绑定点位)</span>')
            + '<br><b>面板内正则组件数：</b>' + diagnosticInfo.regexCellCount
            + '<br><b>系统点位总数：</b>' + diagnosticInfo.totalPoints;
        dialog.appendChild(diagDiv);

        // 内容
        var body = document.createElement('div');
        body.style.cssText = 'padding:16px 20px;overflow-y:auto;flex:1;';

        if (!bindingInfoList || bindingInfoList.length === 0) {
            var emptyTip = document.createElement('div');
            emptyTip.style.cssText = 'color:#999;font-size:13px;text-align:center;padding:20px 0;white-space:pre-line;';
            if (diagnosticInfo.regexCellCount === 0) {
                emptyTip.innerText = '该控制面板内没有配置 regexField 的组件。\n这是一个普通控制面板，无需正则匹配。';
            } else if (!diagnosticInfo.triggerControlName) {
                emptyTip.innerText = '当前组件尚未绑定点位，无法预览正则匹配结果。\n运行时将根据实际绑定的点位名称进行匹配。';
            } else {
                emptyTip.innerText = '未获取到系统点位数据，无法预览匹配结果。';
            }
            body.appendChild(emptyTip);
        } else {
            var matchedCount = 0;
            for (var m = 0; m < bindingInfoList.length; m++) {
                if (bindingInfoList[m].matched) matchedCount++;
            }

            var tip = document.createElement('div');
            tip.style.cssText = 'color:#666;font-size:12px;margin-bottom:12px;';
            tip.innerText = '运行时，面板组件将按以下规则匹配点位（共 ' + bindingInfoList.length + ' 项，匹配 ' + matchedCount + ' / 未匹配 ' + (bindingInfoList.length - matchedCount) + '）：';
            body.appendChild(tip);

            var table = document.createElement('table');
            table.style.cssText = 'width:100%;border-collapse:collapse;font-size:12px;';

            var thead = document.createElement('thead');
            thead.innerHTML = '<tr style="background:#fafafa;">'
                + '<th style="padding:8px 10px;text-align:left;border-bottom:2px solid #e8e8e8;color:#666;">组件字段 (regexField)</th>'
                + '<th style="padding:8px 10px;text-align:left;border-bottom:2px solid #e8e8e8;color:#666;">匹配规则 (remark)</th>'
                + '<th style="padding:8px 10px;text-align:left;border-bottom:2px solid #e8e8e8;color:#666;">匹配点位</th>'
                + '<th style="padding:8px 10px;text-align:left;border-bottom:2px solid #e8e8e8;color:#666;">点位Key</th>'
                + '</tr>';
            table.appendChild(thead);

            var tbody = document.createElement('tbody');
            for (var i = 0; i < bindingInfoList.length; i++) {
                var info = bindingInfoList[i];
                var tr = document.createElement('tr');
                tr.style.borderBottom = '1px solid #f0f0f0';
                if (i % 2 === 1) tr.style.background = '#fafafa';

                var statusColor = info.matched ? '#52c41a' : '#ff4d4f';

                tr.innerHTML = '<td style="padding:7px 10px;font-weight:bold;">' + escapeHtml(info.regexField) + '</td>'
                    + '<td style="padding:7px 10px;">' + escapeHtml(info.targetRemark) + '</td>'
                    + '<td style="padding:7px 10px;"><span style="color:' + statusColor + ';">' + (info.matched ? escapeHtml(info.pointName) : '未匹配') + '</span></td>'
                    + '<td style="padding:7px 10px;">' + escapeHtml(info.pointKey || '-') + '</td>';
                tbody.appendChild(tr);
            }
            table.appendChild(tbody);
            body.appendChild(table);
        }
        dialog.appendChild(body);

        // 底部按钮
        var footer = document.createElement('div');
        footer.style.cssText = 'padding:12px 20px;border-top:1px solid #e8e8e8;text-align:right;';

        var cancelBtn = document.createElement('button');
        cancelBtn.innerText = '取消';
        cancelBtn.style.cssText = 'padding:6px 16px;margin-right:10px;border:1px solid #d9d9d9;border-radius:4px;background:#fff;color:#666;cursor:pointer;font-size:13px;';
        cancelBtn.onmouseover = function () { this.style.borderColor = '#40a9ff'; this.style.color = '#40a9ff'; };
        cancelBtn.onmouseout = function () { this.style.borderColor = '#d9d9d9'; this.style.color = '#666'; };
        cancelBtn.onclick = function () {
            document.body.removeChild(overlay);
            resolve(false);
        };
        footer.appendChild(cancelBtn);

        var confirmBtn = document.createElement('button');
        confirmBtn.innerText = '确认选择';
        confirmBtn.style.cssText = 'padding:6px 16px;border:none;border-radius:4px;background:#1890ff;color:#fff;cursor:pointer;font-size:13px;';
        confirmBtn.onmouseover = function () { this.style.background = '#40a9ff'; };
        confirmBtn.onmouseout = function () { this.style.background = '#1890ff'; };
        confirmBtn.onclick = function () {
            document.body.removeChild(overlay);
            resolve(true);
        };
        footer.appendChild(confirmBtn);

        dialog.appendChild(footer);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
    });
};
