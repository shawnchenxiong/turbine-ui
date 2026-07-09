import { mxUtils, mxEvent, mxEventObject, mxCodec } from '../../core/mxgraph';
import BaseDialog from "./BaseDialog";
import api from '../utils/api.js';
import { Graph } from '../Graph';
import { StaticPointPropMap } from '../panels/datas/StaticPropMap';
import { computeHealPlan, applyPlan, persistPlan } from '../utils/VirvarIdHeal';
import { strictRegexMatch } from '../utils/regexStrictMatch';

export default VariableOverviewDialog;

/**
 * 变量总览对话框 (Variable Overview Dialog)
 * 
 * 功能：汇总并展示画布中所有组件所绑定的点位，展示 DWKEY 和点位ID，
 *       若存在绑定异常（旧索引/旧ID/无DWKEY/点位失效等）则显示警告提示，
 *       支持在表格内直接点击“更换绑定”快速调出点位选择器进行属性重写。
 * 
 * 符合 Google 编程规范，配以详细中文注释与美观的现代化卡片界面设计。
 */
function VariableOverviewDialog(editorUi, config = {}) {
    BaseDialog.call(this, editorUi);
    this.config = config;
    this.bindingsList = [];
    this.backendPointsMap = {};
    this.init();
};

mxUtils.extend(VariableOverviewDialog, BaseDialog);

/**
 * 初始化界面 DOM 及绑定核心事件
 */
VariableOverviewDialog.prototype.init = function () {
    var div = this.createTag('div');
    div.style.cssText = `width: 100%; height: 100%;`;
    
    // 主容器：现代卡片式风格设计，极简且充满高级感
    div.innerHTML = `
    <div class="rcui-layer rcui-layer-dialog" style="display: flex; flex-direction: column; height: 100%; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
        <div class="rcui-layer-title" style="background: #fafafa; border-bottom: 1px solid #f0f0f0; padding: 16px 24px; font-size: 16px; font-weight: 600; color: #1f1f1f; display: flex; align-items: center; justify-content: space-between;">
            <span>变量总览 (Variable Overview)</span>
            <span style="font-size: 12px; font-weight: normal; color: #8c8c8c; margin-left: 8px;">监控与管理图元点位绑定状态</span>
        </div>
        
        <!-- 搜索过滤栏（含一键修复功能） -->
        <div style="padding: 12px 24px; background: #fff; border-bottom: 1px solid #f0f0f0; display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-shrink: 0;">
            <div style="position: relative; flex: 1; max-width: 320px;">
                <input class="vo-search-input" type="text" placeholder="搜索组件、变量名、DWKEY或点位ID..." style="width: 100%; height: 32px; padding: 4px 12px; border: 1px solid #d9d9d9; border-radius: 4px; font-size: 12px; outline: none; transition: all 0.3s; box-sizing: border-box;" />
            </div>
            <div>
                <button class="vo-regex-fix-btn" style="height: 32px; padding: 0 16px; background: #52c41a; color: #fff; border: none; border-radius: 4px; font-size: 12px; font-weight: 500; cursor: pointer; transition: background 0.3s; box-shadow: 0 2px 0 rgba(82,196,26,0.045); margin-right: 8px;">正则修复</button>
                <button class="vo-one-key-fix-btn" style="height: 32px; padding: 0 16px; background: #1890ff; color: #fff; border: none; border-radius: 4px; font-size: 12px; font-weight: 500; cursor: pointer; transition: background 0.3s; box-shadow: 0 2px 0 rgba(24,144,255,0.045);">一键修复</button>
            </div>
        </div>

        <!-- 表格展示区域 -->
        <div class="vo-table-container" style="flex: 1; overflow-y: auto; padding: 0 24px; background: #fff; min-height: 0;">
            <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 12px; margin-top: 12px;">
                <thead style="background: #fafafa; position: sticky; top: 0; z-index: 10; box-shadow: inset 0 -1px 0 #f0f0f0;">
                    <tr>
                        <th style="padding: 12px 8px; color: #595959; font-weight: 600; border-bottom: 1px solid #f0f0f0; width: 20%;">组件名称/标题</th>
                        <th style="padding: 12px 8px; color: #595959; font-weight: 600; border-bottom: 1px solid #f0f0f0; width: 12%;">绑定属性类型</th>
                        <th style="padding: 12px 8px; color: #595959; font-weight: 600; border-bottom: 1px solid #f0f0f0; width: 20%;">已绑定变量</th>
                        <th style="padding: 12px 8px; color: #595959; font-weight: 600; border-bottom: 1px solid #f0f0f0; width: 15%;">DWKEY</th>
                        <th style="padding: 12px 8px; color: #595959; font-weight: 600; border-bottom: 1px solid #f0f0f0; width: 15%;">点位ID</th>
                        <th style="padding: 12px 8px; color: #595959; font-weight: 600; border-bottom: 1px solid #f0f0f0; width: 10%;">状态提示</th>
                        <th style="padding: 12px 8px; color: #595959; font-weight: 600; border-bottom: 1px solid #f0f0f0; text-align: center; width: 8%;">操作</th>
                    </tr>
                </thead>
                <tbody class="vo-table-body">
                    <!-- 动态注入行内容 -->
                </tbody>
            </table>
            <div class="vo-empty-view" style="display: none; flex-direction: column; align-items: center; justify-content: center; padding: 80px 0; color: #8c8c8c; font-size: 13px;">
                <div style="font-size: 40px; margin-bottom: 12px;">🔍</div>
                <div>未发现绑定任何虚拟变量的图元组件</div>
            </div>
        </div>

        <!-- 关闭控制按钮 -->
        <div class="rcui-layer-setwin">
            <span class="rcui-icon rcui-icon-close rcui-layer-close rcui-layer-close1"></span>
        </div>
    </div>`;
    
    this.container.appendChild(div);

    // 绑定关闭事件
    mxEvent.addListener(div.querySelector('span.rcui-layer-close'), 'click', mxUtils.bind(this, function (evt) {
        this.editorUi.hideDialog(true, false);
    }));

    // 获取相关 DOM 元素
    this.tableBody = div.querySelector('.vo-table-body');
    this.searchInput = div.querySelector('.vo-search-input');
    this.emptyView = div.querySelector('.vo-empty-view');

    // 绑定搜索过滤事件
    mxEvent.addListener(this.searchInput, 'input', mxUtils.bind(this, function (evt) {
        this.renderTable(evt.target.value);
    }));

    // 绑定正则修复事件
    var regexFixBtn = div.querySelector('.vo-regex-fix-btn');
    if (regexFixBtn) {
        mxEvent.addListener(regexFixBtn, 'click', mxUtils.bind(this, function (evt) {
            mxEvent.consume(evt);
            this.runRegexFix();
        }));
    }

    // 绑定一键修复事件
    var fixBtn = div.querySelector('.vo-one-key-fix-btn');
    if (fixBtn) {
        mxEvent.addListener(fixBtn, 'click', mxUtils.bind(this, function (evt) {
            mxEvent.consume(evt);
            this.runOneKeyFix();
        }));
    }

    // 初始扫描
    this.scanBindings();
    // 异步加载所有相关联的后端点位数据，完成后渲染表格
    this.loadBackendPoints().then(mxUtils.bind(this, function () {
        this.renderTable();
    }));
};

/**
 * 异步同步加载当前项目中所有关联设备的后端点位数据，构建 dwkey -> point 映射缓存
 * 确保即使点位在本地配置中缺失 pointId，或者对应了 5 位模板 ID，依然能展示真正的数据库 Point UUID。
 * 符合 Google 编程规范，包含详细注释与容错处理。
 *
 * @returns {Promise} 同步完成的 Promise 对象
 */
VariableOverviewDialog.prototype.loadBackendPoints = function () {
    var self = this;
    
    // 1. 收集当前画布所有组件中绑定的设备 ID，避免加载所有模板设备
    var deviceIds = [];

    // 1.1 收集当前正在编辑的主设备 ID
    if (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.device) {
        var mainDevId = this.editorUi.GLOBAL_CONFIG.device.id || this.editorUi.GLOBAL_CONFIG.device.deviceId;
        if (mainDevId && deviceIds.indexOf(String(mainDevId)) === -1) {
            deviceIds.push(String(mainDevId));
        }
    }
    
    // 1.2 从扫描出的绑定列表收集
    if (Array.isArray(this.bindingsList)) {
        this.bindingsList.forEach(function (item) {
            if (item.resolvedVar) {
                var devId = item.resolvedVar.sxDeviceId || item.resolvedVar.deviceId;
                if (devId && deviceIds.indexOf(String(devId)) === -1) {
                    deviceIds.push(String(devId));
                }
            }
        });
    }

    // 已移除 1.3 从全局已配置变量 virvarJson 中收集，避免非画布绑定的多余设备触发大量 API 请求

    // 如果没有任何关联的设备 ID，则无需加载，直接返回成功
    if (deviceIds.length === 0) {
        this.backendPointsMap = {};
        this.allBackendPoints = [];
        return Promise.resolve();
    }

    // 在表格区域显示加载提示
    if (this.tableBody) {
        this.tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 40px; color: #8c8c8c; font-size: 13px;">🔍 正在从后端同步点位真实ID...</td></tr>`;
    }

    // 并行请求每个设备的点位详情列表，隔离错误
    var promises = deviceIds.map(function (id) {
        return api.getMonitorList({
            deviceId: id,
            page: 0,
            pageSize: 100000
        }).then(function (res) {
            var records = [];
            if (res.result && res.result.records) {
                records = res.result.records;
            } else if (res.data && res.data.records) {
                records = res.data.records;
            } else if (Array.isArray(res.result)) {
                records = res.result;
            } else if (Array.isArray(res.data)) {
                records = res.data;
            }
            return records;
        }).catch(function (err) {
            console.error('[变量总览] 加载设备点位失败, deviceId:', id, err);
            return [];
        });
    });

    return Promise.all(promises).then(function (results) {
        var dwkeyMap = {};
        var allPts = [];
        results.forEach(function (records) {
            if (Array.isArray(records)) {
                records.forEach(function (m) {
                    var key = m.pointKey || m.dwkey || m.key || m.dataKey || '';
                    if (key && key !== '-') {
                        dwkeyMap[key] = m;
                    }
                    allPts.push(m);
                });
            }
        });
        self.backendPointsMap = dwkeyMap;
        self.allBackendPoints = allPts;
        console.log('[变量总览] 后端点位映射缓存构建成功，记录数:', Object.keys(dwkeyMap).length, '，点位总数:', allPts.length);
    }).catch(function (err) {
        console.error('[变量总览] 并行加载后端点位接口出错:', err);
        self.backendPointsMap = {};
        self.allBackendPoints = [];
    });
};

/**
 * 递归扫描画布所有单元格的 Style 属性并提取点位绑定信息
 * 支持对 JSON 对象中的深度属性进行递归解包和还原
 */
