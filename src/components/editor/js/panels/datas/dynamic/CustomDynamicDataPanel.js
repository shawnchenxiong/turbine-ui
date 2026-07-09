/* eslint-disable */
import BaseFormatPanel from "../../BaseFormatPanel";
import { mxEventObject, mxUtils } from "../../../../core/mxgraph";

import CustomDynamicConditionCompareBody from './CustomDynamicConditionCompareBody';
import CustomDynamicTextOutputBody from "./CustomDynamicTextOutputBody";
import CustomDynamicEventClickBody from "./CustomDynamicEventClickBody";
import CustomDynamicScriptBody from "./CustomDynamicScriptBody.js";

export default CustomDynamicDataPanel;

function CustomDynamicDataPanel(format, prop) {
    BaseFormatPanel.call(this, format, format.editorUi, this.createTag('div', 'rcui-dynamic-data-panel'));
    this.prop = prop;
    this.init();
}

mxUtils.extend(CustomDynamicDataPanel, BaseFormatPanel);

// 自动保存方法（带防抖，不触发 styleChanged 事件避免面板重新初始化）
// propToSave: 可选参数，如果提供则保存指定的 prop，否则保存 this.prop
// immediate: 新增参数，为 true 时表示跳过延迟定时器立即同步保存属性
CustomDynamicDataPanel.prototype.autoSave = function (propToSave, immediate) {
    // 在调用时立即保存选中的单元格引用，避免在延迟期间选中状态丢失
    const ss = this.editorUi.getSelectionState();
    const savedCells = ss.cells && ss.cells.length > 0 ? ss.cells.slice() : null;

    // 清除之前的定时器
    if (this.autoSaveTimer) {
        clearTimeout(this.autoSaveTimer);
        this.autoSaveTimer = null;
    }

    // 保存要使用的 prop（如果提供了 propToSave 则使用它，否则使用 this.prop）
    const propToUse = propToSave || this.prop;

    const doSave = mxUtils.bind(this, function () {
        const graph = this.editorUi.editor.graph;
        const prop = propToUse;

        // 使用保存的单元格引用，而不是重新获取选中状态
        if (!savedCells || savedCells.length === 0) {
            return;
        }

        const propSnapshot = JSON.stringify(prop);
        let dropValues = encodeURIComponent(propSnapshot);
        graph.getModel().beginUpdate();
        try {
            // 直接设置组件配置属性值，避免触发独立的 styleChanged 事件引发重复的面板初始化
            graph.setCellStyles(prop.dpropKey, dropValues, savedCells);

            // 如果当前是多变量文本配置，则在同一个事务中联动更新单元格背景色、边框色与直角样式
            // 这种设计可以保证在重绘广播触发前，单元格已被正确存入最新的 themeMode 属性值
            // 从而彻底解决右侧下拉框因读取旧属性数据发生“自己跳动重置”的竞争条件问题
            if (prop.dpropKey === 'textMonitorValues') {
                const strokeColorVal = prop.borderColor || (prop.themeMode === 'dark' ? '#00a2ff' : 'none');
                if (prop.themeMode === 'dark') {
                    // 深色模式：设置为半透明深蓝背景、青色线条边框（默认#00a2ff）、直角（rounded=0）、对齐方式强制垂直靠顶（verticalAlign=top）、水平靠左（align=left）
                    graph.setCellStyles('fillColor', 'rgba(0,25,50,0.85)', savedCells);
                    graph.setCellStyles('strokeColor', strokeColorVal, savedCells);
                    graph.setCellStyles('rounded', '0', savedCells);
                    graph.setCellStyles('verticalAlign', 'top', savedCells);
                    graph.setCellStyles('align', 'left', savedCells);
                } else {
                    // 普通模式：设置为浅蓝色半透明填充、无边框（默认none）、圆角（rounded=1）、对齐方式强制垂直靠顶（verticalAlign=top）、水平靠左（align=left）
                    graph.setCellStyles('fillColor', 'rgba(0,0,255,0.3)', savedCells);
                    graph.setCellStyles('strokeColor', strokeColorVal, savedCells);
                    graph.setCellStyles('rounded', '1', savedCells);
                    graph.setCellStyles('verticalAlign', 'top', savedCells);
                    graph.setCellStyles('align', 'left', savedCells);
                }
            }
        } finally {
            graph.getModel().endUpdate();
        }
        if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
            this.editorUi.updateHasUsedPointJson();
        }
        // 将编辑器修改状态重置为已保存，避免刷新提示未保存
        if (this.editorUi && this.editorUi.editor && typeof this.editorUi.editor.setModified === 'function') {
            this.editorUi.editor.setModified(false);
        }
    });

    if (immediate) {
        doSave();
    } else {
        // 设置新的定时器，延迟 500ms 后保存（增加延迟时间，确保用户输入完成）
        this.autoSaveTimer = setTimeout(doSave, 500);
    }
};

CustomDynamicDataPanel.prototype.init = function () {
    const ss = this.editorUi.getSelectionState();
    const graph = this.editorUi.editor.graph;
    const prop = this.prop;
    const json = this.editorUi.GLOBAL_CONFIG.device.virvarJson;
    this.virvarList = json && json.length > 0 ? JSON.parse(json) : [];

    // 将自动保存方法保存到 format 对象中，以便子组件可以访问
    this.format.autoSaveDynamicData = mxUtils.bind(this, this.autoSave);

    //${prop.remark}

    //consType >= 6 只有属性 没有控制 如时间组件 不需变量控制
    // 注释掉保存按钮的 HTML 代码，改为自动保存

    // 公式计算器特殊面板
    if (prop.dpropKey === 'formulaCalculatorValues') {
        this.initFormulaPanel();
        return;
    }

    // 多变量状态图片 / 多变量下发 特殊面板
    if (prop.dpropKey === 'multiVarStateImageValues' || prop.dpropKey === 'multiVarWriteValues') {
        this.initMultiVarStatePanel();
        return;
    }

    // 流动条多变量公式模式特殊面板（仅 logicMode=true 时走专用面板；单变量模式仍走下方通用面板）
    if (prop.dpropKey === 'flowStateValues' && prop.logicMode === true) {
        this.initFlowStateFormulaPanel();
        return;
    }

    // 正则数据详情特殊面板（专有极简模版，剔除冗余通用变量绑定元素）
    if (prop.dpropKey === 'regexDataDetailPanelValues') {
        this.initRegexDataDetailPanel();
        return;
    }

    // 多变量文本特殊面板
    if (prop.dpropKey === 'textMonitorValues') {
        this.initTextMonitorPanel();
        return;
    }

    // 3D 动画条件控制面板（threeDataValues 或 threeAnimValues 都走这个面板）
    if (prop.dpropKey === 'threeAnimValues' || prop.dpropKey === 'threeDataValues') {
        this.initThreeAnimPanel();
        return;
    }

    this.container.innerHTML = `
${prop.hasSaveClear ? `
<div class="rcui-dynamic-data-panel-row">
     <div class="rcui-dynamic-data-panel-row-title">
        ${prop.name}
    </div>
    <div class="rcui-dynamic-data-panel-row-after">
        <div class="rcui-btn-group">
            <div class="rcui-btn rcui-btn-primary rcui-btn-sm btnClear" title="清除已设置内容">
                清空
            </div>
          <!-- 保存按钮已注释，改为自动保存
          <div class="rcui-btn rcui-btn-primary rcui-btn-sm btnSave" title="保存已设置内容">
            保存
          </div>
          -->
        </div>
    </div>
</div>` : ''}
${(prop.hasVirvar || prop.dpropKey === 'singleDataBindValues') ? `<div class="rcui-dynamic-data-panel-row" >
    <div class="rcui-dynamic-data-panel-row-title">
        控制变量
    </div>
    <div class="rcui-dynamic-data-panel-row-after datapoint">
    </div>
    </div>` : ''}
`;
    // 流动条：单变量模式下提供"启用多变量公式模式"入口
    if (prop.dpropKey === 'flowStateValues') {
        var flowModeRow = document.createElement('div');
        flowModeRow.className = 'rcui-dynamic-data-panel-row';
        flowModeRow.style.cssText = 'padding: 6px 10px; border-bottom: 1px dashed #e8e8e8;';
        var flowModeBtn = document.createElement('div');
        flowModeBtn.className = 'rcui-btn rcui-btn-sm';
        flowModeBtn.style.cssText = 'cursor: pointer; color: #fa8c16; font-size: 12px; width: 100%; box-sizing: border-box; text-align: center;';
        flowModeBtn.textContent = '启用多变量公式模式 ▸';
        flowModeBtn.addEventListener('click', mxUtils.bind(this, function () {
            prop.logicMode = true;
            if (!Array.isArray(prop.variables) || prop.variables.length === 0) {
                prop.variables = [{ name: 'X1', virvarId: null }];
            }
            prop.cons = [{ label: '停止', formula: '', val: 0 }];
            if (prop.defaultSpeed === undefined || prop.defaultSpeed === null) prop.defaultSpeed = 0;
            this.autoSave();
            this.container.innerHTML = '';
            this.init();
        }));
        flowModeRow.appendChild(flowModeBtn);
        this.container.appendChild(flowModeRow);
    }

    if (prop.hasVirvar || prop.dpropKey === 'singleDataBindValues') {
        let afterDiv = this.container.querySelector('div.rcui-dynamic-data-panel-row-after.datapoint');
        if (afterDiv) {
            afterDiv.appendChild(this.createOnlyChooseVirvarCell({
                placeholder: '请选择变量',
                getPropRegexFunction: mxUtils.bind(this, function () { return this.prop.regexFunction || ''; })
            }, mxUtils.bind(this, function () {
                return this.prop.virvarId;
            }), mxUtils.bind(this, function (virvarId, virvar, regexFunction) {
                // 清除之前的变量信息，更新变量地址、uuid 等信息
                delete this.prop.pointId;
                delete this.prop.address;
                delete this.prop.sxDeviceId;
                delete this.prop.deviceId;
                delete this.prop.dwkey;

                if (virvarId !== undefined && virvarId !== null) {
                    this.prop.virvarId = virvarId;
                }
                if (virvar) {
                    this.prop.pointId = virvar.pointId || null;
                    this.prop.address = virvar.address || null;
                    this.prop.sxDeviceId = virvar.sxDeviceId || virvar.deviceId || null;
                    this.prop.deviceId = virvar.sxDeviceId || virvar.deviceId || null;
                    this.prop.dwkey = virvar.dwkey || null;
                }
                if (regexFunction !== undefined) {
                    this.prop.regexFunction = regexFunction;
                }

                // 联动：如果开启了回写控制，同步更新 ClickEvent
                if (this.prop.isControl === true) {
                    this.syncReverseControlConfig(this.prop);
                }

                if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
                    this.editorUi.updateHasUsedPointJson();
                }

                // 数据变化时自动保存
                this.autoSave();
            })).root);
        }
    }

    if (prop.hasSaveClear) {
        // 保存按钮已注释，改为自动保存
        /*
        let btnSave = this.container.querySelector('div.rcui-btn.btnSave');
        if(mxUtils.isNotNullOrUndefined(btnSave)){
            mxEvent.addListener(this.container.querySelector('div.rcui-btn.btnSave'), 'click', mxUtils.bind(this, function (evt) {
                if(mxUtils.isNullOrUndefined(this.prop.virvarId) || this.prop.virvarId.trim().length <= 0){
                    mxUtils.alert('请选择数据点');
                    return;
                }
                console.log('btnSave', JSON.stringify(this.prop));
                let dropValues = encodeURIComponent(JSON.stringify(this.prop));
                const graph = this.editorUi.editor.graph;
                graph.getModel().beginUpdate();
                try {
                    graph.setCellStyles(prop.dpropKey, dropValues, ss.cells);
                    this.editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', [this.prop.dpropKey], 'values', [dropValues], 'cells', ss.cells));
                } finally {
                    graph.getModel().endUpdate();
                    mxUtils.alert("已保存")
                }
                if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
                    this.editorUi.updateHasUsedPointJson();
                }
                try {
                    console.log('CustomDynamicDataPanel 保存后 hasUsedPointJson 内容=', this.editorUi.GLOBAL_CONFIG.device.hasUsedPointJson);
                    console.log('CustomDynamicDataPanel 保存后 hasUsedPointJson 解析=', JSON.parse(this.editorUi.GLOBAL_CONFIG.device.hasUsedPointJson));
                } catch (e) {}
                console.log('CustomDynamicDataPanel 保存后触发全局点位刷新');
            }));
        }
        */

        let btnClear = this.container.querySelector('div.rcui-btn.btnClear');
        if (mxUtils.isNotNullOrUndefined(btnClear)) {
            mxEvent.addListener(this.container.querySelector('div.rcui-btn.btnClear'), 'click', mxUtils.bind(this, function (evt) {
                this.editorUi.confirm("确定要清空吗？", mxUtils.bind(this, function (evt) {
                    if (this.prop && this.prop.category === 'script') {
                        try {
                            const ov = document.getElementById('jump-script-overlay');
                            if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
                        } catch (e) { }
                        try {
                            if (typeof window._jumpScriptCleanup === 'function') {
                                window._jumpScriptCleanup();
                            }
                        } catch (e) { }
                        try {
                            if (typeof window._pulseScriptCleanup === 'function') {
                                window._pulseScriptCleanup();
                            }
                        } catch (e) { }
                        try {
                            window.__rcLocalScriptDisabled = window.__rcLocalScriptDisabled || {};
                            if (this.prop && this.prop.cellId) {
                                window.__rcLocalScriptDisabled[this.prop.cellId] = true;
                            }
                        } catch (e) { }
                        try {
                            if (this.bodyView && this.bodyView._customCodeEditorCell && this.bodyView._customCodeEditorCell.customCoder) {
                                window.__rcSuppressAutoSaveDynamicData = true;
                                this.bodyView._customCodeEditorCell.customCoder.setValue('');
                                delete window.__rcSuppressAutoSaveDynamicData;
                            }
                        } catch (e) { }
                        if (this.editorUi && this.editorUi.editor && typeof this.editorUi.editor.setModified === 'function') {
                            this.editorUi.editor.setModified(false);
                        }
                    } else {
                        let dropValues = '';
                        const graph = this.editorUi.editor.graph;
                        graph.getModel().beginUpdate();
                        try {
                            graph.setCellStyles(this.prop.dpropKey, dropValues, ss.cells);
                            this.editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', [this.prop.dpropKey], 'values', [dropValues], 'cells', ss.cells));
                        } finally {
                            graph.getModel().endUpdate();
                        }
                        if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
                            this.editorUi.updateHasUsedPointJson();
                        }
                        if (this.editorUi && this.editorUi.editor && typeof this.editorUi.editor.setModified === 'function') {
                            this.editorUi.editor.setModified(false);
                        }
                    }
                }));
            }));
        }
    }

    // 状态指示灯 (erchenchiStatusValues) 和数据显示 (erchenchiDataValues) 不需要显示标准的文本输出配置（前缀/后缀），因为其文本是自动生成的或有专用标题
    if (prop.dpropKey !== 'erchenchiStatusValues' && prop.dpropKey !== 'erchenchiDataValues') {
        if (prop.consType === 5) {
            this.bodyView = new CustomDynamicConditionCompareBody(this.format, prop);
        } else if (prop.consType === 4) {
            this.bodyView = new CustomDynamicTextOutputBody(this.format, prop);
        } else if (prop.consType === 3) {
            this.bodyView = new CustomDynamicEventClickBody(this.format, prop);
        } else if (prop.consType === 7) {
            this.bodyView = new CustomDynamicScriptBody(this.format, prop);
        }
    }

    // 状态指示灯自定义条件配置
    if (prop.dpropKey === 'erchenchiStatusValues') {
        this.initStatusIndicatorConditionPanel();
    }

    if (this.bodyView) {
        this.container.appendChild(this.bodyView.container);
    }

    // --- 新增：为支持反向控制的属性添加配置项 ---
    if (prop.hasReverseControl) {
        const hr = document.createElement('hr');
        hr.style.cssText = 'margin: 15px 10px; border: none; border-top: 1px dashed #DDD;';
        this.container.appendChild(hr);

        const controlRow = document.createElement('div');
        controlRow.className = 'rcui-dynamic-data-panel-row';
        controlRow.style.padding = '0 10px';
        controlRow.innerHTML = `
            <div class="rcui-dynamic-data-panel-row-title" style="width: auto; flex: 1;">反向控制 (输入回写)</div>
            <div class="rcui-dynamic-data-panel-row-after" style="width: auto;"></div>
        `;

        // 如果是 openCloseValues 且开启了反向控制，渲染 ON 和 OFF 的回写值输入框
        let valuesContainer = null;
        if (prop.dpropKey === 'openCloseValues') {
            valuesContainer = document.createElement('div');
            valuesContainer.style.display = prop.isControl ? 'block' : 'none';
            this.container.appendChild(valuesContainer);

            // ON 回写值
            const onRow = this.createLabelCellRowInput('打到ON下发值', {
                type: 'text',
                placeholder: '默认 1'
            }, mxUtils.bind(this, function () {
                return prop.controlOnValue != null ? prop.controlOnValue : 1;
            }), mxUtils.bind(this, function (val) {
                prop.controlOnValue = val;
                this.autoSave();
            }));
            valuesContainer.appendChild(onRow.root);

            // OFF 回写值
            const offRow = this.createLabelCellRowInput('打到OFF下发值', {
                type: 'text',
                placeholder: '默认 0'
            }, mxUtils.bind(this, function () {
                return prop.controlOffValue != null ? prop.controlOffValue : 0;
            }), mxUtils.bind(this, function (val) {
                prop.controlOffValue = val;
                this.autoSave();
            }));
            valuesContainer.appendChild(offRow.root);
        }

        const switchComp = this.createLabelCellRowSwitch('', {
            trueLabel: '启用',
            falseLabel: '禁用'
        }, mxUtils.bind(this, function () {
            return prop.isControl === true;
        }), mxUtils.bind(this, function (value) {
            prop.isControl = value;

            // 联动逻辑：如果启用了反向控制，自动同步配置 singleClickEvent
            if (value && prop.virvarId) {
                this.syncReverseControlConfig(prop);
            }
            
            // 动态显示或隐藏下发值设定框
            if (valuesContainer) {
                valuesContainer.style.display = value ? 'block' : 'none';
            }

            this.autoSave();
        }));

        // 移除多余的 Label 占位
        const switchLabel = switchComp.root.querySelector('div');
        if (switchLabel && switchLabel.innerText === '') {
            switchLabel.style.display = 'none';
        }

        controlRow.querySelector('.rcui-dynamic-data-panel-row-after').appendChild(switchComp.root);
        this.container.appendChild(controlRow);
    }
};

