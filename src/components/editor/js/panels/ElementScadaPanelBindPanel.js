/* eslint-disable */
import { mxUtils, mxEvent, mxEventObject, mxResources, mxCellHighlight } from '../../core/mxgraph';
import BaseFormatPanel from "./BaseFormatPanel";
import api from "../utils/api";

export default ElementScadaPanelBindPanel;

/**
 * 组态数据面板专用的关联组件设置面板（精简自动正则匹配版）
 *
 * 功能说明：
 *   1. 将所有已关联的画布组件以按钮列表形式展示，支持增删操作
 *   2. 点击组件按钮，可在画布上高亮预览该组件，方便设计者定位
 *   3. 移除繁琐的手动“选择设备/配置正则”卡片，通过组件名称与正则字段自动进行匹配
 *
 * 数据模型（scadaPanelBinds）：
 *   [{ cellId }, ...]
 *
 * @constructor
 * @extends {BaseFormatPanel}
 */
function ElementScadaPanelBindPanel(format, editorUi, container) {
    BaseFormatPanel.call(this, format, editorUi, container);
    this._selectedBindIdx = -1;    // 当前选中的关联组件按钮索引（-1 表示未选中）
    this._previewHighlight = null; // 编辑态画布预览高亮实例
    this._previewTimer = null;     // 预览高亮自动销毁的定时器
    this.init();
}

mxUtils.extend(ElementScadaPanelBindPanel, BaseFormatPanel);

/**
 * 初始化关联面板的 UI 容器与基本布局
 */
ElementScadaPanelBindPanel.prototype.init = function () {
    const ui = this.editorUi;
    const graph = ui.editor.graph;
    const ss = ui.getSelectionState();

    if (ss.cells.length === 0) return;
    const cell = ss.cells[0];

    // 1. 创建标题行
    const titleRow = document.createElement('div');
    titleRow.style.cssText = 'padding: 12px; font-weight: bold; border-bottom: 1px solid #eee; font-size: 14px; color: #333;';
    titleRow.textContent = '数据面板关联组件设置';
    this.container.appendChild(titleRow);

    // 2. 创建新增关联组件区域（位于顶部，方便快速操作）
    const addContainer = document.createElement('div');
    addContainer.style.cssText = 'padding: 10px 12px; border-bottom: 1px solid #eee; background: #fafafa;';
    this.container.appendChild(addContainer);

    // 3. 创建关联组件按钮列表容器
    const buttonListContainer = document.createElement('div');
    buttonListContainer.style.cssText = 'padding: 10px 12px;';
    this.container.appendChild(buttonListContainer);

    // 4. 进行整体渲染 (移除了多余的 loadDeviceOptions 设备异步接口调用)
    this.render(addContainer, buttonListContainer, cell, graph);
};

/**
 * 销毁编辑态预览高亮（防止内存泄漏）
 */
ElementScadaPanelBindPanel.prototype._destroyPreviewHighlight = function () {
    if (this._previewTimer) {
        clearTimeout(this._previewTimer);
        this._previewTimer = null;
    }
    if (this._previewHighlight) {
        this._previewHighlight.destroy();
        this._previewHighlight = null;
    }
};

/**
 * 在画布上高亮指定的关联组件（编辑态预览，2 秒后自动消失）
 * @param {mxGraph} graph - 画布实例
 * @param {mxCell} targetCell - 要高亮的目标单元格
 */
ElementScadaPanelBindPanel.prototype._showPreviewHighlight = function (graph, targetCell) {
    this._destroyPreviewHighlight();
    const state = graph.view.getState(targetCell);
    if (state) {
        this._previewHighlight = new mxCellHighlight(graph, '#409eff', 3);
        this._previewHighlight.highlight(state);
        // 2 秒后自动销毁高亮
        this._previewTimer = setTimeout(() => {
            if (this._previewHighlight) {
                this._previewHighlight.destroy();
                this._previewHighlight = null;
            }
            this._previewTimer = null;
        }, 2000);
    }
};