VariableOverviewDialog.prototype.scanBindings = function () {
    var graph = this.editorUi.editor.graph;
    var cells = graph.getModel().getDescendants(graph.getModel().getRoot());
    var tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];
    var self = this;

    this.bindingsList = [];

    // 辅助还原函数：根据点位索引或数据库十六进制 ID 查找当前项目画纸中或环境配置里的原始系统变量
    function findLegacyVar(vidStr) {
        if (!vidStr) return null;
        
        // 1. 优先使用 getAllAvailableVirvarList 从合并去重后的全量变量列表中检索，确保已保存变量能继承系统变量的 pointId 和 sxDeviceId
        if (self.editorUi && typeof self.editorUi.getAllAvailableVirvarList === 'function') {
            try {
                var allList = self.editorUi.getAllAvailableVirvarList();
                for (var j = 0; j < allList.length; j++) {
                    var item = allList[j];
                    if (item && (String(item.id) === String(vidStr) || String(item.pointId) === String(vidStr) || String(item.dwkey) === String(vidStr) || (item.points && String(item.points[0]) === String(vidStr)))) {
                        return {
                            id: item.id,
                            name: item.name,
                            pointId: item.pointId,
                            sxDeviceId: item.sxDeviceId || item.deviceId,
                            dwkey: item.dwkey || (item.points && item.points[0]),
                            valueType: item.valueType,
                            defaultValue: item.defaultValue,
                            regexSn: item.regexSn,
                            regexFunction: item.regexFunction
                        };
                    }
                }
            } catch (e) {
                console.error('[变量总览] getAllAvailableVirvarList 检索失败:', e);
            }
        }

        // 2. 降级逻辑：从本地的 virvarJson 变量配置中查找，并从 tempRcVarList 模板中加固缺失的字段
        try {
            var virvarJsonStr = self.editorUi.GLOBAL_CONFIG && self.editorUi.GLOBAL_CONFIG.device && self.editorUi.GLOBAL_CONFIG.device.virvarJson;
            if (virvarJsonStr) {
                var virvarList = JSON.parse(virvarJsonStr);
                if (Array.isArray(virvarList)) {
                    for (var j = 0; j < virvarList.length; j++) {
                        var item = virvarList[j];
                        if (item && (String(item.id) === String(vidStr) || String(item.pointId) === String(vidStr) || String(item.dwkey) === String(vidStr) || (item.points && String(item.points[0]) === String(vidStr)))) {
                            var resolved = {
                                id: item.id,
                                name: item.name,
                                pointId: item.pointId,
                                sxDeviceId: item.sxDeviceId || item.deviceId,
                                dwkey: item.dwkey || (item.points && item.points[0]),
                                valueType: item.valueType,
                                defaultValue: item.defaultValue,
                                regexSn: item.regexSn,
                                regexFunction: item.regexFunction
                            };
                            // 核心加固：如果点位 UUID 或设备 ID 缺失，尝试从 tempRcVarList 模板中通过 dwkey 找回真正的数据库 Point ID (id 字段) 与设备 ID (deviceId)
                            if (resolved.dwkey && (!resolved.pointId || !resolved.sxDeviceId)) {
                                for (var k = 0; k < tempRcVarList.length; k++) {
                                    var v = tempRcVarList[k];
                                    if (v && v.dwkey === resolved.dwkey) {
                                        if (!resolved.pointId) {
                                            resolved.pointId = v.id || v.pointId;
                                        }
                                        if (!resolved.sxDeviceId) {
                                            resolved.sxDeviceId = v.deviceId || v.sxDeviceId;
                                        }
                                        break;
                                    }
                                }
                            }
                            return resolved;
                        }
                    }
                }
            }
        } catch (e) {}

        // 若没在本地虚拟变量列表中，则从全局模板变量中进行降级匹配
        if (/^\d+$/.test(vidStr)) {
            var idx = parseInt(vidStr);
            return (idx >= 0 && idx < tempRcVarList.length) ? tempRcVarList[idx] : null;
        } else if (/^[0-9a-fA-F]{32}$/.test(vidStr)) {
            for (var k = 0; k < tempRcVarList.length; k++) {
                var v = tempRcVarList[k];
                if (v && (v.pointId === vidStr || v.id === vidStr)) {
                    return v;
                }
            }
        } else {
            for (var k = 0; k < tempRcVarList.length; k++) {
                var v = tempRcVarList[k];
                if (v && v.dwkey === vidStr) {
                    return v;
                }
            }
        }
        return null;
    }

    // 辅助类型转换名称显示
    function getPropertyLabel(key) {
        if (key === 'commonTextValues') return '数值显示';
        if (key === 'stateImageValues') return '状态图片';
        if (key === 'ctrlPanel' || key === 'panelId') return '面板绑定';
        if (key === 'formulaCalculator' || key === 'formulaCalculatorValues') return '公式计算';
        if (key === 'pulseControlValues') return '脉冲控制';
        if (key === 'buttonControlValues') return '按钮控制';
        if (key === 'dataDetailPanelValues') return '数据面板';
        if (key === 'regexDataDetailPanelValues') return '正则数据详情';
        if (key === 'configurablePanelValues') return '可配置面板';
        if (key === 'singleClickEvent') return '单击事件';
        if (key === 'doubleClickEvent') return '双击事件';
        return key;
    }

    // 获取 JSON 内部特定子字段的友好显示标签
    function getSubPropLabel(subProp) {
        var subPropMap = {
            'ddpHHVirvarId': '高高报警',
            'ddpHVirvarId': '高报警',
            'ddpLVirvarId': '低报警',
            'ddpLLVirvarId': '低低报警',
            'cpdField1VirvarId': '参数1',
            'cpdField2VirvarId': '参数2',
            'cpdField3VirvarId': '参数3',
            'cpdField4VirvarId': '参数4',
            'cpdField5VirvarId': '参数5',
            'cpdField6VirvarId': '参数6',
            'virvarId': '目标点位'
        };
        return subPropMap[subProp] || subProp;
    }

    // 辅助函数：格式化绑定记录并压入 bindingsList 数组
    function pushBinding(rawId, styleKey, bindingType, subPropOrIndex, nodeRef, fullJson) {
        if (rawId === undefined || rawId === null || rawId === '') return;
        var matchedVar = findLegacyVar(String(rawId));
        
        var propLabel = getPropertyLabel(styleKey);
        if (bindingType === 'variables') {
            propLabel += ' / 公式变量';
        } else if (bindingType === 'virvarIds') {
            propLabel += ' / 状态组';
        } else if (bindingType === 'controlPanelVirvarIds') {
            propLabel += ' / 控制面板';
        } else if (bindingType === 'jsonSubProp') {
            propLabel += ' / ' + getSubPropLabel(subPropOrIndex);
        }

        self.bindingsList.push({
            cell: cell,
            cellName: (cellTitle ? cellTitle : '') + (cellLabel ? ' (' + cellLabel + ')' : ''),
            propertyKey: styleKey,
            propertyLabel: propLabel,
            rawId: String(rawId),
            resolvedVar: matchedVar,
            bindingType: bindingType,
            subPropOrIndex: subPropOrIndex,
            nodeRef: nodeRef,
            fullJson: fullJson
        });
    }

    // 深度递归检索 JSON 中的变量绑定属性
    function scanJson(obj, parentKey, styleKey, rootObj) {
        if (!obj || typeof obj !== 'object') return;

        // 核心过滤：如果当前配置节点显式关闭了变量绑定，则忽略其下所有点位，防止无效/残留点位的冗余扫描显示
        if (obj.hasVirvar === false || obj.hasVirvar === 'false') {
            return;
        }

        // 1. 如果是数组
        if (Array.isArray(obj)) {
            if (parentKey === 'variables') {
                for (var vi = 0; vi < obj.length; vi++) {
                    var vItem = obj[vi];
                    if (vItem && vItem.virvarId) {
                        pushBinding(vItem.virvarId, styleKey, 'variables', vi, obj, rootObj);
                    }
                }
            } else if (parentKey === 'virvarIds' || parentKey === 'controlPanelVirvarIds') {
                for (var vj = 0; vj < obj.length; vj++) {
                    if (obj[vj] !== undefined && obj[vj] !== null) {
                        pushBinding(obj[vj], styleKey, parentKey, vj, obj, rootObj);
                    }
                }
            } else {
                for (var k = 0; k < obj.length; k++) {
                    scanJson(obj[k], parentKey, styleKey, rootObj);
                }
            }
            return;
        }

        // 2. 如果是普通 JSON 对象，遍历全部 Key
        for (var prop in obj) {
            if (!obj.hasOwnProperty(prop)) continue;
            var val = obj[prop];

            // 匹配常用的点位 ID 字段或以 VirvarId 结尾的动态报警/子字段
            if (prop === 'virvarId' || prop === 'pulseTargetKey' || prop === 'btnTargetKey' || /virvarId$/i.test(prop)) {
                if (val !== undefined && val !== null && typeof val !== 'object') {
                    pushBinding(val, styleKey, 'jsonSubProp', prop, obj, rootObj);
                }
            } else if (typeof val === 'object') {
                scanJson(val, prop, styleKey, rootObj);
            }
        }
    }

    for (var i = 0; i < cells.length; i++) {
        var cell = cells[i];
        if (!cell.style) continue;

        var styleStr = cell.style;
        var parts = styleStr.split(';');

        var cellTitle = '';
        var cellDataTitle = '';
        var cellLabel = cell.value;
        if (cellLabel && typeof cellLabel === 'object' && typeof cellLabel.getAttribute === 'function') {
            cellLabel = cellLabel.getAttribute('label') || '';
        }
        if (typeof cellLabel !== 'string') {
            cellLabel = '';
        }

        // 预解析 title 和 dataTitle
        for (var p = 0; p < parts.length; p++) {
            var part = parts[p];
            if (part.indexOf('=') > -1) {
                var splitIdx = part.indexOf('=');
                var k = part.substring(0, splitIdx);
                var v = '';
                try {
                    v = decodeURIComponent(part.substring(splitIdx + 1));
                } catch (err) {
                    v = part.substring(splitIdx + 1);
                }
                if (k === 'title') {
                    cellTitle = v;
                } else if (k === 'dataTitle') {
                    cellDataTitle = v;
                }
            }
        }

        // 遍历解析组件的每个样式键值对
        for (var p = 0; p < parts.length; p++) {
            var part = parts[p];
            if (part.indexOf('=') > -1) {
                var splitIdx = part.indexOf('=');
                var k = part.substring(0, splitIdx);
                var v = part.substring(splitIdx + 1);

                try {
                    var decoded = decodeURIComponent(v);
                    if (decoded.indexOf('{') > -1 && decoded.indexOf('}') > -1) {
                        // 1. JSON 格式属性：递归解析内部字段
                        var obj = JSON.parse(decoded);
                        scanJson(obj, k, k, obj);
                    } else {
                        // 2. 直接键值对属性：例如 pulseTargetKey 或 btnTargetKey 直接存在于 Style 字符串中
                        if (k === 'pulseTargetKey' || k === 'btnTargetKey') {
                            if (v && v.indexOf('{') === -1) {
                                pushBinding(v, k, 'direct', null, null, null);
                            }
                        }
                    }
                } catch (e) {}
            }
        }
    }
};

/**
 * 渲染或根据关键字过滤表格行
 */
VariableOverviewDialog.prototype.renderTable = function (keyword) {
    this.tableBody.innerHTML = '';
    
    // 辅助提取数据库点位真实 UUID (id 字段)
    var self = this;
    // 辅助提取数据库点位真实 UUID (id 字段)
    function getPointUuid(resolvedVar) {
        if (!resolvedVar) return '';
        // 1. 优先从后端接口拉取的点位映射缓存中查找真实数据库 UUID
        if (resolvedVar.dwkey && self.backendPointsMap && self.backendPointsMap[resolvedVar.dwkey]) {
            var monitorPoint = self.backendPointsMap[resolvedVar.dwkey];
            if (monitorPoint && monitorPoint.id) {
                return monitorPoint.id;
            }
        }
        // 2. 对于从本地虚拟变量列表中检索出的变量，其 pointId 保存了后端点位的真实数据库 ID
        if (resolvedVar.pointId) {
            return resolvedVar.pointId;
        }
        // 3. 对于全局模板变量，其 id 字段自身即为点位 UUID，在此需排除以 't_' 开头的虚拟唯一业务 Key
        if (resolvedVar.id && String(resolvedVar.id).indexOf('t_') !== 0) {
            return resolvedVar.id;
        }
        return '';
    }

    var filterList = this.bindingsList;
    if (keyword) {
        var kw = keyword.toLowerCase().trim();
        filterList = this.bindingsList.filter(function (item) {
            var cellMatch = item.cellName && item.cellName.toLowerCase().indexOf(kw) > -1;
            var varNameMatch = item.resolvedVar && item.resolvedVar.name && item.resolvedVar.name.toLowerCase().indexOf(kw) > -1;
            var idMatch = item.rawId && item.rawId.toLowerCase().indexOf(kw) > -1;
            var dwkeyMatch = item.resolvedVar && item.resolvedVar.dwkey && item.resolvedVar.dwkey.toLowerCase().indexOf(kw) > -1;
            
            var pointUuid = getPointUuid(item.resolvedVar);
            var resolvedIdMatch = pointUuid && pointUuid.toLowerCase().indexOf(kw) > -1;
            
            return cellMatch || varNameMatch || idMatch || dwkeyMatch || resolvedIdMatch;
        });
    }

    if (filterList.length === 0) {
        this.emptyView.style.display = 'flex';
        return;
    } else {
        this.emptyView.style.display = 'none';
    }

    for (var i = 0; i < filterList.length; i++) {
        var item = filterList[i];
        var tr = document.createElement('tr');
        tr.style.cssText = 'border-bottom: 1px solid #f0f0f0; transition: background 0.3s;';
        tr.className = 'vo-table-row';
        
        // 判定绑定点位的健康状态和徽章标签
        var statusHtml = '';
        var isLegacyIndex = /^\d+$/.test(item.rawId);
        var isLegacyHexId = /^[0-9a-fA-F]{32}$/.test(item.rawId);
        
        // 【核心判断】检查此点位在系统模板里是否有可用的、非UUID格式的稳定 MQTT dwkey。
        // 若存在，说明图纸尚在使用历史遗留物理ID（32位哈希），警告“旧哈希 ID”并提示更换；
        // 若没有（例如设备名称为中文未生成 dwkey），使用物理ID即为合法绑定，展示为“正常绑定”。
        var _isUUID = function (s) { return typeof s === 'string' && /^[0-9a-f]{20,}$/i.test(s); };
        var hasStableDwkey = item.resolvedVar && item.resolvedVar.dwkey && !_isUUID(item.resolvedVar.dwkey);
        
        if (isLegacyIndex) {
            statusHtml = `<span style="background: #fff7e6; color: #fa8c16; border: 1px solid #ffd591; padding: 2px 6px; border-radius: 4px; font-size: 10px; display: inline-block;">⚠️ 旧索引绑定</span>`;
        } else if (isLegacyHexId && hasStableDwkey) {
            statusHtml = `<span style="background: #fff2e8; color: #fa541c; border: 1px solid #ffbb96; padding: 2px 6px; border-radius: 4px; font-size: 10px; display: inline-block;">⚠️ 旧哈希 ID</span>`;
        } else if (!item.resolvedVar) {
            statusHtml = `<span style="background: #fff0f6; color: #eb2f96; border: 1px solid #ffadd2; padding: 2px 6px; border-radius: 4px; font-size: 10px; display: inline-block;">⚠️ 点位失效/未知</span>`;
        } else if (isLegacyHexId && !hasStableDwkey) {
            // 没有 stable dwkey 时，使用物理 UUID 绑定完全合规
            statusHtml = `<span style="background: #f6ffed; color: #52c41a; border: 1px solid #b7eb8f; padding: 2px 6px; border-radius: 4px; font-size: 10px; display: inline-block;">✅ 正常绑定</span>`;
        } else if (!item.resolvedVar.dwkey) {
            statusHtml = `<span style="background: #fff1f0; color: #f5222d; border: 1px solid #ffa39e; padding: 2px 6px; border-radius: 4px; font-size: 10px; display: inline-block;">⚠️ 缺失 DWKEY</span>`;
        } else {
            statusHtml = `<span style="background: #f6ffed; color: #52c41a; border: 1px solid #b7eb8f; padding: 2px 6px; border-radius: 4px; font-size: 10px; display: inline-block;">✅ 正常绑定</span>`;
        }

        var cellNameClean = item.cellName ? item.cellName.trim() : '未命名组件';
        var pointName = item.resolvedVar ? item.resolvedVar.name : '（未绑定或未知）';
        var dwkeyText = (item.resolvedVar && item.resolvedVar.dwkey) ? item.resolvedVar.dwkey : '<span style="color:#d9d9d9;">-</span>';
        
        var pointUuid = getPointUuid(item.resolvedVar);
        var resolvedIdText = pointUuid ? pointUuid : '<span style="color:#d9d9d9;">-</span>';
        
        tr.innerHTML = `
            <td style="padding: 12px 8px; color: #262626; font-weight: 500; font-size:12px;">${mxUtils.htmlEntities(cellNameClean)}</td>
            <td style="padding: 12px 8px; color: #8c8c8c; font-size:11px;">${mxUtils.htmlEntities(item.propertyLabel)}</td>
            <td style="padding: 12px 8px; color: #262626; font-size:12px;">
                <div style="font-weight:bold;">${mxUtils.htmlEntities(pointName)}</div>
                <div style="font-size:10px;color:#8c8c8c;margin-top:2px;">原始ID: ${item.rawId}</div>
            </td>
            <td style="padding: 12px 8px; font-family: monospace; color: #1890ff; font-size:11px;">${dwkeyText}</td>
            <td style="padding: 12px 8px; font-family: monospace; color: #595959; font-size:11px;">${resolvedIdText}</td>
            <td style="padding: 12px 8px; font-size:11px;">${statusHtml}</td>
            <td style="padding: 12px 8px; text-align: center; font-size:12px;">
                <a class="vo-action-rebind" style="color: #1890ff; cursor: pointer; text-decoration: none; font-weight: 500; font-size:11px; transition: color 0.3s;" title="点击为此组件属性更换绑定点位">更换绑定</a>
            </td>
        `;
        
        this.tableBody.appendChild(tr);

        // 绑定单个组件属性的更换点位事件
        var rebindLink = tr.querySelector('.vo-action-rebind');
        (function(selfObj, currentItem) {
            mxEvent.addListener(rebindLink, 'click', function (evt) {
                mxEvent.consume(evt);
                selfObj.openRebindDialog(currentItem);
            });
        })(this, item);
    }
};

