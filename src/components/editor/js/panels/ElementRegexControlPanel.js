/* eslint-disable */
import { mxUtils, mxEvent, mxEventObject } from '../../core/mxgraph';
import BaseFormatPanel from "./BaseFormatPanel";
import api from "../utils/api";

export default ElementRegexControlPanel;

function ElementRegexControlPanel(format, editorUi, container) {
    BaseFormatPanel.call(this, format, editorUi, container);
    this.virvarListCache = []; // 用于缓存选中设备的点位列表
    this.init();
}

mxUtils.extend(ElementRegexControlPanel, BaseFormatPanel);

ElementRegexControlPanel.prototype.init = function () {
    const ui = this.editorUi;
    const graph = ui.editor.graph;
    const ss = ui.getSelectionState();

    if (ss.cells.length === 0) return;

    const cell = ss.cells[0];
    const cellStyle = graph.getCellStyle(cell);

    // 标题
    const titleRow = document.createElement('div');
    titleRow.className = 'rcui-format-panel-title';
    titleRow.innerHTML = '正则规则控制面板配置';
    titleRow.style.padding = '10px';
    titleRow.style.fontWeight = 'bold';
    titleRow.style.borderBottom = '1px solid #eee';
    this.container.appendChild(titleRow);

    // 模板名称配置
    const templateNameRow = this.createLabelCellRowInput('模板名称', {
        type: 'text',
        required: false,
    }, mxUtils.bind(this, function () {
        return mxUtils.getValue(cellStyle, 'templateName', '');
    }), mxUtils.bind(this, function (value) {
        graph.stopEditing(false);
        graph.getModel().beginUpdate();
        try {
            graph.setCellStyles('templateName', value, ss.cells);
            ui.fireEvent(new mxEventObject('styleChanged', 'keys', ['templateName'], 'values', [value], 'cells', ss.cells));
        } finally {
            graph.getModel().endUpdate();
        }
    }));
    this.container.appendChild(templateNameRow.root);

    // ============================================
    // 提示文本
    // ============================================
    const helpText = document.createElement('div');
    helpText.style.padding = '10px';
    helpText.style.color = '#888';
    helpText.style.fontSize = '12px';
    helpText.style.lineHeight = '1.5';
    helpText.style.marginTop = '10px';
    helpText.style.borderTop = '1px solid #eee';
    helpText.innerHTML = '提示：<br>运行时不区分设备，系统会遍历所有设备点位，并按触发控件名称 + "_" + 正则字段来匹配点位的 remark 属性，以完成动态自动绑定。';
    this.container.appendChild(helpText);
};

// 安全提取样式属性，兼容对象和字符串格式
function getStyleProp(c, graph, propKey, defValue = '') {
    if (!c) return defValue;

    // 优先从 getStyle() 获取字符串进行精确匹配
    let styleStr = typeof c.getStyle === 'function' ? c.getStyle() : '';
    if (typeof styleStr === 'string' && styleStr) {
        const pairs = styleStr.split(';');
        for (let i = 0; i < pairs.length; i++) {
            const pair = pairs[i];
            const eqIdx = pair.indexOf('=');
            if (eqIdx > 0 && pair.substring(0, eqIdx) === propKey) {
                return pair.substring(eqIdx + 1);
            }
        }
    }

    // 如果没有或找不到，再尝试 getCellStyle
    const obj = graph.getCellStyle(c);
    if (obj) {
        // mxUtils.getValue 可能无法处理 null
        const val = mxUtils.getValue(obj, propKey, null);
        if (val !== null) return val;
    }

    return defValue;
}
