/* eslint-disable */

import {mxEventObject, mxUtils, mxEvent} from "../../../core/mxgraph";
import BaseFormatPanel from "../BaseFormatPanel";
import api from '../../utils/api';

import {StaticStylePropMap, StaticPointPropMap} from './StaticPropMap'

export default CustomStaticStyleView;

function CustomStaticStyleView(format, filter) {
    let container = this.createTag('div', 'rcui-dynamic-data-panel');
    container.style.cssText = `padding: 0px;box-sizing: border-box;background:transparent`;
    BaseFormatPanel.call(this, format, format.editorUi, container);
    this.propFilter = filter || null;
    this.init();
}

mxUtils.extend(CustomStaticStyleView, BaseFormatPanel);

CustomStaticStyleView.prototype.init = function () {
  const graph = this.editorUi.editor.graph;
    const ss = this.editorUi.getSelectionState();
    const filter = this.propFilter;
    // 根据 filter 判断某个 prop 是否应该渲染
    var shouldRender = function(propObj) {
        if (!filter) return true;
        if (filter === 'image') return propObj && propObj.type === 'image';
        if (filter === 'nonImage') return propObj && propObj.type !== 'image';
        return true;
    };
    let showComm = false;
    if (ss.cells && ss.cells.length === 1 && ss.vertices && ss.vertices.length === 1) {
        let cellStyle = graph.getCellStyle(ss.cells[0]);
        let rcSprop = mxUtils.getValue(cellStyle, 'rcSprop', null);
        console.log('[CustomStaticStyleView] rcSprop:', rcSprop, 'filter:', filter);
        if (mxUtils.isNotNullOrUndefined(rcSprop) && rcSprop.trim().length > 0) {
            try {
                rcSprop = rcSprop.trim().split(',');
                console.log('[CustomStaticStyleView] rcSprop数组:', rcSprop);
                if (rcSprop.length > 0) {
                    for (let i = 0; i < rcSprop.length; i++) {
                        let origProp = StaticStylePropMap[rcSprop[i]];
                        if (!origProp) continue;
                        let prop = JSON.parse(JSON.stringify(origProp));
                        if (origProp && origProp.onClick) prop.onClick = origProp.onClick;
                        if (origProp && origProp.onValueSet) prop.onValueSet = origProp.onValueSet;
                        console.log('[CustomStaticStyleView] 加载属性:', rcSprop[i], prop);
                        if (mxUtils.isNotNullOrUndefined(prop) && shouldRender(prop)) {
                            this.genCellWithProp(prop);
                        }
                    }
                }
            } catch (e) {
                console.log('解析参数异常', e);
            }
        }
        showComm = false;
    }
    if(ss.cells && ss.cells.length === 1 && ss.edges && ss.edges.length === 1){
        let cellStyle = graph.getCellStyle(ss.cells[0]);
        let rcCommonSprops = [];
        if(cellStyle.enableFlow == '1'){
            // 常用流动条/管属性：首排加入“流动条类型”下拉，发光频率根据其选择动态展示
            rcCommonSprops.push(...[
                'flowType', 'flowFluidWidth', 'flowFluidColor','flowPipWidth',
                'flowPipDashWidth','flowPipColor','flowDirection',
                'pipRound', 'flowRound', 'glowSpeed',
                'arrowTrailWidth', 'arrowTrailColor',
                'arrowWidth', 'arrowLength', 'arrowColor',
                'particleTrailWidth', 'particleTrailColor', 'particleSize'
            ]);
        }
        let rcSpropStr = mxUtils.getValue(cellStyle, 'rcSprop', null);
        if (mxUtils.isNotNullOrUndefined(rcSpropStr) && rcSpropStr.trim().length > 0) {
            let rcSpropArr = rcSpropStr.trim().split(',');
            for (let i = 0; i < rcSpropArr.length; i++) {
                if (rcCommonSprops.indexOf(rcSpropArr[i]) === -1) {
                    rcCommonSprops.push(rcSpropArr[i]);
                }
            }
        }
        if(mxUtils.isNotNullOrUndefined(cellStyle.igSprop)){
            const ignoreArr = cellStyle.igSprop.split(',');
            rcCommonSprops = rcCommonSprops.filter(item => ignoreArr.indexOf(item) ===-1);
        }
        for (let i = 0; i < rcCommonSprops.length; i++) {
            let origProp = StaticStylePropMap[rcCommonSprops[i]];
            if (!origProp) continue;
            let prop = JSON.parse(JSON.stringify(origProp));
            if (origProp && origProp.onClick) prop.onClick = origProp.onClick;
            if (origProp && origProp.onValueSet) prop.onValueSet = origProp.onValueSet;
            if (mxUtils.isNotNullOrUndefined(prop) && shouldRender(prop)) {
                this.genCellWithProp(prop);
            }
        }
        showComm = false;
    }
    if(showComm){
        let cellStyle = graph.getCellStyle(ss.cells[0]);
        let rcCommonSprops = [
            'rotateDirection', 'rotateSpeed','twinkleSpeed'
        ];
        if(mxUtils.isNotNullOrUndefined(cellStyle.igSprop)){
            const ignoreArr = cellStyle.igSprop.split(',');
            rcCommonSprops = rcCommonSprops.filter(item => ignoreArr.indexOf(item) ===-1);
        }
        for (let i = 0; i < rcCommonSprops.length; i++) {
            let origProp = StaticStylePropMap[rcCommonSprops[i]];
            if (!origProp) continue;
            let prop = JSON.parse(JSON.stringify(origProp));
            if (origProp && origProp.onClick) prop.onClick = origProp.onClick;
            if (origProp && origProp.onValueSet) prop.onValueSet = origProp.onValueSet;
            if (mxUtils.isNotNullOrUndefined(prop) && shouldRender(prop)) {
                this.genCellWithProp(prop);
            }
        }
    }
}