/**
 * 弹出单个图元属性重新绑定对话框
 */
VariableOverviewDialog.prototype.openRebindDialog = function (item) {
    this.editorUi.showChooseVirvarDialog({
        title: `更换点位: ${item.cellName} [${item.propertyLabel}]`,
        currentValue: item.rawId,
        sureFn: mxUtils.bind(this, function (evt, dialog, virvar) {
            this.executeCellRebind(item, virvar);
        }),
        cancelFn: mxUtils.bind(this, function (evt, dialog) {})
    });
};

/**
 * 执行重新绑定写入，并刷新当前总览看板
 */
VariableOverviewDialog.prototype.executeCellRebind = function (item, virvar) {
    if (!virvar || !virvar.id) return;
    
    var graph = this.editorUi.editor.graph;
    var cell = item.cell;
    var styleStr = cell.style;
    var parts = styleStr.split(';');

    var cellChanged = false;

    // 根据绑定层级修改 style 属性
    if (item.bindingType === 'direct') {
        // 直接 KV 式样式，例如 pulseTargetKey=xxx; btnTargetKey=xxx;
        for (var p = 0; p < parts.length; p++) {
            var part = parts[p];
            if (part.indexOf('=') > -1) {
                var splitIdx = part.indexOf('=');
                var k = part.substring(0, splitIdx);
                if (k === item.propertyKey) {
                    parts[p] = k + '=' + encodeURIComponent(virvar.id);
                    cellChanged = true;
                    break;
                }
            }
        }
    } else {
        // JSON 内部嵌套属性更新
        // 就地修改 scanned 出来的引用，然后序列化写回
        if (item.bindingType === 'jsonSubProp') {
            item.nodeRef[item.subPropOrIndex] = virvar.id;
            
            // 同步点位 points 数组
            if (item.subPropOrIndex === 'virvarId' && Array.isArray(item.nodeRef.points)) {
                item.nodeRef.points = [virvar.id];
            }
        } else if (item.bindingType === 'virvarIds' || item.bindingType === 'controlPanelVirvarIds') {
            item.nodeRef[item.subPropOrIndex] = virvar.id;
        } else if (item.bindingType === 'variables') {
            item.nodeRef[item.subPropOrIndex].virvarId = virvar.id;
        }

        // 把修改后的 JSON 写回 style 字符串
        for (var p = 0; p < parts.length; p++) {
            var part = parts[p];
            if (part.indexOf('=') > -1) {
                var splitIdx = part.indexOf('=');
                var k = part.substring(0, splitIdx);
                if (k === item.propertyKey) {
                    parts[p] = k + '=' + encodeURIComponent(JSON.stringify(item.fullJson));
                    cellChanged = true;
                    break;
                }
            }
        }
    }

    if (cellChanged) {
        var newStyle = parts.join(';');
        graph.getModel().beginUpdate();
        try {
            graph.getModel().setStyle(cell, newStyle);
        } finally {
            graph.getModel().endUpdate();
        }

        // 同步通知样式更新并自动保存
        this.editorUi.fireEvent(new mxEventObject('styleChanged', 'cells', [cell]));
        this.editorUi.saveFile(false, true);

        // 同步将所选新变量点位更新到 backendPointsMap 映射缓存，避免重绑定后列表ID刷新延迟
        if (virvar && virvar.dwkey) {
            this.backendPointsMap = this.backendPointsMap || {};
            this.backendPointsMap[virvar.dwkey] = {
                id: virvar.pointId || virvar.id,
                dwkey: virvar.dwkey,
                deviceId: virvar.sxDeviceId || virvar.deviceId
            };
        }

        // 重新扫描并渲染表格
        this.scanBindings();
        this.renderTable(this.searchInput.value);
    }
};

/**
 * 一键自动修复功能 (One-Key Fix)
 * 
 * 功能：扫描所有组件的绑定状态，检测出带有“旧索引绑定”或“旧哈希ID绑定”等异常的项。
 *       利用绑定的变量名称，在全局系统模板变量列表 (tempRcVarList) 中精准匹配。
 *       将所有的历史索引替换为稳定的 dwkey，同时自动补全并升级本地 virvarJson 里的字段。
 * 
 * 符合 Google 编程规范，包含清晰的层级、高鲁棒性容错和日志记录。
 */
