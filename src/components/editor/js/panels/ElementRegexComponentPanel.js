/* eslint-disable */
import { mxUtils, mxEvent, mxEventObject } from '../../core/mxgraph';
import BaseFormatPanel from "./BaseFormatPanel";

export default ElementRegexComponentPanel;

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

function ElementRegexComponentPanel(format, editorUi, container) {
    BaseFormatPanel.call(this, format, editorUi, container);
    this.init();
}

mxUtils.extend(ElementRegexComponentPanel, BaseFormatPanel);

ElementRegexComponentPanel.prototype.init = function () {
    const ui = this.editorUi;
    const graph = ui.editor.graph;
    const ss = ui.getSelectionState();

    if (ss.cells.length === 0) return;

    const cell = ss.cells[0];
    const cellStyle = graph.getCellStyle(cell);

    // 标题
    const titleRow = document.createElement('div');
    titleRow.className = 'rcui-format-panel-title';
    titleRow.innerHTML = '正则规则字段配置';
    titleRow.style.padding = '10px';
    titleRow.style.fontWeight = 'bold';
    titleRow.style.borderBottom = '1px solid #eee';
    this.container.appendChild(titleRow);

    // 正则字段输入框
    const regexFieldRow = this.createLabelCellRowInput('正则字段', {
        type: 'text',
        required: false,
    }, mxUtils.bind(this, function () {
        return getStyleProp(cell, graph, 'regexField', '');
    }), mxUtils.bind(this, function (value) {
        graph.stopEditing(false);
        graph.getModel().beginUpdate();
        try {
            graph.setCellStyles('regexField', value, ss.cells);
            ui.fireEvent(new mxEventObject('styleChanged', 'keys', ['regexField'], 'values', [value], 'cells', ss.cells));
        } finally {
            graph.getModel().endUpdate();
        }
    }));

    this.container.appendChild(regexFieldRow.root);

    // 说明文本
    const helpText = document.createElement('div');
    helpText.style.padding = '10px';
    helpText.style.color = '#888';
    helpText.style.fontSize = '12px';
    helpText.style.lineHeight = '1.5';
    helpText.innerHTML = '配置该组件属于哪个测点字段。<br>运行时会读取触发该面板的控件名称（来源于 hasUsedPointJson 的 name），并按 "控件名称_正则字段" 匹配点位 remark。';
    this.container.appendChild(helpText);
};