/**
 * 同步反向控制配置到 singleClickEvent
 */
CustomDynamicDataPanel.prototype.syncReverseControlConfig = function (prop) {
    const graph = this.editorUi.editor.graph;
    const cell = this.editorUi.getSelectionState().cells[0];
    if (!cell || !prop.virvarId) return;

    // 1. 获取变量对应的 dwkey
    let pointKey = '';
    const virvar = this.virvarList.find(v => v.id === prop.virvarId);
    if (virvar && virvar.points && virvar.points.length > 0) {
        pointKey = virvar.points[0];
    } else {
        pointKey = prop.virvarId; // 降级处理
    }

    // 2. 寻找输入框零件 (childType=inputPart)
    let inputPartId = cell.getId(); // 默认是自身
    const childCount = graph.model.getChildCount(cell);
    for (let i = 0; i < childCount; i++) {
        const child = graph.model.getChildAt(cell, i);
        const childStyle = graph.getCellStyle(child);
        if (childStyle['childType'] === 'inputPart' || childStyle['shape'] === 'mxgraph.rc.mxRc_htmlInput') {
            inputPartId = child.getId();
            break;
        }
    }

    // 3. 构建 ClickEvent 对象
    const clickEvent = {
        clickType: 0, // 反向控制点位
        ctrlType: 2,  // 输入框控件的值
        pointKey: pointKey,
        pointValueCellId: inputPartId
    };

    // 4. 将配置写入 singleClickEvent 样式
    const eventJson = encodeURIComponent(JSON.stringify(clickEvent));
    graph.setCellStyles('singleClickEvent', eventJson, [cell]);

    console.log('已自动同步反向控制配置:', clickEvent);
};

/**
 * 公式计算器专用面板 UI
 * 包含：公式编辑器、变量管理（多点位绑定）、精度/前缀/后缀设置
 */
CustomDynamicDataPanel.prototype.initFormulaPanel = function () {
    const prop = this.prop;
    const container = this.container;

    // 确保初始化默认值
    if (!Array.isArray(prop.variables)) {
        prop.variables = [];
    }
    if (prop.variables.length === 0) {
        prop.variables.push({ name: 'X1', virvarId: '', regexFunction: '' });
    }
    if (!Array.isArray(prop.virvarIds)) {
        prop.virvarIds = [];
    }
    if (prop.precision === undefined || prop.precision === null) {
        prop.precision = 2;
    }

    // 同步 virvarIds
    const syncVirvarIds = mxUtils.bind(this, function () {
        prop.virvarIds = prop.variables
            .map(function (v) { return v.virvarId; })
            .filter(function (id) { return id && id !== '' && id !== 'null'; });
    });
    syncVirvarIds();

    // === 标题 + 清空按钮 ===
    const headerDiv = document.createElement('div');
    headerDiv.className = 'rcui-dynamic-data-panel-row';
    headerDiv.innerHTML = `
        <div class="rcui-dynamic-data-panel-row-title">${prop.name || '公式计算'}</div>
        <div class="rcui-dynamic-data-panel-row-after">
            <div class="rcui-btn-group">
                <div class="rcui-btn rcui-btn-primary rcui-btn-sm btnFormulaClear" title="清除已设置内容">清空</div>
            </div>
        </div>
    `;
    container.appendChild(headerDiv);

    // === 显示文字（框体外标签） ===
    const displayTextSection = document.createElement('div');
    displayTextSection.style.cssText = 'padding: 8px 10px 0;';

    const displayTextLabel = document.createElement('div');
    displayTextLabel.style.cssText = 'font-size: 12px; color: #666; margin-bottom: 4px; font-weight: bold;';
    displayTextLabel.textContent = '显示文字（框体外）';
    displayTextSection.appendChild(displayTextLabel);

    const displayTextInput = document.createElement('input');
    displayTextInput.type = 'text';
    displayTextInput.className = 'rcui-input';
    displayTextInput.placeholder = '如：出水温度、合计值等';
    // 读取当前 cell 的 value 作为初始值
    const ss = this.editorUi.getSelectionState();
    const currentCell = ss.cells && ss.cells.length > 0 ? ss.cells[0] : null;
    displayTextInput.value = currentCell ? (currentCell.getValue() || '') : '';
    displayTextInput.style.cssText = 'width: 100%; padding: 4px 8px; font-size: 12px; box-sizing: border-box; border: 1px solid #d9d9d9; border-radius: 4px;';
    displayTextInput.addEventListener('input', mxUtils.bind(this, function () {
        if (ss.cells && ss.cells.length > 0) {
            const graph = this.editorUi.editor.graph;
            const newText = displayTextInput.value;
            graph.getModel().beginUpdate();
            try {
                ss.cells.forEach(function (c) {
                    graph.getModel().setValue(c, newText);
                });
            } finally {
                graph.getModel().endUpdate();
            }
        }
    }));
    displayTextSection.appendChild(displayTextInput);
    container.appendChild(displayTextSection);

    // === 公式输入区 ===
    const formulaSection = document.createElement('div');
    formulaSection.style.cssText = 'padding: 8px 10px;';

    const formulaLabel = document.createElement('div');
    formulaLabel.style.cssText = 'font-size: 12px; color: #666; margin-bottom: 4px; font-weight: bold;';
    formulaLabel.textContent = '计算公式';
    formulaSection.appendChild(formulaLabel);

    const formulaHint = document.createElement('div');
    formulaHint.style.cssText = 'font-size: 10px; color: #999; margin-bottom: 6px; line-height: 1.4;';
    formulaHint.innerHTML = '支持: 算术 (X1+X2)*0.8 | 比较表达式 X1>50 | 逻辑组合 X1>50&&X2<30 | Math: Math.max(X1,X2)';
    formulaSection.appendChild(formulaHint);

    // 运算模式切换
    const modeRow = document.createElement('div');
    modeRow.style.cssText = 'display: flex; align-items: center; margin-bottom: 8px; padding: 4px 0; border-bottom: 1px solid #f0f0f0;';

    const modeLabelNormal = document.createElement('span');
    modeLabelNormal.style.cssText = 'font-size: 11px; cursor: pointer; color: ' + (!prop.logicMode ? '#722ed1' : '#999') + '; font-weight: ' + (!prop.logicMode ? 'bold' : 'normal') + ';';
    modeLabelNormal.textContent = '数值运算';
    modeLabelNormal.addEventListener('click', mxUtils.bind(this, function () {
        prop.logicMode = false;
        modeLabelNormal.style.color = '#722ed1';
        modeLabelNormal.style.fontWeight = 'bold';
        modeLabelLogic.style.color = '#999';
        modeLabelLogic.style.fontWeight = 'normal';
        formulaHint.innerHTML = '支持: 算术 (X1+X2)*0.8 | 比较表达式 X1>50 | 逻辑组合 X1>50&&X2<30 | Math: Math.max(X1,X2)';
        formulaTextarea.placeholder = '输入公式，例如：(X1 + X2) * 0.8';
        this.autoSave();
    }));

    const modeSwitch = document.createElement('label');
    modeSwitch.style.cssText = 'position: relative; display: inline-block; width: 32px; height: 16px; margin: 0 8px; vertical-align: middle;';
    const modeCheckbox = document.createElement('input');
    modeCheckbox.type = 'checkbox';
    modeCheckbox.checked = !!prop.logicMode;
    modeCheckbox.style.cssText = 'opacity: 0; width: 0; height: 0;';
    const modeSlider = document.createElement('span');
    modeSlider.style.cssText = 'position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: ' + (prop.logicMode ? '#fa8c16' : '#ccc') + '; transition: .3s; border-radius: 16px;';
    modeSlider.innerHTML = '<span style="position: absolute; content: \'\'; height: 12px; width: 12px; left: ' + (prop.logicMode ? '18px' : '2px') + '; bottom: 2px; background-color: white; transition: .3s; border-radius: 50%;"></span>';
    modeCheckbox.addEventListener('change', mxUtils.bind(this, function () {
        const isLogic = modeCheckbox.checked;
        prop.logicMode = isLogic;
        modeSlider.style.backgroundColor = isLogic ? '#fa8c16' : '#ccc';
        modeSlider.querySelector('span').style.left = isLogic ? '18px' : '2px';
        modeLabelNormal.style.color = !isLogic ? '#722ed1' : '#999';
        modeLabelNormal.style.fontWeight = !isLogic ? 'bold' : 'normal';
        modeLabelLogic.style.color = isLogic ? '#fa8c16' : '#999';
        modeLabelLogic.style.fontWeight = isLogic ? 'bold' : 'normal';
        formulaHint.innerHTML = isLogic
            ? '逻辑模式: 变量保留原始值，直接写比较表达式，如 X1>50&&X2<30 | 输出 1/0'
            : '支持: 算术 (X1+X2)*0.8 | 比较表达式 X1>50 | 逻辑组合 X1>50&&X2<30 | Math: Math.max(X1,X2)';
        formulaTextarea.placeholder = isLogic
            ? '输入逻辑表达式，例如：X1 && X2 || !X3'
            : '输入公式，例如：(X1 + X2) * 0.8';
        this.autoSave();
    }));
    modeSwitch.appendChild(modeCheckbox);
    modeSwitch.appendChild(modeSlider);

    const modeLabelLogic = document.createElement('span');
    modeLabelLogic.style.cssText = 'font-size: 11px; cursor: pointer; color: ' + (prop.logicMode ? '#fa8c16' : '#999') + '; font-weight: ' + (prop.logicMode ? 'bold' : 'normal') + ';';
    modeLabelLogic.textContent = '逻辑运算';
    modeLabelLogic.addEventListener('click', mxUtils.bind(this, function () {
        prop.logicMode = true;
        modeCheckbox.checked = true;
        modeSlider.style.backgroundColor = '#fa8c16';
        modeSlider.querySelector('span').style.left = '18px';
        modeLabelNormal.style.color = '#999';
        modeLabelNormal.style.fontWeight = 'normal';
        modeLabelLogic.style.color = '#fa8c16';
        modeLabelLogic.style.fontWeight = 'bold';
        formulaHint.innerHTML = '逻辑模式: 变量保留原始值，直接写比较表达式，如 X1>50&&X2<30 | 输出 1/0';
        formulaTextarea.placeholder = '输入逻辑表达式，例如：X1 && X2 || !X3';
        this.autoSave();
    }));

    modeRow.appendChild(modeLabelNormal);
    modeRow.appendChild(modeSwitch);
    modeRow.appendChild(modeLabelLogic);
    formulaSection.appendChild(modeRow);

    const formulaTextarea = document.createElement('textarea');
    formulaTextarea.className = 'rcui-input';
    formulaTextarea.value = prop.formula || '';
    formulaTextarea.placeholder = '输入公式，例如：(X1 + X2) * 0.8';
    formulaTextarea.style.cssText = 'width: 100%; min-height: 60px; resize: vertical; box-sizing: border-box; font-size: 13px; font-family: monospace; padding: 6px 8px; border: 1px solid #d9d9d9; border-radius: 4px;';
    formulaSection.appendChild(formulaTextarea);

    formulaTextarea.addEventListener('input', mxUtils.bind(this, function () {
        prop.formula = formulaTextarea.value;
        syncVirvarIds();
        this.autoSave();
    }));

    container.appendChild(formulaSection);

    // === 变量列表区 ===
    const varSection = document.createElement('div');
    varSection.style.cssText = 'padding: 0 10px;';

    const varLabel = document.createElement('div');
    varLabel.style.cssText = 'font-size: 12px; color: #666; margin-bottom: 6px; font-weight: bold; display: flex; justify-content: space-between; align-items: center;';
    varLabel.innerHTML = '<span>变量绑定</span>';
    varSection.appendChild(varLabel);

    const varListDiv = document.createElement('div');
    varListDiv.style.cssText = 'margin-bottom: 8px;';
    varSection.appendChild(varListDiv);

    // 渲染单个变量行
    const renderVarRow = mxUtils.bind(this, function (variable, index) {
        const row = document.createElement('div');
        row.style.cssText = 'display: flex; align-items: center; margin-bottom: 6px; gap: 4px;';

        // 变量名标签
        const nameLabel = document.createElement('span');
        nameLabel.style.cssText = 'font-size: 12px; font-weight: bold; color: #722ed1; min-width: 24px; text-align: center; flex-shrink: 0;';
        nameLabel.textContent = variable.name;
        row.appendChild(nameLabel);

        // virvar 选择器
        const virvarCell = this.createOnlyChooseVirvarCell(
            {
                placeholder: '选择变量',
                getPropRegexFunction: mxUtils.bind(this, function () { return variable.regexFunction || ''; })
            },
            mxUtils.bind(this, function () {
                return variable.virvarId || '';
            }),
            mxUtils.bind(this, function (virvarId, virvar, regexFunction) {
                // 清除之前的变量信息，更新变量地址、uuid 等信息
                delete variable.pointId;
                delete variable.address;
                delete variable.sxDeviceId;
                delete variable.deviceId;
                delete variable.dwkey;

                if (virvarId !== undefined && virvarId !== null) {
                    variable.virvarId = virvarId;
                }
                if (virvar) {
                    variable.pointId = virvar.pointId || null;
                    variable.address = virvar.address || null;
                    variable.sxDeviceId = virvar.sxDeviceId || virvar.deviceId || null;
                    variable.deviceId = virvar.sxDeviceId || virvar.deviceId || null;
                    variable.dwkey = virvar.dwkey || null;
                }
                if (regexFunction !== undefined) {
                    variable.regexFunction = regexFunction;
                }
                syncVirvarIds();
                this.autoSave();
            })
        );
        const virvarWrapper = document.createElement('div');
        virvarWrapper.style.cssText = 'flex: 1; min-width: 0;';
        virvarWrapper.appendChild(virvarCell.root);
        row.appendChild(virvarWrapper);

        // 删除按钮
        const delBtn = document.createElement('div');
        delBtn.className = 'rcui-btn rcui-btn-sm';
        delBtn.style.cssText = 'cursor: pointer; color: #ff4d4f; font-size: 12px; padding: 2px 6px; flex-shrink: 0; border: 1px solid #d9d9d9; border-radius: 4px;';
        delBtn.textContent = '删除';
        delBtn.addEventListener('click', mxUtils.bind(this, function () {
            prop.variables.splice(index, 1);
            // 重新渲染变量列表
            renderVarList();
            syncVirvarIds();
            this.autoSave();
        }));
        row.appendChild(delBtn);

        return row;
    });

    // 渲染整个变量列表
    const renderVarList = mxUtils.bind(this, function () {
        varListDiv.innerHTML = '';
        if (prop.variables.length === 0) {
            varListDiv.innerHTML = '<div style="font-size:11px;color:#999;padding:4px 0;">暂无变量，点击下方添加</div>';
            return;
        }
        for (let i = 0; i < prop.variables.length; i++) {
            varListDiv.appendChild(renderVarRow(prop.variables[i], i));
        }
    });
    renderVarList();

    // 添加变量按钮
    const addVarBtn = document.createElement('div');
    addVarBtn.className = 'rcui-btn rcui-btn-primary rcui-btn-sm';
    addVarBtn.style.cssText = 'cursor: pointer; font-size: 12px; width: 100%; text-align: center; margin-bottom: 10px;';
    addVarBtn.textContent = '+ 添加变量';
    addVarBtn.addEventListener('click', mxUtils.bind(this, function () {
        const nextIndex = prop.variables.length + 1;
        prop.variables.push({ name: 'X' + nextIndex, virvarId: '', regexFunction: '' });
        renderVarList();
        syncVirvarIds();
        this.autoSave();
    }));
    varSection.appendChild(addVarBtn);

    container.appendChild(varSection);

    // === 输出设置区 ===
    const outputSection = document.createElement('div');
    outputSection.style.cssText = 'padding: 0 10px 10px;';

    const outputLabel = document.createElement('div');
    outputLabel.style.cssText = 'font-size: 12px; color: #666; margin-bottom: 6px; font-weight: bold;';
    outputLabel.textContent = '输出设置';
    outputSection.appendChild(outputLabel);

    // 精度输入
    const precisionRow = document.createElement('div');
    precisionRow.style.cssText = 'display: flex; align-items: center; margin-bottom: 6px; gap: 8px;';
    const precisionLabel = document.createElement('span');
    precisionLabel.style.cssText = 'font-size: 11px; color: #666; min-width: 60px;';
    precisionLabel.textContent = '小数位数';
    const precisionInput = document.createElement('input');
    precisionInput.type = 'number';
    precisionInput.min = '0';
    precisionInput.max = '10';
    precisionInput.value = prop.precision;
    precisionInput.className = 'rcui-input';
    precisionInput.style.cssText = 'width: 60px; padding: 2px 6px; font-size: 12px; text-align: center; border: 1px solid #d9d9d9; border-radius: 4px;';
    precisionInput.addEventListener('input', mxUtils.bind(this, function () {
        prop.precision = parseInt(precisionInput.value) || 0;
        this.autoSave();
    }));
    precisionRow.appendChild(precisionLabel);
    precisionRow.appendChild(precisionInput);
    outputSection.appendChild(precisionRow);

    // 前缀输入
    const prefixRow = document.createElement('div');
    prefixRow.style.cssText = 'display: flex; align-items: center; margin-bottom: 6px; gap: 8px;';
    const prefixLabel = document.createElement('span');
    prefixLabel.style.cssText = 'font-size: 11px; color: #666; min-width: 60px;';
    prefixLabel.textContent = '前缀';
    const prefixInput = document.createElement('input');
    prefixInput.type = 'text';
    prefixInput.value = prop.prefix || '';
    prefixInput.placeholder = '如: 温度 ';
    prefixInput.className = 'rcui-input';
    prefixInput.style.cssText = 'flex: 1; padding: 2px 6px; font-size: 12px; border: 1px solid #d9d9d9; border-radius: 4px;';
    prefixInput.addEventListener('input', mxUtils.bind(this, function () {
        prop.prefix = prefixInput.value;
        this.autoSave();
    }));
    prefixRow.appendChild(prefixLabel);
    prefixRow.appendChild(prefixInput);
    outputSection.appendChild(prefixRow);

    // 后缀输入
    const suffixRow = document.createElement('div');
    suffixRow.style.cssText = 'display: flex; align-items: center; margin-bottom: 6px; gap: 8px;';
    const suffixLabel = document.createElement('span');
    suffixLabel.style.cssText = 'font-size: 11px; color: #666; min-width: 60px;';
    suffixLabel.textContent = '后缀';
    const suffixInput = document.createElement('input');
    suffixInput.type = 'text';
    suffixInput.value = prop.suffix || '';
    suffixInput.placeholder = '如: ℃';
    suffixInput.className = 'rcui-input';
    suffixInput.style.cssText = 'flex: 1; padding: 2px 6px; font-size: 12px; border: 1px solid #d9d9d9; border-radius: 4px;';
    suffixInput.addEventListener('input', mxUtils.bind(this, function () {
        prop.suffix = suffixInput.value;
        this.autoSave();
    }));
    suffixRow.appendChild(suffixLabel);
    suffixRow.appendChild(suffixInput);
    outputSection.appendChild(suffixRow);

    // 输出类型选择
    const outputTypeRow = document.createElement('div');
    outputTypeRow.style.cssText = 'display: flex; align-items: center; margin-bottom: 6px; gap: 8px;';
    const outputTypeLabel = document.createElement('span');
    outputTypeLabel.style.cssText = 'font-size: 11px; color: #666; min-width: 60px;';
    outputTypeLabel.textContent = '输出格式';
    const outputTypeSelect = document.createElement('select');
    outputTypeSelect.className = 'rcui-input';
    outputTypeSelect.style.cssText = 'flex: 1; padding: 2px 6px; font-size: 12px; border: 1px solid #d9d9d9; border-radius: 4px;';
    const outputTypeOptions = [
        { value: '0', text: '仅值' },
        { value: '1', text: '前缀+值' },
        { value: '2', text: '值+后缀' },
        { value: '3', text: '前缀+值+后缀' }
    ];
    outputTypeOptions.forEach(function (opt) {
        const option = document.createElement('option');
        option.value = opt.value;
        option.text = opt.text;
        if (String(prop.outputType || 0) === opt.value) {
            option.selected = true;
        }
        outputTypeSelect.appendChild(option);
    });
    outputTypeSelect.addEventListener('change', mxUtils.bind(this, function () {
        prop.outputType = parseInt(outputTypeSelect.value) || 0;
        this.autoSave();
    }));
    outputTypeRow.appendChild(outputTypeLabel);
    outputTypeRow.appendChild(outputTypeSelect);
    outputSection.appendChild(outputTypeRow);

    container.appendChild(outputSection);

    // === 清空按钮事件 ===
    const btnClear = container.querySelector('div.btnFormulaClear');
    if (btnClear) {
        btnClear.addEventListener('click', mxUtils.bind(this, function () {
            this.editorUi.confirm('确定要清空公式计算配置吗？', mxUtils.bind(this, function () {
                prop.formula = '';
                prop.variables = [{ name: 'X1', virvarId: '', regexFunction: '' }];
                prop.virvarIds = [];
                prop.precision = 2;
                prop.prefix = '';
                prop.suffix = '';
                prop.outputType = 0;

                // 清除样式
                const ss = this.editorUi.getSelectionState();
                if (ss.cells && ss.cells.length > 0) {
                    const graph = this.editorUi.editor.graph;
                    graph.getModel().beginUpdate();
                    try {
                        graph.setCellStyles(prop.dpropKey, '', ss.cells);
                    } finally {
                        graph.getModel().endUpdate();
                    }
                }

                // 重新初始化面板
                container.innerHTML = '';
                this.initFormulaPanel();
            }));
        }));
    }
};