VariableOverviewDialog.prototype.runOneKeyFix = function () {
    var self = this;
    
    // 重新扫描，确保获取最新状态
    this.scanBindings();
    
    var tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];
    if (tempRcVarList.length === 0) {
        mxUtils.alert('未获取到系统模板变量配置，无法进行比对修复！');
        return;
    }

    // Helper: 检查是否为稳定的 dwkey
    var isStableDwkey = function(s) {
        if (!s) return false;
        var isNumeric = /^\d+$/.test(s);
        var isHex = /^[0-9a-fA-F]{32}$/.test(s);
        return !isNumeric && !isHex;
    };

    // 构建全局模板变量匹配字典（优先使用 name，提供 deviceId + '_' + name 联合键以及 dwkey 键匹配）
    var tempVarMapByName = {};
    var tempVarMapByDwkey = {};
    tempRcVarList.forEach(function (v) {
        if (v) {
            if (v.dwkey) {
                tempVarMapByDwkey[String(v.dwkey)] = v;
            }
            if (v.name) {
                var nameKey = v.name.trim();
                if (!tempVarMapByName[nameKey]) {
                    tempVarMapByName[nameKey] = v;
                }
                if (v.deviceId) {
                    var combinedKey = String(v.deviceId) + '_' + nameKey;
                    tempVarMapByName[combinedKey] = v;
                }
            }
        }
    });

    // 收集当前已保存的虚拟变量配置列表
    var virvarJsonStr = this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.device && this.editorUi.GLOBAL_CONFIG.device.virvarJson;
    var virvarList = [];
    if (virvarJsonStr) {
        try {
            virvarList = JSON.parse(virvarJsonStr);
        } catch (e) {
            virvarList = [];
        }
    }
    if (!Array.isArray(virvarList)) {
        virvarList = [];
    }

    // 用来聚合新/旧虚拟变量的映射表，最后写回 virvarJson
    var virvarMap = {};
    virvarList.forEach(function (v) {
        if (v && v.id) {
            virvarMap[String(v.id)] = v;
        }
    });

    // 获取所有可用虚拟变量（合并系统变量与自定义变量）
    var allVirvars = (this.editorUi && typeof this.editorUi.getAllAvailableVirvarList === 'function') ? this.editorUi.getAllAvailableVirvarList() : [];

    var toRepairList = [];

    // 遍历所有的绑定项，筛选出需要修复或更新的项
    this.bindingsList.forEach(function (item) {
        if (!item.resolvedVar) {
            return;
        }

        var tv = null;
        
        // 层级1：优先根据已绑定的 dwkey 在最新模板中寻找匹配项
        if (item.resolvedVar.dwkey) {
            tv = tempVarMapByDwkey[String(item.resolvedVar.dwkey)];
        }

        // 层级2：其次根据变量名称与设备ID精准定位模板项
        if (!tv && item.resolvedVar.name) {
            var varName = item.resolvedVar.name.trim();
            var devId = item.resolvedVar.sxDeviceId || item.resolvedVar.deviceId;
            if (devId) {
                tv = tempVarMapByName[String(devId) + '_' + varName];
            }
            if (!tv) {
                tv = tempVarMapByName[varName];
            }
        }

        // 层级3：终极兜底——如果最新模板中依然找不着，但当前绑定记录在本地已拥有稳定的 dwkey，就地生成 tv 模板对象予以自我修复
        if (!tv && isStableDwkey(item.resolvedVar.dwkey)) {
            tv = {
                dwkey: item.resolvedVar.dwkey,
                pointKey: item.resolvedVar.dwkey,
                id: item.resolvedVar.pointId || item.resolvedVar.id,
                pointId: item.resolvedVar.pointId,
                deviceId: item.resolvedVar.sxDeviceId || item.resolvedVar.deviceId,
                name: item.resolvedVar.name,
                valueType: item.resolvedVar.valueType,
                defaultValue: item.resolvedVar.defaultValue
            };
        }

        if (!tv) {
            return; // 模板中找不到该名称 of 变量，且本地无有效 dwkey，无法修复
        }

        // 生成稳定的目标 dwkey
        var targetDwkey = tv.dwkey || tv.pointKey || String(tv.id);
        
        // 校验是否需要升级ID：若当前绑定 ID (item.rawId) 依然是旧索引（纯数字）或是其他不同于 targetDwkey 的老ID
        var isLegacyIndex = /^\d+$/.test(item.rawId);
        var isDifferent = String(item.rawId) !== String(targetDwkey);

        // 获取对应的元数据对象 (用于修改 json 类型的缓存值)
        var targetObj = null;
        if (item.bindingType === 'jsonSubProp') {
            targetObj = item.nodeRef;
        } else if (item.bindingType === 'variables') {
            targetObj = item.nodeRef[item.subPropOrIndex];
        }

        // 查找最新的虚拟变量属性定义（以匹配最新配置的地址、UUID等信息）
        var latestVar = allVirvars.find(function(v) {
            return v && (String(v.id) === String(targetDwkey) || String(v.dwkey) === String(targetDwkey));
        });

        // 校验是否发生元数据不一致（地址、UUID、设备ID、dwkey 变动）
        var isMetadataMismatch = false;
        var diffDetails = [];
        if (targetObj) {
            var currentAddress = targetObj.address || '';
            var latestAddress = latestVar ? (latestVar.address || '') : (tv.address || '');
            if (String(currentAddress) !== String(latestAddress)) {
                isMetadataMismatch = true;
                diffDetails.push('变量地址: "' + (currentAddress || '无') + '" → "' + (latestAddress || '无') + '"');
            }

            var currentPointId = targetObj.pointId || '';
            var latestPointId = latestVar ? (latestVar.pointId || '') : (tv.pointId || tv.id || '');
            if (String(currentPointId) !== String(latestPointId)) {
                isMetadataMismatch = true;
                diffDetails.push('点位ID(UUID): "' + (currentPointId || '无') + '" → "' + (latestPointId || '无') + '"');
            }

            var currentSxDeviceId = targetObj.sxDeviceId || targetObj.deviceId || '';
            var latestSxDeviceId = latestVar ? (latestVar.sxDeviceId || latestVar.deviceId || '') : (tv.deviceId || tv.sxDeviceId || '');
            if (String(currentSxDeviceId) !== String(latestSxDeviceId)) {
                isMetadataMismatch = true;
                diffDetails.push('设备ID: "' + (currentSxDeviceId || '无') + '" → "' + (latestSxDeviceId || '无') + '"');
            }

            var currentDwkey = targetObj.dwkey || '';
            var latestDwkey = latestVar ? (latestVar.dwkey || latestVar.id || '') : (tv.dwkey || tv.pointKey || String(tv.id) || '');
            if (String(currentDwkey) !== String(latestDwkey)) {
                isMetadataMismatch = true;
                diffDetails.push('Dwkey: "' + (currentDwkey || '无') + '" → "' + (latestDwkey || '无') + '"');
            }
        }

        // 如果需要升级ID或存在元数据变动，加入待修复列表
        if (isLegacyIndex || isDifferent || isMetadataMismatch) {
            toRepairList.push({
                item: item,
                cellName: item.cellName,
                propertyLabel: item.propertyLabel,
                varName: (latestVar && latestVar.name) || (tv && tv.name) || item.resolvedVar.name || '未知变量',
                isLegacyIndex: isLegacyIndex,
                isDifferent: isDifferent,
                isMetadataMismatch: isMetadataMismatch,
                diffs: diffDetails,
                tv: tv,
                latestVar: latestVar,
                targetDwkey: targetDwkey,
                targetObj: targetObj
            });
        }
    });

    if (toRepairList.length === 0) {
        mxUtils.alert('所有已绑定变量的地址、UUID及标识符均与系统配置一致，无需修复！');
        return;
    }

    // 渲染对比修复预览弹窗 (符合安全性审计要求，增加 HTML 实体转义防范 XSS)
    var listHtml = toRepairList.map(function (rep) {
        var diffText = '';
        if (rep.isLegacyIndex || rep.isDifferent) {
            diffText += '<div style="color:#fa8c16;font-weight:bold;">升级绑定ID: ' + mxUtils.htmlEntities(rep.item.rawId) + ' → ' + mxUtils.htmlEntities(rep.targetDwkey) + '</div>';
        }
        if (rep.diffs && rep.diffs.length > 0) {
            rep.diffs.forEach(function (d) {
                diffText += '<div style="color:#1890ff;margin-top:2px;">• ' + mxUtils.htmlEntities(d) + '</div>';
            });
        }
        return '<tr style="border-bottom:1px solid #f0f0f0;">' +
               '<td style="padding:10px 12px;border:1px solid #e8e8e8;font-weight:bold;color:#333;">' + mxUtils.htmlEntities(rep.cellName) + '</td>' +
               '<td style="padding:10px 12px;border:1px solid #e8e8e8;color:#595959;">' + mxUtils.htmlEntities(rep.propertyLabel) + '</td>' +
               '<td style="padding:10px 12px;border:1px solid #e8e8e8;color:#722ed1;font-weight:bold;">' + mxUtils.htmlEntities(rep.varName) + '</td>' +
               '<td style="padding:10px 12px;border:1px solid #e8e8e8;line-height:1.4;">' + diffText + '</td>' +
               '</tr>';
    }).join('');

    var tableHtml = '<table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left;background:#fff;">' +
                    '<thead><tr style="background:#fafafa;font-weight:bold;border-bottom:2px solid #e8e8e8;">' +
                    '<th style="padding:10px 12px;border:1px solid #e8e8e8;width:25%;">组件名称</th>' +
                    '<th style="padding:10px 12px;border:1px solid #e8e8e8;width:20%;">绑定字段</th>' +
                    '<th style="padding:10px 12px;border:1px solid #e8e8e8;width:20%;">变量名</th>' +
                    '<th style="padding:10px 12px;border:1px solid #e8e8e8;">比对修复详情</th>' +
                    '</tr></thead>' +
                    '<tbody>' + listHtml + '</tbody>' +
                    '</table>';

    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:99999;display:flex;align-items:center;justify-content:center;font-family:\'Microsoft YaHei\',sans-serif;';
    overlay.innerHTML = `
        <div style="background:#fff;border-radius:8px;width:850px;max-height:85%;display:flex;flex-direction:column;box-shadow:0 6px 16px rgba(0,0,0,0.12);overflow:hidden;">
            <div style="padding:16px 24px;border-bottom:1px solid #f0f0f0;font-size:16px;font-weight:600;display:flex;justify-content:space-between;align-items:center;background:#fafafa;">
                <span>一键修复：变量绑定比对预览</span>
                <span class="rcui-icon rcui-icon-close vo-fix-close-icon" style="cursor:pointer;color:#8c8c8c;font-size:18px;"></span>
            </div>
            <div style="padding:20px 24px;overflow-y:auto;flex:1;">
                <div style="margin-bottom:12px;font-size:13px;color:#f5222d;font-weight:bold;line-height:1.4;">提示：比对结果如下，部分绑定变量的地址、点位UUID、设备信息或绑定ID与系统最新配置存在差异。点击“确认修复”将自动进行升级重写：</div>
                <div style="border:1px solid #d9d9d9;border-radius:4px;max-height:420px;overflow-y:auto;background:#fafafa;">${tableHtml}</div>
            </div>
            <div style="padding:16px 24px;border-top:1px solid #f0f0f0;text-align:right;background:#fafafa;">
                <button class="vo-fix-cancel-btn" style="padding:0 16px;height:32px;border:1px solid #d9d9d9;background:#fff;border-radius:4px;cursor:pointer;margin-right:8px;transition:all 0.3s;font-size:12px;color:#595959;">取消</button>
                <button class="vo-fix-confirm-btn" style="padding:0 16px;height:32px;border:none;background:#1890ff;color:#fff;border-radius:4px;cursor:pointer;transition:all 0.3s;font-size:12px;font-weight:bold;">确认修复</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    var closeOverlay = function() {
        if (overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
        }
    };

    overlay.querySelector('.vo-fix-close-icon').addEventListener('click', closeOverlay);
    overlay.querySelector('.vo-fix-cancel-btn').addEventListener('click', closeOverlay);

    overlay.querySelector('.vo-fix-confirm-btn').addEventListener('click', function() {
        closeOverlay();
        self.executeOneKeyRepair(toRepairList, virvarMap);
    });
};

/**
 * 批量执行一键修复升级与元数据覆盖更新
 * @param {Array} toRepairList 待修复项详情列表
 * @param {Object} virvarMap 虚拟变量全局映射表
 */
VariableOverviewDialog.prototype.executeOneKeyRepair = function (toRepairList, virvarMap) {
    var self = this;
    var modifiedCells = new Map(); // cell -> { propertyKey: fullJson }
    var directUpdates = []; // { cell, propertyKey, value }
    var repairedCount = toRepairList.length;

    // 执行就地数据结构修改
    toRepairList.forEach(function (rep) {
        var item = rep.item;
        var tv = rep.tv;
        var latestVar = rep.latestVar;
        var targetDwkey = rep.targetDwkey;
        var targetObj = rep.targetObj;

        // 1. 如果需要升级ID
        if (rep.isLegacyIndex || rep.isDifferent) {
            if (item.bindingType === 'direct') {
                directUpdates.push({
                    cell: item.cell,
                    propertyKey: item.propertyKey,
                    value: targetDwkey
                });
            } else {
                if (item.bindingType === 'jsonSubProp') {
                    item.nodeRef[item.subPropOrIndex] = targetDwkey;
                    if (item.subPropOrIndex === 'virvarId' && Array.isArray(item.nodeRef.points)) {
                        item.nodeRef.points = [targetDwkey];
                    }
                } else if (item.bindingType === 'virvarIds' || item.bindingType === 'controlPanelVirvarIds') {
                    item.nodeRef[item.subPropOrIndex] = targetDwkey;
                } else if (item.bindingType === 'variables') {
                    item.nodeRef[item.subPropOrIndex].virvarId = targetDwkey;
                }
            }
        }

        // 2. 如果存在元数据对象，清除旧属性并写入最新变量属性
        if (targetObj) {
            // 清除旧字段
            delete targetObj.pointId;
            delete targetObj.address;
            delete targetObj.sxDeviceId;
            delete targetObj.deviceId;
            delete targetObj.dwkey;

            // 写入新属性
            var refVar = latestVar || tv;
            if (refVar) {
                targetObj.pointId = refVar.pointId || refVar.id || null;
                targetObj.address = refVar.address || null;
                targetObj.sxDeviceId = refVar.sxDeviceId || refVar.deviceId || null;
                targetObj.deviceId = refVar.sxDeviceId || refVar.deviceId || null;
                targetObj.dwkey = refVar.dwkey || refVar.pointKey || String(refVar.id) || null;
            }
        }

        // 3. 记录 JSON 修改
        if (item.bindingType !== 'direct') {
            if (!modifiedCells.has(item.cell)) {
                modifiedCells.set(item.cell, {});
            }
            modifiedCells.get(item.cell)[item.propertyKey] = item.fullJson;
        }

        // 4. 更新全局虚拟变量缓存
        var isLegacyIndex = rep.isLegacyIndex;
        var newVirvar = {
            id: targetDwkey,
            name: (latestVar && latestVar.name) || (tv && tv.name) || item.resolvedVar.name || '',
            pointId: (latestVar && latestVar.pointId) || (tv && (tv.id || tv.pointId)) || '',
            sxDeviceId: (latestVar && (latestVar.sxDeviceId || latestVar.deviceId)) || (tv && (tv.deviceId || tv.sxDeviceId)) || (this.editorUi && this.editorUi.GLOBAL_CONFIG && (this.editorUi.GLOBAL_CONFIG.deviceId || (this.editorUi.GLOBAL_CONFIG.device && (this.editorUi.GLOBAL_CONFIG.device.id || this.editorUi.GLOBAL_CONFIG.device.deviceId)))) || '',
            dwkey: targetDwkey,
            address: (latestVar && latestVar.address) || (tv && tv.address) || '',
            valueType: (latestVar && latestVar.valueType != null) ? latestVar.valueType : ((tv && tv.valueType != null) ? tv.valueType : (item.resolvedVar.valueType != null ? item.resolvedVar.valueType : 0)),
            defaultValue: (latestVar && latestVar.defaultValue != null) ? latestVar.defaultValue : ((tv && tv.defaultValue != null) ? tv.defaultValue : (item.resolvedVar.defaultValue || '')),
            points: [targetDwkey],
            sys: true,
            customFunc: `const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];`,
            dataType: (latestVar && (latestVar.dataType || latestVar.identifier || latestVar.logicName)) || (tv && (tv.dataType || tv.identifier || tv.logicName)) || '-',
            identifier: (latestVar && (latestVar.dataType || latestVar.identifier || latestVar.logicName)) || (tv && (tv.dataType || tv.identifier || tv.logicName)) || '-',
            logicName: (latestVar && (latestVar.dataType || latestVar.identifier || latestVar.logicName)) || (tv && (tv.dataType || tv.identifier || tv.logicName)) || '-',
            latestValue: (latestVar && latestVar.latestValue != null) ? latestVar.latestValue : ((tv && tv.latestValue != null) ? tv.latestValue : '-'),
            readAndWrite: (latestVar && latestVar.readAndWrite != null) ? latestVar.readAndWrite : ((tv && tv.readAndWrite != null) ? tv.readAndWrite : 0),
            rwType: (latestVar && latestVar.rwType != null) ? latestVar.rwType : ((tv && tv.rwType != null) ? tv.rwType : 0),
            writable: (latestVar && latestVar.writable != null) ? latestVar.writable : ((tv && tv.writable != null) ? tv.writable : 0),
            remark: (latestVar && latestVar.remark) || (tv && tv.remark) || '',
            unit: (latestVar && latestVar.unit) || (tv && tv.unit) || '',
            regexSn: (latestVar && latestVar.regexSn) || (tv && tv.regexSn) || '',
            regexFunction: (latestVar && latestVar.regexFunction) || (tv && tv.regexFunction) || '',
        };

        virvarMap[targetDwkey] = newVirvar;
        if (isLegacyIndex && virvarMap.hasOwnProperty(item.rawId)) {
            delete virvarMap[item.rawId];
        }
    });

    // 批量写回 mxGraph
    var graph = this.editorUi.editor.graph;
    graph.getModel().beginUpdate();
    try {
        modifiedCells.forEach(function (propJsonMap, cell) {
            var styleStr = cell.style || '';
            var parts = styleStr.split(';');
            var changed = false;
            for (var p = 0; p < parts.length; p++) {
                var part = parts[p];
                if (part.indexOf('=') > -1) {
                    var splitIdx = part.indexOf('=');
                    var k = part.substring(0, splitIdx);
                    if (propJsonMap.hasOwnProperty(k)) {
                        parts[p] = k + '=' + encodeURIComponent(JSON.stringify(propJsonMap[k]));
                        changed = true;
                    }
                }
            }
            if (changed) {
                graph.getModel().setStyle(cell, parts.join(';'));
            }
        });

        directUpdates.forEach(function (upd) {
            var styleStr = upd.cell.style || '';
            var parts = styleStr.split(';');
            var changed = false;
            for (var p = 0; p < parts.length; p++) {
                var part = parts[p];
                if (part.indexOf('=') > -1) {
                    var splitIdx = part.indexOf('=');
                    var k = part.substring(0, splitIdx);
                    if (k === upd.propertyKey) {
                        parts[p] = k + '=' + encodeURIComponent(upd.value);
                        changed = true;
                        break;
                    }
                }
            }
            if (changed) {
                graph.getModel().setStyle(upd.cell, parts.join(';'));
            }
        });
    } catch (err) {
        console.error('[一键修复] 写入 mxGraph 样式失败:', err);
        mxUtils.alert('一键修复保存图纸样式失败，请重试！');
        return;
    } finally {
        graph.getModel().endUpdate();
    }

    var updatedList = Object.keys(virvarMap).map(function (k) {
        return virvarMap[k];
    });
    var newJson = JSON.stringify(updatedList);

    // 后台同步保存
    this.editorUi.saveVirvarJson(newJson, mxUtils.bind(this, function (res) {
        var modifiedCellsArr = Array.from(modifiedCells.keys());
        directUpdates.forEach(function (upd) {
            if (modifiedCellsArr.indexOf(upd.cell) === -1) {
                modifiedCellsArr.push(upd.cell);
            }
        });
        self.editorUi.fireEvent(new mxEventObject('styleChanged', 'cells', modifiedCellsArr));
        self.editorUi.saveFile(false, true);

        self.scanBindings();
        self.loadBackendPoints().then(function () {
            self.renderTable(self.searchInput.value);
            mxUtils.alert('成功一键修复并更新了 ' + repairedCount + ' 个点位绑定的相关元数据地址！已自动保存修改！');
        });
    }), mxUtils.bind(this, function (err) {
        console.error('[一键修复] 后台同步 virvarJson 失败:', err);
        mxUtils.alert('已更新绑定，但向后台同步变量配置失败，请手动保存！');
    }));
};

/**
 * 重新通过正则字段进行匹配修复 (Regex Fix)
 */
/**
 * 重新通过正则字段进行控制面板匹配修复 (Rebind all event-bound control panels)
 * 查找画布中所有绑定了控制面板的事件组件，并使用相同名称的控制面板执行重新绑定与自愈
 * 符合 Google 编程规范，配以详细中文注释
 */
VariableOverviewDialog.prototype.runRegexFix = async function () {
    var self = this;
    var ui = this.editorUi;
    var graph = ui.editor.graph;
    var cells = graph.getModel().getDescendants(graph.getModel().getRoot());
    
    // 用于收集所有绑定了控制面板的组件及事件信息
    var panelBindingsToRepair = [];
    var uniqueSns = new Set();
    
    for (var i = 0; i < cells.length; i++) {
        var cell = cells[i];
        if (!cell.style) continue;
        
        var styleStr = cell.style;
        var parts = styleStr.split(';');
        
        // 遍历解析组件的样式属性，寻找单击事件与双击事件中的控制面板绑定配置
        for (var p = 0; p < parts.length; p++) {
            var part = parts[p];
            var eqIdx = part.indexOf('=');
            if (eqIdx > 0) {
                var k = part.substring(0, eqIdx);
                var v = part.substring(eqIdx + 1);
                
                // 只对单击与双击事件中存储的 JSON 字段进行解析校验
                if (k === 'singleClickEvent' || k === 'doubleClickEvent') {
                    try {
                        var decoded = decodeURIComponent(v);
                        var propObj = JSON.parse(decoded);
                        // 如果存在 controlPanelId 且不为空，表明当前事件关联了控制面板
                        if (propObj && (propObj.controlPanelId || propObj.controlPanelName)) {
                            var cName = propObj.controlPanelName || '';
                            var cId = propObj.controlPanelId || '';
                            
                            // 获取触发组件名称，即正则表达式匹配所依据的设备 SN 序列号
                            var triggerControlName = getStylePropFromCell(cell, graph, 'title', '') || 
                                                     getStylePropFromCell(cell, graph, 'defaultTitle', '');
                            if (!triggerControlName && cell.value) {
                                var titleDiv = document.createElement('div');
                                titleDiv.innerHTML = typeof cell.value === 'string' ? cell.value : (cell.value.getAttribute('label') || '');
                                triggerControlName = titleDiv.textContent || titleDiv.innerText || '';
                            }
                            triggerControlName = (triggerControlName || '').trim();
                            
                            panelBindingsToRepair.push({
                                cell: cell,
                                cellName: triggerControlName || cell.id || '(无名组件)',
                                eventKey: k,
                                eventProp: propObj,
                                controlPanelName: cName,
                                controlPanelId: cId,
                                triggerControlName: triggerControlName
                            });
                            
                            if (triggerControlName) {
                                uniqueSns.add(triggerControlName);
                            }
                        }
                    } catch(e) {
                        // 忽略无效或不完整的 JSON 配置
                    }
                }
            }
        }
    }
    
    // 如果没有找到任何控制面板绑定关系，则直接进行友好提示
    if (panelBindingsToRepair.length === 0) {
        mxUtils.alert('当前画纸上未发现任何绑定了控制面板事件的组件。');
        return;
    }
    
    // ── 展示预分析比对数据加载动画 ──
    var prepLoading = document.createElement('div');
    prepLoading.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.45);z-index:999999;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:\'Microsoft YaHei\',sans-serif;';
    prepLoading.innerHTML = '<div style="width:36px;height:36px;border:3px solid rgba(255,255,255,0.3);border-top-color:#1890ff;border-radius:50%;animation:rcPanelMatchSpin 0.8s linear infinite;"></div>' +
                            '<div style="color:#fff;margin-top:12px;font-size:14px;text-shadow:0 1px 2px rgba(0,0,0,0.5);">正在比对最新正则匹配关系，请稍候...</div>';
    if (!document.getElementById('rc-panel-match-spin-style')) {
        var styleEl = document.createElement('style');
        styleEl.id = 'rc-panel-match-spin-style';
        styleEl.textContent = '@keyframes rcPanelMatchSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }';
        document.head.appendChild(styleEl);
    }
    document.body.appendChild(prepLoading);

    try {
        // ── 第二步：并行批量请求后端匹配 of 物理点位列表，建立 SN -> Points 字典 ──
        var snPointsMap = {};
        var uniqueSnsArr = Array.from(uniqueSns);
        var fetchPromises = uniqueSnsArr.map(function(sn) {
            return api.findMonitorByRegex({
                regexSn: sn || '',
                regexFunction: ''
            }).then(function(res) {
                var list = [];
                if (res && res.result) {
                    if (Array.isArray(res.result)) list = res.result;
                    else if (Array.isArray(res.result.records)) list = res.result.records;
                    else if (Array.isArray(res.result.data)) list = res.result.data;
                } else if (res && Array.isArray(res.data)) {
                    list = res.data;
                } else if (res && Array.isArray(res)) {
                    list = res;
                }
                snPointsMap[sn] = list;
            }).catch(function(err) {
                console.error('[正则修复-分析] 获取 SN: ' + sn + ' 的点位列表失败:', err);
                snPointsMap[sn] = [];
            });
        });
        
        // ── 第三步：获取系统内所有的控制面板模板 data ──
        var loadPanelsPromise = loadAllControlPanels(ui);
        
        var results = await Promise.all([Promise.all(fetchPromises), loadPanelsPromise]);
        var allPanels = results[1] || [];

        // ── 建立点位 ID 到 dwkey 的字典映射，用于回填分析 ──
        var tempRcVarList = (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.templete && ui.GLOBAL_CONFIG.templete.rcVariableList) || [];
        var dwkeyById = {};
        var virvarJsonStr = ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device && ui.GLOBAL_CONFIG.device.virvarJson;
        if (virvarJsonStr) {
            try {
                var allVv = JSON.parse(virvarJsonStr);
                if (Array.isArray(allVv)) {
                    allVv.forEach(function (v) {
                        if (v && v.pointId != null && Array.isArray(v.points) && v.points.length > 0) {
                            var pt = v.points[0];
                            if (pt && !/^[0-9a-f]{20,}$/i.test(pt)) {
                                dwkeyById[String(v.pointId)] = pt;
                            }
                        }
                    });
                }
            } catch(e) {}
        }
        if (Array.isArray(tempRcVarList) && tempRcVarList.length > 0) {
            tempRcVarList.forEach(function (v) {
                if (v && v.id != null && v.dwkey) {
                    dwkeyById[String(v.id)] = v.dwkey;
                }
            });
        }

        let effectiveDeviceSn = '';
        if (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device) {
            var dev = ui.GLOBAL_CONFIG.device;
            effectiveDeviceSn = dev.snSerial || dev.sn || '';
            if (!effectiveDeviceSn && dev.slaveUrl) {
                try {
                    var slaveJson = JSON.parse(decodeURIComponent(dev.slaveUrl));
                    if (slaveJson && slaveJson.sn) {
                        effectiveDeviceSn = slaveJson.sn;
                    } else if (slaveJson && slaveJson.snSerial) {
                        effectiveDeviceSn = slaveJson.snSerial;
                    }
                } catch (e) {}
            }
        }

        // 回填 dwkey 到所有分析字典里的点位对象中，保障预览时显示正确的绑定键值 ──
        var isUUID = function(s) {
            return typeof s === 'string' && /^[0-9a-f-]{20,}$/i.test(s);
        };
        for (var snKey in snPointsMap) {
            var pts = snPointsMap[snKey] || [];
            pts.forEach(function(p) {
                if (p) {
                    if (p.dwkey && isUUID(p.dwkey)) {
                        p.dwkey = '';
                    }
                    if (!p.dwkey && dwkeyById[String(p.id)] && !isUUID(dwkeyById[String(p.id)])) {
                        p.dwkey = dwkeyById[String(p.id)];
                    }
                    // Google 编程规范：若点位没有直接关联的 dwkey，尝试根据 point.deviceId 匹配预载的子设备 SN 进行物理键值合成
                    let pDeviceSn = p.deviceSn || '';
                    if (!pDeviceSn && p.deviceId && ui.deviceSnMap && ui.deviceSnMap[String(p.deviceId)]) {
                        pDeviceSn = ui.deviceSnMap[String(p.deviceId)];
                    }
                    if (!pDeviceSn) {
                        pDeviceSn = effectiveDeviceSn;
                    }
                    if (!p.dwkey && pDeviceSn && p.address) {
                        if (p.dataType) {
                            p.dwkey = "t_" + pDeviceSn + "_" + p.dataType + p.address;
                        } else {
                            p.dwkey = "t_" + pDeviceSn + "_" + p.address;
                        }
                    }
                    if (!p.dwkey) {
                        var fallbackKey = p.pointKey || p.key || p.dataKey || '';
                        if (fallbackKey && !isUUID(fallbackKey)) {
                            p.dwkey = fallbackKey;
                        }
                    }
                    if (p.dwkey && !isUUID(p.dwkey)) {
                        p.pointKey = p.dwkey;
                        p.key = p.dwkey;
                        p.dataKey = p.dwkey;
                    }
                }
            });
        }
        
        // ============================================================
        // [嵌合体 id 治理-预览] 用后端权威 dwkey 计算虚拟变量 id 偏移修复计划
        // pointId -> dwkey 取自 snPointsMap（已回填 dwkey）；graph 为主画布，
        // 用于发现主画布中直接引用了嵌合体 id 的组件。
        // ============================================================
        var _healPid2Dwkey = {};
        for (var _hsn in snPointsMap) {
            var _hpts = snPointsMap[_hsn] || [];
            for (var _hp = 0; _hp < _hpts.length; _hp++) {
                var _hpt = _hpts[_hp];
                if (_hpt && _hpt.id != null && _hpt.dwkey && !/^[0-9a-f-]{20,}$/i.test(_hpt.dwkey)) {
                    _healPid2Dwkey[String(_hpt.id)] = String(_hpt.dwkey);
                }
            }
        }
        var _healVirvarArr = [];
        try { _healVirvarArr = JSON.parse(virvarJsonStr || '[]'); } catch (_he) {}
        var _healPlanPreview = computeHealPlan({
            virvarArr: _healVirvarArr,
            pointIdToDwkey: _healPid2Dwkey,
            graph: graph
        });

        // ── 第四步：解析比对每个控制面板中各点位新旧匹配关系 ──
        var previewList = [];
        panelBindingsToRepair.forEach(function(item) {
            var panel = allPanels.find(function(p) {
                return p.name === item.controlPanelName || p.id === String(item.controlPanelId);
            });
            if (!panel) {
                previewList.push({
                    cellName: item.cellName,
                    cellId: item.cell.id,
                    controlPanelName: item.controlPanelName,
                    error: '未找到控制面板模板'
                });
                return;
            }
            
            var panelContent = panel.content || '';
            var isPanelRegexType = panelContent.indexOf('ctrlPanelType=regex') > -1 ||
                panelContent.indexOf('ctrlPanelType="regex"') > -1 ||
                panelContent.indexOf('ctrlPanelType=&quot;regex&quot;') > -1;
                
            var details = [];
            if (isPanelRegexType) {
                var fields = parseRegexFieldsFromPanelContent(panel.content, graph);
                var pointsForSn = snPointsMap[item.triggerControlName] || [];
                
                fields.forEach(function(fItem) {
                    // 查找老绑定
                    var oldBinding = null;
                    if (item.eventProp && Array.isArray(item.eventProp.controlPanelBindings)) {
                        oldBinding = item.eventProp.controlPanelBindings.find(function(b) {
                            return String(b.cellId) === String(fItem.cellId) && 
                                   b.propKey === fItem.propKey && 
                                   (fItem.variableName ? b.variableName === fItem.variableName : true);
                        });
                    }
                    var oldAddress = (oldBinding && oldBinding.pointKey) ? oldBinding.pointKey : '(未绑定)';
                    
                    // 资深全栈架构师设计：严格正则匹配算法，符合 Google 编程规范，若未严格对齐则直接未命中
                    var matchedPoint = pointsForSn.find(function(pt) {
                        if (!pt) return false;
                        var pRegexFunc = pt.regexFunction || pt.regex_sn_function || pt.regex_function;
                        // 严格匹配参数顺序：以点位上的 regexFunction 作为模式去对齐控制面板的字段 fItem.field
                        return pRegexFunc && testRegexMatch(pRegexFunc, fItem.field);
                    });
                    
                    // [严格匹配] 不再回退老绑定：字段与点位 regexFunction 不严格一致即视为未匹配，由人工核对后重绑
                    var matchedFromOld = false;
                    if (!matchedPoint) {
                        console.log('[正则修复-预览] 字段未严格匹配，将丢弃:', fItem.field);
                    }
                    
                    var newAddress = matchedPoint ? (matchedPoint.dwkey || matchedPoint.pointKey || matchedPoint.key || matchedPoint.dataKey || '(无key)') : '(未匹配到)';
                    
                    details.push({
                        title: fItem.cellTitle || fItem.variableName || '(未知属性)',
                        regex: fItem.field,
                        oldAddress: oldAddress,
                        newAddress: newAddress,
                        matched: !!matchedPoint,
                        matchedFromOld: matchedFromOld
                    });
                });
            }
            
            previewList.push({
                cellName: item.cellName,
                cellId: item.cell.id,
                controlPanelName: item.controlPanelName,
                isRegex: isPanelRegexType,
                details: details
            });
        });

        // 移除预加载动画
        if (prepLoading.parentNode) {
            prepLoading.parentNode.removeChild(prepLoading);
        }

        // 构造确认提示层
        var listHtml = previewList.map(function(item) {
            var detailHtml = '';
            if (item.error) {
                detailHtml = '<div style="color:#f5222d;padding-left:12px;">' + item.error + '</div>';
            } else if (item.isRegex) {
                if (item.details.length === 0) {
                    detailHtml = '<div style="color:#8c8c8c;padding-left:12px;">此面板未声明任何正则映射字段</div>';
                } else {
                    detailHtml = '<table style="width:100%;border-collapse:collapse;margin-top:6px;font-size:11px;background:#fff;border:1px solid #e8e8e8;">' +
                                 '<thead><tr style="background:#fafafa;border-bottom:1px solid #e8e8e8;color:#595959;text-align:left;">' +
                                 '<th style="padding:6px;border:1px solid #e8e8e8;">控制面板组件/变量</th>' +
                                 '<th style="padding:6px;border:1px solid #e8e8e8;">正则标识</th>' +
                                 '<th style="padding:6px;border:1px solid #e8e8e8;">当前绑定地址</th>' +
                                 '<th style="padding:6px;border:1px solid #e8e8e8;">最新修复地址</th>' +
                                 '</tr></thead><tbody>' +
                                 item.details.map(function(d) {
                                     var diffStyle = '';
                                     if (d.oldAddress !== d.newAddress) {
                                         diffStyle = 'background-color:#feffe6;font-weight:bold;color:#d46b08;';
                                     }
                                     var newAddrText = d.matched ? d.newAddress : '<span style="color:#f5222d;">' + d.newAddress + '</span>';
                                     if (d.matchedFromOld) {
                                         newAddrText += ' <span style="color:#52c41a;font-size:10px;">(已自动补全老版本)</span>';
                                     }
                                     return '<tr style="border-bottom:1px solid #f0f0f0;' + diffStyle + '">' +
                                            '<td style="padding:6px;border:1px solid #e8e8e8;">' + mxUtils.htmlEntities(d.title) + '</td>' +
                                            '<td style="padding:6px;border:1px solid #e8e8e8;color:#8c8c8c;">' + mxUtils.htmlEntities(d.regex) + '</td>' +
                                            '<td style="padding:6px;border:1px solid #e8e8e8;color:#8c8c8c;">' + mxUtils.htmlEntities(d.oldAddress) + '</td>' +
                                            '<td style="padding:6px;border:1px solid #e8e8e8;">' + newAddrText + '</td>' +
                                            '</tr>';
                                 }).join('') +
                                 '</tbody></table>';
                }
            } else {
                detailHtml = '<div style="color:#52c41a;padding-left:12px;">普通面板（不使用正则匹配，将直接绑定虚拟变量 ID）</div>';
            }
            
            return '<div style="padding:12px;border-bottom:1px solid #f0f0f0;font-size:12px;line-height:1.5;">' +
                   '<div style="margin-bottom:4px;"><b>触发组件:</b> <span style="color:#1890ff;font-weight:bold;">' + mxUtils.htmlEntities(item.cellName) + '</span> (ID: ' + item.cellId + ')</div>' +
                   '<div style="margin-bottom:4px;color:#595959;"><b>绑定的控制面板:</b> ' + mxUtils.htmlEntities(item.controlPanelName) + '</div>' +
                   '<div>' + detailHtml + '</div>' +
                   '</div>';
        }).join('');
        
        // [嵌合体 id 治理] 构造预览 HTML 块（改动前→改动后 id）
        var healBlockHtml = '';
        if (_healPlanPreview.hasChanges) {
            var healRecRows = _healPlanPreview.recordChanges.filter(function (c) { return c.action !== 'keep'; }).map(function (c) {
                var op = c.action === 'delete' ? '删除重复' : '修正id';
                var col = c.action === 'delete' ? '#8c8c8c' : '#d46b08';
                return '<tr><td style="padding:6px;border:1px solid #e8e8e8;color:' + col + ';">' + op + '</td>' +
                    '<td style="padding:6px;border:1px solid #e8e8e8;color:' + col + ';">' + mxUtils.htmlEntities(c.oldId) + '</td>' +
                    '<td style="padding:6px;border:1px solid #e8e8e8;color:#52c41a;font-weight:bold;">→ ' + mxUtils.htmlEntities(c.newId) + '</td></tr>';
            }).join('');
            var healBindRows = _healPlanPreview.bindingChanges.map(function (b) {
                return '<tr><td style="padding:6px;border:1px solid #e8e8e8;">' + mxUtils.htmlEntities(String(b.cell.id)) + '</td>' +
                    '<td style="padding:6px;border:1px solid #e8e8e8;">' + mxUtils.htmlEntities(b.propKey) + '</td>' +
                    '<td style="padding:6px;border:1px solid #e8e8e8;color:#f5222d;">' + mxUtils.htmlEntities(b.oldVirvarId) + '</td>' +
                    '<td style="padding:6px;border:1px solid #e8e8e8;color:#52c41a;font-weight:bold;">' + mxUtils.htmlEntities(b.newVirvarId) + '</td></tr>';
            }).join('');
            healBlockHtml = '<div style="margin-top:14px;padding:10px 12px;border:1px solid #faad14;border-radius:4px;background:#fffbe6;">' +
                '<div style="font-size:13px;font-weight:600;color:#d46b08;margin-bottom:6px;">虚拟变量 id 偏移治理（改动前 → 改动后）</div>' +
                (healBindRows ? ('<table style="width:100%;border-collapse:collapse;font-size:11px;background:#fff;border:1px solid #e8e8e8;margin-bottom:8px;">' +
                    '<thead><tr style="background:#fafafa;color:#595959;text-align:left;"><th style="padding:6px;border:1px solid #e8e8e8;">组件ID</th><th style="padding:6px;border:1px solid #e8e8e8;">属性</th><th style="padding:6px;border:1px solid #e8e8e8;">改动前 id</th><th style="padding:6px;border:1px solid #e8e8e8;">改动后 id</th></tr></thead>' +
                    '<tbody>' + healBindRows + '</tbody></table>') : '') +
                (healRecRows ? ('<table style="width:100%;border-collapse:collapse;font-size:11px;background:#fff;border:1px solid #e8e8e8;">' +
                    '<thead><tr style="background:#fafafa;color:#595959;text-align:left;"><th style="padding:6px;border:1px solid #e8e8e8;">操作</th><th style="padding:6px;border:1px solid #e8e8e8;">原 id</th><th style="padding:6px;border:1px solid #e8e8e8;">规范为</th></tr></thead>' +
                    '<tbody>' + healRecRows + '</tbody></table>') : '') +
                '</div>';
        }

        var overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:99999;display:flex;align-items:center;justify-content:center;font-family:\'Microsoft YaHei\',sans-serif;';
        overlay.innerHTML = `
            <div style="background:#fff;border-radius:8px;width:750px;max-height:85%;display:flex;flex-direction:column;box-shadow:0 6px 16px rgba(0,0,0,0.12);">
                <div style="padding:16px 24px;border-bottom:1px solid #f0f0f0;font-size:16px;font-weight:600;display:flex;justify-content:space-between;align-items:center;">
                    <span>确认批量重配控制面板正则</span>
                    <span class="rcui-icon rcui-icon-close vo-regex-close-icon" style="cursor:pointer;color:#8c8c8c;font-size:18px;"></span>
                </div>
                <div style="padding:16px 24px;overflow-y:auto;flex:1;">
                    <div style="margin-bottom:12px;font-size:13px;color:#f5222d;font-weight:bold;line-height:1.4;">提示：比对结果如下，黄底加粗标记表示发生地址变化的变量。点击“确认”将应用最新匹配：</div>
                    <div style="border:1px solid #d9d9d9;border-radius:4px;max-height:450px;overflow-y:auto;background:#fafafa;">${listHtml}</div>
                    ${healBlockHtml}
                </div>
                <div style="padding:16px 24px;border-top:1px solid #f0f0f0;text-align:right;">
                    <button class="vo-regex-cancel-btn" style="padding:0 16px;height:32px;border:1px solid #d9d9d9;background:#fff;border-radius:4px;cursor:pointer;margin-right:8px;transition:all 0.3s;font-size:12px;">取消</button>
                    <button class="vo-regex-confirm-btn" style="padding:0 16px;height:32px;border:none;background:#1890ff;color:#fff;border-radius:4px;cursor:pointer;transition:all 0.3s;font-size:12px;">确认修复与重构</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(overlay);
        
        var closeFn = function() {
            if (overlay.parentNode) {
                overlay.parentNode.removeChild(overlay);
            }
        };
        
        overlay.querySelector('.vo-regex-close-icon').addEventListener('click', closeFn);
        overlay.querySelector('.vo-regex-cancel-btn').addEventListener('click', closeFn);
        
        overlay.querySelector('.vo-regex-confirm-btn').addEventListener('click', async function() {
            closeFn();
            await self.executeBatchControlPanelRebind(panelBindingsToRepair, Array.from(uniqueSns));
            // [嵌合体 id 治理-应用] 重构后 virvarJson 已更新，按最终状态重算并应用 id 治理
            try {
                if (_healPlanPreview.hasChanges) {
                    var _finalArr = [];
                    try { _finalArr = JSON.parse(ui.GLOBAL_CONFIG.device.virvarJson || '[]'); } catch (_fe) {}
                    var _finalPlan = computeHealPlan({
                        virvarArr: _finalArr,
                        pointIdToDwkey: _healPid2Dwkey,
                        graph: graph
                    });
                    if (_finalPlan.hasChanges) {
                        applyPlan(_finalPlan, { app: ui, graph: graph });
                        await persistPlan(_finalPlan, ui);
                        console.log('[正则修复-id治理] 已应用, 记录变更:', _finalPlan.recordChanges.length, '绑定变更:', _finalPlan.bindingChanges.length);
                    }
                }
            } catch (_healApplyErr) {
                console.error('[正则修复-id治理] 应用失败:', _healApplyErr);
            }
        });
    } catch(err) {
        if (prepLoading.parentNode) {
            prepLoading.parentNode.removeChild(prepLoading);
        }
        console.error('[正则修复-预分析] 失败:', err);
        showDetailedErrorDialog(err, '正则修复分析失败');
    }
};