/**
 * 从 mxCell 中解析出可读的组件名称（用于按钮文字和标题显示）
 * @param {mxCell} boundCell - 画布上的关联组件
 * @param {mxGraph} graph - 画布实例
 * @returns {string} 组件名称
 */
ElementScadaPanelBindPanel.prototype._getCellDisplayName = function (boundCell, graph) {
    if (!boundCell) return '已失效组件';
    let cellVal = boundCell.getValue();
    if (cellVal && typeof cellVal === 'object' && typeof cellVal.getAttribute === 'function') {
        cellVal = cellVal.getAttribute('label') || '';
    }
    if (typeof cellVal !== 'string' || !cellVal.trim()) {
        const cStyle = graph.getCellStyle(boundCell);
        cellVal = mxUtils.getValue(cStyle, 'title', '')
            || mxUtils.getValue(cStyle, 'deviceName', '')
            || cStyle.shape || '未命名组件';
    }
    // 移除 HTML 标签，防止错行和 XSS
    if (cellVal && typeof cellVal === 'string' && cellVal.indexOf('<') >= 0) {
        cellVal = cellVal.replace(/<\/?[^>]+(>|$)/g, '');
    }
    return cellVal.trim().substring(0, 16);
};

/**
 * 核心渲染逻辑：渲染添加区域、按钮列表
 *
 * @param {HTMLElement} addContainer - 新增操作区容器
 * @param {HTMLElement} buttonListContainer - 按钮列表容器
 * @param {mxCell} cell - 当前被选中的组态数据面板 mxCell
 * @param {mxGraph} graph - 编辑器画布实例
 */
ElementScadaPanelBindPanel.prototype.render = function (addContainer, buttonListContainer, cell, graph) {
    // 清空现有渲染内容
    addContainer.innerHTML = '';
    buttonListContainer.innerHTML = '';

    // ── 解析当前数据面板已保存的关联关系 ──
    let binds = [];
    const bindsStr = getStyleProp(cell, graph, 'scadaPanelBinds', '');
    if (bindsStr) {
        try {
            binds = JSON.parse(decodeURIComponent(bindsStr));
            if (!Array.isArray(binds)) binds = [];
        } catch (e) {
            binds = [];
        }
    }

    // 修正选中索引（防止越界或失效）
    if (this._selectedBindIdx >= binds.length) {
        this._selectedBindIdx = binds.length > 0 ? binds.length - 1 : -1;
    }

    // 保存最新绑定数据并触发重绘（仅用于确认后的保存或解绑时的直接保存，避免冗余匹配弹窗）
    const saveBinds = (newBinds) => {
        graph.getModel().beginUpdate();
        try {
            const valStr = encodeURIComponent(JSON.stringify(newBinds));
            graph.setCellStyles('scadaPanelBinds', valStr, [cell]);
        } finally {
            graph.getModel().endUpdate();
        }
        this.render(addContainer, buttonListContainer, cell, graph);
    };

    // 1. 渲染"添加关联组件"区域（顶部）
    this._renderAddSection(addContainer, binds, cell, graph, saveBinds);

    // 2. 渲染关联组件按钮列表
    this._renderButtonList(buttonListContainer, binds, cell, graph, saveBinds, addContainer);
};

/**
 * 渲染"添加关联组件"区域
 */