// ============================================
// 多变量状态图片面板
// ============================================

/**
 * 辅助函数：在条件卡片中创建"图片 / 文字"切换显示区域
 * - valType = 'image': 显示图片选择器（支持 GIF）
 * - valType = 'text' : 显示文本输入 + 字体大小 + 颜色选择
 * @param {Object} con  - 条件对象，函数会直接修改 con.valType / con.val / con.textStyle
 * @param {Object} self - CustomDynamicDataPanel 实例（用于 createOnlyPicture 和 autoSave）
 * @returns {HTMLElement} 外层 div 容器
 */
function buildValTypeRow(con, self) {
    // 兼容历史数据：缺少 valType 时默认图片模式
    if (!con.valType) con.valType = 'image';
    if (!con.textStyle) con.textStyle = { fontSize: 16, color: '#333333' };

    var wrapper = document.createElement('div');
    wrapper.style.cssText = 'margin-top: 4px;';

    // ── 类型切换单选行 ──
    var typeRow = document.createElement('div');
    typeRow.style.cssText = 'display:flex;align-items:center;gap:12px;margin-bottom:6px;';
    var typeLabel = document.createElement('span');
    typeLabel.style.cssText = 'font-size:11px;color:#888;white-space:nowrap;flex-shrink:0;';
    typeLabel.textContent = '状态类型';
    typeRow.appendChild(typeLabel);

    // 每个卡片独立的 radio name，防止卡片间互相影响
    var radioName = 'mvValType_' + Math.random().toString(36).slice(2);

    // 图片单选
    var radioImgLabel = document.createElement('label');
    radioImgLabel.style.cssText = 'display:flex;align-items:center;gap:4px;cursor:pointer;font-size:12px;color:#555;';
    var radioImg = document.createElement('input');
    radioImg.type = 'radio';
    radioImg.name = radioName;
    radioImg.value = 'image';
    radioImg.checked = (con.valType !== 'text');
    radioImg.style.cursor = 'pointer';
    radioImgLabel.appendChild(radioImg);
    radioImgLabel.appendChild(document.createTextNode('图片'));
    typeRow.appendChild(radioImgLabel);

    // 文字单选
    var radioTextLabel = document.createElement('label');
    radioTextLabel.style.cssText = 'display:flex;align-items:center;gap:4px;cursor:pointer;font-size:12px;color:#555;';
    var radioText = document.createElement('input');
    radioText.type = 'radio';
    radioText.name = radioName;
    radioText.value = 'text';
    radioText.checked = (con.valType === 'text');
    radioText.style.cursor = 'pointer';
    radioTextLabel.appendChild(radioText);
    radioTextLabel.appendChild(document.createTextNode('文字'));
    typeRow.appendChild(radioTextLabel);
    wrapper.appendChild(typeRow);

    // ── 图片选择区（valType='image' 时可见，支持 GIF）──
    var imgArea = document.createElement('div');
    imgArea.style.cssText = 'display:' + (con.valType === 'text' ? 'none' : 'flex') + ';align-items:center;gap:6px;';
    var imgAreaLabel = document.createElement('span');
    imgAreaLabel.style.cssText = 'font-size:11px;color:#888;white-space:nowrap;flex-shrink:0;';
    imgAreaLabel.textContent = '状态图';
    imgArea.appendChild(imgAreaLabel);

    var imgCell = self.createOnlyPicture(
        { width: 35, height: 35, small: true, required: false },
        mxUtils.bind(self, function () { return (con.valType === 'image') ? (con.val || '') : ''; }),
        mxUtils.bind(self, function (val) { con.val = val; self.autoSave(); })
    );
    imgCell.root.style.cssText = 'flex:1;min-width:35px;display:flex;justify-content:flex-start;';
    imgArea.appendChild(imgCell.root);

    // GIF 支持提示
    var gifTip = document.createElement('span');
    gifTip.style.cssText = 'font-size:10px;color:#aaa;white-space:nowrap;';
    gifTip.textContent = '支持 GIF';
    imgArea.appendChild(gifTip);
    wrapper.appendChild(imgArea);

    // ── 文字编辑区（valType='text' 时可见）──
    var textArea = document.createElement('div');
    textArea.style.cssText = 'display:' + (con.valType === 'text' ? 'block' : 'none') + ';';

    // 文字内容输入框
    var txtRow = document.createElement('div');
    txtRow.style.cssText = 'display:flex;align-items:center;gap:6px;margin-bottom:5px;';
    var txtLabel = document.createElement('span');
    txtLabel.style.cssText = 'font-size:11px;color:#888;white-space:nowrap;flex-shrink:0;min-width:44px;';
    txtLabel.textContent = '显示文字';
    txtRow.appendChild(txtLabel);
    var txtInput = document.createElement('input');
    txtInput.type = 'text';
    txtInput.className = 'rcui-input';
    txtInput.value = (con.valType === 'text' && con.val) ? con.val : '';
    txtInput.placeholder = '输入要显示的文字内容';
    txtInput.style.cssText = 'flex:1;padding:3px 6px;font-size:12px;border:1px solid #d9d9d9;border-radius:4px;box-sizing:border-box;';
    txtInput.addEventListener('input', mxUtils.bind(self, function () { con.val = txtInput.value; self.autoSave(); }));
    txtRow.appendChild(txtInput);
    textArea.appendChild(txtRow);

    // 字体大小 + 颜色
    var styleRow = document.createElement('div');
    styleRow.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';

    var fsLabel = document.createElement('span');
    fsLabel.style.cssText = 'font-size:11px;color:#888;white-space:nowrap;flex-shrink:0;';
    fsLabel.textContent = '字号';
    styleRow.appendChild(fsLabel);

    var fsInput = document.createElement('input');
    fsInput.type = 'number';
    fsInput.min = '8';
    fsInput.max = '120';
    fsInput.className = 'rcui-input';
    fsInput.value = (con.textStyle && con.textStyle.fontSize) ? con.textStyle.fontSize : 16;
    fsInput.style.cssText = 'width:50px;padding:3px 4px;font-size:12px;border:1px solid #d9d9d9;border-radius:4px;text-align:center;';
    fsInput.addEventListener('input', mxUtils.bind(self, function () {
        if (!con.textStyle) con.textStyle = {};
        con.textStyle.fontSize = parseInt(fsInput.value) || 16;
        self.autoSave();
    }));
    styleRow.appendChild(fsInput);

    var fsUnit = document.createElement('span');
    fsUnit.style.cssText = 'font-size:11px;color:#aaa;';
    fsUnit.textContent = 'px';
    styleRow.appendChild(fsUnit);

    var clrLabel = document.createElement('span');
    clrLabel.style.cssText = 'font-size:11px;color:#888;white-space:nowrap;flex-shrink:0;margin-left:6px;';
    clrLabel.textContent = '颜色';
    styleRow.appendChild(clrLabel);

    var clrInput = document.createElement('input');
    clrInput.type = 'color';
    clrInput.value = (con.textStyle && con.textStyle.color) ? con.textStyle.color : '#333333';
    clrInput.style.cssText = 'width:32px;height:24px;border:1px solid #d9d9d9;border-radius:4px;cursor:pointer;padding:1px;background:none;';
    clrInput.addEventListener('input', mxUtils.bind(self, function () {
        if (!con.textStyle) con.textStyle = {};
        con.textStyle.color = clrInput.value;
        self.autoSave();
    }));
    styleRow.appendChild(clrInput);
    textArea.appendChild(styleRow);
    wrapper.appendChild(textArea);

    // ── 单选切换事件 ──
    radioImg.addEventListener('change', function () {
        if (radioImg.checked) {
            con.valType = 'image';
            imgArea.style.display = 'flex';
            textArea.style.display = 'none';
            self.autoSave();
        }
    });
    radioText.addEventListener('change', function () {
        if (radioText.checked) {
            con.valType = 'text';
            imgArea.style.display = 'none';
            textArea.style.display = 'block';
            self.autoSave();
        }
    });

    return wrapper;
}

CustomDynamicDataPanel.prototype.initStatusIndicatorConditionPanel = function () {
    const self = this;
    const ui = this.editorUi;
    const graph = ui.editor.graph;
    const prop = this.prop;
    const container = this.container;
    const ss = ui.getSelectionState();

    // Section header
    var headerDiv = document.createElement('div');
    headerDiv.className = 'rcui-dynamic-data-panel-row';
    headerDiv.innerHTML = '<div class="rcui-dynamic-data-panel-row-title">自定义显示条件</div>';
    container.appendChild(headerDiv);

    // Info tip
    var tipDiv = document.createElement('div');
    tipDiv.style.cssText = 'font-size:11px;color:#888;padding:4px 10px;background:#fafafa;border-bottom:1px solid #eee;margin-bottom:6px;';
    tipDiv.textContent = '默认规则：0/false/空→STOP(红)，1/true/非零数字→RUN(绿)，2→SUSPEND(白)。留空则使用默认规则。';
    container.appendChild(tipDiv);

    // Read current custom values from style
    var currentStopValues = '';
    var currentRunValues = '';
    if (ss && ss.cells && ss.cells.length > 0) {
        var cellStyle = graph.getCellStyle(ss.cells[0]);
        currentStopValues = mxUtils.getValue(cellStyle, 'statusStopValues', '');
        currentRunValues = mxUtils.getValue(cellStyle, 'statusRunValues', '');
    }

    // STOP values input
    var stopLabel = document.createElement('div');
    stopLabel.style.cssText = 'font-size:11px;color:#888;padding:0 10px 2px;';
    stopLabel.textContent = 'STOP(红色) 的值（逗号分隔，如: 0,false,OFF）';
    container.appendChild(stopLabel);

    var stopInput = document.createElement('input');
    stopInput.type = 'text';
    stopInput.placeholder = '留空使用默认: 0, false, 空值';
    stopInput.value = currentStopValues;
    stopInput.style.cssText = 'display:block;width:calc(100% - 20px);margin:0 10px 8px;padding:4px 8px;border:1px solid #d9d9d9;border-radius:3px;font-size:12px;box-sizing:border-box;outline:none;';
    container.appendChild(stopInput);

    // RUN values input
    var runLabel = document.createElement('div');
    runLabel.style.cssText = 'font-size:11px;color:#888;padding:0 10px 2px;';
    runLabel.textContent = 'RUN(绿色) 的值（逗号分隔，如: 1,true,ON）';
    container.appendChild(runLabel);

    var runInput = document.createElement('input');
    runInput.type = 'text';
    runInput.placeholder = '留空使用默认: 1, true, 非零数字';
    runInput.value = currentRunValues;
    runInput.style.cssText = 'display:block;width:calc(100% - 20px);margin:0 10px 8px;padding:4px 8px;border:1px solid #d9d9d9;border-radius:3px;font-size:12px;box-sizing:border-box;outline:none;';
    container.appendChild(runInput);

    // Save function
    var saveCustomConditions = function () {
        if (ss && ss.cells && ss.cells.length > 0) {
            graph.getModel().beginUpdate();
            try {
                graph.setCellStyles('statusStopValues', stopInput.value.trim(), ss.cells);
                graph.setCellStyles('statusRunValues', runInput.value.trim(), ss.cells);
            } finally {
                graph.getModel().endUpdate();
            }
        }
    };

    var saveTimer = null;
    var debouncedSave = function () {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveCustomConditions, 300);
    };

    mxEvent.addListener(stopInput, 'input', debouncedSave);
    mxEvent.addListener(runInput, 'input', debouncedSave);

    // Reset button
    var resetBtn = document.createElement('div');
    resetBtn.className = 'rcui-btn rcui-btn-sm';
    resetBtn.style.cssText = 'width:calc(100% - 20px);margin:4px 10px 8px;box-sizing:border-box;justify-content:center;text-align:center;';
    resetBtn.textContent = '恢复默认规则';
    mxEvent.addListener(resetBtn, 'click', function () {
        stopInput.value = '';
        runInput.value = '';
        saveCustomConditions();
    });
    container.appendChild(resetBtn);
};