/**
 * 批量执行控制面板重新配置与自愈
 * @param {Array} panelBindingsToRepair 待重绑的事件配置信息列表
 * @param {Array} uniqueSns 画纸中所有不重复的触发组件 SN 数组
 */
VariableOverviewDialog.prototype.executeBatchControlPanelRebind = async function (panelBindingsToRepair, uniqueSns) {
    var self = this;
    var ui = this.editorUi;
    var graph = ui.editor.graph;
    
    // ── 第一步：在页面展示匹配重叠加载动画 ──
    var loadingMask = document.createElement('div');
    loadingMask.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.45);z-index:999999;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:\'Microsoft YaHei\',sans-serif;';
    loadingMask.innerHTML = '<div style="width:36px;height:36px;border:3px solid rgba(255,255,255,0.3);border-top-color:#1890ff;border-radius:50%;animation:rcPanelMatchSpin 0.8s linear infinite;"></div>' +
                            '<div style="color:#fff;margin-top:12px;font-size:14px;text-shadow:0 1px 2px rgba(0,0,0,0.5);">正在重构控制面板绑定关系，请稍候...</div>';
    
    if (!document.getElementById('rc-panel-match-spin-style')) {
        var styleEl = document.createElement('style');
        styleEl.id = 'rc-panel-match-spin-style';
        styleEl.textContent = '@keyframes rcPanelMatchSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }';
        document.head.appendChild(styleEl);
    }
    document.body.appendChild(loadingMask);
    
    try {
        // ── 第二步：并行批量请求后端匹配的物理点位列表，建立 SN -> Points 字典，极大优化网络消耗 ──
        var snPointsMap = {};
        var fetchPromises = uniqueSns.map(function(sn) {
            return api.findMonitorByRegex({
                regexSn: sn || '',
                regexFunction: ''
            }).then(function(res) {
                var list = [];
                if (res && res.result) {
                    if (Array.isArray(res.result)) list = res.result;
                    else if (Array.isArray(res.result.records)) list = res.result.records;
                    else if (Array.isArray(res.result.data)) list = res.result.data;
                } else if (res && Array.isArray(res.data)) {
                    list = res.data;
                } else if (res && Array.isArray(res)) {
                    list = res;
                }
                snPointsMap[sn] = list;
            }).catch(function(err) {
                console.error('[正则修复] 获取 SN: ' + sn + ' 的点位列表失败:', err);
                snPointsMap[sn] = [];
            });
        });
        
        // ── 第三步：获取系统内所有的控制面板模板 data ──
        var loadPanelsPromise = loadAllControlPanels(ui);
        
        var results = await Promise.all([Promise.all(fetchPromises), loadPanelsPromise]);
        var allPanels = results[1] || [];

        // ── 建立点位 ID 到 dwkey 的字典映射，用于物理回写与虚拟变量生成 ──
        var tempRcVarList = (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.templete && ui.GLOBAL_CONFIG.templete.rcVariableList) || [];
        var dwkeyById = {};
        var virvarJsonStr = ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device && ui.GLOBAL_CONFIG.device.virvarJson;
        if (virvarJsonStr) {
            try {
                var allVv = JSON.parse(virvarJsonStr);
                if (Array.isArray(allVv)) {
                    allVv.forEach(function (v) {
                        if (v && v.pointId != null && Array.isArray(v.points) && v.points.length > 0) {
                            var pt = v.points[0];
                            if (pt && !/^[0-9a-f]{20,}$/i.test(pt)) {
                                dwkeyById[String(v.pointId)] = pt;
                            }
                        }
                    });
                }
            } catch(e) {}
        }
        if (Array.isArray(tempRcVarList) && tempRcVarList.length > 0) {
            tempRcVarList.forEach(function (v) {
                if (v && v.id != null && v.dwkey) {
                    dwkeyById[String(v.id)] = v.dwkey;
                }
            });
        }

        let effectiveDeviceSn = '';
        if (ui.GLOBAL_CONFIG && ui.GLOBAL_CONFIG.device) {
            var dev = ui.GLOBAL_CONFIG.device;
            effectiveDeviceSn = dev.snSerial || dev.sn || '';
            if (!effectiveDeviceSn && dev.slaveUrl) {
                try {
                    var slaveJson = JSON.parse(decodeURIComponent(dev.slaveUrl));
                    if (slaveJson && slaveJson.sn) {
                        effectiveDeviceSn = slaveJson.sn;
                    } else if (slaveJson && slaveJson.snSerial) {
                        effectiveDeviceSn = slaveJson.snSerial;
                    }
                } catch (e) {}
            }
        }

        // 回填 dwkey 到所有获取的点位上，保障实际执行绑定与虚拟变量写入时，能够拿到有效的绑定键值，而非无Key或Uuid ──
        var isUUID = function(s) {
            return typeof s === 'string' && /^[0-9a-f-]{20,}$/i.test(s);
        };
        for (var snKey in snPointsMap) {
            var pts = snPointsMap[snKey] || [];
            pts.forEach(function(p) {
                if (p) {
                    if (p.dwkey && isUUID(p.dwkey)) {
                        p.dwkey = '';
                    }
                    if (!p.dwkey && dwkeyById[String(p.id)] && !isUUID(dwkeyById[String(p.id)])) {
                        p.dwkey = dwkeyById[String(p.id)];
                    }
                    // Google 编程规范：若点位没有直接关联的 dwkey，尝试根据 point.deviceId 匹配预载的子设备 SN 进行物理键值合成
                    let pDeviceSn = p.deviceSn || '';
                    if (!pDeviceSn && p.deviceId && ui.deviceSnMap && ui.deviceSnMap[String(p.deviceId)]) {
                        pDeviceSn = ui.deviceSnMap[String(p.deviceId)];
                    }
                    if (!pDeviceSn) {
                        pDeviceSn = effectiveDeviceSn;
                    }
                    if (!p.dwkey && pDeviceSn && p.address) {
                        if (p.dataType) {
                            p.dwkey = "t_" + pDeviceSn + "_" + p.dataType + p.address;
                        } else {
                            p.dwkey = "t_" + pDeviceSn + "_" + p.address;
                        }
                    }
                    if (!p.dwkey) {
                        var fallbackKey = p.pointKey || p.key || p.dataKey || '';
                        if (fallbackKey && !isUUID(fallbackKey)) {
                            p.dwkey = fallbackKey;
                        }
                    }
                    if (p.dwkey && !isUUID(p.dwkey)) {
                        p.pointKey = p.dwkey;
                        p.key = p.dwkey;
                        p.dataKey = p.dwkey;
                    }
                }
            });
        }
        
        // ── 第四步：解析当前 device.virvarJson 列表并擦除已存的老 'regex_' 临时正则变量 ──
        var oldVirvars = [];
        try {
            var virvarJsonStr = ui.GLOBAL_CONFIG.device && ui.GLOBAL_CONFIG.device.virvarJson;
            if (virvarJsonStr) {
                oldVirvars = JSON.parse(virvarJsonStr);
            }
        } catch(e) {}
        if (!Array.isArray(oldVirvars)) {
            oldVirvars = [];
        }
        
        var virvarMap = {};
        oldVirvars.forEach(function(vv) {
            if (vv && vv.id && !String(vv.id).startsWith('regex_')) {
                virvarMap[String(vv.id)] = vv;
            }
        });
        
        // ── 第五步：循环处理所有待修复的图元事件绑定 ──
        var modifiedCells = new Map();
        var successCount = 0;
        
        panelBindingsToRepair.forEach(function(item) {
            var panel = allPanels.find(function(p) {
                return p.name === item.controlPanelName || p.id === String(item.controlPanelId);
            });
            
            if (!panel) {
                console.warn('[正则修复] 未找到对应的控制面板模板:', item.controlPanelName, 'ID:', item.controlPanelId);
                return;
            }
            
            // 重新确立绑定的控制面板 id 和 name 一致性
            item.eventProp.controlPanelId = panel.id;
            item.eventProp.controlPanelName = panel.name;
            
            var panelContent = panel.content || '';
            var isPanelRegexType = panelContent.indexOf('ctrlPanelType=regex') > -1 ||
                panelContent.indexOf('ctrlPanelType="regex"') > -1 ||
                panelContent.indexOf('ctrlPanelType=&quot;regex&quot;') > -1;
                
            if (isPanelRegexType) {
                // 1. 正则面板：重新检索面板 XML 中的正则需求字段，并执行正则重新对齐
                var fields = parseRegexFieldsFromPanelContent(panel.content, graph);
                var pointsForSn = snPointsMap[item.triggerControlName] || [];
                var bindingInfoList = [];
                
                fields.forEach(function(fItem) {
                    // 查找老绑定，用于在正则匹配失败时自动补全/复用
                    var oldBinding = null;
                    if (item.eventProp && Array.isArray(item.eventProp.controlPanelBindings)) {
                        oldBinding = item.eventProp.controlPanelBindings.find(function(b) {
                            return String(b.cellId) === String(fItem.cellId) && 
                                   b.propKey === fItem.propKey && 
                                   (fItem.variableName ? b.variableName === fItem.variableName : true);
                        });
                    }

                    // 资深全栈架构师设计：严格正则匹配算法，符合 Google 编程规范，若未严格对齐则直接未命中
                    var matchedPoint = pointsForSn.find(function(pt) {
                        if (!pt) return false;
                        var pRegexFunc = pt.regexFunction || pt.regex_sn_function || pt.regex_function;
                        // 严格匹配参数顺序：以点位上的 regexFunction 作为模式去对齐控制面板的字段 fItem.field
                        return pRegexFunc && testRegexMatch(pRegexFunc, fItem.field);
                    });
                    
                    // [严格匹配] 不再回退老绑定：字段与点位 regexFunction 不严格一致即丢弃，不生成 virvar
                    if (!matchedPoint) {
                        console.log('[正则修复-丢弃] 字段未严格匹配，已丢弃:', fItem.field);
                    }
                    
                    if (matchedPoint) {
                        var pointKey = matchedPoint.dwkey || matchedPoint.pointKey || matchedPoint.key || matchedPoint.dataKey;
                        bindingInfoList.push({
                            item: fItem,
                            regexFunction: fItem.field,
                            matched: true,
                            pointKey: pointKey,
                            rawPoint: matchedPoint,
                            targetRemark: matchedPoint.remark || matchedPoint.name || ''
                        });
                        
                        // 自愈/动态生成对应的虚拟变量，并追加进全局 virvarMap
                        var vid = 'regex_' + String(matchedPoint.id);
                        var newVv = {
                            id: vid,
                            name: matchedPoint.name || matchedPoint.remark,
                            remark: matchedPoint.remark || matchedPoint.name,
                            templeteId: matchedPoint.templeteId,
                            valueType: matchedPoint.valueType != null ? matchedPoint.valueType : 2,
                            defaultValue: matchedPoint.defaultValue != null ? matchedPoint.defaultValue : '',
                            pointId: matchedPoint.id,
                            sxDeviceId: matchedPoint.deviceId,
                            points: [pointKey],
                            sys: true,
                            customFunc: 'const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];'
                        };
                        virvarMap[vid] = newVv;
                    } else {
                        bindingInfoList.push({
                            item: fItem,
                            regexFunction: fItem.field,
                            matched: false,
                            pointKey: '',
                            rawPoint: null,
                            targetRemark: ''
                        });
                    }
                });
                
                // 将重新匹配好的 bindings 回写到事件属性对象中
                item.eventProp.controlPanelBindings = bindingInfoList.map(function(info) {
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
                
                // 普通面板绑定字段清空，避免混乱
                delete item.eventProp.controlPanelVirvarIds;
            } else {
                // 2. 普通面板：提取普通虚拟变量，直接放入 controlPanelVirvarIds
                var panelVirvarIds = extractVirvarIdsFromPanelContent(panel.content, graph);
                if (panelVirvarIds.length > 0) {
                    item.eventProp.controlPanelVirvarIds = panelVirvarIds;
                } else {
                    delete item.eventProp.controlPanelVirvarIds;
                }
                // 正则绑定清空
                delete item.eventProp.controlPanelBindings;
            }
            
            // 将准备好回写的 style 数据在 modifiedCells 中暂存
            if (!modifiedCells.has(item.cell)) {
                modifiedCells.set(item.cell, {});
            }
            modifiedCells.get(item.cell)[item.eventKey] = item.eventProp;
            successCount++;
        });
        
        // ── 第六步：更新 mxGraph 画布中所有发生更新的 cell 样式属性 ──
        graph.getModel().beginUpdate();
        try {
            modifiedCells.forEach(function (propJsonMap, cell) {
                var styleStr = cell.style || '';
                var parts = styleStr.split(';');
                var changed = false;
                for (var p = 0; p < parts.length; p++) {
                    var part = parts[p];
                    var eqIdx = part.indexOf('=');
                    if (eqIdx > 0) {
                        var k = part.substring(0, eqIdx);
                        if (propJsonMap.hasOwnProperty(k)) {
                            parts[p] = k + '=' + encodeURIComponent(JSON.stringify(propJsonMap[k]));
                            changed = true;
                        }
                    }
                }
                if (changed) graph.getModel().setStyle(cell, parts.join(';'));
            });
        } finally {
            graph.getModel().endUpdate();
        }
        
        // ── 第七步：重新组装并持久化保存全局虚拟变量配置 ──
        var mergedVirvars = Object.keys(virvarMap).map(function(key) { return virvarMap[key]; });
        ui.GLOBAL_CONFIG.device.virvarJson = JSON.stringify(mergedVirvars);
        
        // ── 第八步：彻底清洗全局 hasUsedPointJson 中多余的以 regex_ 开头的老变量 ──
        try {
            var usedJsonStr = ui.GLOBAL_CONFIG.device && ui.GLOBAL_CONFIG.device.hasUsedPointJson;
            if (usedJsonStr) {
                var oldUsedPoints = JSON.parse(usedJsonStr);
                if (Array.isArray(oldUsedPoints)) {
                    var cleanedUsedPoints = oldUsedPoints.filter(function(up) {
                        return up && up.id && !String(up.id).startsWith('regex_');
                    });
                    ui.GLOBAL_CONFIG.device.hasUsedPointJson = JSON.stringify(cleanedUsedPoints);
                }
            }
        } catch(e) {}
        
        // ── 第九步：统一持久化入口（全画布重扫 + 防覆盖丢失守卫 + 保存）──
        await ui.persistUsedPoints();
        
        // 触发更新事件并保存编辑器文件
        ui.fireEvent(new mxEventObject('styleChanged', 'cells', Array.from(modifiedCells.keys())));
        ui.saveFile(false, true);
        
        // 重新扫描对话框列表并渲染表格
        self.scanBindings();
        await self.loadBackendPoints();
        self.renderTable(self.searchInput.value);
        
        mxUtils.alert('控制面板正则重新绑定匹配成功！共处理 ' + successCount + ' 个事件绑定。');
    } catch(err) {
        console.error('[正则修复] 批量重配置执行失败:', err);
        showDetailedErrorDialog(err, '正则修复重构执行失败');
    } finally {
        if (loadingMask.parentNode) {
            loadingMask.parentNode.removeChild(loadingMask);
        }
    }
};

/**
 * 辅助函数：根据点位键名获取 cell 样式的指定属性值
 */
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
 * 辅助函数：正则字段严格匹配，转发到共享工具 regexStrictMatch（禁止子串/部分匹配）
 */
function testRegexMatch(pattern, val) { return strictRegexMatch(pattern, val); }

/**
 * 辅助函数：解析控制面板内容 XML，提取其中声明的所有需要进行正则映射的字段结构
 */
function parseRegexFieldsFromPanelContent(content, graph) {
    var fields = [];
    if (!content) return fields;
    var tempContainer = document.createElement('div');
    tempContainer.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;';
    document.body.appendChild(tempContainer);
    try {
        var tempGraph = new Graph(tempContainer, null, null, graph.getStylesheet(), graph.themes);
        var doc = mxUtils.parseXml(content);
        var codec = new mxCodec(doc);
        codec.decode(doc.documentElement, tempGraph.getModel());
        tempGraph.setDefaultParent(null);
        
        var allCells = tempGraph.model.cells;
        for (var id in allCells) {
            var cell = allCells[id];
            if (!tempGraph.getModel().isRoot(cell)) {
                var cellRegexField = getStylePropFromCell(cell, tempGraph, 'regexFunction', '') || 
                                     getStylePropFromCell(cell, tempGraph, 'regexField', '');
                var rcDpropStr = getStylePropFromCell(cell, tempGraph, 'rcDprop', '');
                var propKeysArr = rcDpropStr ? rcDpropStr.split(',').filter(k => k) : [];
                
                // 补充 StaticPointPropMap
                if (typeof StaticPointPropMap !== 'undefined' && StaticPointPropMap) {
                    Object.keys(StaticPointPropMap).forEach(function(k) {
                        if (!propKeysArr.includes(k) && getStylePropFromCell(cell, tempGraph, k, '')) {
                            propKeysArr.push(k);
                        }
                    });
                }
                // 补充通用数据接口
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
                        
                        var cTitle = getStylePropFromCell(cell, tempGraph, 'title', '') || 
                                     getStylePropFromCell(cell, tempGraph, 'defaultTitle', '');
                        if (!cTitle && cell.value) {
                            var titleDiv = document.createElement('div');
                            titleDiv.innerHTML = typeof cell.value === 'string' ? cell.value : (cell.value.getAttribute('label') || '');
                            cTitle = titleDiv.textContent || titleDiv.innerText || '';
                        }
                        
                        if (!propStr || !propObj) {
                            if (cellRegexField) {
                                fields.push({
                                    cellId: cell.id,
                                    cellTitle: cTitle,
                                    propKey: propKey,
                                    field: cellRegexField
                                });
                            }
                            continue;
                        }
                        
                        if (propKey === 'formulaCalculatorValues' && propObj && Array.isArray(propObj.variables)) {
                            propObj.variables.forEach(function(v) {
                                var f = v.regexFunction || v.regexField || cellRegexField;
                                if (f) {
                                    fields.push({
                                        cellId: cell.id,
                                        cellTitle: cTitle,
                                        propKey: propKey,
                                        variableName: v.name,
                                        field: f
                                    });
                                }
                            });
                        } else if (propKey === 'controlPanelVirvarIds' && propObj && Array.isArray(propObj.variables)) {
                            propObj.variables.forEach(function(v) {
                                var f = v.regexFunction || v.regexField || cellRegexField;
                                if (f) {
                                    fields.push({
                                        cellId: cell.id,
                                        cellTitle: cTitle,
                                        propKey: propKey,
                                        variableName: v.name,
                                        field: f
                                    });
                                }
                            });
                        } else if ((propKey === 'virvarIds' || propKey === 'configurablePanelValues') && propObj && Array.isArray(propObj.points)) {
                            propObj.points.forEach(function(pt, ptIdx) {
                                var f = (pt && (pt.regexFunction || pt.regexField)) || cellRegexField;
                                if (f) {
                                    fields.push({
                                        cellId: cell.id,
                                        cellTitle: cTitle,
                                        propKey: propKey,
                                        subPropOrIndex: ptIdx,
                                        field: f
                                    });
                                }
                            });
                        } else {
                            var f = propObj.regexFunction || propObj.regexField || cellRegexField;
                            if (f) {
                                fields.push({
                                    cellId: cell.id,
                                    cellTitle: cTitle,
                                    propKey: propKey,
                                    field: f
                                });
                            }
                        }
                    }
                }
            }
        }
        tempGraph.destroy();
    } catch(e) {
        console.error('[正则解析] 从 XML 提取需求字段失败:', e);
    } finally {
        if (tempContainer.parentNode) {
            tempContainer.parentNode.removeChild(tempContainer);
        }
    }
    return fields;
}

