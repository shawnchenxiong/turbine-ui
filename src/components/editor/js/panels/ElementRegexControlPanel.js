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
    titleRow.innerHTML = '正则规则模板配置';
    titleRow.style.padding = '10px';
    titleRow.style.fontWeight = 'bold';
    titleRow.style.borderBottom = '1px solid #eee';
    this.container.appendChild(titleRow);

    // [重构] regexSn 输入已移除，改为说明文本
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
    helpText.innerHTML = '提示：<br>运行时系统会自动读取触发该面板的组件的<b>控件名称</b>作为 regexSn，不再需要手动输入。<br><br>绑定匹配规则：<br>• regexSn = 触发组件的控件名称<br>• regexFunction = 面板内组件配置的正则功能字段<br><br>系统通过 findMonitorByRegex 接口直接查询匹配的点位，根据点位的 regexSn 和 regexFunction 进行双字段精确匹配，完成动态自动绑定。';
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