CustomDynamicDataPanel.prototype.initThreeAnimPanel = function () {
    const self = this;
    const ui = this.editorUi;
    const graph = ui.editor.graph;
    const prop = this.prop;
    const container = this.container;
    const ss = ui.getSelectionState();

    this.format.autoSaveDynamicData = mxUtils.bind(this, this.autoSave);

    if (!Array.isArray(prop.cons)) {
        prop.cons = [{ virvarId: null, cot: 0, min: null, max: null, val: null }];
    }
    if (!Array.isArray(prop.virvarIds)) prop.virvarIds = [];

    // Read animation names from the 3D shape instance
    var animOptions = [{ key: '', title: '(无动画)' }];
    if (ss && ss.cells && ss.cells.length > 0) {
        var cellState3d = graph.getView().getState(ss.cells[0]);
        if (cellState3d && cellState3d.shape && typeof cellState3d.shape.getAnimationNames === 'function') {
            var names = cellState3d.shape.getAnimationNames();
            for (var ni = 0; ni < names.length; ni++) {
                animOptions.push({ key: names[ni], title: names[ni] });
            }
        }
    }
    // Add custom effect options (rotation and glow)
    animOptions.push({ key: '__custom_rotate__', title: '★ 自定义旋转' });
    animOptions.push({ key: '__custom_glow__', title: '★ 自定义发光' });

    var cotOptions = [
        { key: 0, title: '等于' },
        { key: 1, title: '不等于' },
        { key: 2, title: '小于等于' },
        { key: 3, title: '介于之间' },
        { key: 4, title: '大于等于' },
    ];

    var syncVirvarIds = function () {
        prop.virvarIds = (prop.cons || [])
            .map(function (c) { return c.virvarId; })
            .filter(function (id) { return id && id !== '' && id !== 'null'; });
    };
    syncVirvarIds();

    // ── Header ──
    var headerDiv = document.createElement('div');
    headerDiv.className = 'rcui-dynamic-data-panel-row';
    headerDiv.innerHTML = '<div class="rcui-dynamic-data-panel-row-title">动画条件控制</div>'
        + '<div class="rcui-dynamic-data-panel-row-after"><div class="rcui-btn-group">'
        + '<div class="rcui-btn rcui-btn-primary rcui-btn-sm btnThreeAnimClear" title="清除">清空</div>'
        + '</div></div>';
    container.appendChild(headerDiv);

    // ── Model info ──
    var infoDiv = document.createElement('div');
    infoDiv.style.cssText = 'font-size:11px;color:#888;padding:4px 10px;background:#fafafa;border-bottom:1px solid #eee;';
    var glbAnimCount = animOptions.length - 3; // minus "(无动画)" + 2 custom options
    if (glbAnimCount <= 0) {
        infoDiv.textContent = '未检测到GLB动画（仍可使用自定义旋转/发光效果）';
    } else {
        infoDiv.textContent = '检测到 ' + glbAnimCount + ' 个GLB动画 + 自定义旋转/发光效果';
    }
    container.appendChild(infoDiv);

    // ── Card container ──
    var cardContainer = document.createElement('div');
    cardContainer.style.cssText = 'padding: 0 0 8px 0;';
    container.appendChild(cardContainer);

    var refreshTable = function () {
        cardContainer.innerHTML = '';
        syncVirvarIds();

        for (var i = 0; i < prop.cons.length; i++) {
            (function (idx) {
                var card = document.createElement('div');
                card.style.cssText = 'background:#fff;border:1px solid #e8e8e8;border-radius:6px;padding:8px 10px;margin:6px 0;';

                // ── Row 1: label + delete ──
                var row1 = document.createElement('div');
                row1.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;';

                var labelCell = self.createOnlyInput({
                    type: 'text', textAlign: 'left', required: false, placeholder: '动画' + (idx + 1),
                }, function () { return prop.cons[idx].label || ''; }, function (val) {
                    prop.cons[idx].label = val;
                    self.autoSave();
                });
                labelCell.root.style.cssText = 'flex:1;margin-right:6px;';
                row1.appendChild(labelCell.root);

                var delBtn = document.createElement('div');
                delBtn.className = 'rcui-btn rcui-btn-sm rcui-btn-primary';
                delBtn.style.cssText = 'width:24px;height:24px;padding:0;display:flex;align-items:center;justify-content:center;flex-shrink:0;';
                delBtn.innerHTML = '<i class="rcui-icon rcui-icon-delete"></i>';
                mxEvent.addListener(delBtn, 'click', function () {
                    ui.confirm('确定删除此条件？', function () {
                        prop.cons.splice(idx, 1);
                        syncVirvarIds();
                        self.autoSave();
                        refreshTable();
                    });
                });
                row1.appendChild(delBtn);
                card.appendChild(row1);

                // ── Row 2: variable selector ──
                var row2Label = document.createElement('div');
                row2Label.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                row2Label.textContent = '绑定变量';
                card.appendChild(row2Label);

                var virvarCell = self.createOnlyChooseVirvarCell({
                    placeholder: '选择变量',
                    getPropRegexFunction: function () { return prop.cons[idx].regexFunction || ''; },
                }, function () {
                    return prop.cons[idx].virvarId;
                }, function (virvarId, virvar, regexFunction) {
                    const con = prop.cons[idx];
                    // 清除之前的变量信息，更新变量地址、uuid 等信息
                    delete con.pointId;
                    delete con.address;
                    delete con.sxDeviceId;
                    delete con.deviceId;
                    delete con.dwkey;

                    if (virvarId !== undefined && virvarId !== null) {
                        con.virvarId = virvarId;
                    }
                    if (virvar) {
                        con.pointId = virvar.pointId || null;
                        con.address = virvar.address || null;
                        con.sxDeviceId = virvar.sxDeviceId || virvar.deviceId || null;
                        con.deviceId = virvar.sxDeviceId || virvar.deviceId || null;
                        con.dwkey = virvar.dwkey || null;
                    }
                    if (regexFunction !== undefined) {
                        con.regexFunction = regexFunction;
                    }
                    syncVirvarIds();
                    self.autoSave();
                });
                virvarCell.root.style.cssText = 'width:100%;margin-bottom:6px;';
                card.appendChild(virvarCell.root);

                // ── Row 3: comparison + value ──
                var row3 = document.createElement('div');
                row3.style.cssText = 'display:flex;align-items:flex-start;gap:6px;margin-bottom:6px;';

                var cotWrap = document.createElement('div');
                cotWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                var cotLabel = document.createElement('div');
                cotLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                cotLabel.textContent = '比较方式';
                cotWrap.appendChild(cotLabel);
                var cotCell = self.createOnlySelect({ options: cotOptions }, function () {
                    return prop.cons[idx].cot;
                }, function (val) {
                    prop.cons[idx].cot = val.key;
                    self.autoSave();
                    if (val.key === 3) refreshTable();
                });
                cotCell.root.style.cssText = 'width:100%;';
                cotWrap.appendChild(cotCell.root);
                row3.appendChild(cotWrap);

                var showMax = prop.cons[idx].cot === 3;
                var minWrap = document.createElement('div');
                minWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                var minLabel = document.createElement('div');
                minLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                minLabel.textContent = showMax ? '最小值' : '比较值';
                minWrap.appendChild(minLabel);
                var minCell = self.createOnlyInput({
                    type: 'text', textAlign: 'center', required: false,
                }, function () { return prop.cons[idx].min; }, function (val) {
                    prop.cons[idx].min = val;
                    self.autoSave();
                });
                minCell.root.style.cssText = 'width:100%;';
                minWrap.appendChild(minCell.root);

                if (showMax) {
                    var maxCell = self.createOnlyInput({
                        type: 'text', textAlign: 'center', required: false, placeholder: '最大值',
                    }, function () { return prop.cons[idx].max; }, function (val) {
                        prop.cons[idx].max = val;
                        self.autoSave();
                    });
                    maxCell.root.style.cssText = 'width:100%;margin-top:4px;';
                    minWrap.appendChild(maxCell.root);
                }
                row3.appendChild(minWrap);
                card.appendChild(row3);

                // ── Row 4: animation select ──
                var row4Label = document.createElement('div');
                row4Label.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                row4Label.textContent = '满足条件时播放动画';
                card.appendChild(row4Label);

                var currentAnimVal = prop.cons[idx].val;
                var animCell = self.createOnlySelect({ options: animOptions }, function () {
                    return currentAnimVal;
                }, function (val) {
                    prop.cons[idx].val = val.key;
                    currentAnimVal = val.key;
                    self.autoSave();
                    refreshTable();
                });
                animCell.root.style.cssText = 'width:100%;margin-bottom:6px;';
                card.appendChild(animCell.root);

                // ── Conditional parameter rows based on animation type ──
                var animVal = prop.cons[idx].val;

                if (animVal === '__custom_rotate__') {
                    // ── Custom Rotation Parameters ──
                    var rotRow1 = document.createElement('div');
                    rotRow1.style.cssText = 'display:flex;align-items:flex-start;gap:6px;margin-bottom:6px;';

                    var rotAxisWrap = document.createElement('div');
                    rotAxisWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                    var rotAxisLabel = document.createElement('div');
                    rotAxisLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                    rotAxisLabel.textContent = '旋转轴';
                    rotAxisWrap.appendChild(rotAxisLabel);
                    var rotAxisOptions = [
                        { key: 'y', title: 'Y轴（水平旋转）' },
                        { key: 'x', title: 'X轴（垂直旋转）' },
                        { key: 'z', title: 'Z轴（翻转）' },
                    ];
                    var rotAxisCell = self.createOnlySelect({ options: rotAxisOptions }, function () {
                        return prop.cons[idx].customRotateAxis || 'y';
                    }, function (val) {
                        prop.cons[idx].customRotateAxis = val.key;
                        self.autoSave();
                    });
                    rotAxisCell.root.style.cssText = 'width:100%;';
                    rotAxisWrap.appendChild(rotAxisCell.root);
                    rotRow1.appendChild(rotAxisWrap);

                    var rotSpeedWrap = document.createElement('div');
                    rotSpeedWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                    var rotSpeedLabel = document.createElement('div');
                    rotSpeedLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                    rotSpeedLabel.textContent = '旋转速度';
                    rotSpeedWrap.appendChild(rotSpeedLabel);
                    var rotSpeedCell = self.createOnlyInput({
                        type: 'number', textAlign: 'center', required: false, placeholder: '2.0',
                    }, function () { return prop.cons[idx].customRotateSpeed || ''; }, function (val) {
                        prop.cons[idx].customRotateSpeed = val;
                        self.autoSave();
                    });
                    rotSpeedCell.root.style.cssText = 'width:100%;';
                    rotSpeedWrap.appendChild(rotSpeedCell.root);
                    rotRow1.appendChild(rotSpeedWrap);
                    card.appendChild(rotRow1);

                } else if (animVal === '__custom_glow__') {
                    // ── Custom Glow Parameters ──
                    var glowRow1 = document.createElement('div');
                    glowRow1.style.cssText = 'display:flex;align-items:flex-start;gap:6px;margin-bottom:6px;';

                    var glowColorWrap = document.createElement('div');
                    glowColorWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                    var glowColorLabel = document.createElement('div');
                    glowColorLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                    glowColorLabel.textContent = '发光颜色';
                    glowColorWrap.appendChild(glowColorLabel);
                    var glowColorInput = document.createElement('input');
                    glowColorInput.type = 'color';
                    glowColorInput.value = prop.cons[idx].customGlowColor || '#00aaff';
                    glowColorInput.style.cssText = 'width:100%;height:28px;border:1px solid #d9d9d9;border-radius:3px;padding:1px 2px;cursor:pointer;';
                    glowColorInput.addEventListener('input', function () {
                        prop.cons[idx].customGlowColor = glowColorInput.value;
                        self.autoSave();
                    });
                    glowColorWrap.appendChild(glowColorInput);
                    glowRow1.appendChild(glowColorWrap);

                    var glowIntWrap = document.createElement('div');
                    glowIntWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                    var glowIntLabel = document.createElement('div');
                    glowIntLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                    glowIntLabel.textContent = '发光强度';
                    glowIntWrap.appendChild(glowIntLabel);
                    var glowIntCell = self.createOnlyInput({
                        type: 'number', textAlign: 'center', required: false, placeholder: '1.0',
                    }, function () { return prop.cons[idx].customGlowIntensity || ''; }, function (val) {
                        prop.cons[idx].customGlowIntensity = val;
                        self.autoSave();
                    });
                    glowIntCell.root.style.cssText = 'width:100%;';
                    glowIntWrap.appendChild(glowIntCell.root);
                    glowRow1.appendChild(glowIntWrap);
                    card.appendChild(glowRow1);

                    var glowRow2 = document.createElement('div');
                    glowRow2.style.cssText = 'display:flex;align-items:flex-start;gap:6px;margin-bottom:6px;';

                    var glowModeWrap = document.createElement('div');
                    glowModeWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                    var glowModeLabel = document.createElement('div');
                    glowModeLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                    glowModeLabel.textContent = '发光模式';
                    glowModeWrap.appendChild(glowModeLabel);
                    var glowModeOptions = [
                        { key: 'constant', title: '常亮' },
                        { key: 'pulse', title: '脉冲' },
                        { key: 'breathing', title: '呼吸' },
                    ];
                    var glowModeCell = self.createOnlySelect({ options: glowModeOptions }, function () {
                        return prop.cons[idx].customGlowMode || 'constant';
                    }, function (val) {
                        prop.cons[idx].customGlowMode = val.key;
                        self.autoSave();
                    });
                    glowModeCell.root.style.cssText = 'width:100%;';
                    glowModeWrap.appendChild(glowModeCell.root);
                    glowRow2.appendChild(glowModeWrap);

                    var glowFreqWrap = document.createElement('div');
                    glowFreqWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                    var glowFreqLabel = document.createElement('div');
                    glowFreqLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                    glowFreqLabel.textContent = '频率(脉冲/呼吸)';
                    glowFreqWrap.appendChild(glowFreqLabel);
                    var glowFreqCell = self.createOnlyInput({
                        type: 'number', textAlign: 'center', required: false, placeholder: '2.0',
                    }, function () { return prop.cons[idx].customGlowFrequency || ''; }, function (val) {
                        prop.cons[idx].customGlowFrequency = val;
                        self.autoSave();
                    });
                    glowFreqCell.root.style.cssText = 'width:100%;';
                    glowFreqWrap.appendChild(glowFreqCell.root);
                    glowRow2.appendChild(glowFreqWrap);
                    card.appendChild(glowRow2);

                } else if (animVal && animVal !== '') {
                    // ── GLB built-in animation: show speed + effect type + intensity ──
                    var row5 = document.createElement('div');
                    row5.style.cssText = 'display:flex;align-items:flex-start;gap:6px;margin-bottom:6px;';

                    var speedWrap = document.createElement('div');
                    speedWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                    var speedLabel = document.createElement('div');
                    speedLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                    speedLabel.textContent = '动画速度';
                    speedWrap.appendChild(speedLabel);
                    var speedCell = self.createOnlyInput({
                        type: 'number', textAlign: 'center', required: false, placeholder: '1.0',
                    }, function () { return prop.cons[idx].animSpeed || ''; }, function (val) {
                        prop.cons[idx].animSpeed = val;
                        self.autoSave();
                    });
                    speedCell.root.style.cssText = 'width:100%;';
                    speedWrap.appendChild(speedCell.root);
                    row5.appendChild(speedWrap);

                    var effectWrap = document.createElement('div');
                    effectWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                    var effectLabel = document.createElement('div');
                    effectLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                    effectLabel.textContent = '附加效果';
                    effectWrap.appendChild(effectLabel);
                    var effectOptions = [
                        { key: 'none', title: '无' },
                        { key: 'rotate', title: '旋转' },
                        { key: 'swing', title: '摇摆' },
                        { key: 'shake', title: '震动' },
                    ];
                    var effectCell = self.createOnlySelect({ options: effectOptions }, function () {
                        return prop.cons[idx].animEffect || 'none';
                    }, function (val) {
                        prop.cons[idx].animEffect = val.key;
                        self.autoSave();
                    });
                    effectCell.root.style.cssText = 'width:100%;';
                    effectWrap.appendChild(effectCell.root);
                    row5.appendChild(effectWrap);

                    var intWrap = document.createElement('div');
                    intWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-width:0;';
                    var intLabel = document.createElement('div');
                    intLabel.style.cssText = 'font-size:11px;color:#888;margin-bottom:2px;';
                    intLabel.textContent = '效果强度';
                    intWrap.appendChild(intLabel);
                    var intCell = self.createOnlyInput({
                        type: 'number', textAlign: 'center', required: false, placeholder: '1.0',
                    }, function () { return prop.cons[idx].animIntensity || ''; }, function (val) {
                        prop.cons[idx].animIntensity = val;
                        self.autoSave();
                    });
                    intCell.root.style.cssText = 'width:100%;';
                    intWrap.appendChild(intCell.root);
                    row5.appendChild(intWrap);

                    card.appendChild(row5);
                }

                cardContainer.appendChild(card);
            })(i);
        }

        // ── Add button ──
        var addBtn = document.createElement('div');
        addBtn.className = 'rcui-btn rcui-btn-primary rcui-btn-sm';
        addBtn.style.cssText = 'width:100%;box-sizing:border-box;justify-content:center;margin:8px 0;';
        addBtn.innerHTML = '<i class="rcui-icon rcui-icon-addition"></i> 新增动画条件';
        mxEvent.addListener(addBtn, 'click', function () {
            prop.cons.push({ virvarId: null, cot: 0, min: null, max: null, val: null });
            syncVirvarIds();
            self.autoSave();
            refreshTable();
        });
        cardContainer.appendChild(addBtn);
    };

    refreshTable();

    // ── Clear button ──
    var btnClear = container.querySelector('div.btnThreeAnimClear');
    if (btnClear) {
        mxEvent.addListener(btnClear, 'click', mxUtils.bind(this, function () {
            ui.confirm('确定清空动画条件配置？', mxUtils.bind(this, function () {
                prop.cons = [{ virvarId: null, cot: 0, min: null, max: null, val: null }];
                prop.virvarIds = [];
                if (ss.cells && ss.cells.length > 0) {
                    graph.getModel().beginUpdate();
                    try { graph.setCellStyles('threeAnimValues', '', ss.cells); }
                    finally { graph.getModel().endUpdate(); }
                }
                container.innerHTML = '';
                self.initThreeAnimPanel();
            }));
        }));
    }
};

/**
 * 辅助函数：构建「下发动作」区块（多变量下发组件专用）
 * 一组 [目标变量 + 下发值 + 输出类型 + 删除] + 添加按钮 + 下发前确认开关。
 * @param {Array} writesArr  下发目标数组 { virvarId, value, outputType }（原址 mutate）
 * @param {Function} getConfirm  返回 boolean（是否下发前确认）
 * @param {Function} setConfirm  接收 boolean
 * @param {Object} self  CustomDynamicDataPanel 实例（用于 createOnly* 与 autoSave）
 * @returns {HTMLElement} 外层 div
 */