CustomStaticStyleView.prototype.genCellWithProp = function (prop) {
    const ss = this.editorUi.getSelectionState();
    const graph = this.editorUi.editor.graph;
    var _childCount = this.container.children.length;

    if (prop.type === 'image') {
        let setImgRow = this.createLabelCellRowPicture(prop.name, prop.config, mxUtils.bind(this, function () {
            let cellStyle = mxUtils.getCellStyleWithStr(graph.getModel().getStyle(ss.cells[0]));
            return mxUtils.getValue(cellStyle, prop.key, null);
        }), mxUtils.bind(this, function (value) {
            if (graph.isEditing()) {
                graph.stopEditing(true);
            }
            graph.getModel().beginUpdate();
            try {
                graph.setCellStyles(prop.key, value, ss.cells);
                this.editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', [prop.key], 'values', [value], 'cells', ss.cells));
            } finally {
                graph.getModel().endUpdate();
            }
        }));
        this.container.appendChild(setImgRow.root);
    } else if (prop.type === 'select') {
        let setSelectCellRow = this.createLabelCellRowSelect(prop.name, prop.config, mxUtils.bind(this, function () {
            let cellStyle = mxUtils.getCellStyleWithStr(graph.getModel().getStyle(ss.cells[0]));
            var curVal = mxUtils.getValue(cellStyle, prop.key, prop.defVal || null);
            return curVal;
        }), mxUtils.bind(this, function (value) {
            if (graph.isEditing()) {
                graph.stopEditing(true);
            }
            graph.getModel().beginUpdate();
            try {
                graph.setCellStyles(prop.key, value.key, ss.cells);
                if (prop.onValueSet) {
                    prop.onValueSet(value, ss.cells, graph, this.editorUi);
                }
                this.editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', [prop.key], 'values', [value.key], 'cells', ss.cells));
                if (this._dependentRows && this._dependentRows[prop.key]) {
                    for (var _di = 0; _di < this._dependentRows[prop.key].length; _di++) {
                        var _dep = this._dependentRows[prop.key][_di];
                        var isMatch = true;
                        if (_dep.value !== undefined) {
                            if (Array.isArray(_dep.value)) {
                                isMatch = _dep.value.indexOf(value.key) !== -1;
                            } else {
                                isMatch = (value.key === _dep.value);
                            }
                        } else if (_dep.notValue !== undefined) {
                            if (Array.isArray(_dep.notValue)) {
                                isMatch = _dep.notValue.indexOf(value.key) === -1;
                            } else {
                                isMatch = (value.key !== _dep.notValue);
                            }
                        }
                        _dep.row.style.display = isMatch ? '' : 'none';
                    }
                }
            } finally {
                graph.getModel().endUpdate();
            }
        }));
        this.container.appendChild(setSelectCellRow.root);
    } else if (prop.type === 'input') {
        let setSelectCellRow = this.createLabelCellRowInput(prop.name, prop.config, mxUtils.bind(this, function () {
            let cellStyle = mxUtils.getCellStyleWithStr(graph.getModel().getStyle(ss.cells[0]));
            return mxUtils.getValue(cellStyle, prop.key, null);
        }), mxUtils.bind(this, function (value) {
            if (graph.isEditing()) {
                graph.stopEditing(true);
            }
            graph.getModel().beginUpdate();
            try {
                graph.setCellStyles(prop.key, value, ss.cells);
                if (prop.onValueSet) {
                    prop.onValueSet(value, ss.cells, graph, this.editorUi);
                }
                this.editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', [prop.key], 'values', [value], 'cells', ss.cells));
            } finally {
                graph.getModel().endUpdate();
            }
        }));
        this.container.appendChild(setSelectCellRow.root);
    } else if (prop.type === 'color') {
        let setColorCellRow = this.createLabelCellRowColor(prop.name, prop.config, mxUtils.bind(this, function () {
            let cellStyle = mxUtils.getCellStyleWithStr(graph.getModel().getStyle(ss.cells[0]));
            return mxUtils.getValue(cellStyle, prop.key, null);
        }), mxUtils.bind(this, function (value) {
            if (graph.isEditing()) {
                graph.stopEditing(true);
            }
            graph.getModel().beginUpdate();
            try {
                graph.setCellStyles(prop.key, value, ss.cells);
                this.editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', [prop.key], 'values', [value], 'cells', ss.cells));
            } finally {
                graph.getModel().endUpdate();
            }
        }));
        this.container.appendChild(setColorCellRow.root);
    }else if (prop.type === 'switch') {
        let setSwitchCellRow = this.createLabelCellRowSwitch(prop.name, prop.config, mxUtils.bind(this, function () {
            let cellStyle = mxUtils.getCellStyleWithStr(graph.getModel().getStyle(ss.cells[0]));
            return mxUtils.getValue(cellStyle, prop.key, '0') == '1';
        }), mxUtils.bind(this, function (value) {
            if (graph.isEditing()) {
                graph.stopEditing(true);
            }
            graph.getModel().beginUpdate();
            try {
                let val = value ? '1' : '0';
                graph.setCellStyles(prop.key, val, ss.cells);
                this.editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', [prop.key], 'values', [val], 'cells', ss.cells));
            } finally {
                graph.getModel().endUpdate();
            }
        }));
        this.container.appendChild(setSwitchCellRow.root);
    }else if (prop.type === 'button') {
        let rowDiv = this.createTag('div', '');
        rowDiv.style.cssText = 'padding:8px 12px;';
        let btn = document.createElement('button');
        btn.textContent = prop.name;
        btn.style.cssText = 'width:100%;padding:6px 0;border:none;border-radius:4px;background:#409eff;color:#fff;font-size:12px;cursor:pointer;';
        btn.addEventListener('click', mxUtils.bind(this, function() {
            if (prop.onClick) prop.onClick(ss.cells[0], graph, this.editorUi);
        }));
        rowDiv.appendChild(btn);
        this.container.appendChild(rowDiv);
    }else if (prop.type === 'virvar') {
        let row = this.createLabelCellRowChooseVirvarCell(prop.name, prop.config, mxUtils.bind(this, function () {
            let cellStyle = mxUtils.getCellStyleWithStr(graph.getModel().getStyle(ss.cells[0]));
            return mxUtils.getValue(cellStyle, prop.key, null);
        }), mxUtils.bind(this, function (virvarId, virvar) {
            if (graph.isEditing()) {
                graph.stopEditing(true);
            }
            graph.getModel().beginUpdate();
            try {
                // 资深全栈架构师设计：在重新绑定变量时，为了防止由于写回纯 virvarId 字符串导致原有 JSON 配置结构破损，
                // 我们每次都以默认模板或已存在配置为基底，重新全量写入完整的 JSON 变量绑定数据并进行编码，符合 Google 编程规范
                let finalVal = virvarId;
                if (StaticPointPropMap && StaticPointPropMap[prop.key]) {
                    let currentStyle = mxUtils.getCellStyleWithStr(graph.getModel().getStyle(ss.cells[0]));
                    let rawVal = mxUtils.getValue(currentStyle, prop.key, '');
                    let fullConfig = {};
                    if (rawVal) {
                        try {
                            fullConfig = JSON.parse(decodeURIComponent(rawVal));
                        } catch (e) {
                            fullConfig = JSON.parse(JSON.stringify(StaticPointPropMap[prop.key]));
                        }
                    } else {
                        fullConfig = JSON.parse(JSON.stringify(StaticPointPropMap[prop.key]));
                    }
                    
                    fullConfig.virvarId = virvarId;
                    fullConfig.dpropKey = prop.key;
                    fullConfig.consType = fullConfig.consType || 4;
                    if (virvar && Array.isArray(virvar.points) && virvar.points.length > 0) {
                        fullConfig.dwkey = virvar.points[0];
                    }
                    finalVal = encodeURIComponent(JSON.stringify(fullConfig));
                }

                graph.setCellStyles(prop.key, finalVal, ss.cells);
                this.editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', [prop.key], 'values', [finalVal], 'cells', ss.cells));
            } finally {
                graph.getModel().endUpdate();
            }
            if (this.editorUi && this.editorUi.updateHasUsedPointJson) {
                this.editorUi.updateHasUsedPointJson();
            }
        }));
        this.container.appendChild(row.root);
    }else if (prop.type === 'importDevice') {
        let row = this.createLabelCellRowImportDevice(prop.name, prop.config, mxUtils.bind(this, function () {
            let cellStyle = mxUtils.getCellStyleWithStr(graph.getModel().getStyle(ss.cells[0]));
            return mxUtils.getValue(cellStyle, prop.key, null);
        }), mxUtils.bind(this, function (value) {
            if (graph.isEditing()) {
                graph.stopEditing(true);
            }
            graph.getModel().beginUpdate();
            try {
                graph.setCellStyles(prop.key, value, ss.cells);
                this.editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', [prop.key], 'values', [value], 'cells', ss.cells));
            } finally {
                graph.getModel().endUpdate();
            }
        }));
        this.container.appendChild(row.root);
    }else if (prop.type === 'rightBtns') {
        let row = this.createLabelCellRowRightButton(prop.name, prop.config);
        this.container.appendChild(row.root);
    }

    if (prop.dependsOn) {
        var _depStyle = graph.getCellStyle(ss.cells[0]);
        var _depVal = mxUtils.getValue(_depStyle, prop.dependsOn, '');
        if (!this._dependentRows) this._dependentRows = {};
        if (!this._dependentRows[prop.dependsOn]) this._dependentRows[prop.dependsOn] = [];
        for (var _di = _childCount; _di < this.container.children.length; _di++) {
            var _el = this.container.children[_di];
            var isMatch = true;
            if (prop.dependsValue !== undefined) {
                if (Array.isArray(prop.dependsValue)) {
                    isMatch = prop.dependsValue.indexOf(_depVal) !== -1;
                } else {
                    isMatch = (_depVal === prop.dependsValue);
                }
            } else if (prop.dependsNot !== undefined) {
                if (Array.isArray(prop.dependsNot)) {
                    isMatch = prop.dependsNot.indexOf(_depVal) === -1;
                } else {
                    isMatch = (_depVal !== prop.dependsNot);
                }
            }
            _el.style.display = isMatch ? '' : 'none';
            this._dependentRows[prop.dependsOn].push({
                row: _el, 
                value: prop.dependsValue, 
                notValue: prop.dependsNot
            });
        }
    }
}

