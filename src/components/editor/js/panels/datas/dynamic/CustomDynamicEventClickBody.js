/* eslint-disable */

import BaseFormatPanel from "../../BaseFormatPanel";
import { mxEventObject, mxUtils, mxEvent, mxCodec } from "../../../../core/mxgraph";
import { Graph } from "../../../Graph";
import api from '../../../utils/api';
import CustomDynamicConditionCompareBody from "./CustomDynamicConditionCompareBody";
import ControlPanelSelectDialog from "../../../dialogs/ControlPanelSelectDialog";
import { StaticPointPropMap } from "../StaticPropMap";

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
            { key: 5, title: '跳转组态' },
            { key: 6, title: '冒泡窗口' },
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

    // 资深全栈架构师设计：直接使用下拉菜单选择抬头页标题本身的字符串
    this.setControlPanelTitleRow = this.createLabelCellRowSelect('抬头页标题', {
        options: this.getControlPanelTitleOptions()
    }, mxUtils.bind(this, function () {
        // 返回当前选中的标题本身，如果未配置，则默认显示控制面板模板自身的标题
        return this.prop.controlPanelTitle !== undefined ? this.prop.controlPanelTitle : (this.prop.controlPanelName || '');
    }), mxUtils.bind(this, function (val, evt) {
        this.prop.controlPanelTitle = val.key;
        
        // 立即触发自动保存，同步写入 cell 样式
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop, true);
        }
    }));
    this.container.appendChild(this.setControlPanelTitleRow.root);

    // 跳转组态：手动构建下拉行
    var scadaRow = this.createTag('div', 'rcui-line-row');
    scadaRow.style.marginBottom = '10px';
    var scadaLabel = this.createTag('div', 'rcui-line-row-label');
    scadaLabel.innerText = '选择组态';
    scadaRow.appendChild(scadaLabel);
    var scadaBlock = this.createTag('div', 'rcui-line-row-block');
    var scadaSelect = document.createElement('select');
    scadaSelect.className = 'rcui-input rcui-unselect';
    scadaSelect.style.cssText = 'width:100%;height:30px;border:1px solid #ddd;border-radius:4px;padding:0 8px;font-size:12px;outline:none;cursor:pointer;background:#fff;appearance:auto;-webkit-appearance:menulist;';
    scadaSelect.innerHTML = '<option value="">请选择组态</option>';
    scadaBlock.appendChild(scadaSelect);
    scadaRow.appendChild(scadaBlock);
    this.setChangeScadaRow = { root: scadaRow };
    this.scadaSelectEl = scadaSelect;
    scadaSelect.addEventListener('change', mxUtils.bind(this, function (evt) {
        var selectedId = scadaSelect.value || null;
        this.prop.changeScadaId = selectedId;
        
        // 资深全栈架构师设计：解析选中的组态名称并进行备份保存，提供给运行态弹窗的标题栏使用
        var scadaName = '';
        if (selectedId && this.scadaList) {
            for (var i = 0; i < this.scadaList.length; i++) {
                var item = this.scadaList[i];
                var id = String(item.id || item.deviceId || '');
                if (id === String(selectedId)) {
                    scadaName = item.name || '';
                    break;
                }
            }
        }
        this.prop.changeScadaName = scadaName;

        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(scadaRow);

    // 资深全栈架构师设计：构建“打开方式”属性选择下拉行，控制是直接跳转还是以弹窗形式打开
    this.setScadaOpenTypeRow = this.createLabelCellRowSelect('打开方式', {
        options: [
            { key: 0, title: '当前页面跳转' },
            { key: 1, title: '以弹窗形式打开' }
        ]
    }, mxUtils.bind(this, function () {
        return this.prop.scadaOpenType === undefined ? 0 : this.prop.scadaOpenType;
    }), mxUtils.bind(this, function (val, evt) {
        this.prop.scadaOpenType = val.key;
        this.showHideRowView(); // 联动控制宽度和高度输入行的显隐
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setScadaOpenTypeRow.root);

    // 资深全栈架构师设计：构建“弹窗宽度”配置行
    this.setScadaWndWidthRow = this.createLabelCellRowInput('弹窗宽度(px)', {
        type: 'text',
        placeholder: '默认 1000'
    }, mxUtils.bind(this, function () {
        return this.prop.scadaWndWidth || '';
    }), mxUtils.bind(this, function (value) {
        this.prop.scadaWndWidth = value;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setScadaWndWidthRow.root);

    // 资深全栈架构师设计：构建“弹窗高度(px)”配置行
    this.setScadaWndHeightRow = this.createLabelCellRowInput('弹窗高度(px)', {
        type: 'text',
        placeholder: '默认 700'
    }, mxUtils.bind(this, function () {
        return this.prop.scadaWndHeight || '';
    }), mxUtils.bind(this, function (value) {
        this.prop.scadaWndHeight = value;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    this.container.appendChild(this.setScadaWndHeightRow.root);

    this._loadScadaList();

    // 下发前确认复选框（clickType 0 或 1 时显示）
    this.setConfirmBeforeSendRow = this.createLabelCellRowSwitch('下发前确认', {
        checked: !!this.prop.confirmBeforeSend,
        trueLabel: '是',
        falseLabel: '否'
    }, mxUtils.bind(this, function () {
        return !!this.prop.confirmBeforeSend;
    }), mxUtils.bind(this, function (val) {
        this.prop.confirmBeforeSend = !!val;
        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
    }));
    // 在行末增加提示文字
    var confirmHint = this.setConfirmBeforeSendRow.root.querySelector('.rcui-line-row-after');
    if (confirmHint) {
        var hintSpan = document.createElement('span');
        hintSpan.style.cssText = 'font-size: 10px; color: #999; margin-left: 6px; white-space: nowrap;';
        hintSpan.textContent = '勾选后下发时弹出确认窗口';
        confirmHint.appendChild(hintSpan);
    }
    this.container.appendChild(this.setConfirmBeforeSendRow.root);

    this.showHideRowView();
};

CustomDynamicEventClickBody.prototype._loadScadaList = function () {
    var self = this;
    api.getConfigurationDeviceList().then(function (res) {
        var list = [];
        if (res) {
            if (Array.isArray(res)) list = res;
            else if (res.result && Array.isArray(res.result.data)) list = res.result.data;
            else if (res.result && Array.isArray(res.result.records)) list = res.result.records;
            else if (res.result && Array.isArray(res.result)) list = res.result;
            else if (res.data && Array.isArray(res.data)) list = res.data;
            else if (res.data && Array.isArray(res.data.records)) list = res.data.records;
        }
        self.scadaList = Array.isArray(list) ? list : [];
        var sel = self.scadaSelectEl;
        if (!sel) return;
        var currentVal = self.prop.changeScadaId;
        sel.innerHTML = '<option value="">请选择组态</option>';
        for (var i = 0; i < self.scadaList.length; i++) {
            var item = self.scadaList[i];
            var id = String(item.id || item.deviceId || '');
            var name = item.name || id;
            var opt = document.createElement('option');
            opt.value = id;
            opt.textContent = name;
            if (id && id === String(currentVal)) opt.selected = true;
            sel.appendChild(opt);
        }
    }).catch(function (e) {
        console.error('获取组态列表失败:', e);
    });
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
    // 隐藏“抬头页标题”配置行
    if (this.setControlPanelTitleRow) {
        mxUtils.hideElement(this.setControlPanelTitleRow.root);
    }
    mxUtils.hideElement(this.setConfirmBeforeSendRow.root);
    mxUtils.hideElement(this.setChangeScadaRow.root);
    // 隐藏“打开方式”配置行
    if (this.setScadaOpenTypeRow) {
        mxUtils.hideElement(this.setScadaOpenTypeRow.root);
    }
    // 隐藏弹窗大小配置行
    if (this.setScadaWndWidthRow) {
        mxUtils.hideElement(this.setScadaWndWidthRow.root);
    }
    if (this.setScadaWndHeightRow) {
        mxUtils.hideElement(this.setScadaWndHeightRow.root);
    }

    if (this.prop.clickType === 0) {
        mxUtils.showElement(this.setChooseDataPoints.root);
        mxUtils.showElement(this.setCtrlTypeRow.root);
        mxUtils.showElement(this.setConfirmBeforeSendRow.root);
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
        mxUtils.showElement(this.setConfirmBeforeSendRow.root);
    } else if (this.prop.clickType === 2) {
        mxUtils.showElement(this.setChangePageRoow.root);
    } else if (this.prop.clickType === 3) {
        mxUtils.showElement(this.setOuterLinkRow.root);
    } else if (this.prop.clickType === 4) {
        mxUtils.showElement(this.setControlPanelRow.root);
        // 当事件行为为“打开控制面板”时，同步显示“抬头页标题”配置行
        if (this.setControlPanelTitleRow) {
            mxUtils.showElement(this.setControlPanelTitleRow.root);
        }
    } else if (this.prop.clickType === 5) {
        mxUtils.showElement(this.setChangeScadaRow.root);
        // 如果事件类型是跳转组态，展示“打开方式”配置行
        if (this.setScadaOpenTypeRow) {
            mxUtils.showElement(this.setScadaOpenTypeRow.root);
            // 资深全栈架构师设计：若选择以弹窗形式打开组态，同步展现弹窗高宽设置行
            var openType = this.prop.scadaOpenType === undefined ? 0 : Number(this.prop.scadaOpenType);
            if (openType === 1) {
                if (this.setScadaWndWidthRow) mxUtils.showElement(this.setScadaWndWidthRow.root);
                if (this.setScadaWndHeightRow) mxUtils.showElement(this.setScadaWndHeightRow.root);
            }
        }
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

    // 安全正则匹配辅助函数，防止 ReDoS 并支持复杂正则匹配与大小写忽略，符合 Google 编程规范
    var testRegexMatch = function (pattern, val) {
        if (!pattern || !val) return false;
        var pStr = String(pattern).trim();
        var vStr = String(val).trim();
        if (pStr === vStr) return true;
        if (pStr.length > 128) {
            return vStr.indexOf(pStr) > -1;
        }
        try {
            var r1 = new RegExp('^' + pStr + '$', 'i');
            if (r1.test(vStr)) return true;
        } catch (e) {}
        try {
            var r2 = new RegExp(pStr, 'i');
            if (r2.test(vStr)) return true;
        } catch (e) {}
        return false;
    };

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

    // [重构] 不再从面板 XML 中解析 regexSn，直接使用触发组件的控件名称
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
                    var cellRegexField = getStylePropFromCell(cell, tempGraph, 'regexFunction', '') || getStylePropFromCell(cell, tempGraph, 'regexField', '');
                    var rcDpropStr = getStylePropFromCell(cell, tempGraph, 'rcDprop', '');
                    
                    var propKeysArr = rcDpropStr ? rcDpropStr.split(',').filter(k => k) : [];
                    // 补充有实际属性值的 StaticPointPropMap 条目
                    if (StaticPointPropMap) {
                        Object.keys(StaticPointPropMap).forEach(k => {
                            if (!propKeysArr.includes(k) && getStylePropFromCell(cell, tempGraph, k, '')) {
                                propKeysArr.push(k);
                            }
                        });
                    }
                    // 补充通用数据接口（与数据面板 rcCommonDprops 逻辑一致，尊重 igDprop）
                    if (cellRegexField) {
                        var commonRegexProps = ['commonTextValues', 'commonVisible', 'commonStrokeColor', 'commonFontColor', 'commonRotateAnim', 'commonTwinkleAnim'];
                        var igDpropStr = getStylePropFromCell(cell, tempGraph, 'igDprop', '');
                        var ignoreArr = igDpropStr ? igDpropStr.split(',') : [];
                        for (var cri = 0; cri < commonRegexProps.length; cri++) {
                            if (!propKeysArr.includes(commonRegexProps[cri]) && ignoreArr.indexOf(commonRegexProps[cri]) === -1) {
                                propKeysArr.push(commonRegexProps[cri]);
                            }
                        }
                    }
                    
                    if (propKeysArr.length > 0) {
                        for (var k = 0; k < propKeysArr.length; k++) {
                            var propKey = propKeysArr[k];
                            var propStr = getStylePropFromCell(cell, tempGraph, propKey, '');
                            var propObj = null;
                            if (propStr) {
                                try { propObj = JSON.parse(decodeURIComponent(propStr)); } catch(e) {}
                            }

                            // 获取组件标题
                            var cTitle = getStylePropFromCell(cell, tempGraph, 'title', '') || getStylePropFromCell(cell, tempGraph, 'defaultTitle', '');
                            if (!cTitle && cell.value) {
                                var titleDiv = document.createElement('div');
                                titleDiv.innerHTML = cell.value;
                                cTitle = titleDiv.textContent || titleDiv.innerText || '';
                            }

                            // 属性值为空但有组件级正则功能时，仍然生成扫描条目
                            if (!propStr || !propObj) {
                                if (cellRegexField) {
                                    var propName = StaticPointPropMap && StaticPointPropMap[propKey] ? StaticPointPropMap[propKey].name : propKey;
                                    regexFields.push({
                                        cellId: cell.id,
                                        cellTitle: cTitle,
                                        propKey: propKey,
                                        propName: propName,
                                        field: cellRegexField,
                                        isOverride: false
                                    });
                                }
                                continue;
                            }

                            // ── 公式计算器特殊处理：每个变量独立提取 regexFunction（带 fallback） ──
                            if (propKey === 'formulaCalculatorValues' && propObj && Array.isArray(propObj.variables)) {
                                for (var fvi = 0; fvi < propObj.variables.length; fvi++) {
                                    var fv = propObj.variables[fvi];
                                    var fvField = (fv && fv.regexFunction) ? fv.regexFunction : cellRegexField;
                                    if (fvField) {
                                        regexFields.push({
                                            cellId: cell.id,
                                            cellTitle: cTitle,
                                            propKey: propKey,
                                            propName: (StaticPointPropMap && StaticPointPropMap[propKey] ? StaticPointPropMap[propKey].name : propKey) + '.' + fv.name,
                                            field: fvField,
                                            isOverride: !!(fv && fv.regexFunction),
                                            variableName: fv.name
                                        });
                                    }
                                }
                                continue; // 跳过标准的单字段处理
                            }

                            // ── 多变量状态图片特殊处理 ──
                            if (propKey === 'multiVarStateImageValues' && propObj) {
                                if (propObj.logicMode && Array.isArray(propObj.variables)) {
                                    // 逻辑模式：每个变量独立
                                    for (var mvi = 0; mvi < propObj.variables.length; mvi++) {
                                        var mv = propObj.variables[mvi];
                                        var mvField = (mv && mv.regexFunction) ? mv.regexFunction : cellRegexField;
                                        if (mvField) {
                                            regexFields.push({
                                                cellId: cell.id,
                                                cellTitle: cTitle,
                                                propKey: propKey,
                                                propName: (StaticPointPropMap && StaticPointPropMap[propKey] ? StaticPointPropMap[propKey].name : propKey) + '.' + (mv.name || 'X' + (mvi + 1)),
                                                field: mvField,
                                                isOverride: !!(mv && mv.regexFunction),
                                                variableName: mv.name
                                            });
                                        }
                                    }
                                } else if (Array.isArray(propObj.cons)) {
                                    // 条件匹配模式：每个条件独立
                                    for (var mci = 0; mci < propObj.cons.length; mci++) {
                                        var mc = propObj.cons[mci];
                                        var mcField = (mc && mc.regexFunction) ? mc.regexFunction : cellRegexField;
                                        if (mcField) {
                                            regexFields.push({
                                                cellId: cell.id,
                                                cellTitle: cTitle,
                                                propKey: propKey,
                                                propName: (StaticPointPropMap && StaticPointPropMap[propKey] ? StaticPointPropMap[propKey].name : propKey) + '.' + (mc.label || ('状态' + (mci + 1))),
                                                field: mcField,
                                                isOverride: !!(mc && mc.regexFunction),
                                                conditionIndex: mci
                                            });
                                        }
                                    }
                                }
                                continue; // 跳过标准的单字段处理
                            }

                            // ── 标准属性处理 ──
                            var propRegexFunc = (propObj && propObj.regexFunction) ? propObj.regexFunction : '';
                            var finalRegexField = propRegexFunc || cellRegexField;
                            if (finalRegexField) {
                                // 提取属性展示名称
                                var propName = StaticPointPropMap && StaticPointPropMap[propKey] ? StaticPointPropMap[propKey].name : propKey;

                                regexFields.push({
                                    cellId: cell.id,
                                    cellTitle: cTitle,
                                    propKey: propKey,
                                    propName: propName,
                                    field: finalRegexField,
                                    isOverride: !!propRegexFunc
                                });
                            }
                        }
                    } else if (cellRegexField) {
                        var cTitle = getStylePropFromCell(cell, tempGraph, 'title', '') || getStylePropFromCell(cell, tempGraph, 'defaultTitle', '');
                        if (!cTitle && cell.value) {
                            var div = document.createElement('div');
                            div.innerHTML = cell.value;
                            cTitle = div.textContent || div.innerText || '';
                        }
                        
                        regexFields.push({
                            cellId: cell.id,
                            cellTitle: cTitle,
                            propKey: 'unknown',
                            propName: '组件整体',
                            field: cellRegexField,
                            isOverride: false
                        });
                    }
                }
            }

            tempGraph.destroy();
            document.body.removeChild(tempContainer);
        } catch (e) {
            console.error('解析控制面板XML失败:', e);
        }
    }

    // [重构] 直接使用触发组件的控件名称作为 activeRegexSn
    const activeRegexSn = triggerControlName;

    // ── 关键判断：根据面板自身类型决定是否弹出参数设置 ──
    // 只有正则面板（ctrlPanelType=regex）才弹出绑定预览确认框，
    // 普通面板无论内部组件是否带有 regexField 值都直接静默绑定。
    // 正则面板即使内部组件尚未绑定任何变量（regexFields.length === 0），也必须弹出预览。
    var panelContent = panel.content || '';
    var isPanelRegexType = panelContent.indexOf('ctrlPanelType=regex') > -1 ||
        panelContent.indexOf('ctrlPanelType="regex"') > -1 ||
        panelContent.indexOf('ctrlPanelType=&quot;regex&quot;') > -1;

    if (!isPanelRegexType) {
        // 普通面板：直接绑定，不弹窗
        console.log('[自定义组件绑定] 选择了普通控制面板，已无感直接绑定');
        this.prop.controlPanelId = panel.id;
        this.prop.controlPanelName = panel.name;
        // 默认将选择的标题本身设为模板名字
        this.prop.controlPanelTitle = panel.name;

        // 动态更新抬头页标题下拉菜单的选项与选中值
        if (this.setControlPanelTitleRow && this.setControlPanelTitleRow.cell) {
            this.setControlPanelTitleRow.cell.updateOptions(this.getControlPanelTitleOptions());
            this.setControlPanelTitleRow.cell.outerChangeValue(this.prop.controlPanelTitle);
        }

        cpInput.value = panel.name;

        // 从面板模板中提取所有已绑定的 virvarId，注册到 hasUsedPointJson
        var panelVirvarIds = [];
        if (panel.content) {
            try {
                var pContainer = document.createElement('div');
                pContainer.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;';
                document.body.appendChild(pContainer);
                var pGraph = new Graph(pContainer, null, null, graph.getStylesheet(), graph.themes);
                var pDoc = mxUtils.parseXml(panel.content);
                var pCodec = new mxCodec(pDoc);
                pCodec.decode(pDoc.documentElement, pGraph.getModel());
                var pCells = pGraph.model.cells;
                var dpropKeys = ['commonVisible','commonRotateAnim','commonTwinkleAnim','commonStrokeColor',
                    'commonFontColor','commonValueFontColor','commonTextValues','commonScript',
                    'openCloseValues','flowStateValues','commonFillColors'];
                for (var pid in pCells) {
                    var pCell = pCells[pid];
                    if (pGraph.getModel().isRoot(pCell)) continue;
                    var pStyle = pGraph.getCellStyle(pCell);
                    var pRcDprop = mxUtils.getValue(pStyle, 'rcDprop', null);
                    var pKeys = pRcDprop ? pRcDprop.split(',') : [];
                    for (var di = 0; di < dpropKeys.length; di++) {
                        if (pKeys.indexOf(dpropKeys[di]) === -1) pKeys.push(dpropKeys[di]);
                    }
                    for (var ki = 0; ki < pKeys.length; ki++) {
                        var pVal = mxUtils.getValue(pStyle, pKeys[ki], null);
                        if (!pVal) continue;
                        try {
                            var pObj = JSON.parse(decodeURIComponent(pVal));
                            if (pObj && pObj.virvarId != null) {
                                var vid = String(pObj.virvarId);
                                if (panelVirvarIds.indexOf(vid) === -1) panelVirvarIds.push(vid);
                            }
                            if (pObj && Array.isArray(pObj.virvarIds)) {
                                pObj.virvarIds.forEach(function(vid2) {
                                    vid2 = String(vid2);
                                    if (panelVirvarIds.indexOf(vid2) === -1) panelVirvarIds.push(vid2);
                                });
                            }
                        } catch(e) {}
                    }
                }
                pGraph.destroy();
                document.body.removeChild(pContainer);
            } catch(e) {
                console.error('[普通面板] 解析面板XML提取virvarId失败:', e);
            }
        }
        if (panelVirvarIds.length > 0) {
            this.prop.controlPanelVirvarIds = panelVirvarIds;
            console.log('[普通面板] 提取到已绑定变量ID:', panelVirvarIds.length, '个');
        }

        if (this.format && this.format.autoSaveDynamicData) {
            this.format.autoSaveDynamicData(this.prop);
        }
        return;
    }
    // 正则面板：无论 regexFields 是否为空，都继续走绑定预览流程

    // 获取所有设备的点位列表 (针对有正则匹配需求的面板)
    var loadingMask = document.createElement('div');
    loadingMask.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.4);z-index:999999;display:flex;flex-direction:column;align-items:center;justify-content:center;';
    loadingMask.innerHTML = '<div style="width:36px;height:36px;border:3px solid rgba(255,255,255,0.3);border-top-color:#1890ff;border-radius:50%;animation:rcPanelMatchSpin 0.8s linear infinite;"></div>' +
                            '<div style="color:#fff;margin-top:12px;font-size:14px;text-shadow:0 1px 2px rgba(0,0,0,0.5);">正在匹配点位数据，请稍候...</div>';
    
    if (!document.getElementById('rc-panel-match-spin-style')) {
        var styleEl = document.createElement('style');
        styleEl.id = 'rc-panel-match-spin-style';
        styleEl.textContent = '@keyframes rcPanelMatchSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }';
        document.head.appendChild(styleEl);
    }
    document.body.appendChild(loadingMask);

    var allPoints = [];
    try {
        // [重构] 使用 findMonitorByRegex 接口替代全量设备遍历
        // 旧方案：getDeviceList → 批量 getMonitorList → 客户端过滤
        // 新方案：直接调用 findMonitorByRegex，由服务端返回匹配结果
        var regexRes = await api.findMonitorByRegex({
            regexSn: activeRegexSn || '',
            regexFunction: ''
        });
        allPoints = normalizeListResponse(regexRes);
        console.log('[绑定预览] findMonitorByRegex 返回点位数:', allPoints.length);
        if (allPoints.length > 0) {
            console.log('[绑定预览] findMonitorByRegex 第一条数据样本:', JSON.stringify(allPoints[0]));
            console.log('[绑定预览] findMonitorByRegex 所有点位的 id 与 dwkey / pointKey / key 列表:', allPoints.map(function(p) {
                return { id: p.id, name: p.name, dwkey: p.dwkey, pointKey: p.pointKey, key: p.key };
            }));
        }

        // 构建绑定预览信息
        var bindingInfoList = [];
        for (var j = 0; j < regexFields.length; j++) {
            var item = regexFields[j];
            var field = item.field;
            var targetRemark = activeRegexSn ? (activeRegexSn + ' / ' + field) : '(未知正则规则sn) / ' + field;
            var matchedPoint = null;
            if (activeRegexSn && allPoints.length > 0) {
                matchedPoint = allPoints.find(function (p) { 
                    if (!p) return false;
                    var pRegexSn = p.regexSn || p.regex_sn;
                    var pRegexFunc = p.regexFunction || p.regex_function;
                    if (testRegexMatch(pRegexSn, activeRegexSn) && testRegexMatch(pRegexFunc, field)) return true;
                    if (p.remark === (activeRegexSn + '_' + field)) return true;
                    return false;
                });
            }
            
            var pointKeyStr = '';
            if (matchedPoint) {
                var edUi = this.editorUi;
                var tempRcVarList = (edUi && edUi.GLOBAL_CONFIG && edUi.GLOBAL_CONFIG.templete && edUi.GLOBAL_CONFIG.templete.rcVariableList) || [];
                var dwkeyById = {};
                tempRcVarList.forEach(function (v) {
                    // Google 编程规范：模板变量列表（rcVariableList）中的点位主键属性名为 id。
                    // 修正为 v.id 以免由于 pointId 为 undefined 导致 dwkeyById 映射字典无法匹配，
                    // 进而避免 fallback 到 UUID 的问题。
                    if (v && v.id != null && v.dwkey) {
                        dwkeyById[String(v.id)] = v.dwkey;
                    }
                });
                
                var virvarJsonStr = edUi && edUi.GLOBAL_CONFIG && edUi.GLOBAL_CONFIG.device && edUi.GLOBAL_CONFIG.device.virvarJson;
                if (virvarJsonStr) {
                    try {
                        var allVv = JSON.parse(virvarJsonStr);
                        if (Array.isArray(allVv)) {
                            allVv.forEach(function (v) {
                                if (v && v.pointId != null && Array.isArray(v.points) && v.points.length > 0) {
                                    var pt = v.points[0];
                                    if (pt && !/^[0-9a-f-]{20,}$/i.test(pt)) {
                                        dwkeyById[String(v.pointId)] = pt;
                                    }
                                }
                            });
                        }
                    } catch(e) {}
                }

                pointKeyStr = matchedPoint.dwkey || matchedPoint.pointKey || matchedPoint.key || matchedPoint.dataKey;
                if (pointKeyStr && dwkeyById[String(matchedPoint.id)]) {
                    pointKeyStr = dwkeyById[String(matchedPoint.id)];
                }
                
                if (typeof pointKeyStr === 'string' && (pointKeyStr.trim() === '' || pointKeyStr === '-')) {
                    pointKeyStr = '';
                }
                if (pointKeyStr && /^[0-9a-f-]{20,}$/i.test(pointKeyStr)) {
                    pointKeyStr = '';
                }

                var hasDataType = matchedPoint.dataType !== undefined && matchedPoint.dataType !== null && matchedPoint.dataType !== '';
                var hasAddress = matchedPoint.address !== undefined && matchedPoint.address !== null && matchedPoint.address !== '';
                
                var effectiveSn = matchedPoint.deviceSn || '';
                // 新增：如果 point 自身没有 deviceSn，尝试从全局预载的 deviceSnMap 映射中获取正确的子设备 SN
                if (!effectiveSn && matchedPoint.deviceId && edUi && edUi.deviceSnMap && edUi.deviceSnMap[String(matchedPoint.deviceId)]) {
                    effectiveSn = edUi.deviceSnMap[String(matchedPoint.deviceId)];
                }
                if (!effectiveSn && edUi && edUi.GLOBAL_CONFIG && edUi.GLOBAL_CONFIG.device) {
                    var dev = edUi.GLOBAL_CONFIG.device;
                    effectiveSn = dev.snSerial || dev.sn || '';
                    if (!effectiveSn && dev.slaveUrl) {
                        try {
                            var slaveJson = JSON.parse(decodeURIComponent(dev.slaveUrl));
                            if (slaveJson && slaveJson.sn) {
                                effectiveSn = slaveJson.sn;
                            } else if (slaveJson && slaveJson.snSerial) {
                                effectiveSn = slaveJson.snSerial;
                            }
                        } catch (e) {}
                    }
                }

                if (!pointKeyStr && effectiveSn && hasDataType && hasAddress) {
                    pointKeyStr = 't_' + effectiveSn + '_' + matchedPoint.dataType + matchedPoint.address;
                } else if (!pointKeyStr && effectiveSn && hasAddress) {
                    pointKeyStr = 't_' + effectiveSn + '_' + matchedPoint.address;
                }
                
                if (!pointKeyStr && hasDataType && hasAddress && edUi && edUi.lastPointData) {
                    var sfx = '_' + matchedPoint.dataType + matchedPoint.address;
                    var lpK = Object.keys(edUi.lastPointData);
                    for (var lki = 0; lki < lpK.length; lki++) {
                        if (lpK[lki].startsWith('t_') && lpK[lki].endsWith(sfx)) { pointKeyStr = lpK[lki]; break; }
                    }
                }
                if (!pointKeyStr && hasAddress && edUi && edUi.lastPointData) {
                    var sfxA = '_' + matchedPoint.address;
                    var lpK2 = Object.keys(edUi.lastPointData);
                    for (var lki2 = 0; lki2 < lpK2.length; lki2++) {
                        if (lpK2[lki2].startsWith('t_') && lpK2[lki2].endsWith(sfxA)) { pointKeyStr = lpK2[lki2]; break; }
                    }
                }

                if (!pointKeyStr) {
                    pointKeyStr = String(matchedPoint.id);
                }

                if (pointKeyStr && !/^[0-9a-f-]{20,}$/i.test(pointKeyStr)) {
                    matchedPoint.pointKey = pointKeyStr;
                    matchedPoint.dwkey = pointKeyStr;
                    matchedPoint.key = pointKeyStr;
                    matchedPoint.dataKey = pointKeyStr;
                }
            }

            bindingInfoList.push({
                item: item,
                regexFunction: field,
                targetRemark: targetRemark,
                matched: !!matchedPoint,
                pointName: matchedPoint ? (matchedPoint.name || matchedPoint.remark || '') : '',
                pointKey: pointKeyStr,
                // 为了运行时直接挂载点位，不进行二次匹配，保留点位构建需要的元数据
                rawPoint: matchedPoint ? {
                    id: String(matchedPoint.id),
                    name: matchedPoint.name || targetRemark,
                    remark: matchedPoint.remark || targetRemark,
                    valueType: matchedPoint.valueType != null ? matchedPoint.valueType : 2,
                    defaultValue: matchedPoint.defaultValue != null ? matchedPoint.defaultValue : '',
                    deviceId: matchedPoint.deviceId,
                    pointKey: pointKeyStr,
                    dwkey: matchedPoint.dwkey,
                    key: matchedPoint.key,
                    dataKey: matchedPoint.dataKey,
                    deviceSn: matchedPoint.deviceSn,
                    dataType: matchedPoint.dataType,
                    address: matchedPoint.address,
                    pointType: matchedPoint.pointType,
                    rwType: matchedPoint.rwType,
                    readAndWrite: matchedPoint.readAndWrite,
                    writable: matchedPoint.writable
                } : null
            });
        }
    } catch (e) {
        console.error('获取设备列表失败:', e);
    } finally {
        if (document.body.contains(loadingMask)) {
            document.body.removeChild(loadingMask);
        }
    }

    // 显示确认弹窗
    var confirmed = await this.showBindingConfirmDialog(panel, bindingInfoList || [], {
        triggerControlName: activeRegexSn,
        totalPoints: allPoints.length,
        regexCellCount: regexFields.length
    });

    if (confirmed) {
        // 用户确认，保存控制面板选择和静态绑定映射表
        this.prop.controlPanelId = panel.id;
        this.prop.controlPanelName = panel.name;
        // 默认将选择的标题本身设为模板名字
        this.prop.controlPanelTitle = panel.name;

        // 动态更新抬头页标题下拉菜单的选项与选中值
        if (this.setControlPanelTitleRow && this.setControlPanelTitleRow.cell) {
            this.setControlPanelTitleRow.cell.updateOptions(this.getControlPanelTitleOptions());
            this.setControlPanelTitleRow.cell.outerChangeValue(this.prop.controlPanelTitle);
        }

        // 核心修改：将确定好的点位映射一次性保存进事件配置对象，供运行时直接加载不进行网络计算
        this.prop.controlPanelBindings = bindingInfoList.map(function(info) {
            return {
                cellId: info.item.cellId,
                cellTitle: info.item.cellTitle,
                propKey: info.item.propKey,
                regexFunction: info.regexFunction,
                matched: info.matched,
                pointKey: info.pointKey,
                rawPoint: info.rawPoint,
                variableName: info.item.variableName || null
            };
        });

        cpInput.value = panel.name;

        // [修复] 同步写入 cell 样式，确保 controlPanelBindings 立即可被 getHasUsedPointJson 扫描到
        var edUi = this.editorUi;
        var graph = edUi.editor.graph;
        var ss = edUi.getSelectionState();
        if (ss.cells && ss.cells.length > 0) {
            var propSnapshot = JSON.stringify(this.prop);
            var dropValues = encodeURIComponent(propSnapshot);
            graph.getModel().beginUpdate();
            try {
                graph.setCellStyles(this.prop.dpropKey, dropValues, ss.cells);
            } finally {
                graph.getModel().endUpdate();
            }
        }

        // 获取原有的 virvarJson 列表并合并此次匹配生成的系统虚拟变量
        var oldVirvars = [];
        try {
            var virvarJsonStr = edUi.GLOBAL_CONFIG.device && edUi.GLOBAL_CONFIG.device.virvarJson;
            if (virvarJsonStr) {
                oldVirvars = JSON.parse(virvarJsonStr) || [];
            }
        } catch(e) {}

        var virvarMap = {};
        oldVirvars.forEach(function(vv) {
            if (vv && vv.id) {
                virvarMap[String(vv.id)] = vv;
            }
        });

        // 将此次绑定的所有正则匹配点位生成对应的虚拟变量，并合并去重
        bindingInfoList.forEach(function(info) {
            if (info.matched && info.rawPoint) {
                var vid = 'regex_' + String(info.rawPoint.id);
                var newVv = {
                    id: vid,
                    name: info.rawPoint.name || info.targetRemark,
                    remark: info.rawPoint.remark || info.targetRemark,
                    templeteId: info.rawPoint.templeteId,
                    valueType: info.rawPoint.valueType != null ? info.rawPoint.valueType : 2,
                    defaultValue: info.rawPoint.defaultValue != null ? info.rawPoint.defaultValue : '',
                    pointId: info.rawPoint.id,
                    sxDeviceId: info.rawPoint.deviceId,
                    points: [info.pointKey],
                    sys: true,
                    customFunc: 'const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];'
                };
                virvarMap[vid] = newVv;
            }
        });

        var mergedVirvars = Object.keys(virvarMap).map(function(key) { return virvarMap[key]; });
        var newVirvarJson = JSON.stringify(mergedVirvars);
        edUi.GLOBAL_CONFIG.device.virvarJson = newVirvarJson;

        // 核心修改：无需在这里强行擦除其它未激活控制面板的历史 'regex_' 绑定信息，getHasUsedPointJson 会自动从画布扫描保留当前引用的所有点位

        // 统一持久化入口（全画布重扫 + 防覆盖丢失守卫 + 保存），
        // 确保运行时 MQTT 能够完成全部点位订阅注册
        edUi.persistUsedPoints().then(function () {
            console.log('[事件绑定控制面板] hasUsedPointJson 与 virvarJson 持久化成功');
        }).catch(function (e) {
            console.error('[事件绑定控制面板] 持久化失败:', e);
        });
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
        dialog.style.cssText = 'background:#fff;border-radius:6px;box-shadow:0 4px 20px rgba(0,0,0,0.3);min-width:780px;max-width:1000px;width:80vw;max-height:85vh;display:flex;flex-direction:column;font-family:Arial,sans-serif;';

        // 标题
        var header = document.createElement('div');
        header.style.cssText = 'padding:14px 20px;border-bottom:1px solid #e8e8e8;font-size:15px;font-weight:bold;color:#333;';
        header.innerText = '控制面板绑定预览 - ' + escapeHtml(panel.name);
        dialog.appendChild(header);

        // 诊断信息
        var diagDiv = document.createElement('div');
        diagDiv.style.cssText = 'padding:10px 20px;background:#f6f8fa;border-bottom:1px solid #e8e8e8;font-size:12px;color:#555;line-height:1.8;';
        diagDiv.innerHTML = '<b>选择的面板：</b>' + escapeHtml(panel.name) + ' (ID: ' + escapeHtml(panel.id) + ')'
            + '<br><b>当前控件名称(regexSn)：</b>' + (diagnosticInfo.triggerControlName ? escapeHtml(diagnosticInfo.triggerControlName) : '<span style="color:#ff4d4f;">（未获取到控件名称）</span>')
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
                emptyTip.innerText = '该控制面板内没有配置 regexFunction (或 regexField) 的组件。\n这是一个普通控制面板，无需正则匹配。';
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

            // 读取本地记忆的列宽，确保进行严格的安全校验与非空防错
            var defaultWidths = [120, 110, 120, 180, 140, 180];
            var savedWidths = null;
            try {
                var savedWidthsStr = localStorage.getItem('rc_cp_binding_col_widths');
                if (savedWidthsStr) {
                    var parsed = JSON.parse(savedWidthsStr);
                    // 严格校验：必须为包含6个有效数值的数组，且单列宽度在 50px 到 1000px 之间
                    if (Array.isArray(parsed) && parsed.length === 6) {
                        var isValid = true;
                        for (var wIdx = 0; wIdx < parsed.length; wIdx++) {
                            var wVal = Number(parsed[wIdx]);
                            if (isNaN(wVal) || wVal < 50 || wVal > 1000) {
                                isValid = false;
                                break;
                            }
                        }
                        if (isValid) {
                            savedWidths = parsed.map(Number);
                        }
                    }
                }
            } catch(e) {
                console.warn('[事件绑定预览] 读取本地列宽记忆失败，采用默认值:', e);
            }
            var colWidths = savedWidths || defaultWidths;

            // 计算表格总宽度的辅助函数
            var getTableTotalWidth = function (widths) {
                var sum = 0;
                for (var wIdx = 0; wIdx < widths.length; wIdx++) {
                    sum += widths[wIdx];
                }
                return sum;
            };

            // 创建外层滚动包裹容器，避免大表格溢出或挤压中文列，隔绝提示文本与表格的滚动影响
            var tableWrapper = document.createElement('div');
            tableWrapper.style.cssText = 'width:100%;overflow-x:auto;margin-top:12px;border:1px solid #f0f0f0;border-radius:4px;box-sizing:border-box;';

            // 创建表格，并根据列宽之和分配初始总像素宽度，开启固定布局
            var table = document.createElement('table');
            table.style.cssText = 'width:' + getTableTotalWidth(colWidths) + 'px;border-collapse:collapse;font-size:12px;table-layout:fixed;word-break:break-all;';

            var thead = document.createElement('thead');
            var headerTr = document.createElement('tr');
            headerTr.style.background = '#fafafa';

            var headers = [
                { name: '所属控件', key: 'col0' },
                { name: '数据栏属性', key: 'col1' },
                { name: '正则功能字段', key: 'col2' },
                { name: '匹配规则 (SN / 功能)', key: 'col3' },
                { name: '匹配点位', key: 'col4' },
                { name: '点位Key', key: 'col5' }
            ];

            headers.forEach(function (h, index) {
                var th = document.createElement('th');
                th.style.cssText = 'padding:10px 8px;text-align:left;border-bottom:2px solid #e8e8e8;color:#666;position:relative;overflow:visible;box-sizing:border-box;font-weight:bold;';
                th.style.width = colWidths[index] + 'px';
                th.innerText = h.name;

                // 拖拽手柄，增加易触及性且与单元格右边框对齐
                var handle = document.createElement('div');
                handle.style.cssText = 'position:absolute;top:0;right:0;width:6px;height:100%;cursor:col-resize;z-index:10;user-select:none;border-right:1px solid transparent;';
                
                // 悬浮高亮反馈，提示用户这是可拖拽区域
                handle.onmouseover = function() { this.style.borderRight = '2px solid #1890ff'; };
                handle.onmouseout = function() { this.style.borderRight = '1px solid transparent'; };

                handle.addEventListener('mousedown', function (e) {
                    e.preventDefault();
                    var startX = e.clientX;
                    var startWidth = th.offsetWidth;
                    
                    // 拖拽遮罩，防止拖拽过程中鼠标指针变乱或文字被意外选中
                    var dragMask = document.createElement('div');
                    dragMask.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;cursor:col-resize;z-index:999999;background:transparent;';
                    document.body.appendChild(dragMask);

                    var onMouseMove = function (moveEvent) {
                        var diff = moveEvent.clientX - startX;
                        var finalWidth = Math.max(50, startWidth + diff);
                        th.style.width = finalWidth + 'px';
                        colWidths[index] = finalWidth;
                        // 动态更新表格的总宽度，确保当前列扩宽时不会挤压其他列
                        table.style.width = getTableTotalWidth(colWidths) + 'px';
                    };

                    var onMouseUp = function () {
                        document.removeEventListener('mousemove', onMouseMove);
                        document.removeEventListener('mouseup', onMouseUp);
                        if (dragMask.parentNode) {
                            dragMask.parentNode.removeChild(dragMask);
                        }
                        // 记忆本地列宽到 localStorage
                        try {
                            localStorage.setItem('rc_cp_binding_col_widths', JSON.stringify(colWidths));
                        } catch (err) {}
                    };

                    document.addEventListener('mousemove', onMouseMove);
                    document.addEventListener('mouseup', onMouseUp);
                });

                th.appendChild(handle);
                headerTr.appendChild(th);
            });
            thead.appendChild(headerTr);
            table.appendChild(thead);

            var tbody = document.createElement('tbody');
            for (var i = 0; i < bindingInfoList.length; i++) {
                var info = bindingInfoList[i];
                var tr = document.createElement('tr');
                tr.style.borderBottom = '1px solid #f0f0f0';
                if (i % 2 === 1) tr.style.background = '#fafafa';

                var statusColor = info.matched ? '#52c41a' : '#ff4d4f';
                var propNameHtml = info.item && info.item.propName ? escapeHtml(info.item.propName) : '未知属性';
                
                var cellNameHtml = '';
                if (info.item) {
                    var cName = info.item.cellTitle || '';
                    if (cName) {
                        cellNameHtml = escapeHtml(cName) + ' <span style="color:#999;font-size:11px;">(ID:' + info.item.cellId + ')</span>';
                    } else {
                        cellNameHtml = '控件 ' + info.item.cellId;
                    }
                } else {
                    cellNameHtml = '-';
                }

                // 给独立配置的字段加个小标记
                var regexFuncHtml = escapeHtml(info.regexFunction);
                if (info.item && info.item.isOverride) {
                    regexFuncHtml += ' <span style="font-size:10px;color:#fa8c16;background:#fff7e6;border:1px solid #ffd591;padding:1px 4px;border-radius:2px;margin-left:4px;" title="数据栏独立配置">独立</span>';
                }

                var pointHtml = '';
                if (info.matched) {
                    var safeName = escapeHtml(info.pointName);
                    var deviceId = info.rawPoint && info.rawPoint.deviceId ? info.rawPoint.deviceId : '';
                    var pointId = info.rawPoint && info.rawPoint.id ? info.rawPoint.id : '';
                    pointHtml = '<a href="javascript:void(0);" style="color:' + statusColor + '; text-decoration:underline;" class="jump-point-btn" data-device-id="' + deviceId + '" data-point-id="' + pointId + '" data-point-key="' + escapeHtml(info.pointKey || '') + '" title="点击跳转至设备管理配置">' + safeName + '</a>';
                } else {
                    pointHtml = '<span style="color:' + statusColor + ';">未匹配</span>';
                }

                tr.innerHTML = '<td style="padding:8px 6px;color:#333;vertical-align:middle;box-sizing:border-box;">' + cellNameHtml + '</td>'
                    + '<td style="padding:8px 6px;color:#333;vertical-align:middle;box-sizing:border-box;">' + propNameHtml + '</td>'
                    + '<td style="padding:8px 6px;font-weight:bold;vertical-align:middle;box-sizing:border-box;">' + regexFuncHtml + '</td>'
                    + '<td style="padding:8px 6px;color:#666;vertical-align:middle;box-sizing:border-box;">' + escapeHtml(info.targetRemark) + '</td>'
                    + '<td style="padding:8px 6px;vertical-align:middle;box-sizing:border-box;">' + pointHtml + '</td>'
                    + '<td style="padding:8px 6px;color:#666;vertical-align:middle;box-sizing:border-box;">' + escapeHtml(info.pointKey || '-') + '</td>';
                tbody.appendChild(tr);
            }
            table.appendChild(tbody);
            
            // 绑定跳转事件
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
            tableWrapper.appendChild(table);
            body.appendChild(tableWrapper);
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

/**
 * 资深全栈架构师设计：直接从控制面板信息、样式栏控件名称和文本栏文本内容读取实际内容，
 * 生成用于抬头页标题下拉选择菜单的选项列表
 */
CustomDynamicEventClickBody.prototype.getControlPanelTitleOptions = function () {
    var options = [];
    
    // 1. 控制面板模板的标题
    var templateTitle = this.prop.controlPanelName || (this.prop.controlPanelId ? '已选择 (ID: ' + this.prop.controlPanelId + ')' : '');
    if (templateTitle) {
        options.push({ key: templateTitle, title: templateTitle });
    }

    var ss = this.editorUi.getSelectionState();
    var cell = ss && ss.cells && ss.cells[0];
    if (cell) {
        var cellStyle = this.editorUi.editor.graph.getCellStyle(cell);
        
        // 2. 组件样式栏的控件名称
        var styleName = mxUtils.getValue(cellStyle, 'title', '') || mxUtils.getValue(cellStyle, 'defaultTitle', '');
        if (styleName && styleName.trim()) {
            var sName = styleName.trim();
            if (!options.some(function(opt) { return opt.key === sName; })) {
                options.push({ key: sName, title: sName });
            }
        }

        // 3. 组件文本栏的文本内容
        var textVal = '';
        var cellVal = cell.getValue();
        if (cellVal && typeof cellVal === 'object' && typeof cellVal.getAttribute === 'function') {
            cellVal = cellVal.getAttribute('label') || '';
        }
        if (cellVal && typeof cellVal === 'string') {
            // 安全审计过滤：将文本值内的 HTML 标签过滤，防止 XSS 攻击
            textVal = cellVal.replace(/<\/?[^>]+(>|$)/g, '');
        } else if (cellVal != null) {
            textVal = String(cellVal);
        }
        if (textVal && textVal.trim()) {
            var tVal = textVal.trim();
            if (!options.some(function(opt) { return opt.key === tVal; })) {
                options.push({ key: tVal, title: tVal });
            }
        }
    }
    
    // 确保当前选中的控制面板标题也包含在选项列表中（防止由于后面修改导致失联）
    if (this.prop.controlPanelTitle && !options.some(function(opt) { return opt.key === this.prop.controlPanelTitle; }, this)) {
        options.push({ key: this.prop.controlPanelTitle, title: this.prop.controlPanelTitle });
    }

    // 默认垫底空选项
    if (options.length === 0) {
        options.push({ key: '', title: '请选择标题' });
    }
    
    return options;
};