function buildWriteActionsBlock(writesArr, getConfirm, setConfirm, self) {
    if (!Array.isArray(writesArr)) writesArr = [];
    var wrap = document.createElement('div');
    wrap.style.cssText = 'border-top:1px dashed #ccc;margin-top:10px;padding-top:8px;';

    var header = document.createElement('div');
    header.style.cssText = 'font-weight:bold;margin-bottom:6px;color:#444;';
    header.innerText = '下发动作（点击组件时下发）：';
    wrap.appendChild(header);

    var listWrap = document.createElement('div');
    listWrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
    wrap.appendChild(listWrap);

    var outputOptions = [
        { key: 'numeric', title: '数值' },
        { key: 'boolean', title: '布尔' },
        { key: 'string', title: '字符串' }
    ];

    function makeLabel(text) {
        var el = document.createElement('div');
        el.style.cssText = 'font-size:12px;color:#888;margin-bottom:2px;';
        el.innerText = text;
        return el;
    }

    function renderRows() {
        listWrap.innerHTML = '';
        writesArr.forEach(function (w, idx) {
            if (!w) return;
            // 每个下发目标独立成卡，纵向排列，避免横向拥挤重叠
            var card = document.createElement('div');
            card.style.cssText = 'position:relative;border:1px solid #e0e0e0;border-radius:4px;background:#fff;padding:6px 28px 6px 6px;';

            // 删除按钮（绝对定位右上角）
            var delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.innerText = '✕';
            delBtn.title = '删除该下发目标';
            delBtn.style.cssText = 'position:absolute;top:4px;right:4px;width:20px;height:20px;padding:0;line-height:18px;cursor:pointer;border:none;background:transparent;color:#999;font-size:13px;';
            mxEvent.addListener(delBtn, 'click', function () {
                writesArr.splice(idx, 1);
                self.autoSave();
                renderRows();
            });
            card.appendChild(delBtn);

            // 目标点位（整行）
            card.appendChild(makeLabel('目标点位'));
            var virvarCell = self.createOnlyChooseVirvarCell({
                placeholder: '选择下发目标点位'
            }, function () {
                return w.virvarId;
            }, function (virvarId, virvar /*, regexFunction */) {
                // ChooseVirvarCell 初始化 / 切回手动模式时会用 null 调用 setValueFn，不能覆盖已有绑定
                if (virvarId === undefined || virvarId === null || virvarId === '') return;
                w.virvarId = virvarId;
                // 缓存绑定元数据：下发时直接用真实 pointId/sxDeviceId锛岄伩鍏?virvarJson 不完整记录导致 pointId=0
                if (virvar) {
                    w.pointId = virvar.pointId || null;
                    w.sxDeviceId = virvar.sxDeviceId || virvar.deviceId || null;
                    w.dwkey = virvar.dwkey || null;
                    w.address = virvar.address || null;
                }
                // 选择点位是离散动作：立即同步保存（immediate=true），避免切换组件/面板刷新时防抖(500ms)未触发而丢失
                self.autoSave(null, true);
            });
            // 用逐项赋值而非 cssText，避免覆盖 ChooseVirvarCell 内联的 flex-direction:column 等（正则模式依赖纵向堆叠）
            virvarCell.root.style.width = '100%';
            virvarCell.root.style.boxSizing = 'border-box';
            card.appendChild(virvarCell.root);

            // 下发值 + 输出类型（并排）
            var kvRow = document.createElement('div');
            kvRow.style.cssText = 'display:flex;gap:6px;margin-top:6px;';

            var valCol = document.createElement('div');
            valCol.style.cssText = 'flex:1;min-width:0;';
            valCol.appendChild(makeLabel('下发值'));
            var valCell = self.createOnlyInput({
                type: 'text',
                textAlign: 'left',
                placeholder: '值'
            }, function () {
                return w.value;
            }, function (val) {
                w.value = val;
                self.autoSave();
            });
            valCell.root.style.width = '100%';
            valCell.root.style.boxSizing = 'border-box';
            valCol.appendChild(valCell.root);
            kvRow.appendChild(valCol);

            var typeCol = document.createElement('div');
            typeCol.style.cssText = 'flex:0 0 80px;';
            typeCol.appendChild(makeLabel('输出类型'));
            var typeCell = self.createOnlySelect({
                options: outputOptions
            }, function () {
                return w.outputType || 'numeric';
            }, function (val) {
                w.outputType = val.key;
                self.autoSave();
            });
            typeCell.root.style.width = '100%';
            typeCell.root.style.boxSizing = 'border-box';
            typeCol.appendChild(typeCell.root);
            kvRow.appendChild(typeCol);

            card.appendChild(kvRow);
            listWrap.appendChild(card);
        });
    }
    renderRows();

    // 添加下发变量
    var addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.innerText = '＋ 添加下发变量';
    addBtn.style.cssText = 'margin-top:6px;cursor:pointer;border:1px solid #ccc;background:#fafafa;border-radius:3px;padding:4px 8px;width:100%;box-sizing:border-box;';
    mxEvent.addListener(addBtn, 'click', function () {
        writesArr.push({ virvarId: null, value: '', outputType: 'numeric' });
        self.autoSave();
        renderRows();
    });
    wrap.appendChild(addBtn);

    // 下发前确认开关
    var confirmWrap = document.createElement('div');
    confirmWrap.style.cssText = 'margin-top:8px;display:flex;align-items:center;gap:6px;';
    var confirmCb = document.createElement('input');
    confirmCb.type = 'checkbox';
    confirmCb.checked = !!getConfirm();
    mxEvent.addListener(confirmCb, 'change', function () {
        setConfirm(confirmCb.checked);
        self.autoSave();
    });
    var confirmLabel = document.createElement('span');
    confirmLabel.innerText = '下发前确认';
    confirmWrap.appendChild(confirmCb);
    confirmWrap.appendChild(confirmLabel);
    wrap.appendChild(confirmWrap);

    return wrap;
}

/**
 * 流动条多变量公式配置面板：
 *   - 变量绑定区（X1,X2... 各自绑定点位）
 *   - 状态卡列表（每卡：公式 + 速度档下拉）
 *   - 默认档位（无公式命中 / 变量未上报时）
 * 后匹配优先（last-match-wins），与多变量状态组件一致。
 */
CustomDynamicDataPanel.prototype.initRegexDataDetailPanel = function () {
    this.container.innerHTML = `
<div class="rcui-dynamic-data-panel-row" style="background:#091632;padding:8px 10px;border-radius:3px;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;">
    <div style="font-size:13px;font-weight:bold;color:#409eff;">
        正则数据详情配置
    </div>
</div>
`;
};

CustomDynamicDataPanel.prototype.initFlowStateFormulaPanel = function () {
    var self = this;
    const prop = this.prop;
    const container = this.container;

    this.format.autoSaveDynamicData = mxUtils.bind(this, this.autoSave);

    // 字段兜底初始化
    if (prop.logicMode === undefined) prop.logicMode = true;
    if (!Array.isArray(prop.variables) || prop.variables.length === 0) {
        prop.variables = [{ name: 'X1', virvarId: null }];
    }
    if (!Array.isArray(prop.cons) || prop.cons.length === 0) {
        prop.cons = [{ label: '停止', formula: '', val: 0 }];
    }
    if (prop.defaultSpeed === undefined || prop.defaultSpeed === null) prop.defaultSpeed = 0;

    var speedOptions = [
        { key: 0, title: '静止' },
        { key: 1, title: '慢速' },
        { key: 2, title: '正常' },
        { key: 3, title: '快速' },
    ];

    var syncVirvarIds = function () {
        prop.virvarIds = (prop.variables || [])
            .map(function (v) { return v.virvarId; })
            .filter(function (id) { return id && id !== '' && id !== 'null'; });
    };
    syncVirvarIds();

    container.innerHTML = '';

    // 标题 + 清空
    var headerDiv = document.createElement('div');
    headerDiv.className = 'rcui-dynamic-data-panel-row';
    headerDiv.innerHTML = '<div class="rcui-dynamic-data-panel-row-title">流动动画（多变量公式）</div>' +
        '<div class="rcui-dynamic-data-panel-row-after"><div class="rcui-btn-group">' +
        '<div class="rcui-btn rcui-btn-primary rcui-btn-sm btnFlowClear" title="清除已设置内容">清空</div>' +
        '</div></div>';
    container.appendChild(headerDiv);

    // 返回单变量模式
    var backRow = document.createElement('div');
    backRow.style.cssText = 'padding: 6px 10px; border-bottom: 1px dashed #e8e8e8;';
    var backBtn = document.createElement('div');
    backBtn.className = 'rcui-btn rcui-btn-sm';
    backBtn.style.cssText = 'cursor: pointer; color: #722ed1; font-size: 12px;';
    backBtn.textContent = '◂ 返回单变量模式';
    backBtn.addEventListener('click', mxUtils.bind(this, function () {
        prop.logicMode = false;
        delete prop.variables;
        // 恢复单变量 4 行固定档位
        prop.cons = [
            { label: '静止', cot: 0, min: null, max: null, val: 0 },
            { label: '慢速', cot: 0, min: null, max: null, val: 1 },
            { label: '正常', cot: 0, min: null, max: null, val: 2 },
            { label: '快速', cot: 0, min: null, max: null, val: 3 },
        ];
        self.autoSave();
        self.container.innerHTML = '';
        self.init();
    }));
    backRow.appendChild(backBtn);
    container.appendChild(backRow);

    // 条件卡片容器
    var cardContainer = document.createElement('div');
    cardContainer.style.cssText = 'padding: 0 6px;';
    container.appendChild(cardContainer);

    var refreshConditionTable = mxUtils.bind(this, function () {
        cardContainer.innerHTML = '';

        // ── 变量绑定区 ──
        var varSection = document.createElement('div');
        varSection.style.cssText = 'padding: 0 4px; margin-bottom: 8px;';
        var varLabel = document.createElement('div');
        varLabel.style.cssText = 'font-size: 12px; color: #fa8c16; margin-bottom: 6px; font-weight: bold;';
        varLabel.textContent = '变量绑定 (公式中用 X1, X2... 引用)';
        varSection.appendChild(varLabel);
        var varListDiv = document.createElement('div');
        varSection.appendChild(varListDiv);

        var renderVarRow = mxUtils.bind(this, function (variable, index) {
            var row = document.createElement('div');
            row.style.cssText = 'display: flex; align-items: center; margin-bottom: 6px; gap: 4px;';

            var nameLabel = document.createElement('span');
            nameLabel.style.cssText = 'font-size: 12px; font-weight: bold; color: #722ed1; min-width: 24px; text-align: center; flex-shrink: 0;';
            nameLabel.textContent = variable.name;
            row.appendChild(nameLabel);

            var virvarCell = this.createOnlyChooseVirvarCell(
                { placeholder: '选择变量', getPropRegexFunction: mxUtils.bind(this, function () { return variable.regexFunction || ''; }) },
                mxUtils.bind(this, function () { return variable.virvarId || ''; }),
                mxUtils.bind(this, function (virvarId, virvar, regexFunction) {
                    delete variable.pointId; delete variable.address; delete variable.sxDeviceId;
                    delete variable.deviceId; delete variable.dwkey;
                    if (virvarId !== undefined && virvarId !== null) variable.virvarId = virvarId;
                    if (virvar) {
                        variable.pointId = virvar.pointId || null;
                        variable.address = virvar.address || null;
                        variable.sxDeviceId = virvar.sxDeviceId || virvar.deviceId || null;
                        variable.deviceId = virvar.sxDeviceId || virvar.deviceId || null;
                        variable.dwkey = virvar.dwkey || null;
                    }
                    if (regexFunction !== undefined) variable.regexFunction = regexFunction;
                    syncVirvarIds();
                    self.autoSave();
                })
            );
            var virvarWrapper = document.createElement('div');
            virvarWrapper.style.cssText = 'flex: 1; min-width: 0;';
            virvarWrapper.appendChild(virvarCell.root);
            row.appendChild(virvarWrapper);

            if (prop.variables.length > 1) {
                var delBtn = document.createElement('div');
                delBtn.className = 'rcui-btn rcui-btn-sm';
                delBtn.style.cssText = 'cursor: pointer; color: #ff4d4f; font-size: 12px; padding: 2px 6px; flex-shrink: 0; border: 1px solid #d9d9d9; border-radius: 4px;';
                delBtn.textContent = '删除';
                delBtn.addEventListener('click', mxUtils.bind(this, function () {
                    prop.variables.splice(index, 1);
                    renderVarList();
                    syncVirvarIds();
                    self.autoSave();
                }));
                row.appendChild(delBtn);
            }
            return row;
        });

        var renderVarList = mxUtils.bind(this, function () {
            varListDiv.innerHTML = '';
            if (!prop.variables || prop.variables.length === 0) {
                varListDiv.innerHTML = '<div style="font-size:11px;color:#999;padding:4px 0;">暂无变量，点击下方添加</div>';
                return;
            }
            for (var i = 0; i < prop.variables.length; i++) {
                varListDiv.appendChild(renderVarRow(prop.variables[i], i));
            }
        });
        renderVarList();
        cardContainer.appendChild(varSection);

        var addVarBtn = document.createElement('div');
        addVarBtn.className = 'rcui-btn rcui-btn-sm rcui-btn-primary';
        addVarBtn.style.cssText = 'width: 100%; box-sizing: border-box; justify-content: center; margin-bottom: 10px;';
        addVarBtn.textContent = '+ 添加变量';
        addVarBtn.addEventListener('click', mxUtils.bind(this, function () {
            if (!Array.isArray(prop.variables)) prop.variables = [];
            var nextIndex = prop.variables.length + 1;
            prop.variables.push({ name: 'X' + nextIndex, virvarId: null });
            renderVarList();
            syncVirvarIds();
            self.autoSave();
        }));
        cardContainer.appendChild(addVarBtn);

        // 公式提示
        var formulaHint = document.createElement('div');
        formulaHint.style.cssText = 'font-size: 10px; color: #999; margin-bottom: 6px; line-height: 1.4; padding: 0 4px;';
        formulaHint.innerHTML = '示例：X1==0 && X2==0 && X3==0 &nbsp;|&nbsp; X1==1 || X2==1 &nbsp;|&nbsp; 公式为真时使用该状态的速度档';
        cardContainer.appendChild(formulaHint);

        // ── 状态卡 ──
        for (var k = 0; k < prop.cons.length; k++) {
            (function (i) {
                var card = document.createElement('div');
                card.style.cssText = 'border: 1px solid #e8e8e8; border-radius: 4px; padding: 8px; margin-bottom: 8px; background: #fafafa;';

                // 名称 + 删除
                var row1 = document.createElement('div');
                row1.style.cssText = 'display: flex; align-items: center; gap: 6px; margin-bottom: 6px;';
                var labelTag = document.createElement('span');
                labelTag.style.cssText = 'font-size: 12px; color: #666; white-space: nowrap; flex-shrink: 0;';
                labelTag.textContent = '状态名称';
                row1.appendChild(labelTag);
                var labelCell = self.createOnlyInput({ type: 'text', textAlign: 'left', required: false },
                    function () { return prop.cons[i].label || ('状态' + (i + 1)); },
                    function (val) { prop.cons[i].label = val; self.autoSave(); });
                labelCell.root.style.cssText = 'flex: 1; min-width: 0;';
                row1.appendChild(labelCell.root);
                var delBtn = document.createElement('div');
                delBtn.className = 'rcui-btn rcui-btn-sm rcui-btn-primary';
                delBtn.style.cssText = 'width: 24px; height: 24px; padding: 0; display: flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: pointer;';
                delBtn.innerHTML = '<i class="rcui-icon rcui-icon-delete"></i>';
                delBtn.title = '删除';
                delBtn.addEventListener('click', function () {
                    self.editorUi.confirm('确定要删除该状态吗？', mxUtils.bind(self, function () {
                        prop.cons.splice(i, 1);
                        self.autoSave();
                        refreshConditionTable();
                    }));
                });
                row1.appendChild(delBtn);
                card.appendChild(row1);

                // 公式
                var formulaLabel = document.createElement('div');
                formulaLabel.style.cssText = 'font-size: 11px; color: #888; margin-bottom: 2px;';
                formulaLabel.textContent = '条件公式 (结果为真时使用下方速度)';
                card.appendChild(formulaLabel);
                var formulaTextarea = document.createElement('textarea');
                formulaTextarea.className = 'rcui-input';
                formulaTextarea.value = prop.cons[i].formula || '';
                formulaTextarea.placeholder = '例如：X1==0 && X2==0';
                formulaTextarea.style.cssText = 'width: 100%; min-height: 40px; resize: vertical; box-sizing: border-box; font-size: 12px; font-family: monospace; padding: 4px 8px; border: 1px solid #d9d9d9; border-radius: 4px; margin-bottom: 6px;';
                formulaTextarea.setAttribute('data-idx', i);
                formulaTextarea.addEventListener('input', function (evt) {
                    var idx = parseInt(evt.target.getAttribute('data-idx'));
                    prop.cons[idx].formula = evt.target.value;
                    self.autoSave();
                });
                card.appendChild(formulaTextarea);

                // 速度档下拉
                var speedWrap = document.createElement('div');
                speedWrap.style.cssText = 'display: flex; align-items: center; gap: 6px;';
                var speedCap = document.createElement('span');
                speedCap.style.cssText = 'font-size: 12px; color: #666; flex-shrink: 0;';
                speedCap.textContent = '速度档';
                speedWrap.appendChild(speedCap);
                var speedCell = self.createOnlySelect({ options: speedOptions },
                    function () { return prop.cons[i].val; },
                    function (val) { prop.cons[i].val = val.key; self.autoSave(); });
                speedCell.root.style.cssText = 'flex: 1; min-width: 0;';
                speedWrap.appendChild(speedCell.root);
                card.appendChild(speedWrap);

                cardContainer.appendChild(card);
            })(k);
        }

        // 添加状态
        var addStateBtn = document.createElement('div');
        addStateBtn.className = 'rcui-btn rcui-btn-sm rcui-btn-primary';
        addStateBtn.style.cssText = 'width: 100%; box-sizing: border-box; justify-content: center; margin-bottom: 10px;';
        addStateBtn.textContent = '+ 添加状态';
        addStateBtn.addEventListener('click', mxUtils.bind(this, function () {
            prop.cons.push({ label: '', formula: '', val: 0 });
            self.autoSave();
            refreshConditionTable();
        }));
        cardContainer.appendChild(addStateBtn);

        // 默认档位
        var defaultSection = document.createElement('div');
        defaultSection.style.cssText = 'padding: 6px 4px; border-top: 1px dashed #e8e8e8; margin-top: 6px;';
        var defaultLabel = document.createElement('div');
        defaultLabel.style.cssText = 'font-size: 12px; color: #666; margin-bottom: 4px; font-weight: bold;';
        defaultLabel.textContent = '默认档位 (无公式命中 / 变量未上报时)';
        defaultSection.appendChild(defaultLabel);
        var defaultCell = self.createOnlySelect({ options: speedOptions },
            function () { return prop.defaultSpeed; },
            function (val) { prop.defaultSpeed = val.key; self.autoSave(); });
        defaultCell.root.style.cssText = 'width: 100%;';
        defaultSection.appendChild(defaultCell.root);
        cardContainer.appendChild(defaultSection);
    });
    refreshConditionTable();

    // 清空
    var btnClear = container.querySelector('div.rcui-btn.btnFlowClear');
    if (btnClear) {
        btnClear.addEventListener('click', mxUtils.bind(this, function () {
            self.editorUi.confirm('确定要清空多变量公式配置吗？', mxUtils.bind(self, function () {
                prop.variables = [{ name: 'X1', virvarId: null }];
                prop.cons = [{ label: '停止', formula: '', val: 0 }];
                prop.defaultSpeed = 0;
                self.autoSave();
                refreshConditionTable();
            }));
        }));
    }
};