CustomStaticStyleView.prototype.createLabelCellRowImportDevice = function (label, config, getter, setter) {
    var root = document.createElement('div');
    root.style.cssText = 'display:flex;align-items:center;margin-bottom:10px;padding:0 10px;';

    var labelDiv = document.createElement('div');
    labelDiv.style.cssText = 'width:60px;font-size:12px;color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    labelDiv.innerText = label;
    labelDiv.title = label;
    root.appendChild(labelDiv);

    var input = document.createElement('input');
    input.style.cssText = 'flex:1;height:24px;line-height:24px;border:1px solid #dcdfe6;border-radius:4px;padding:0 5px;font-size:12px;color:#606266;outline:none;min-width: 0;';
    input.placeholder = config.placeholder || '';
    
    var val = getter();
    if (val != null) {
        input.value = val;
    }
    
    // 失去焦点时自动保存值
    mxEvent.addListener(input, 'blur', function () {
        if(input.value !== val){
            setter(input.value);
        }
    });
    
    mxEvent.addListener(input, 'keydown', function (e) {
        if (e.keyCode === 13) {
            btn.click();
        }
    });

    root.appendChild(input);

    var btn = document.createElement('button');
    btn.innerText = '导入';
    btn.style.cssText = 'margin-left:5px;height:26px;padding:0 8px;background:#409eff;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px;white-space:nowrap;';
    
    var _this = this;
    mxEvent.addListener(btn, 'click', function () {
        var deviceId = input.value;
        if (!deviceId) {
            mxUtils.alert('请输入设备ID');
            return;
        }
        
        btn.innerText = '...';
        btn.disabled = true;
        btn.style.background = '#a0cfff';

        api.getConfigurationInfo({deviceId: deviceId}).then(res => {
            btn.innerText = '导入';
            btn.disabled = false;
            btn.style.background = '#409eff';
            
            if (res.code === 200) {
                // 验证成功，保存 DeviceID
                setter(deviceId);
                mxUtils.alert('导入成功！');
            } else {
                mxUtils.alert('导入失败：' + (res.msg || '设备不存在'));
            }
        }).catch(e => {
            btn.innerText = '导入';
            btn.disabled = false;
            btn.style.background = '#409eff';
            mxUtils.alert('导入异常：' + e.message);
        });
    });

    root.appendChild(btn);

    return {root: root};
};