/**
 * 辅助函数：解析普通控制面板内容 XML，提取其所使用的全部普通系统虚拟变量 ID 列表
 */
function extractVirvarIdsFromPanelContent(content, graph) {
    var ids = [];
    if (!content) return ids;
    var tempContainer = document.createElement('div');
    tempContainer.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;';
    document.body.appendChild(tempContainer);
    try {
        var tempGraph = new Graph(tempContainer, null, null, graph.getStylesheet(), graph.themes);
        var doc = mxUtils.parseXml(content);
        var codec = new mxCodec(doc);
        codec.decode(doc.documentElement, tempGraph.getModel());
        var cells = tempGraph.model.cells;
        var dpropKeys = ['commonVisible','commonRotateAnim','commonTwinkleAnim','commonStrokeColor',
            'commonFontColor','commonValueFontColor','commonTextValues','commonScript',
            'openCloseValues','flowStateValues','commonFillColors'];
        for (var pid in cells) {
            var cell = cells[pid];
            if (tempGraph.getModel().isRoot(cell)) continue;
            var style = tempGraph.getCellStyle(cell);
            var pRcDprop = mxUtils.getValue(style, 'rcDprop', null);
            var keys = pRcDprop ? pRcDprop.split(',') : [];
            for (var di = 0; di < dpropKeys.length; di++) {
                if (keys.indexOf(dpropKeys[di]) === -1) keys.push(dpropKeys[di]);
            }
            for (var ki = 0; ki < keys.length; ki++) {
                var val = mxUtils.getValue(style, keys[ki], null);
                if (!val) continue;
                try {
                    var obj = JSON.parse(decodeURIComponent(val));
                    if (obj && obj.virvarId != null) {
                        var vid = String(obj.virvarId);
                        if (ids.indexOf(vid) === -1) ids.push(vid);
                    }
                    if (obj && Array.isArray(obj.virvarIds)) {
                        obj.virvarIds.forEach(function(vid2) {
                            vid2 = String(vid2);
                            if (ids.indexOf(vid2) === -1) ids.push(vid2);
                        });
                    }
                } catch(e) {}
            }
        }
        tempGraph.destroy();
    } catch(e) {
        console.error('[普通面板] 提取已绑定变量失败:', e);
    } finally {
        if (tempContainer.parentNode) {
            tempContainer.parentNode.removeChild(tempContainer);
        }
    }
    return ids;
}