CustomDynamicDataPanel.prototype.initMultiVarStatePanel = function () {
    const self = this;
    const ui = this.editorUi;
    const graph = ui.editor.graph;
    const prop = this.prop;
    const container = this.container;
    const ss = ui.getSelectionState();

    // 将自动保存方法保存到 format 对象
    this.format.autoSaveDynamicData = mxUtils.bind(this, this.autoSave);

    // 确保 logicMode 字段存在
    if (prop.logicMode === undefined) prop.logicMode = false;

    // 逻辑模式：初始化 variables 数组
    if (prop.logicMode && !Array.isArray(prop.variables)) {
        prop.variables = [];
    }

    // 同步 virvarIds 数组（收集所有行的 virvarId）
    const syncVirvarIds = function () {
        if (prop.logicMode) {
            // 逻辑模式：从 variables 中收集
            prop.virvarIds = (prop.variables || [])
                .map(function (v) { return v.virvarId; })
                .filter(function (id) { return id && id !== '' && id !== 'null'; });
        } else {
            prop.virvarIds = (prop.cons || [])
                .map(function (c) { return c.virvarId; })
                .filter(function (id) { return id && id !== '' && id !== 'null'; });
        }
    };
    syncVirvarIds();

    const cotOptions = [
        { key: 0, title: '等于' },
        { key: 1, title: '不等于' },
        { key: 2, title: '小于等于' },
        { key: 3, title: '介于之间' },
        { key: 4, title: '大于等于' },
        { key: 5, title: '外包含' },
        { key: 6, title: '不外包含' },
        { key: 7, title: '内包含' },
        { key: 8, title: '不包含' },
    ];

    // ── 标题行 + 清空按钮 ──
    const headerDiv = document.createElement('div');
    headerDiv.className = 'rcui-dynamic-data-panel-row';
    headerDiv.innerHTML = `
        <div class="rcui-dynamic-data-panel-row-title">多变量状态</div>
        <div class="rcui-dynamic-data-panel-row-after">
            <div class="rcui-btn-group">
                <div class="rcui-btn rcui-btn-primary rcui-btn-sm btnMultiVarClear" title="清除已设置内容">清空</div>
            </div>
        </div>
    `;
    container.appendChild(headerDiv);

    // ── 模式切换开关 ──
    const modeSection = document.createElement('div');
    modeSection.style.cssText = 'display: flex; align-items: center; padding: 6px 10px; margin-bottom: 4px; border-bottom: 1px dashed #e8e8e8;';

    var modeLabelCondition = document.createElement('span');
    modeLabelCondition.style.cssText = 'font-size: 11px; cursor: pointer; color: ' + (!prop.logicMode ? '#722ed1' : '#999') + '; font-weight: ' + (!prop.logicMode ? 'bold' : 'normal') + ';';
    modeLabelCondition.textContent = '条件匹配';

    var modeSwitch = document.createElement('label');
    modeSwitch.style.cssText = 'position: relative; display: inline-block; width: 32px; height: 16px; margin: 0 8px; vertical-align: middle; flex-shrink: 0;';
    var modeCheckbox = document.createElement('input');
    modeCheckbox.type = 'checkbox';
    modeCheckbox.checked = !!prop.logicMode;
    modeCheckbox.style.cssText = 'opacity: 0; width: 0; height: 0;';
    var modeSlider = document.createElement('span');
    modeSlider.style.cssText = 'position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: ' + (prop.logicMode ? '#fa8c16' : '#ccc') + '; transition: .3s; border-radius: 16px;';
    modeSlider.innerHTML = '<span style="position: absolute; height: 12px; width: 12px; left: ' + (prop.logicMode ? '18px' : '2px') + '; bottom: 2px; background-color: white; transition: .3s; border-radius: 50%;"></span>';

    var modeLabelLogic = document.createElement('span');
    modeLabelLogic.style.cssText = 'font-size: 11px; cursor: pointer; color: ' + (prop.logicMode ? '#fa8c16' : '#999') + '; font-weight: ' + (prop.logicMode ? 'bold' : 'normal') + ';';
    modeLabelLogic.textContent = '逻辑条件';

    // 模式切换处理函数
    var switchToMode = function (isLogic) {
        prop.logicMode = isLogic;
        modeCheckbox.checked = isLogic;
        modeSlider.style.backgroundColor = isLogic ? '#fa8c16' : '#ccc';
        modeSlider.querySelector('span').style.left = isLogic ? '18px' : '2px';
        modeLabelCondition.style.color = !isLogic ? '#722ed1' : '#999';
        modeLabelCondition.style.fontWeight = !isLogic ? 'bold' : 'normal';
        modeLabelLogic.style.color = isLogic ? '#fa8c16' : '#999';
        modeLabelLogic.style.fontWeight = isLogic ? 'bold' : 'normal';
    };

    var handleModeSwitch = function (isLogic) {
        if (isLogic === prop.logicMode) return;
        if (isLogic) {
            // 条件匹配 → 逻辑条件：重置为干净的逻辑模式结构
            if (!Array.isArray(prop.variables) || prop.variables.length === 0) {
                prop.variables = [{ name: 'X1', virvarId: null }];
            }
            prop.cons = [{ label: '', formula: '', val: null }];
        } else {
            // 逻辑条件 → 条件匹配：重置为条件匹配结构
            delete prop.variables;
            prop.cons = [{ virvarId: null, cot: 0, min: 0, max: null, val: null }];
        }
        switchToMode(isLogic);
        syncVirvarIds();
        self.autoSave();
        refreshConditionTable();
    };

    modeLabelCondition.addEventListener('click', function () {
        handleModeSwitch(false);
    });

    modeLabelLogic.addEventListener('click', function () {
        handleModeSwitch(true);
    });

    modeCheckbox.addEventListener('change', function () {
        handleModeSwitch(modeCheckbox.checked);
    });

    modeSwitch.appendChild(modeCheckbox);
    modeSwitch.appendChild(modeSlider);
    modeSection.appendChild(modeLabelCondition);
    modeSection.appendChild(modeSwitch);
    modeSection.appendChild(modeLabelLogic);
    container.appendChild(modeSection);

    // ── 默认图片上传 ──
    const defaultImgSection = document.createElement('div');
    defaultImgSection.style.cssText = 'padding: 5px 10px; margin-bottom: 8px; border-bottom: 1px dashed #e8e8e8;';

    const defaultImgLabel = document.createElement('div');
    defaultImgLabel.style.cssText = 'font-size: 12px; color: #666; margin-bottom: 6px; font-weight: bold;';
    defaultImgLabel.textContent = '默认图片 (无匹配状态时显示)';
    defaultImgSection.appendChild(defaultImgLabel);

    const defaultImgCell = this.createOnlyPicture({
        width: 60,
        height: 60,
        small: false,
        title: '选择默认图片',
    }, mxUtils.bind(this, function () {
        if (ss.cells && ss.cells.length > 0) {
            let cs = graph.getCellStyle(ss.cells[0]);
            return mxUtils.getValue(cs, 'imgUrl', '');
        }
        return '';
    }), mxUtils.bind(this, function (val) {
        if (ss.cells && ss.cells.length > 0) {
            graph.getModel().beginUpdate();
            try {
                graph.setCellStyles('imgUrl', val || '', ss.cells);
                if (val) {
                    var img = new Image();
                    img.onload = function () {
                        var nw = this.naturalWidth;
                        var nh = this.naturalHeight;
                        var maxSize = 200;
                        if (nw > maxSize || nh > maxSize) {
                            var ratio = Math.min(maxSize / nw, maxSize / nh);
                            nw = Math.round(nw * ratio);
                            nh = Math.round(nh * ratio);
                        }
                        for (var i = 0; i < ss.cells.length; i++) {
                            var cell = ss.cells[i];
                            var geo = graph.getCellGeometry(cell);
                            if (geo) {
                                geo = geo.clone();
                                geo.width = nw;
                                geo.height = nh;
                                graph.getModel().setGeometry(cell, geo);
                            }
                        }
                    };
                    img.src = val;
                }
            } finally {
                graph.getModel().endUpdate();
            }
        }
    }));
    defaultImgSection.appendChild(defaultImgCell.root);
    container.appendChild(defaultImgSection);

    // ── 多变量下发：默认状态（无匹配时）下发动作 ──
    if (prop.dpropKey === 'multiVarWriteValues') {
        var defaultWriteSection = document.createElement('div');
        defaultWriteSection.style.cssText = 'margin-top:10px;';
        var defaultWriteHeader = document.createElement('div');
        defaultWriteHeader.style.cssText = 'font-weight:bold;color:#444;margin-bottom:4px;';
        defaultWriteHeader.innerText = '默认状态下发（无匹配时点击生效）：';
        defaultWriteSection.appendChild(defaultWriteHeader);
        defaultWriteSection.appendChild(buildWriteActionsBlock(
            prop.defaultWrites || (prop.defaultWrites = []),
            function () { return prop.defaultWriteConfirm; },
            function (v) { prop.defaultWriteConfirm = v; },
            self
        ));
        container.appendChild(defaultWriteSection);
    }

    // ── 条件卡片区域 ──
    const cardContainer = document.createElement('div');
    cardContainer.style.cssText = 'padding: 0 6px;';
    container.appendChild(cardContainer);

    // ============================================================
    // 刷新条件卡片
    // ============================================================
    var refreshConditionTable = mxUtils.bind(this, function () {
        cardContainer.innerHTML = '';

        if (prop.logicMode) {
            // ────────────────────────────────────────────────
            // 逻辑条件模式：变量绑定区 + 公式卡片
            // ────────────────────────────────────────────────

            // ── 变量绑定区 ──
            var varSection = document.createElement('div');
            varSection.style.cssText = 'padding: 0 4px; margin-bottom: 8px;';

            var varLabel = document.createElement('div');
            varLabel.style.cssText = 'font-size: 12px; color: #fa8c16; margin-bottom: 6px; font-weight: bold;';
            varLabel.textContent = '变量绑定 (公式中用 X1, X2... 引用)';
            varSection.appendChild(varLabel);

            var varListDiv = document.createElement('div');
            varSection.appendChild(varListDiv);

            // 渲染单个变量行
            var renderVarRow = mxUtils.bind(this, function (variable, index) {
                var row = document.createElement('div');
                row.style.cssText = 'display: flex; align-items: center; margin-bottom: 6px; gap: 4px;';

                var nameLabel = document.createElement('span');
                nameLabel.style.cssText = 'font-size: 12px; font-weight: bold; color: #722ed1; min-width: 24px; text-align: center; flex-shrink: 0;';
                nameLabel.textContent = variable.name;
                row.appendChild(nameLabel);

                var virvarCell = this.createOnlyChooseVirvarCell(
                    {
                        placeholder: '选择变量',
                        getPropRegexFunction: mxUtils.bind(this, function () { return variable.regexFunction || ''; })
                    },
                    mxUtils.bind(this, function () {
                        return variable.virvarId || '';
                    }),
                    mxUtils.bind(this, function (virvarId, virvar, regexFunction) {
                        // 清除之前的变量信息，更新变量地址、uuid 等信息
                        delete variable.pointId;
                        delete variable.address;
                        delete variable.sxDeviceId;
                        delete variable.deviceId;
                        delete variable.dwkey;

                        if (virvarId !== undefined && virvarId !== null) {
                            variable.virvarId = virvarId;
                        }
                        if (virvar) {
                            variable.pointId = virvar.pointId || null;
                            variable.address = virvar.address || null;
                            variable.sxDeviceId = virvar.sxDeviceId || virvar.deviceId || null;
                            variable.deviceId = virvar.sxDeviceId || virvar.deviceId || null;
                            variable.dwkey = virvar.dwkey || null;
                        }
                        if (regexFunction !== undefined) {
                            variable.regexFunction = regexFunction;
                        }
                        syncVirvarIds();
                        self.autoSave();
                    })
                );
                var virvarWrapper = document.createElement('div');
                virvarWrapper.style.cssText = 'flex: 1; min-width: 0;';
                virvarWrapper.appendChild(virvarCell.root);
                row.appendChild(virvarWrapper);

                // 删除按钮
                if (prop.variables.length > 1) {
                    var delBtn = document.createElement('div');
                    delBtn.className = 'rcui-btn rcui-btn-sm';
                    delBtn.style.cssText = 'cursor: pointer; color: #ff4d4f; font-size: 12px; padding: 2px 6px; flex-shrink: 0; border: 1px solid #d9d9d9; border-radius: 4px;';
                    delBtn.textContent = '删除';
                    delBtn.addEventListener('click', mxUtils.bind(this, function () {
                        prop.variables.splice(index, 1);
                        renderVarList();
                        syncVirvarIds();
                        self.autoSave();
                    }));
                    row.appendChild(delBtn);
                }

                return row;
            });

            var renderVarList = mxUtils.bind(this, function () {
                varListDiv.innerHTML = '';
                if (!prop.variables || prop.variables.length === 0) {
                    varListDiv.innerHTML = '<div style="font-size:11px;color:#999;padding:4px 0;">暂无变量，点击下方添加</div>';
                    return;
                }
                for (var i = 0; i < prop.variables.length; i++) {
                    varListDiv.appendChild(renderVarRow(prop.variables[i], i));
                }
            });
            renderVarList();

            cardContainer.appendChild(varSection);

            // 添加变量按钮
            var addVarBtn = document.createElement('div');
            addVarBtn.className = 'rcui-btn rcui-btn-sm rcui-btn-primary';
            addVarBtn.style.cssText = 'width: 100%; box-sizing: border-box; justify-content: center; margin-bottom: 10px;';
            addVarBtn.textContent = '+ 添加变量';
            addVarBtn.addEventListener('click', mxUtils.bind(this, function () {
                if (!Array.isArray(prop.variables)) prop.variables = [];
                var nextIndex = prop.variables.length + 1;
                prop.variables.push({ name: 'X' + nextIndex, virvarId: null });
                renderVarList();
                syncVirvarIds();
                self.autoSave();
            }));
            cardContainer.appendChild(addVarBtn);

            // ── 公式状态卡片列表 ──
            var formulaHint = document.createElement('div');
            formulaHint.style.cssText = 'font-size: 10px; color: #999; margin-bottom: 6px; line-height: 1.4; padding: 0 4px;';
            formulaHint.innerHTML = '示例: X1>50 && X2<50 &nbsp;|&nbsp; X1==0 || X3>=10 &nbsp;|&nbsp; (X1+X2)>100';
            cardContainer.appendChild(formulaHint);

            if (!prop.cons || prop.cons.length === 0) {
                var emptyTip = document.createElement('div');
                emptyTip.style.cssText = 'text-align: center; padding: 15px; color: #999; font-size: 12px;';
                emptyTip.textContent = '暂无状态条件，请点击下方按钮添加';
                cardContainer.appendChild(emptyTip);
            } else {
                for (let i = 0; i < prop.cons.length; i++) {
                    var card = document.createElement('div');
                    if (prop.dpropKey === 'multiVarWriteValues') {
                        // 多变量下发：每个状态用独立配色 + 徽标 + 阴影，突出层级与不同状态
                        var _MVW_COLORS = ['#1890ff', '#52c41a', '#fa8c16', '#722ed1', '#13c2c2', '#eb2f96'];
                        var _mvwAccent = _MVW_COLORS[i % _MVW_COLORS.length];
                        card.style.cssText = 'position:relative;background:#fff;border:1px solid #e3e3e3;border-left:4px solid ' + _mvwAccent + ';border-radius:6px;padding:8px 10px 10px;margin:0 0 10px 0;box-shadow:0 1px 4px rgba(0,0,0,0.07);';
                        var _mvwBadge = document.createElement('div');
                        _mvwBadge.style.cssText = 'display:inline-flex;align-items:center;font-size:11px;font-weight:600;color:#fff;background:' + _mvwAccent + ';padding:2px 9px;border-radius:10px;margin-bottom:6px;letter-spacing:0.5px;';
                        _mvwBadge.textContent = '状态' + (i + 1);
                        card.appendChild(_mvwBadge);
                    } else {
                        card.style.cssText = 'border: 1px solid #e8e8e8; border-radius: 4px; padding: 8px; margin-bottom: 8px; background: #fafafa;';
                    }

                    // ── 状态名称 + 删除按钮 ──
                    var row1 = document.createElement('div');
                    row1.style.cssText = 'display: flex; align-items: center; gap: 6px; margin-bottom: 6px;';

                    var labelTag = document.createElement('span');
                    labelTag.style.cssText = 'font-size: 12px; color: #666; white-space: nowrap; flex-shrink: 0;';
                    labelTag.textContent = '状态名称';
                    row1.appendChild(labelTag);

                    var labelCell = this.createOnlyInput({
                        type: 'text',
                        textAlign: 'left',
                        required: false,
                    }, mxUtils.bind(this, function () {
                        return prop.cons[i].label || ('状态' + (i + 1));
                    }), mxUtils.bind(this, function (val) {
                        prop.cons[i].label = val;
                        self.autoSave();
                    }));
                    labelCell.root.style.cssText = 'flex: 1; min-width: 0;';
                    row1.appendChild(labelCell.root);

                    var delBtn = document.createElement('div');
                    delBtn.className = 'rcui-btn rcui-btn-sm rcui-btn-primary';
                    delBtn.style.cssText = 'width: 24px; height: 24px; padding: 0; display: flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: pointer;';
                    delBtn.innerHTML = '<i class="rcui-icon rcui-icon-delete"></i>';
                    delBtn.title = '删除';
                    mxEvent.addListener(delBtn, 'click', mxUtils.bind(this, function (idx) {
                        return function () {
                            self.editorUi.confirm('确定要删除该状态吗？', mxUtils.bind(self, function () {
                                prop.cons.splice(idx, 1);
                                self.autoSave();
                                refreshConditionTable();
                            }));
                        };
                    })(i));
                    row1.appendChild(delBtn);
                    card.appendChild(row1);

                    // ── 公式输入 ──
                    var formulaLabel = document.createElement('div');
                    formulaLabel.style.cssText = 'font-size: 11px; color: #888; margin-bottom: 2px;';
                    formulaLabel.textContent = '条件公式 (结果为真时显示下方图片)';
                    card.appendChild(formulaLabel);

                    var formulaTextarea = document.createElement('textarea');
                    formulaTextarea.className = 'rcui-input';
                    formulaTextarea.value = prop.cons[i].formula || '';
                    formulaTextarea.placeholder = '例如: X1>50 && X2<50';
                    formulaTextarea.style.cssText = 'width: 100%; min-height: 40px; resize: vertical; box-sizing: border-box; font-size: 12px; font-family: monospace; padding: 4px 8px; border: 1px solid #d9d9d9; border-radius: 4px; margin-bottom: 6px;';
                    formulaTextarea.setAttribute('data-idx', i);
                    formulaTextarea.addEventListener('input', mxUtils.bind(this, function (evt) {
                        var idx = parseInt(evt.target.getAttribute('data-idx'));
                        prop.cons[idx].formula = evt.target.value;
                        self.autoSave();
                    }));
                    card.appendChild(formulaTextarea);

                    // ── 状态显示：图片 / 文字 切换（支持 GIF）──
                    if (!prop.cons[i].valType) prop.cons[i].valType = 'image';
                    card.appendChild(buildValTypeRow(prop.cons[i], self));

                    // ── 多变量下发：该状态下发动作 ──
                    if (prop.dpropKey === 'multiVarWriteValues') {
                        card.appendChild(buildWriteActionsBlock(prop.cons[i].writes || (prop.cons[i].writes = []), function () { return prop.cons[i].writeConfirm; }, function (v) { prop.cons[i].writeConfirm = v; }, self));
                    }

                    cardContainer.appendChild(card);
                }
            }
        } else {
            // ────────────────────────────────────────────────
            // 条件匹配模式卡片（原有逻辑）
            // ────────────────────────────────────────────────
            if (!prop.cons || prop.cons.length === 0) {
                var emptyTip = document.createElement('div');
                emptyTip.style.cssText = 'text-align: center; padding: 15px; color: #999; font-size: 12px;';
                emptyTip.textContent = '暂无控制条件，请点击下方按钮添加';
                cardContainer.appendChild(emptyTip);
            } else {
                for (let i = 0; i < prop.cons.length; i++) {
                    var card = document.createElement('div');
                    if (prop.dpropKey === 'multiVarWriteValues') {
                        // 多变量下发：每个状态用独立配色 + 徽标 + 阴影，突出层级与不同状态
                        var _MVW_COLORS = ['#1890ff', '#52c41a', '#fa8c16', '#722ed1', '#13c2c2', '#eb2f96'];
                        var _mvwAccent = _MVW_COLORS[i % _MVW_COLORS.length];
                        card.style.cssText = 'position:relative;background:#fff;border:1px solid #e3e3e3;border-left:4px solid ' + _mvwAccent + ';border-radius:6px;padding:8px 10px 10px;margin:0 0 10px 0;box-shadow:0 1px 4px rgba(0,0,0,0.07);';
                        var _mvwBadge = document.createElement('div');
                        _mvwBadge.style.cssText = 'display:inline-flex;align-items:center;font-size:11px;font-weight:600;color:#fff;background:' + _mvwAccent + ';padding:2px 9px;border-radius:10px;margin-bottom:6px;letter-spacing:0.5px;';
                        _mvwBadge.textContent = '状态' + (i + 1);
                        card.appendChild(_mvwBadge);
                    } else {
                        card.style.cssText = 'border: 1px solid #e8e8e8; border-radius: 4px; padding: 8px; margin-bottom: 8px; background: #fafafa;';
                    }

                    // ── 第一行：状态名称 + 删除按钮 ──
                    var row1 = document.createElement('div');
                    row1.style.cssText = 'display: flex; align-items: center; gap: 6px; margin-bottom: 6px;';

                    var labelTag = document.createElement('span');
                    labelTag.style.cssText = 'font-size: 12px; color: #666; white-space: nowrap; flex-shrink: 0;';
                    labelTag.textContent = '状态名称';
                    row1.appendChild(labelTag);

                    var labelCell = this.createOnlyInput({
                        type: 'text',
                        textAlign: 'left',
                        required: false,
                    }, mxUtils.bind(this, function () {
                        return prop.cons[i].label || ('状态' + (i + 1));
                    }), mxUtils.bind(this, function (val) {
                        prop.cons[i].label = val;
                        syncVirvarIds();
                        self.autoSave();
                    }));
                    labelCell.root.style.cssText = 'flex: 1; min-width: 0;';
                    row1.appendChild(labelCell.root);

                    var delBtn = document.createElement('div');
                    delBtn.className = 'rcui-btn rcui-btn-sm rcui-btn-primary';
                    delBtn.style.cssText = 'width: 24px; height: 24px; padding: 0; display: flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: pointer;';
                    delBtn.innerHTML = '<i class="rcui-icon rcui-icon-delete"></i>';
                    delBtn.title = '删除';
                    mxEvent.addListener(delBtn, 'click', mxUtils.bind(this, function (idx) {
                        return function () {
                            self.editorUi.confirm('确定要删除该条件吗？', mxUtils.bind(self, function () {
                                prop.cons.splice(idx, 1);
                                syncVirvarIds();
                                self.autoSave();
                                refreshConditionTable();
                            }));
                        };
                    })(i));
                    row1.appendChild(delBtn);

                    card.appendChild(row1);

                    // ── 第二行：绑定变量选择器 ──
                    var row2Label = document.createElement('div');
                    row2Label.style.cssText = 'font-size: 11px; color: #888; margin-bottom: 2px;';
                    row2Label.textContent = '绑定变量';
                    card.appendChild(row2Label);

                    var virvarCell = this.createOnlyChooseVirvarCell({
                        placeholder: '选择变量',
                        getPropRegexFunction: mxUtils.bind(this, function () { return prop.cons[i].regexFunction || ''; })
                    }, mxUtils.bind(this, function () {
                        return prop.cons[i].virvarId;
                    }), mxUtils.bind(this, function (virvarId, virvar, regexFunction) {
                        const con = prop.cons[i];
                        // 清除之前的变量信息，更新变量地址、uuid 等信息
                        delete con.pointId;
                        delete con.address;
                        delete con.sxDeviceId;
                        delete con.deviceId;
                        delete con.dwkey;

                        if (virvarId !== undefined && virvarId !== null) {
                            con.virvarId = virvarId;
                        }
                        if (virvar) {
                            con.pointId = virvar.pointId || null;
                            con.address = virvar.address || null;
                            con.sxDeviceId = virvar.sxDeviceId || virvar.deviceId || null;
                            con.deviceId = virvar.sxDeviceId || virvar.deviceId || null;
                            con.dwkey = virvar.dwkey || null;
                        }
                        if (regexFunction !== undefined) {
                            con.regexFunction = regexFunction;
                        }
                        syncVirvarIds();
                        self.autoSave();
                    }));
                    virvarCell.root.style.width = '100%';
                    virvarCell.root.style.marginBottom = '6px';
                    card.appendChild(virvarCell.root);

                    // ── 第三行：比较方式 + 比较值 ──
                    var row3 = document.createElement('div');
                    row3.style.cssText = 'display: flex; align-items: flex-start; gap: 6px; margin-bottom: 6px;';

                    var cotWrap = document.createElement('div');
                    cotWrap.style.cssText = 'display: flex; flex-direction: column; flex: 1; min-width: 0;';

                    var cotLabel = document.createElement('div');
                    cotLabel.style.cssText = 'font-size: 11px; color: #888; margin-bottom: 2px;';
                    cotLabel.textContent = '比较方式';
                    cotWrap.appendChild(cotLabel);

                    var cotCell = this.createOnlySelect({
                        options: cotOptions,
                    }, mxUtils.bind(this, function () {
                        return prop.cons[i].cot;
                    }), mxUtils.bind(this, function (val) {
                        prop.cons[i].cot = val.key;
                        syncVirvarIds();
                        self.autoSave();
                        if (val.key === 3 || val.key === 8) {
                            refreshConditionTable();
                        }
                    }));
                    cotCell.root.style.cssText = 'width: 100%;';
                    cotWrap.appendChild(cotCell.root);
                    row3.appendChild(cotWrap);

                    var showMax = (prop.cons[i].cot === 3 || prop.cons[i].cot === 8);
                    var minWrap = document.createElement('div');
                    minWrap.style.cssText = 'display: flex; flex-direction: column; flex: 1; min-width: 0;';

                    var minLabel = document.createElement('div');
                    minLabel.style.cssText = 'font-size: 11px; color: #888; margin-bottom: 2px;';
                    minLabel.textContent = showMax ? '最小值' : '比较值';
                    minWrap.appendChild(minLabel);

                    var minCell = this.createOnlyInput({
                        type: 'text',
                        textAlign: 'center',
                        required: false,
                    }, mxUtils.bind(this, function () {
                        return prop.cons[i].min;
                    }), mxUtils.bind(this, function (val) {
                        prop.cons[i].min = val;
                        syncVirvarIds();
                        self.autoSave();
                    }));
                    minCell.root.style.cssText = 'width: 100%;';
                    minWrap.appendChild(minCell.root);

                    if (showMax) {
                        var maxCell = this.createOnlyInput({
                            type: 'text',
                            textAlign: 'center',
                            required: false,
                            placeholder: '最大值',
                        }, mxUtils.bind(this, function () {
                            return prop.cons[i].max;
                        }), mxUtils.bind(this, function (val) {
                            prop.cons[i].max = val;
                            syncVirvarIds();
                            self.autoSave();
                        }));
                        maxCell.root.style.cssText = 'width: 100%; margin-top: 4px;';
                        minWrap.appendChild(maxCell.root);
                    }

                    row3.appendChild(minWrap);
                    card.appendChild(row3);

                    // ── 第四行：状态显示（图片 / 文字 切换，支持 GIF）──
                    if (!prop.cons[i].valType) prop.cons[i].valType = 'image';
                    card.appendChild(buildValTypeRow(prop.cons[i], self));

                    // ── 多变量下发：该状态下发动作 ──
                    if (prop.dpropKey === 'multiVarWriteValues') {
                        card.appendChild(buildWriteActionsBlock(prop.cons[i].writes || (prop.cons[i].writes = []), function () { return prop.cons[i].writeConfirm; }, function (v) { prop.cons[i].writeConfirm = v; }, self));
                    }

                    cardContainer.appendChild(card);
                }
            }
        }

        // ── 新增条件按钮 ──
        var addBtn = document.createElement('div');
        addBtn.className = 'rcui-btn rcui-btn-primary rcui-btn-sm';
        addBtn.style.cssText = 'width: 100%; box-sizing: border-box; justify-content: center; margin: 8px 0;';
        addBtn.innerHTML = '<i class="rcui-icon rcui-icon-addition"></i> 新增控制条件';
        mxEvent.addListener(addBtn, 'click', mxUtils.bind(this, function () {
            if (!prop.cons) prop.cons = [];
            if (prop.logicMode) {
                // 逻辑条件模式：新增时默认图片类型
                prop.cons.push({ label: '', formula: '', val: null, valType: 'image', textStyle: { fontSize: 16, color: '#333333' }, writes: [], writeConfirm: false });
            } else {
                // 条件匹配模式：新增时默认图片类型
                prop.cons.push({ virvarId: null, cot: 0, min: 0, max: null, val: null, valType: 'image', textStyle: { fontSize: 16, color: '#333333' }, writes: [], writeConfirm: false });
            }
            syncVirvarIds();
            self.autoSave();
            refreshConditionTable();
        }));
        cardContainer.appendChild(addBtn);
    });

    refreshConditionTable();

    // ── 清空按钮逻辑 ──
    var btnClear = container.querySelector('div.btnMultiVarClear');
    if (btnClear) {
        mxEvent.addListener(btnClear, 'click', mxUtils.bind(this, function () {
            this.editorUi.confirm('确定要清空多变量状态配置吗？', mxUtils.bind(this, function () {
                if (prop.logicMode) {
                    prop.variables = [{ name: 'X1', virvarId: null }];
                    // 清空时保留新字段结构，确保 UI 初始化正常
                    prop.cons = [{ label: '', formula: '', val: null, valType: 'image', textStyle: { fontSize: 16, color: '#333333' } }];
                } else {
                    prop.cons = [{ virvarId: null, cot: 0, min: 0, max: null, val: null, valType: 'image', textStyle: { fontSize: 16, color: '#333333' } }];
                }
                prop.virvarIds = [];

                if (ss.cells && ss.cells.length > 0) {
                    graph.getModel().beginUpdate();
                    try {
                        graph.setCellStyles('multiVarStateImageValues', '', ss.cells);
                        graph.setCellStyles('stateImage', '', ss.cells);
                        // 同步清除文字状态样式，避免残留显示
                        graph.setCellStyles('stateText', '', ss.cells);
                        graph.setCellStyles('stateFontSize', '', ss.cells);
                        graph.setCellStyles('stateFontColor', '', ss.cells);
                    } finally {
                        graph.getModel().endUpdate();
                    }
                }

                container.innerHTML = '';
                this.initMultiVarStatePanel();
            }));
        }));
    }
};