ElementScadaPanelBindPanel.prototype._renderAddSection = function (addContainer, binds, cell, graph, saveBinds) {
    // 区域标题
    const addTitle = document.createElement('div');
    addTitle.textContent = '新增组件关联';
    addTitle.style.cssText = 'font-weight: bold; font-size: 12px; color: #303133; margin-bottom: 8px;';
    addContainer.appendChild(addTitle);

    // 收集画布上所有可关联的候选组件（排除自身、子孙、已绑定组件）
    const candidates = [];
    const boundCellIdSet = new Set(binds.map(b => b.cellId));
    const allCells = graph.model.cells;

    for (let key in allCells) {
        const c = allCells[key];
        if (c && c.isVertex() && c !== cell && !graph.getModel().isRoot(c)) {
            if (boundCellIdSet.has(c.getId())) continue;

            // 检查是否为当前数据面板的子孙图元
            let isInsidePanel = false;
            let parent = c.getParent();
            while (parent != null) {
                if (parent === cell) { isInsidePanel = true; break; }
                parent = parent.getParent();
            }
            if (!isInsidePanel) {
                candidates.push(c);
            }
        }
    }

    if (candidates.length === 0) {
        const noCand = document.createElement('div');
        noCand.textContent = '画布上没有可关联的候选组件';
        noCand.style.cssText = 'color: #909399; font-size: 11px; text-align: center; padding: 6px 0;';
        addContainer.appendChild(noCand);
        return;
    }

    // 下拉选择框 + 添加按钮（水平排列）
    const addRow = document.createElement('div');
    addRow.style.cssText = 'display: flex; gap: 8px; align-items: center;';

    const candSel = document.createElement('select');
    candSel.style.cssText = 'flex: 1; min-width: 0; width: 0; height: 28px; font-size: 12px; border: 1px solid #dcdfe6; border-radius: 4px; padding: 0 4px; outline: none;';

    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.text = '-- 选择画布组件 --';
    candSel.appendChild(defaultOpt);

    candidates.forEach(c => {
        const label = '[' + c.getId() + '] ' + this._getCellDisplayName(c, graph);
        const option = document.createElement('option');
        option.value = c.getId();
        option.text = label;
        candSel.appendChild(option);
    });
    addRow.appendChild(candSel);

    const addBtn = document.createElement('button');
    addBtn.textContent = '＋ 添加';
    addBtn.style.cssText = 'height: 28px; padding: 0 14px; font-size: 12px; background: #409eff; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-weight: bold; white-space: nowrap; transition: background 0.2s;';
    addBtn.onmouseenter = () => { addBtn.style.background = '#66b1ff'; };
    addBtn.onmouseleave = () => { addBtn.style.background = '#409eff'; };

    addBtn.onclick = () => {
        const selectedCellId = candSel.value;
        if (!selectedCellId) {
            mxUtils.alert('请选择要关联的画布组件！');
            return;
        }
        // 只保存 cellId，实现精简数据模型
        const newBind = { cellId: selectedCellId };
        const newBinds = [...binds, newBind];
        
        // 【资深架构师设计】先匹配，确认后再关联
        if (this.editorUi && typeof this.editorUi.showRegexBindDialog === 'function') {
            this.editorUi.showRegexBindDialog(cell, newBinds, () => {
                // 用户在统一匹配弹窗中点击“确认绑定”后，才真正写入 Cell 样式并重绘
                this._selectedBindIdx = newBinds.length - 1;
                saveBinds(newBinds);
            });
        } else {
            // 降级处理：如果没有匹配弹窗，则直接进行保存
            this._selectedBindIdx = newBinds.length - 1;
            saveBinds(newBinds);
        }
    };
    addRow.appendChild(addBtn);
    addContainer.appendChild(addRow);
};

/**
 * 渲染关联组件按钮列表（水平流式布局）
 */