/**
 * 辅助函数：根据缓存与接口策略加载所有的控制面板模板数据
 */
function loadAllControlPanels(editorUi) {
    return new Promise(function(resolve, reject) {
        var sidebar = editorUi.sidebar;
        if (sidebar && sidebar.controlPanelCache && Array.isArray(sidebar.controlPanelCache) && sidebar.controlPanelCache.length > 0) {
            resolve(sidebar.controlPanelCache);
            return;
        }
        
        var scadaId = editorUi.GLOBAL_CONFIG.device.id || editorUi.GLOBAL_CONFIG.device.deviceId;
        var fetchRemoteList = function (targetScadaId, typeSource) {
            return api.getControlPanelListRemote({ pageNo: 1, pageSize: 1000, scadaId: targetScadaId }).then(function (res) {
                var list = [];
                if (res && (res.code === 200 || res.success)) {
                    if (res.result && Array.isArray(res.result.records)) list = res.result.records;
                    else if (res.result && Array.isArray(res.result)) list = res.result;
                    else if (Array.isArray(res)) list = res;
                }
                if (typeSource === 'global') {
                    list = list.filter(function (p) { return !p.scadaId; });
                }
                return list.map(function (p) {
                    p.source = typeSource;
                    p.id = String(p.id);
                    return p;
                });
            }).catch(function () {
                return [];
            });
        };
        
        var loadProject = scadaId ? fetchRemoteList(scadaId, 'project') : Promise.resolve([]);
        var loadGlobal = fetchRemoteList('', 'global');
        Promise.all([loadProject, loadGlobal]).then(function(results) {
            var all = (results[0] || []).concat(results[1] || []);
            if (sidebar) {
                sidebar.controlPanelCache = all;
            }
            resolve(all);
        }).catch(reject);
    });
}