// =============================================
// 初始化多变量文本配置面板 (全宽垂直弹性布局，解决内嵌表格造成的样式重叠乱码)
// =============================================
CustomDynamicDataPanel.prototype.initTextMonitorPanel = function () {
    const prop = this.prop;
    const graph = this.editorUi.editor.graph;
    const ss = this.editorUi.getSelectionState();
    const cell = ss.cells && ss.cells.length > 0 ? ss.cells[0] : null;
    
    // 安全初始化 variables 数组与 virvarIds 数组
    if (!Array.isArray(prop.variables)) {
        prop.variables = [];
        if (Array.isArray(prop.virvarIds) && prop.virvarIds.length > 0) {
            prop.variables = prop.virvarIds.map(id => {
                const item = this.virvarList.find(v => v.id === id);
                return {
                    id: id,
                    name: item ? (item.name || item.id) : id,
                    alias: ''
                };
            });
        }
    }
    if (!Array.isArray(prop.virvarIds)) {
        prop.virvarIds = prop.variables.map(v => v.id);
    }
    
    // 【新增】安全初始化 virvarId 主键，取选中点位列表中的第一个 ID，与其它单点位组件保持一致
    if (prop.virvarId === undefined || prop.virvarId === null) {
        prop.virvarId = prop.virvarIds.length > 0 ? prop.virvarIds[0] : null;
    }

    // 【新增】安全初始化主题与自定义样式字段
    if (prop.themeMode === undefined || prop.themeMode === null) {
        prop.themeMode = 'normal';
    }
    if (prop.nameFontSize === undefined || prop.nameFontSize === null) {
        prop.nameFontSize = 12;
    }
    if (prop.lineSpacing === undefined || prop.lineSpacing === null) {
        prop.lineSpacing = 2;
    }
    if (prop.nameColor === undefined || prop.nameColor === null) {
        prop.nameColor = '';
    }
    if (prop.valueFontSize === undefined || prop.valueFontSize === null) {
        prop.valueFontSize = 12;
    }
    if (prop.valueColor === undefined || prop.valueColor === null) {
        prop.valueColor = '';
    }
    if (prop.borderColor === undefined || prop.borderColor === null) {
        prop.borderColor = '';
    }

    // HTML 安全转义函数，防范 XSS 注入到 mxGraph 的 HTML 标签中
    const escapeHtml = (str) => {
        if (typeof str !== 'string') return '';
        return str.replace(/&/g, '&amp;')
                  .replace(/</g, '&lt;')
                  .replace(/>/g, '&gt;')
                  .replace(/"/g, '&quot;')
                  .replace(/'/g, '&#039;');
    };

    // 更新画布中的 Cell 占位显示文本 (设计态)
    const updateGraphCellLabel = () => {
        const graph = this.editorUi.editor.graph;
        const ss = this.editorUi.getSelectionState();
        if (ss.cells && ss.cells.length > 0) {
            const cell = ss.cells[0];
            
            const mode = prop.themeMode || 'normal';
            const nameSize = prop.nameFontSize || 12;
            const valueSize = prop.valueFontSize || 12;
            const spacing = prop.lineSpacing !== undefined ? prop.lineSpacing : 2;

            const htmlRows = prop.variables.map((v, index) => {
                const displayName = escapeHtml(v.alias || v.name || v.id);

                // 根据主题模式动态控制前景色样式
                // 普通模式下，若未配置颜色，则不加内联 color 属性以完美继承外层文字前景色 (实现与一开始的白字效果一样)
                let nameStyleStr = `font-size: ${nameSize}px; font-family: inherit; font-weight: normal; line-height: 1; white-space: nowrap;`;
                if (prop.nameColor) {
                    nameStyleStr += ` color: ${prop.nameColor};`;
                } else if (mode === 'dark') {
                    nameStyleStr += ` color: #00a2ff;`;
                }

                let valueStyleStr = `font-size: ${valueSize}px; font-family: inherit; font-weight: normal; line-height: 1; white-space: nowrap; text-align: right;`;
                if (prop.valueColor) {
                    valueStyleStr += ` color: ${prop.valueColor};`;
                } else if (mode === 'dark') {
                    valueStyleStr += ` color: #ffffff;`;
                }

                // 精准设置行间距
                const rowMarginStr = index > 0 ? `padding-top: ${spacing}px !important;` : `padding-top: 0 !important;`;

                const unitSize = prop.unitFontSize !== undefined ? prop.unitFontSize : 10;
                const unitColor = prop.unitColor || '#aaaaaa';
                const unitStyleStr = `font-size: ${unitSize}px; color: ${unitColor}; font-family: inherit; font-weight: normal;`;
                const unitStr = v.unit ? `<span style="${unitStyleStr}"> ${escapeHtml(v.unit)}</span>` : '';
                // 弃用 CSS Table（因为在宽度被缩放时会将内容直接截断）。改用极致的 Flex 布局：
                // 1. 父容器为 Flex Column，强行继承外宽。
                // 2. 左侧名称占用 `flex: 1 1 0%`，并在宽度不足时自动截断显示为省略号 (`text-overflow: ellipsis`)。
                // 3. 右侧数值占用 `flex: 0 0 auto`，永远保持完整可见，永远贴紧右边缘。
                return `<div style="display: flex !important; flex-direction: row !important; justify-content: space-between !important; align-items: center !important; width: 100% !important; box-sizing: border-box !important; padding: 0 !important; ${rowMarginStr}">` +
                       `<div style="flex: 1 1 0% !important; text-align: left !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; padding-right: 4px !important;"><span style="${nameStyleStr}">${displayName}:</span></div>` +
                       `<div style="flex: 0 0 auto !important; text-align: right !important; white-space: nowrap !important;"><span style="${valueStyleStr}">0.00</span>${unitStr}</div>` +
                       `</div>`;
            }).join('');

            // 【优化】采用 Flex Column 结构，增加 box-sizing: border-box 并添加 10px 内边距
            const displayContent = `<div style="display: flex !important; flex-direction: column !important; align-items: stretch !important; width: 100% !important; box-sizing: border-box !important; height: auto !important; border: none !important; margin: 0 !important; padding: 10px !important; overflow: hidden !important;">${htmlRows}</div>`;

            graph.getModel().beginUpdate();
            try {
                graph.model.setValue(cell, displayContent);
                // 确保 cell 样式包含 html=1，并同步强力注入顶格对齐与居中对齐样式，
                // 同时将 overflow 设为 fill，强制 label 内部容器宽度扩展至 100% 单元格宽度，解决两端对齐无法贴紧右边框的问题。
                graph.setCellStyles('html', '1', [cell]);
                graph.setCellStyles('verticalAlign', 'top', [cell]);
                graph.setCellStyles('align', 'center', [cell]);
                graph.setCellStyles('overflow', 'fill', [cell]);

                // 【优化】自适应高度计算：精准计算单行高度与行距，并加入 mxGraph 内置的 padding (spacing) 避免内容被截断
                const cellStyle = graph.getCellStyle(cell) || {};
                const spacingTop = parseInt(cellStyle['spacingTop'] || cellStyle['spacing'] || 0) || 0;
                const spacingBottom = parseInt(cellStyle['spacingBottom'] || cellStyle['spacing'] || 0) || 0;
                const paddingTopBottom = spacingTop + spacingBottom;

                const lineCount = prop.variables.length;
                let calculatedHeight = 20;
                if (lineCount > 0) {
                    const maxFontSize = Math.max(nameSize, valueSize);
                    // 1 倍行高的单行高度 (由于设置了 line-height: 1)
                    const perLineHeight = maxFontSize;
                    // 总高度 = 行数 * 单行高度 + (行数 - 1) * 行间距 + 上下 Padding + 16px (mxGraph 内置 padding 与边界缓冲，防止末行被裁切)
                    calculatedHeight = Math.max(30, Math.round(lineCount * perLineHeight + (lineCount - 1) * spacing + paddingTopBottom + 16));
                }
                
                // 【新增】适应性的自适应缩放（宽度）
                let minRequiredWidth = 80;
                const charW = nameSize > 0 ? nameSize : 12;
                const valW = valueSize > 0 ? valueSize : 12;
                const unitW = prop.unitFontSize !== undefined ? prop.unitFontSize : 10;
                prop.variables.forEach(v => {
                    let text = (v.alias || v.name || v.id || '') + ':';
                    let w = 0;
                    for (let i = 0; i < text.length; i++) {
                        w += text.charCodeAt(i) > 255 ? charW : charW * 0.6;
                    }
                    w += 6 * (valW * 0.6); // 预留 0.00 数据位
                    if (v.unit) {
                        w += unitW * 0.6; // 默认有空格，增加空格的宽度
                        for (let i = 0; i < v.unit.length; i++) {
                            w += v.unit.charCodeAt(i) > 255 ? unitW : unitW * 0.6;
                        }
                    }
                    w += 20; // 内边距等安全余量
                    if (w > minRequiredWidth) {
                        minRequiredWidth = w;
                    }
                });

                const geo = graph.getCellGeometry(cell);
                if (geo) {
                    let geoChanged = false;
                    const nextGeo = geo.clone();
                    
                    if (nextGeo.height !== calculatedHeight) {
                        nextGeo.height = calculatedHeight;
                        geoChanged = true;
                    }
                    
                    // 当所需宽度大于当前宽度时，自适应扩充宽度以完整显示文本 (满足初始状态适应性)
                    if (nextGeo.width < minRequiredWidth) {
                        nextGeo.width = minRequiredWidth;
                        geoChanged = true;
                    }

                    if (geoChanged) {
                        graph.getModel().setGeometry(cell, nextGeo);
                    }
                }
            } finally {
                graph.getModel().endUpdate();
            }
        }
    };

    this.container.innerHTML = `
    <div style="display: flex; flex-direction: column; width: 100%; box-sizing: border-box; padding: 12px; font-family: sans-serif; gap: 12px;">
        <!-- 头部标题与操作 -->
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e8e8e8; padding-bottom: 8px;">
            <span style="font-size: 13px; font-weight: bold; color: #333;">多变量配置</span>
            <div style="display: flex; gap: 8px;">
                <button class="rcui-btn btnClear" style="padding: 0 8px; height: 26px; line-height: 24px; font-size: 12px; cursor: pointer; border: 1px solid #dcdfe6; background: #fff; color: #606266; border-radius: 4px;">清空</button>
                <button class="rcui-btn btnSelect" style="padding: 0 8px; height: 26px; line-height: 26px; font-size: 12px; cursor: pointer; border: none; background: #1890ff; color: #fff; border-radius: 4px; font-weight: 500;">选择点位</button>
            </div>
        </div>
        <!-- 变量列表 -->
        <div class="cv-vars-list" style="display: flex; flex-direction: column; gap: 8px; width: 100%;"></div>
    </div>
    `;

    const listContainer = this.container.querySelector('.cv-vars-list');
    const selectBtn = this.container.querySelector('.btnSelect');
    const clearBtn = this.container.querySelector('.btnClear');

    const renderList = () => {
        listContainer.innerHTML = '';
        if (prop.variables.length === 0) {
            const emptyTip = document.createElement('div');
            emptyTip.style.cssText = 'text-align:center;padding:24px 15px;color:#999;font-size:12px;border:1px dashed #e8e8e8;border-radius:4px;background:#fafafa;width:100%;box-sizing:border-box;line-height:1.5;';
            emptyTip.textContent = '暂无选中点位，请点击右上角“选择点位”按钮';
            listContainer.appendChild(emptyTip);
            return;
        }

        prop.variables.forEach((v, index) => {
            const itemDiv = document.createElement('div');
            itemDiv.className = 'rcui-var-list-item';
            itemDiv.style.cssText = 'display:flex;align-items:center;background:#fff;border:1px solid #e8e8e8;border-radius:4px;padding:6px 8px;gap:6px;box-sizing:border-box;width:100%;justify-content:space-between;transition:background 0.2s;';
            itemDiv.onmouseenter = () => { itemDiv.style.background = '#f5f7fa'; };
            itemDiv.onmouseleave = () => { itemDiv.style.background = '#fff'; };

            // 变量名称显示
            const nameSpan = document.createElement('span');
            nameSpan.style.cssText = 'flex:1;font-size:12px;color:#333;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.2;font-weight:500;';
            nameSpan.textContent = v.name || v.id;
            nameSpan.title = `${v.name || v.id}\n(ID: ${v.id})`;

            // 别名输入框
            const aliasInput = document.createElement('input');
            aliasInput.className = 'rcui-input';
            aliasInput.type = 'text';
            aliasInput.placeholder = '显示别名';
            aliasInput.value = v.alias || '';
            aliasInput.style.cssText = 'width:80px;height:24px;padding:0 4px;font-size:11px;border:1px solid #dcdfe6;border-radius:3px;outline:none;box-sizing:border-box;background:#fff;';
            
            aliasInput.addEventListener('change', (e) => {
                v.alias = e.target.value.trim();
                // 立即同步落盘并刷新渲染，防止竞态冲突
                this.autoSave(null, true);
                updateGraphCellLabel();
            });

            // 单位输入框
            const unitInput = document.createElement('input');
            unitInput.className = 'rcui-input';
            unitInput.type = 'text';
            unitInput.placeholder = '单位';
            unitInput.value = v.unit || '';
            unitInput.style.cssText = 'width:40px;height:24px;padding:0 4px;font-size:11px;border:1px solid #dcdfe6;border-radius:3px;outline:none;box-sizing:border-box;background:#fff;';
            
            unitInput.addEventListener('change', (e) => {
                v.unit = e.target.value.trim();
                // 立即同步落盘并刷新渲染，防止竞态冲突
                this.autoSave(null, true);
                updateGraphCellLabel();
            });

            // 按钮组容器
            const actionGroup = document.createElement('div');
            actionGroup.style.cssText = 'display:flex;gap:2px;flex-shrink:0;';

            // 上移按钮
            const upBtn = document.createElement('button');
            upBtn.className = 'rcui-btn rcui-btn-sm';
            upBtn.style.cssText = 'padding:0 4px;height:20px;line-height:18px;min-width:20px;font-size:10px;cursor:pointer;border:1px solid #dcdfe6;background:#fff;border-radius:3px;color:#555;';
            upBtn.innerText = '↑';
            upBtn.title = '上移';
            if (index === 0) {
                upBtn.disabled = true;
                upBtn.style.opacity = '0.4';
                upBtn.style.cursor = 'not-allowed';
            }
            upBtn.onclick = () => {
                if (index > 0) {
                    const temp = prop.variables[index];
                    prop.variables[index] = prop.variables[index - 1];
                    prop.variables[index - 1] = temp;
                    
                    // 更新 ID 数组及主键并重新注册已用点位大盘
                    prop.virvarIds = prop.variables.map(item => item.id);
                    prop.virvarId = prop.virvarIds.length > 0 ? prop.virvarIds[0] : null;
                    if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
                        this.editorUi.updateHasUsedPointJson();
                    }
                    
                    renderList();
                    this.autoSave(null, true);
                    updateGraphCellLabel();
                }
            };

            // 下移按钮
            const downBtn = document.createElement('button');
            downBtn.className = 'rcui-btn rcui-btn-sm';
            downBtn.style.cssText = 'padding:0 4px;height:20px;line-height:18px;min-width:20px;font-size:10px;cursor:pointer;border:1px solid #dcdfe6;background:#fff;border-radius:3px;color:#555;';
            downBtn.innerText = '↓';
            downBtn.title = '下移';
            if (index === prop.variables.length - 1) {
                downBtn.disabled = true;
                downBtn.style.opacity = '0.4';
                downBtn.style.cursor = 'not-allowed';
            }
            downBtn.onclick = () => {
                if (index < prop.variables.length - 1) {
                    const temp = prop.variables[index];
                    prop.variables[index] = prop.variables[index + 1];
                    prop.variables[index + 1] = temp;
                    
                    // 更新 ID 数组及主键并重新注册已用点位大盘
                    prop.virvarIds = prop.variables.map(item => item.id);
                    prop.virvarId = prop.virvarIds.length > 0 ? prop.virvarIds[0] : null;
                    if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
                        this.editorUi.updateHasUsedPointJson();
                    }
                    
                    renderList();
                    this.autoSave(null, true);
                    updateGraphCellLabel();
                }
            };

            // 删除按钮
            const delBtn = document.createElement('button');
            delBtn.className = 'rcui-btn rcui-btn-sm rcui-btn-danger';
            delBtn.style.cssText = 'padding:0 4px;height:20px;line-height:18px;min-width:20px;font-size:10px;cursor:pointer;color:#ff4d4f;border:1px solid #ffccc7;background:#fff1f0;border-radius:3px;';
            delBtn.innerText = '×';
            delBtn.title = '删除变量';
            delBtn.onclick = () => {
                prop.variables.splice(index, 1);
                
                // 更新 ID 数组及主键并重新注册已用点位大盘
                prop.virvarIds = prop.variables.map(item => item.id);
                prop.virvarId = prop.virvarIds.length > 0 ? prop.virvarIds[0] : null;
                if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
                    this.editorUi.updateHasUsedPointJson();
                }
                
                renderList();
                this.autoSave(null, true);
                updateGraphCellLabel();
            };

            actionGroup.appendChild(upBtn);
            actionGroup.appendChild(downBtn);
            actionGroup.appendChild(delBtn);

            itemDiv.appendChild(nameSpan);
            itemDiv.appendChild(aliasInput);
            itemDiv.appendChild(unitInput);
            itemDiv.appendChild(actionGroup);
            listContainer.appendChild(itemDiv);
        });
    };

    // 初始化渲染
    renderList();

    // 绑定“选择点位”弹窗事件
    selectBtn.onclick = () => {
        this.editorUi.showChooseVirvarDialog({
            title: '选择虚拟变量',
            currentValues: prop.virvarIds,
            multiSelect: true,
            sureFn: mxUtils.bind(this, function (evt, dialog, selectedVirvars) {
                const existingVarsMap = {};
                prop.variables.forEach(v => {
                    existingVarsMap[v.id] = v;
                });

                const newVariables = selectedVirvars.map(virvar => {
                    const existing = existingVarsMap[virvar.id];
                    return {
                        id: virvar.id,
                        name: virvar.name || virvar.id,
                        alias: existing ? (existing.alias || '') : ''
                    };
                });

                prop.variables = newVariables;
                
                // 更新 ID 数组及主键并重新注册已用点位大盘
                prop.virvarIds = newVariables.map(v => v.id);
                prop.virvarId = prop.virvarIds.length > 0 ? prop.virvarIds[0] : null;
                if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
                    this.editorUi.updateHasUsedPointJson();
                }

                renderList();
                this.autoSave(null, true);
                updateGraphCellLabel();
            })
        });
    };

    // 绑定“清空”弹窗事件
    clearBtn.onclick = () => {
        this.editorUi.confirm("确定要清空吗？", mxUtils.bind(this, function () {
            prop.variables = [];
            
            // 重置 ID 数组及主键并重新注册已用点位大盘
            prop.virvarIds = [];
            prop.virvarId = null;
            if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
                this.editorUi.updateHasUsedPointJson();
            }
            
            renderList();
            this.autoSave(null, true);
            updateGraphCellLabel();
        }));
    };

    // --- 新增样式及主题配置区域 ---
    const styleHeader = document.createElement('div');
    styleHeader.style.cssText = 'border-top: 1px solid #e8e8e8; margin-top: 12px; padding-top: 12px; display: flex; align-items: center; justify-content: space-between; width: 100%; box-sizing: border-box;';
    styleHeader.innerHTML = '<span style="font-size: 13px; font-weight: bold; color: #333;">样式与主题配置</span>';
    this.container.querySelector('div').appendChild(styleHeader);

    // 1. 显示主题选择
    const modeRow = this.createLabelCellRowSelect('显示模式', {
        options: [
            { key: 'normal', title: '普通模式' },
            { key: 'dark', title: '深色模式' }
        ]
    }, mxUtils.bind(this, function () {
        return prop.themeMode;
    }), mxUtils.bind(this, function (value) {
        // 更新内存中的主题模式配置
        prop.themeMode = value.key;

        // 【优化】对于离散的选择器变更，立即同步写回单元格配置并应用样式
        // 这从根本上避免了因为 updateGraphCellLabel() 里的修改触发的属性面板重绘，
        // 在延迟保存定时器触发前读取老配置数据导致的“下拉框自动跳回”问题。
        this.autoSave(null, true);

        // 重新渲染画布中对应的占位文本
        updateGraphCellLabel();
    }));
    this.container.querySelector('div').appendChild(modeRow.root);

    // 2. 变量名称字号
    const nameSizeRow = this.createLabelCellRowInput('名称字号', {
        type: 'number',
        placeholder: '默认 12'
    }, mxUtils.bind(this, function () {
        return prop.nameFontSize || 12;
    }), mxUtils.bind(this, function (value) {
        prop.nameFontSize = value ? parseInt(value) : 12;
        this.autoSave(null, true);
        updateGraphCellLabel();
    }));
    this.container.querySelector('div').appendChild(nameSizeRow.root);

    // 3. 变量名称颜色
    const nameColorRow = this.createLabelCellRowColor('名称颜色', {}, mxUtils.bind(this, function () {
        return prop.nameColor || (prop.themeMode === 'dark' ? '#00a2ff' : '#333333');
    }), mxUtils.bind(this, function (value) {
        prop.nameColor = value || '';
        // 离散配置颜色改变，立即同步保存落盘
        this.autoSave(null, true);
        updateGraphCellLabel();
    }));
    this.container.querySelector('div').appendChild(nameColorRow.root);

    // 4. 数据数值字号
    const valueSizeRow = this.createLabelCellRowInput('数据字号', {
        type: 'number',
        placeholder: '默认 12'
    }, mxUtils.bind(this, function () {
        return prop.valueFontSize || 12;
    }), mxUtils.bind(this, function (value) {
        prop.valueFontSize = value ? parseInt(value) : 12;
        this.autoSave(null, true);
        updateGraphCellLabel();
    }));
    this.container.querySelector('div').appendChild(valueSizeRow.root);

    // 5. 数据数值颜色
    const valueColorRow = this.createLabelCellRowColor('数据颜色', {}, mxUtils.bind(this, function () {
        return prop.valueColor || (prop.themeMode === 'dark' ? '#ffffff' : '#333333');
    }), mxUtils.bind(this, function (value) {
        prop.valueColor = value || '';
        // 离散配置颜色改变，立即同步保存落盘
        this.autoSave(null, true);
        updateGraphCellLabel();
    }));
    this.container.querySelector('div').appendChild(valueColorRow.root);

    // 6. 单位字体大小
    const unitSizeRow = this.createLabelCellRowInput('单位字体大小', {
        type: 'number',
        placeholder: '默认 10'
    }, mxUtils.bind(this, function () {
        return prop.unitFontSize !== undefined ? prop.unitFontSize : 10;
    }), mxUtils.bind(this, function (value) {
        prop.unitFontSize = value ? parseInt(value) : 10;
        this.autoSave(null, true);
        updateGraphCellLabel();
    }));
    this.container.querySelector('div').appendChild(unitSizeRow.root);

    // 7. 单位字体颜色
    const unitColorRow = this.createLabelCellRowColor('单位字体颜色', {}, mxUtils.bind(this, function () {
        return prop.unitColor || '#aaaaaa';
    }), mxUtils.bind(this, function (value) {
        prop.unitColor = value || '';
        this.autoSave(null, true);
        updateGraphCellLabel();
    }));
    this.container.querySelector('div').appendChild(unitColorRow.root);

    // 8. 行间距配置
    const lineSpacingRow = this.createLabelCellRowInput('行间距', {
        type: 'number',
        placeholder: '默认 2'
    }, mxUtils.bind(this, function () {
        return prop.lineSpacing !== undefined ? prop.lineSpacing : 2;
    }), mxUtils.bind(this, function (value) {
        prop.lineSpacing = value !== '' ? parseInt(value) : 2;
        this.autoSave(null, true);
        updateGraphCellLabel();
    }));
    this.container.querySelector('div').appendChild(lineSpacingRow.root);

    // 9. 线条颜色 (边框颜色)
    const borderColorRow = this.createLabelCellRowColor('线条颜色', {}, mxUtils.bind(this, function () {
        return prop.borderColor || (prop.themeMode === 'dark' ? '#00a2ff' : '');
    }), mxUtils.bind(this, function (value) {
        prop.borderColor = value || '';
        // 离散配置颜色改变，立即同步保存落盘
        this.autoSave(null, true);
        updateGraphCellLabel();
    }));
    this.container.querySelector('div').appendChild(borderColorRow.root);
};