ElementScadaPanelBindPanel.prototype._renderButtonList = function (
    buttonListContainer, binds, cell, graph, saveBinds, addContainer
) {
    // 解决点击按钮时重复渲染的根本原因：每次渲染前清空容器内容
    buttonListContainer.innerHTML = '';

    if (binds.length === 0) {
        const emptyDiv = document.createElement('div');
        emptyDiv.textContent = '暂无关联组件，请在上方区域进行添加。';
        emptyDiv.style.cssText = 'color: #909399; font-size: 12px; text-align: center; padding: 20px 0; border: 1px dashed #dcdfe6; border-radius: 4px; background: #fafafa;';
        buttonListContainer.appendChild(emptyDiv);
        return;
    }

    // 按钮列表标题
    const listTitle = document.createElement('div');
    listTitle.textContent = '关联组件列表 (' + binds.length + ')';
    listTitle.style.cssText = 'font-size: 12px; font-weight: bold; color: #303133; margin-bottom: 8px;';
    buttonListContainer.appendChild(listTitle);

    // 按钮容器（flex 流式布局）
    const btnWrapper = document.createElement('div');
    btnWrapper.style.cssText = 'display: flex; flex-wrap: wrap; gap: 8px;';
    buttonListContainer.appendChild(btnWrapper);

    binds.forEach((bind, idx) => {
        const boundCell = graph.model.getCell(bind.cellId);
        const displayName = this._getCellDisplayName(boundCell, graph);
        const cellName = boundCell ? `[${boundCell.getId()}] ${displayName}` : `[失效ID: ${bind.cellId}]`;
        const isSelected = (idx === this._selectedBindIdx);

        // 创建按钮容器（按钮 + 删除 × 组合）
        const btnGroup = document.createElement('div');
        btnGroup.style.cssText = 'display: inline-flex; align-items: stretch; border-radius: 4px; overflow: hidden; '
            + (isSelected
                ? 'box-shadow: 0 2px 8px rgba(64,158,255,0.35);'
                : 'box-shadow: 0 1px 3px rgba(0,0,0,0.08);');

        // 主按钮（组件名称）
        const btn = document.createElement('button');
        btn.textContent = cellName;
        btn.title = '[ID: ' + bind.cellId + '] ' + cellName;
        btn.style.cssText = 'border: none; padding: 6px 12px; font-size: 12px; cursor: pointer; transition: all 0.2s; outline: none; '
            + (isSelected
                ? 'background: #409eff; color: #ffffff; font-weight: bold;'
                : 'background: #f0f2f5; color: #606266; font-weight: normal;');

        btn.onmouseenter = () => {
            if (!isSelected) { btn.style.background = '#e1e6ee'; }
        };
        btn.onmouseleave = () => {
            if (!isSelected) { btn.style.background = '#f0f2f5'; }
        };

        btn.onclick = () => {
            this._selectedBindIdx = idx;
            // 在画布上高亮该组件（编辑态预览）
            if (boundCell) {
                this._showPreviewHighlight(graph, boundCell);
            }
            // 重新渲染，更新选中状态样式
            this.render(addContainer, buttonListContainer, cell, graph);
        };
        btnGroup.appendChild(btn);

        // 删除按钮（×）
        const delBtn = document.createElement('button');
        delBtn.textContent = '×';
        delBtn.title = '删除此关联组件';
        delBtn.style.cssText = 'border: none; padding: 0 8px; font-size: 14px; cursor: pointer; transition: all 0.2s; outline: none; font-weight: bold; '
            + (isSelected
                ? 'background: #3a8ee6; color: rgba(255,255,255,0.7);'
                : 'background: #e8eaed; color: #909399;');

        delBtn.onmouseenter = () => {
            delBtn.style.background = '#f56c6c';
            delBtn.style.color = '#ffffff';
        };
        delBtn.onmouseleave = () => {
            if (isSelected) {
                delBtn.style.background = '#3a8ee6';
                delBtn.style.color = 'rgba(255,255,255,0.7)';
            } else {
                delBtn.style.background = '#e8eaed';
                delBtn.style.color = '#909399';
            }
        };

        delBtn.onclick = (e) => {
            e.stopPropagation(); // 防止触发父按钮的 click
            const newBinds = binds.filter((_, i) => i !== idx);
            // 修正选中索引
            if (this._selectedBindIdx === idx) {
                this._selectedBindIdx = -1; // 取消选中
            } else if (this._selectedBindIdx > idx) {
                this._selectedBindIdx--; // 前移一位
            }
            saveBinds(newBinds);
        };
        btnGroup.appendChild(delBtn);

        btnWrapper.appendChild(btnGroup);
    });
};

/**
 * 辅助函数：安全解析 mxCell 的单个样式属性，同时兼容字符串和对象模式
 */
function getStyleProp(c, graph, propKey, defValue = '') {
    if (!c) return defValue;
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
    const obj = graph.getCellStyle(c);
    if (obj) {
        const val = mxUtils.getValue(obj, propKey, null);
        if (val !== null) return val;
    }
    return defValue;
}