/**
 * 辅助弹出层：渲染美观且详细的可滚动异常堆栈调试面板，方便用户复制完整错误供排查
 */
function showDetailedErrorDialog(err, title) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.55);z-index:999999;display:flex;align-items:center;justify-content:center;font-family:\'Microsoft YaHei\',sans-serif;';
    
    var stackText = err ? (err.stack || err.message || String(err)) : '未知错误';
    
    overlay.innerHTML = `
        <div style="background:#fff;border-radius:8px;width:600px;box-shadow:0 6px 16px rgba(0,0,0,0.15);display:flex;flex-direction:column;max-height:80%;">
            <div style="padding:16px 24px;border-bottom:1px solid #f0f0f0;font-size:16px;font-weight:600;color:#f5222d;display:flex;justify-content:space-between;align-items:center;">
                <span>${mxUtils.htmlEntities(title || '执行失败')}</span>
                <span class="vo-error-close-btn" style="cursor:pointer;color:#8c8c8c;font-size:18px;">&times;</span>
            </div>
            <div style="padding:16px 24px;overflow-y:auto;flex:1;font-size:13px;line-height:1.6;">
                <div style="margin-bottom:12px;font-weight:bold;color:#262626;">错误原因：${mxUtils.htmlEntities(err ? err.message : '未知')}</div>
                <div style="margin-bottom:8px;color:#8c8c8c;">详细调试堆栈信息 (请复制提供给开发人员)：</div>
                <textarea readonly style="width:100%;height:220px;font-family:Consolas,Monaco,monospace;font-size:11px;background:#fafafa;border:1px solid #d9d9d9;border-radius:4px;padding:8px;box-sizing:border-box;resize:none;white-space:pre;overflow:auto;">${mxUtils.htmlEntities(stackText)}</textarea>
            </div>
            <div style="padding:12px 24px;border-top:1px solid #f0f0f0;text-align:right;background:#fafafa;border-bottom-left-radius:8px;border-bottom-right-radius:8px;">
                <button class="vo-error-confirm-btn" style="padding:0 16px;height:32px;border:none;background:#f5222d;color:#fff;border-radius:4px;cursor:pointer;transition:all 0.3s;font-size:12px;">关闭</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(overlay);
    
    var closeFn = function() {
        if (overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
        }
    };
    
    overlay.querySelector('.vo-error-close-btn').addEventListener('click', closeFn);
    overlay.querySelector('.vo-error-confirm-btn').addEventListener('click', closeFn);
}
