import { mxUtils, mxEvent, mxEventObject } from '../../core/mxgraph';
import BaseDialog from "./BaseDialog";
import api from '../utils/api.js';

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
    
    // 1. 收集当前画布所有组件中绑定的设备 ID
    var deviceIds = [];
    
    // 1.1 从扫描出的绑定列表收集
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
    
    // 1.2 从全局模板变量列表中收集
    var tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];
    tempRcVarList.forEach(function (v) {
        if (v && v.deviceId && deviceIds.indexOf(String(v.deviceId)) === -1) {
            deviceIds.push(String(v.deviceId));
        }
    });

    // 1.3 从全局已配置变量 virvarJson 中收集
    try {
        var virvarJsonStr = this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.device && this.editorUi.GLOBAL_CONFIG.device.virvarJson;
        if (virvarJsonStr) {
            var virvarList = JSON.parse(virvarJsonStr);
            virvarList.forEach(function (v) {
                if (v) {
                    var devId = v.sxDeviceId || v.deviceId;
                    if (devId && deviceIds.indexOf(String(devId)) === -1) {
                        deviceIds.push(String(devId));
                    }
                }
            });
        }
    } catch (e) {}

    // 如果没有任何关联的设备 ID，则无需加载，直接返回成功
    if (deviceIds.length === 0) {
        this.backendPointsMap = {};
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
        results.forEach(function (records) {
            if (Array.isArray(records)) {
                records.forEach(function (m) {
                    var key = m.pointKey || m.dwkey || m.key || m.dataKey || '';
                    if (key && key !== '-') {
                        dwkeyMap[key] = m;
                    }
                });
            }
        });
        self.backendPointsMap = dwkeyMap;
        console.log('[变量总览] 后端点位映射缓存构建成功，记录数:', Object.keys(dwkeyMap).length);
    }).catch(function (err) {
        console.error('[变量总览] 并行加载后端点位接口出错:', err);
        self.backendPointsMap = {};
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
        try {
            var virvarJsonStr = self.editorUi.GLOBAL_CONFIG && self.editorUi.GLOBAL_CONFIG.device && self.editorUi.GLOBAL_CONFIG.device.virvarJson;
            if (virvarJsonStr) {
                var virvarList = JSON.parse(virvarJsonStr);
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
                            defaultValue: item.defaultValue
                        };
                        // 核心加固：如果点位 UUID 缺失 (新点位系统在 virvarJson 中可能为 null)，尝试从 tempRcVarList 模板中通过 dwkey 找回真正的数据库 Point ID (id 字段)
                        if (!resolved.pointId && resolved.dwkey) {
                            for (var k = 0; k < tempRcVarList.length; k++) {
                                var v = tempRcVarList[k];
                                if (v && v.dwkey === resolved.dwkey) {
                                    resolved.pointId = v.id || v.pointId;
                                    break;
                                }
                            }
                        }
                        return resolved;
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
        var cellLabel = cell.value && typeof cell.value === 'string' ? cell.value : '';

        // 预解析 title 和 dataTitle
        for (var p = 0; p < parts.length; p++) {
            var part = parts[p];
            if (part.indexOf('=') > -1) {
                var splitIdx = part.indexOf('=');
                var k = part.substring(0, splitIdx);
                var v = decodeURIComponent(part.substring(splitIdx + 1));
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
        this.editorUi.fireEvent(new mxEventObject('styleChanged'));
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

    if (!mxUtils.confirm("是否确认开始一键修复所有旧索引绑定？这将会把所有具有相同变量名称的旧索引/旧ID绑定自动升级为稳定的业务数据键(dwkey)并补全相关字段。")) {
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

    var repairedCount = 0;
    var modifiedCells = new Map(); // cell -> { propertyKey: fullJson }
    var directUpdates = []; // { cell, propertyKey, value }

    // 遍历所有的绑定项，筛选出需要修复的项并就地修正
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
        
        // 校验是否需要修复：若当前绑定 ID (item.rawId) 依然是旧索引（纯数字）或是其他不同于 targetDwkey 的老ID，则触发修复
        var isLegacyIndex = /^\d+$/.test(item.rawId);
        var isDifferent = String(item.rawId) !== String(targetDwkey);
        
        if (isLegacyIndex || isDifferent) {
            repairedCount++;
            
            // 生成新虚拟变量配置项，并补全缺失的业务字段
            var newVirvar = {
                id: targetDwkey,
                name: tv.name || item.resolvedVar.name || '',
                pointId: tv.id || tv.pointId || '',
                sxDeviceId: tv.deviceId || tv.sxDeviceId || '',
                dwkey: targetDwkey,
                address: tv.address || '',
                valueType: tv.valueType != null ? tv.valueType : (item.resolvedVar.valueType != null ? item.resolvedVar.valueType : 0),
                defaultValue: tv.defaultValue != null ? tv.defaultValue : (item.resolvedVar.defaultValue || ''),
                points: [targetDwkey],
                sys: true,
                customFunc: `const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];`,
                dataType: tv.dataType || tv.identifier || tv.logicName || '-',
                identifier: tv.dataType || tv.identifier || tv.logicName || '-',
                logicName: tv.dataType || tv.identifier || tv.logicName || '-',
                latestValue: tv.latestValue != null ? tv.latestValue : '-',
                readAndWrite: tv.readAndWrite != null ? tv.readAndWrite : 0,
                remark: tv.remark || '',
                unit: tv.unit || '',
                regexSn: tv.regexSn || '',
                regexFunction: tv.regexFunction || '',
            };

            // 将新变量写入映射表，如果存在旧索引用作键则予以删除清理
            virvarMap[targetDwkey] = newVirvar;
            if (isLegacyIndex && virvarMap.hasOwnProperty(item.rawId)) {
                delete virvarMap[item.rawId];
            }

            // 就地更新内存中引用对象的标识符值，方便序列化写回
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

                // 记录当前 Cell 对应属性的 JSON 更新
                if (!modifiedCells.has(item.cell)) {
                    modifiedCells.set(item.cell, {});
                }
                modifiedCells.get(item.cell)[item.propertyKey] = item.fullJson;
            }
        }
    });

    if (repairedCount === 0) {
        mxUtils.alert('无可修复的旧索引绑定变量点位！');
        return;
    }

    // 将更改批量应用于 mxGraph 模型事务中
    var graph = this.editorUi.editor.graph;
    graph.getModel().beginUpdate();
    try {
        // 处理嵌套 JSON 属性的反序列化与写回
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

        // 处理直接 KV 属性写回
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

    // 将更新后的 virvarMap 序列化为新的 JSON 配置
    var updatedList = Object.keys(virvarMap).map(function (k) {
        return virvarMap[k];
    });
    var newJson = JSON.stringify(updatedList);

    // 调用 saveVirvarJson 保存到后台并同步更新 GLOBAL_CONFIG
    this.editorUi.saveVirvarJson(newJson, mxUtils.bind(this, function (res) {
        // 发送 styleChanged 通知，并执行图纸全局自动保存
        self.editorUi.fireEvent(new mxEventObject('styleChanged'));
        self.editorUi.saveFile(false, true);

        // 重新同步加载后端点位并渲染最新数据
        self.scanBindings();
        self.loadBackendPoints().then(function () {
            self.renderTable(self.searchInput.value);
            mxUtils.alert('成功一键修复并升级了 ' + repairedCount + ' 个点位绑定标识符，已自动保存修改！');
        });
    }), mxUtils.bind(this, function (err) {
        console.error('[一键修复] 后台同步 virvarJson 失败:', err);
        mxUtils.alert('升级了图元绑定，但向后台同步变量配置失败，请手动保存！');
    }));
};
