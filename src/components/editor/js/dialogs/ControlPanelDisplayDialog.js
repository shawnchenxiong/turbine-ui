import { mxWindow, mxUtils, mxCodec, mxEvent, mxConstants } from "../../core/mxgraph";
import { Graph } from "../Graph";
import api from "../utils/api";
import { StaticPointPropMap } from "../panels/datas/StaticPropMap";

export default ControlPanelDisplayDialog;

function ControlPanelDisplayDialog(app, panelOrId, triggerContext) {
    this.app = app;
    this.triggerContext = triggerContext || {};
    this.triggerControlName = this.triggerContext.triggerControlName || '';
    this.triggerCell = this.triggerContext.triggerCell || null;
    if (typeof panelOrId === 'object') {
        this.panel = panelOrId;
        this.panelId = panelOrId.id;
    } else {
        this.panelId = panelOrId;
        this.panel = null;
    }
}

function getStyleProp(cell, graph, propKey, defValue = '') {
    if (!cell) return defValue;

    let styleStr = typeof cell.getStyle === 'function' ? cell.getStyle() : '';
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

    const obj = graph.getCellStyle(cell);
    if (obj) {
        const val = mxUtils.getValue(obj, propKey, null);
        if (val !== null) return val;
    }

    return defValue;
}

function normalizeListResponse(res) {
    let list = [];

    if (res) {
        if (Array.isArray(res)) {
            list = res;
        } else if (res.result) {
            if (Array.isArray(res.result)) list = res.result;
            else if (Array.isArray(res.result.records)) list = res.result.records;
        } else if (res.data) {
            if (Array.isArray(res.data)) list = res.data;
            else if (Array.isArray(res.data.records)) list = res.data.records;
        }
    }

    return Array.isArray(list) ? list : [];
}

ControlPanelDisplayDialog.prototype.show = async function () {
    var self = this;

    // ====================================================================
    // 快速路径 1：优先使用已传入的完整面板对象（含 content）
    // ====================================================================
    if (this.panel && this.panel.content) {
        await self.createDialog(this.panel);
        return;
    }

    // ====================================================================
    // 辅助函数：从 URL 的 search 或 hash 部分提取查询参数
    // 兼容 ?scadaId=xxx 和 #/?scadaId=xxx 两种路由格式
    // ====================================================================
    var getQueryParam = function (name) {
        var reg = new RegExp('(^|&|\\\\?)' + name + '=([^&]*)(&|$)');
        var r = window.location.search.substr(1).match(reg);
        if (r != null) return unescape(r[2]);
        var hash = window.location.hash;
        var qIndex = hash.indexOf('?');
        if (qIndex > -1) {
            r = hash.substring(qIndex + 1).match(reg);
            if (r != null) return unescape(r[2]);
        }
        return null;
    };

    var panelId = self.panelId;
    console.log('[控制面板加载] 开始加载面板, panelId:', panelId);

    // ====================================================================
    // 快速路径 2：通过后端 queryById 接口直接按 ID 精确查询
    // 这是最高效的方式，一次请求即可获取到完整面板数据
    // ====================================================================
    try {
        var directRes = await api.getControlPanelByIdRemote({ id: panelId });
        var directData = directRes.data || directRes;

        if (directData) {
            // 适配多种后端返回格式
            var directPanel = null;
            if (directData.result && directData.result.content) {
                directPanel = directData.result;
            } else if (directData.content) {
                directPanel = directData;
            } else if (directData.data && directData.data.content) {
                directPanel = directData.data;
            }

            if (directPanel && directPanel.content) {
                console.log('[控制面板加载] 通过 queryById 加载成功:', directPanel.name || panelId);
                await self.createDialog(directPanel);
                return;
            }
        }
        console.warn('[控制面板加载] queryById 未返回有效数据, 降级到列表搜索');
    } catch (directErr) {
        console.warn('[控制面板加载] queryById 请求失败, 降级到列表搜索:', directErr);
    }

    // ====================================================================
    // 降级路径：从面板列表中搜索（同时搜索项目面板 + 全局面板）
    // ====================================================================
    var scadaId = getQueryParam('scadaId') || getQueryParam('id') || getQueryParam('deviceId');
    console.log('[控制面板加载] 列表搜索降级, scadaId:', scadaId, ', panelId:', panelId);

    // 辅助函数：从 API 响应中提取面板列表
    var extractList = function (res) {
        var data = res.data || res;
        var list = [];
        if (data && (data.code === 200 || data.success)) {
            if (data.result && Array.isArray(data.result.records)) {
                list = data.result.records;
            } else if (data.result && Array.isArray(data.result)) {
                list = data.result;
            } else if (data.data && Array.isArray(data.data)) {
                list = data.data;
            }
        } else if (Array.isArray(data)) {
            list = data;
        }
        return list;
    };

    try {
        // 并行请求：项目面板列表 + 全局面板列表
        var fetchProject = scadaId
            ? api.getControlPanelListRemote({ pageNo: 1, pageSize: 1000, scadaId: scadaId })
            : Promise.resolve([]);
        var fetchGlobal = api.getControlPanelListRemote({ pageNo: 1, pageSize: 1000, scadaId: '' });

        var results = await Promise.all([
            fetchProject.catch(function () { return []; }),
            fetchGlobal.catch(function () { return []; })
        ]);

        var projectList = Array.isArray(results[0]) ? results[0] : extractList(results[0]);
        var globalList = Array.isArray(results[1]) ? results[1] : extractList(results[1]);
        // 全局面板过滤（排除有 scadaId 的项目面板）
        globalList = globalList.filter(function (p) { return !p.scadaId; });

        var allPanels = projectList.concat(globalList);
        console.log('[控制面板加载] 列表搜索结果: 项目面板', projectList.length, '个, 全局面板', globalList.length, '个');

        var foundPanel = allPanels.find(function (p) { return String(p.id) === String(panelId); });

        if (foundPanel && foundPanel.content) {
            console.log('[控制面板加载] 从列表中找到面板:', foundPanel.name || panelId);
            await self.createDialog(foundPanel);
        } else {
            console.error('[控制面板加载] 所有路径均未找到面板, panelId:', panelId);
            mxUtils.alert('无法加载控制面板数据 (ID: ' + panelId + ')');
        }
    } catch (listErr) {
        console.error('[控制面板加载] 列表搜索异常:', listErr);
        mxUtils.alert('无法加载控制面板数据');
    }
};

ControlPanelDisplayDialog.prototype.fetchAllMonitorPoints = async function () {
    const deviceRes = await api.getDeviceList({
        page: 1,
        pageSize: 9999,
        deviceName: '',
        snSerial: '',
        sn: '',
        online: 0,
        active: 0,
        alarm: 0
    });

    const deviceList = normalizeListResponse(deviceRes);
    const allPoints = [];

    for (let i = 0; i < deviceList.length; i++) {
        const device = deviceList[i];
        if (!device || !device.id) continue;

        try {
            const pointRes = await api.getMonitorList({ deviceId: device.id, pageNo: 1, page: 1, pageSize: 9999 });
            const pointList = normalizeListResponse(pointRes);
            pointList.forEach(point => {
                if (point) {
                    point.deviceSn = device.sn || device.snSerial;
                    allPoints.push(point);
                }
            });
        } catch (e) {
            console.error('获取设备点位失败:', device.id, e);
        }
    }

    return allPoints;
};

ControlPanelDisplayDialog.prototype.applyRegexBindings = async function (graph) {
    console.log('[正则绑定-入口] triggerControlName:', JSON.stringify(this.triggerControlName));
    if (!this.triggerControlName) {
        console.log('[正则绑定-入口] triggerControlName 为空，直接退出');
        return;
    }

    // 先快速遍历检查是否有配置了 regexField 的控件，如果没有则直接退出，省去大量的网络请求和后端遍历
    const allCells = graph.model.cells;
    let hasRegexField = false;
    for (var id in allCells) {
        var cell = allCells[id];
        if (!graph.getModel().isRoot(cell)) {
            const regexField = getStyleProp(cell, graph, 'regexField', '');
            if (regexField) {
                hasRegexField = true;
                console.log('[正则绑定-入口] 发现 regexField 组件, cellId:', cell.id, 'regexField:', regexField);
                break;
            }
        }
    }

    if (!hasRegexField) {
        console.log('[正则控制面板] 当前控制面板是普通面板(未配置 regexField)，跳过所有后端点位匹配数据遍历。');
        return;
    }

    const allPoints = await this.fetchAllMonitorPoints();
    console.log('[正则绑定-入口] 获取到的点位总数:', allPoints ? allPoints.length : 0);
    if (!Array.isArray(allPoints) || allPoints.length === 0) {
        console.log('[正则绑定-入口] 点位列表为空，直接退出');
        return;
    }

    const matchedVirvars = [];

    // ============================================================
    // 辅助函数：根据监控点位信息创建虚拟变量对象
    // ============================================================
    const createVirvarFromPoint = (point, targetRemark) => {
        let pointKey = point.dwkey || point.key;
        if (!pointKey && point.deviceSn && point.dataType && point.address) {
            pointKey = `t_${point.deviceSn}_${point.dataType}${point.address}`;
        } else if (!pointKey && point.deviceSn && point.address) {
            pointKey = `t_${point.deviceSn}_${point.address}`;
        }
        if (!pointKey) {
            pointKey = String(point.id);
        }
        console.log('[正则绑定-创建虚拟变量] point.id:', point.id, 'deviceSn:', point.deviceSn, 'dataType:', point.dataType, 'address:', point.address, 'pointKey:', pointKey);

        const virvar = {
            id: String(point.id),
            name: point.name || targetRemark,
            remark: point.remark || targetRemark,
            valueType: point.valueType != null ? point.valueType : 2,
            defaultValue: point.defaultValue != null ? point.defaultValue : '',
            pointId: point.id,
            sxDeviceId: point.deviceId,
            points: [pointKey],
            sys: true,
            customFunc: `const params = arguments[0];
const defaultValue = arguments[1];
if(!params || params.length <= 0) return defaultValue;
return params[0];`
        };
        console.log('[正则绑定-创建虚拟变量] 创建成功, virvar.id:', virvar.id, 'virvar.points:', virvar.points);
        return virvar;
    };

    // ============================================================
    // 辅助函数：判断点位是否可写（支持反向控制 / 下发）
    // 基于点位属性和 remark 关键字模糊推断
    // ============================================================
    const isPointWritable = (point) => {
        if (!point) return false;
        // 1. 优先检查 pointType / rwType / readAndWrite 等后端已定义的标记
        if (point.pointType === 'rw' || point.pointType === 'write' || point.pointType === 'readwrite') return true;
        if (point.rwType === 1 || point.rwType === 2) return true; // 1=可读可写, 2=只写
        if (point.readAndWrite === '2' || point.readAndWrite === 2) return true; // 2=可写
        if (point.writable === true || point.writable === 1) return true;
        // 2. 基于 remark / name 关键字推断是否为控制点位
        var remarkStr = (point.remark || '') + (point.name || '');
        var controlKeywords = ['控制', '设定', '下发', '设置', '启动', '停止', '开始', '频率', '压力', '目标', '给定'];
        for (var i = 0; i < controlKeywords.length; i++) {
            if (remarkStr.indexOf(controlKeywords[i]) > -1) return true;
        }
        return false;
    };

    // ============================================================
    // 辅助函数：深度填充 rcDprop JSON 对象中的全部关联字段
    // 根据 dpropKey 类型进行差异化的属性对齐设置
    // ============================================================
    const enrichPropObj = (propObj, propKey, matchedVirvar, matchedPoint, isWritable) => {
        if (!matchedVirvar) {
            // 清空绑定
            if (propObj.virvarIds !== undefined) {
                propObj.virvarIds = [];
            } else {
                propObj.virvarId = '';
            }
            return propObj;
        }

        // 1. 核心绑定：设置 virvarId / virvarIds
        if (propObj.virvarIds !== undefined) {
            propObj.virvarIds = [matchedVirvar.id];
        } else {
            propObj.virvarId = matchedVirvar.id;
        }

        var pointKey = (matchedVirvar.points && matchedVirvar.points.length > 0) ? matchedVirvar.points[0] : '';

        // 2. 根据不同组件的 dpropKey 进行差异化属性对齐
        var dpropKey = propObj.dpropKey || propKey;

        switch (dpropKey) {
            // ── 数据显示组件 ──
            case 'erchenchiDataValues':
                // consType=4 原值输出模式，确保输出类型正确
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = 4;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'attr:value';
                }
                propObj.outputType = propObj.outputType || 0;
                console.log('[正则绑定] 数据显示组件已对齐, virvarId:', matchedVirvar.id, ', pointKey:', pointKey);
                break;

            // ── 文本输入框组件 ──
            case 'htmlTextInputDefaultValues':
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = 4;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'attr:value';
                }
                propObj.outputType = propObj.outputType || 0;
                console.log('[正则绑定] 文本输入框已对齐, virvarId:', matchedVirvar.id, ', 可写:', isWritable);
                break;

            // ── 参数设定行（反向控制组件）──
            case 'singleDataBindValues':
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = 4;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'attr:value';
                }
                propObj.outputType = propObj.outputType || 0;
                console.log('[正则绑定] 参数设定行已对齐, virvarId:', matchedVirvar.id, ', 可写:', isWritable);
                break;

            // ── 脉冲控制组件 ──
            case 'pulseControlValues':
                // 脉冲控制中 virvarId 指向目标控制点位
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = 0;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'style:pulseTargetKey';
                }
                console.log('[正则绑定] 脉冲控制已对齐, virvarId:', matchedVirvar.id);
                break;

            // ── 开关切换器 ──
            case 'openCloseValues':
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = 5;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'style:stateValue';
                }
                console.log('[正则绑定] 开关切换已对齐, virvarId:', matchedVirvar.id);
                break;

            // ── 仪表盘 ──
            case 'gaugeValues':
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = 4;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'style:gaugeValue';
                }
                propObj.outputType = propObj.outputType || 0;
                console.log('[正则绑定] 仪表盘已对齐, virvarId:', matchedVirvar.id);
                break;

            // ── 进度滑块 ──
            case 'progressSliderValues':
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = 4;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'style:sliderValue';
                }
                propObj.outputType = propObj.outputType || 0;
                console.log('[正则绑定] 进度滑块已对齐, virvarId:', matchedVirvar.id);
                break;

            // ── 状态指示灯 ──
            case 'erchenchiStatusValues':
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = 4;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'attr:value';
                }
                propObj.outputType = propObj.outputType || 0;
                console.log('[正则绑定] 状态指示灯已对齐, virvarId:', matchedVirvar.id);
                break;

            // ── 其他通用组件 ──
            default:
                console.log('[正则绑定] 通用组件已对齐, dpropKey:', dpropKey, ', virvarId:', matchedVirvar.id);
                break;
        }

        return propObj;
    };

    // ============================================================
    // 主流程：遍历所有单元格，执行正则匹配和数据对齐
    // ============================================================
    graph.getModel().beginUpdate();
    try {
        for (var id in allCells) {
            var cell = allCells[id];
            if (graph.getModel().isRoot(cell)) {
                continue;
            }

            const regexField = getStyleProp(cell, graph, 'regexField', '');
            const rcDpropStr = getStyleProp(cell, graph, 'rcDprop', '');
            if (!regexField || !rcDpropStr) {
                continue;
            }

            const targetRemark = this.triggerControlName + '_' + regexField;
            const matchedPoint = allPoints.find(point => point && point.remark === targetRemark);
            const matchedVirvar = matchedPoint ? createVirvarFromPoint(matchedPoint, targetRemark) : null;
            const isWritable = isPointWritable(matchedPoint);
            const propKeys = rcDpropStr.split(',');

            console.log('[正则绑定-调试] cellId:', cell.id, 'regexField:', regexField, 'targetRemark:', targetRemark);
            console.log('[正则绑定-调试] matchedPoint:', matchedPoint ? { id: matchedPoint.id, remark: matchedPoint.remark, dwkey: matchedPoint.dwkey, key: matchedPoint.key, deviceId: matchedPoint.deviceId } : null);
            console.log('[正则绑定-调试] matchedVirvar:', matchedVirvar ? { id: matchedVirvar.id, points: matchedVirvar.points, pointId: matchedVirvar.pointId, sxDeviceId: matchedVirvar.sxDeviceId } : null);
            console.log('[正则绑定-调试] propKeys:', propKeys);

            // ─── 处理每个 rcDprop 属性键 ───
            propKeys.forEach(propKey => {
                const propStr = getStyleProp(cell, graph, propKey, '');
                let propObj;

                if (propStr) {
                    // 已有配置，解析并填充
                    try {
                        propObj = JSON.parse(decodeURIComponent(propStr));
                    } catch (e) {
                        console.error('[正则控制面板] 解析已有 dprop 失败, propKey:', propKey, e);
                        return;
                    }
                } else if (matchedVirvar) {
                    // 关键修复：dprop 属性尚未创建（用户只配了 regexField 没有手动绑定变量），
                    // 从 StaticPointPropMap 深拷贝完整模板，效果等同于手动在数据栏选择变量绑定
                    if (StaticPointPropMap[propKey]) {
                        propObj = JSON.parse(JSON.stringify(StaticPointPropMap[propKey]));
                    } else {
                        propObj = { dpropKey: propKey, virvarId: null, consType: null, key: null, outputType: 0 };
                    }
                    console.log('[正则绑定] 从模板创建 dprop 对象, propKey:', propKey);
                } else {
                    // 无匹配点位也无已有配置，跳过
                    return;
                }

                try {
                    // 深度填充所有关联字段
                    enrichPropObj(propObj, propKey, matchedVirvar, matchedPoint, isWritable);
                    var encodedProp = encodeURIComponent(JSON.stringify(propObj));
                    graph.setCellStyles(propKey, encodedProp, [cell]);
                    console.log('[正则绑定-调试] 写入成功, propKey:', propKey, 'virvarId:', propObj.virvarId, 'consType:', propObj.consType, 'key:', propObj.key);

                    // 验证写入后能否读取回来
                    var verifyStr = getStyleProp(cell, graph, propKey, '');
                    console.log('[正则绑定-调试] 验证读取, propKey:', propKey, '读回长度:', verifyStr ? verifyStr.length : 0, '非空:', !!verifyStr);
                } catch (e) {
                    console.error('[正则控制面板] 绑定点位失败, propKey:', propKey, e);
                }
            });

            // ─── 额外处理：文本输入框的输入模式 (inputMode) ───
            // 如果组件具有 htmlTextInputDefaultValues 属性且匹配了可写点位，
            // 自动将 inputMode 从默认的 'display' 切换为 'control' (下发模式)
            if (matchedVirvar && isWritable) {
                var hasTextInput = propKeys.indexOf('htmlTextInputDefaultValues') > -1;
                if (hasTextInput) {
                    graph.setCellStyles('inputMode', 'control', [cell]);
                    console.log('[正则绑定] 文本输入框 inputMode 已设为 control (可写点位)');
                }
            }

            // ─── 额外处理：参数设定行的反向控制事件 (singleClickEvent) ───
            // 如果组件具有 singleDataBindValues 属性且匹配了可写点位，
            // 自动配置 singleClickEvent 以支持 Enter 键触发反向控制下发
            if (matchedVirvar && isWritable) {
                var hasSingleDataBind = propKeys.indexOf('singleDataBindValues') > -1;
                if (hasSingleDataBind) {
                    var pointKey = (matchedVirvar.points && matchedVirvar.points.length > 0) ? matchedVirvar.points[0] : '';

                    // 检查当前 cell 的子级是否有 inputPart (参数设定行特征)
                    var inputPartCell = null;
                    for (var ci = 0; ci < cell.getChildCount(); ci++) {
                        var childCell = cell.getChildAt(ci);
                        var childStyle = graph.getCellStyle(childCell);
                        if (mxUtils.getValue(childStyle, 'childType', '') === 'inputPart') {
                            inputPartCell = childCell;
                            break;
                        }
                    }

                    if (inputPartCell && pointKey) {
                        // 构建 singleClickEvent 配置：ctrlType=2 表示从输入框取值下发
                        // 注意：pointValueCellId 必须指向 inputPart 子级，因为只有它的 mxRc_htmlInput
                        // 形状渲染器会创建 div_{cellId} 容器并包含 .inputEle 元素
                        var clickEvent = {
                            clickType: 0,     // 反向控制点位
                            ctrlType: 2,      // 从输入框取值
                            pointKey: pointKey,
                            pointValueDirect: null,
                            pointValueVirvarId: null,
                            pointValueCellId: inputPartCell.id, // 指向 inputPart 子级（包含 .inputEle 的 div）
                            pointValueConsProp: {
                                valType: 'input',
                                fixed: false,
                                hasLabelCol: false,
                                valDisable: false,
                                cons: [{ cot: 0, min: null, max: null, val: null }]
                            },
                            commandContent: null,
                            changePageId: null,
                            outerLink: null
                        };
                        graph.setCellStyles('singleClickEvent', encodeURIComponent(JSON.stringify(clickEvent)), [cell]);
                        console.log('[正则绑定] 参数设定行 singleClickEvent 已配置反向控制, pointKey:', pointKey, 'inputPartCellId:', inputPartCell.id);
                    }
                }
            }

            // ─── 额外处理：文本输入框的反向控制事件 ───
            if (matchedVirvar && isWritable) {
                var hasHtmlTextInput = propKeys.indexOf('htmlTextInputDefaultValues') > -1;
                if (hasHtmlTextInput) {
                    var textPointKey = (matchedVirvar.points && matchedVirvar.points.length > 0) ? matchedVirvar.points[0] : '';
                    if (textPointKey) {
                        // 文本输入框的反向控制通过 handleHtmlInputEnter 自动处理，
                        // 它从 htmlTextInputDefaultValues 中读取 virvarId，
                        // 只需确保 inputMode=control 即可（已在上面设置）
                        console.log('[正则绑定] 文本输入框反向控制已就绪, pointKey:', textPointKey);
                    }
                }
            }

            if (matchedVirvar) {
                matchedVirvars.push(matchedVirvar);
            }
        }
    } finally {
        graph.getModel().endUpdate();
    }

    // ============================================================
    // 将匹配的虚拟变量合并到全局配置中
    // ============================================================
    if (matchedVirvars.length > 0) {
        const existingVirvarJson = this.app.GLOBAL_CONFIG?.device?.virvarJson;
        const existingUsedJson = this.app.GLOBAL_CONFIG?.device?.hasUsedPointJson;
        let virvarArr = [];
        let usedArr = [];
        if (Array.isArray(existingVirvarJson)) {
            virvarArr = existingVirvarJson.slice();
        } else if (typeof existingVirvarJson === 'string' && existingVirvarJson.length > 0) {
            try {
                virvarArr = JSON.parse(existingVirvarJson);
            } catch (e) {
                virvarArr = [];
            }
        }
        if (Array.isArray(existingUsedJson)) {
            usedArr = existingUsedJson.slice();
        } else if (typeof existingUsedJson === 'string' && existingUsedJson.length > 0) {
            try {
                usedArr = JSON.parse(existingUsedJson);
            } catch (e) {
                usedArr = [];
            }
        }

        const virvarMap = {};
        virvarArr.forEach(item => {
            if (item && item.id != null) {
                virvarMap[String(item.id)] = item;
            }
        });
        matchedVirvars.forEach(item => {
            if (item && item.id != null) {
                virvarMap[String(item.id)] = item;
            }
        });

        const usedMap = {};
        usedArr.forEach(item => {
            if (item && item.id != null) {
                usedMap[String(item.id)] = item;
            }
        });
        matchedVirvars.forEach(item => {
            if (item && item.id != null) {
                usedMap[String(item.id)] = item;
            }
        });

        const mergedVirvars = Object.keys(virvarMap).map(key => virvarMap[key]);
        const mergedUsedVirvars = Object.keys(usedMap).map(key => usedMap[key]);
        this.app.GLOBAL_CONFIG.device.virvarJson = JSON.stringify(mergedVirvars);
        if (this.app.GLOBAL_CONFIG.device) {
            this.app.GLOBAL_CONFIG.device.hasUsedPointJson = JSON.stringify(mergedUsedVirvars);
        }
        if (typeof this.app.changeVirvarValueMap === 'function') {
            this.app.changeVirvarValueMap(this.app.lastPointData || {});
        }

        console.log('[正则控制面板] 绑定完成, 匹配点位数:', matchedVirvars.length);
        console.log('[正则控制面板-调试] 合并后 virvarJson 条目数:', mergedVirvars.length);
        console.log('[正则控制面板-调试] 合并后 hasUsedPointJson 条目数:', mergedUsedVirvars.length);
        console.log('[正则控制面板-调试] virvarValueMap keys:', Object.keys(this.app.virvarValueMap || {}));
    }
};

ControlPanelDisplayDialog.prototype.createDialog = async function (panel) {
    var self = this;

    // 1. 创建容器
    var container = document.createElement('div');
    container.style.overflow = 'hidden';
    container.style.background = 'transparent';
    container.style.position = 'relative';

    // 2. 创建图表容器
    var graphContainer = document.createElement('div');
    graphContainer.style.width = '1000px'; // 初始设定大尺寸用于计算边框
    graphContainer.style.height = '1000px';
    graphContainer.style.overflow = 'hidden';
    graphContainer.style.background = 'transparent';
    container.appendChild(graphContainer);

    // 3. 初始化图表 (Graph)
    // 传入主应用的样式表和主题，确保背景色和 Stencil (模版) 匹配
    var mainGraph = this.app.editor.graph;
    var graph = new Graph(graphContainer, null, null, mainGraph.getStylesheet(), mainGraph.themes);

    // 覆写光标行为
    graph.getCursorForCell = function (cell) {
        if (cell == null || graph.getModel().isRoot(cell) || graph.getModel().isLayer(cell)) {
            return null;
        }

        var style = graph.getCellStyle(cell);

        // 1. 交互元素 -> 指针光标 (手型)
        var isInteractive = (style['erchenchiType'] != null) ||
            (style['controlPanelConfig'] != null) ||
            (style['singleClickEvent'] != null) ||
            (style['doubleClickEvent'] != null) ||
            (style['rounded'] === '1' && (style['fillColor'] !== 'none' && style['fillColor'] != null)) ||
            (style['shape'] === 'hexagon') ||
            (style['cursor'] === 'pointer');

        if (isInteractive) {
            return 'pointer';
        }

        // 2. 默认/非交互元素 -> 标准箭头光标 (null)
        return null;
    };

    // 样式表覆写
    var style = graph.getStylesheet().getDefaultVertexStyle();

    // 覆写特定形状以匹配二沉池项目参考图样
    var applyCustomStyles = function (graph) {
        var stylesheet = graph.getStylesheet();

        // 1. 泳道 (面板背景) — 不再硬编码 swimlaneFillColor，保留面板自身设定的背景色
        var laneStyle = stylesheet.getCellStyle('swimlane');
        if (laneStyle) {
            // 仅设置默认的标题栏、文字、边框色，体背景色由面板模板自身决定
            laneStyle[mxConstants.STYLE_FILLCOLOR] = '#ffffff';
            laneStyle[mxConstants.STYLE_FONTCOLOR] = '#000000';
            laneStyle[mxConstants.STYLE_STROKECOLOR] = '#1e3a6e';
        }

        // 2. 六边形 (状态指示灯 - 可交互)
        var hexStyle = stylesheet.getCellStyle('hexagon');
        if (hexStyle) {
            hexStyle[mxConstants.STYLE_FILLCOLOR] = 'none';
            hexStyle[mxConstants.STYLE_STROKECOLOR] = '#00ff00';
            hexStyle[mxConstants.STYLE_STOKREWIDTH] = '2';
            hexStyle[mxConstants.STYLE_FONTCOLOR] = '#00ff00';
            hexStyle[mxConstants.STYLE_CURSOR] = 'pointer';
        }

        // 3. 按钮 (填充色为 #1890ff 或相似颜色的圆角矩形)
        // 既然按钮可能使用通用样式，我们稍后也可以遍历单元格进行处理
    };
    applyCustomStyles(graph);

    // 禁用所有编辑和选择机制
    graph.setEnabled(true);
    graph.setCellsSelectable(false);
    graph.setCellsMovable(false);
    graph.setCellsResizable(false);
    graph.setCellsEditable(false);
    graph.setCellsDeletable(false);
    graph.setCellsCloneable(false);
    graph.setCellsDisconnectable(false);
    graph.setConnectable(false);
    graph.setDropEnabled(false);
    graph.setSplitEnabled(false);

    // 交互设置
    graph.setPanning(true);
    graph.setTooltips(true);
    graph.panningHandler.useLeftButtonForPanning = true; // 使用左键平移

    // 确保画布背景透明，以便能透出面板容器的背景色
    graph.transparentBackground = true;

    // 面板背景色和边框色变量（从 swimlane 单元格读取，供后续弹窗样式使用）
    var panelBg = null;
    var panelStroke = null;

    // 4. 解析并解码 XML
    if (panel.content) {
        var doc = mxUtils.parseXml(panel.content);
        var codec = new mxCodec(doc);
        codec.decode(doc.documentElement, graph.getModel());
        
        // 关键修复：当 decode 替换了整个 model 的 root 后，mxGraph 缓存的 defaultParent 会变为悬空指针。
        // 调用 setDefaultParent(null) 强制其重新从新的 root 拉取默认图层 (Layer 0)。
        graph.setDefaultParent(null);

        // 从面板的 swimlane 单元格读取实际的体背景色 (swimlaneFillColor) 和边框色 (strokeColor)
        var allModelCells = graph.model.cells;
        for (var cid in allModelCells) {
            var c = allModelCells[cid];
            if (c && c.style) {
                var cStyle = graph.getCellStyle(c);
                var cShape = mxUtils.getValue(cStyle, 'shape', '');
                // swimlane 的 shape 默认为 'swimlane' 或 style 字符串以 'swimlane;' 开头
                if (cShape === 'swimlane' || (typeof c.style === 'string' && c.style.indexOf('swimlane') === 0)) {
                    var sfColor = mxUtils.getValue(cStyle, mxConstants.STYLE_SWIMLANE_FILLCOLOR, '');
                    if (sfColor && sfColor !== 'none') {
                        panelBg = sfColor;
                    }
                    var skColor = mxUtils.getValue(cStyle, mxConstants.STYLE_STROKECOLOR, '');
                    if (skColor && skColor !== 'none') {
                        panelStroke = skColor;
                    }
                    break;
                }
            }
        }

        // 背景色优先级：XML background 属性 > swimlaneFillColor > 默认深蓝
        var bg = doc.documentElement.getAttribute('background') || doc.documentElement.getAttribute('bgcolor');
        if (bg && bg !== 'none') {
            container.style.background = bg;
        } else if (panelBg) {
            container.style.background = panelBg;
        } else {
            container.style.background = '#0a1a3c';
        }
    } else {
        container.style.background = '#0a1a3c';
    }

    await this.applyRegexBindings(graph);

    // 5. 添加点击交互
    // 5. 添加点击交互
    graph.click = function (me) {
        var cell = (me.state != null) ? me.state.cell : me.getCell();
        if (cell != null) {
            var style = graph.getCellStyle(cell);
            var shape = mxUtils.getValue(style, 'shape', '');
            if (shape === 'mxgraph.rc.mxRc_panelKnob' || shape === 'mxgraph.rc.mxRc_stepAdjuster') {
                return;
            }
            // 使用主应用的交互逻辑处理点击事件，传入当前 graph 上下文
            self.app.firePreviewMouseEvent('click', cell, graph);
        }
    };

    // 5.1 监听弹窗容器内的 Enter 键 (针对输入框反向控制)
    mxEvent.addListener(container, 'keydown', function (evt) {
        if (evt.keyCode === 13 && evt.target && evt.target.classList.contains('inputEle')) {
            console.log('[Popup-Enter] 检测到 Enter 键, 输入值:', evt.target.value);
            // 通过查找父级 div id 恢复 cellId
            var parentDiv = evt.target.closest('.rc_custom_view_outer_div');
            console.log('[Popup-Enter] parentDiv:', parentDiv ? parentDiv.id : 'null');
            if (parentDiv && parentDiv.id && parentDiv.id.startsWith('div_')) {
                var cellId = parentDiv.id.substring(4);
                var cell = graph.model.getCell(cellId);
                console.log('[Popup-Enter] cellId:', cellId, 'cell:', cell ? '找到' : '未找到');
                if (cell) {
                    // 检查是否是 mxRc_htmlInput 组件且处于下发模式 (同步 App.js 中的逻辑)
                    var cellStyle = graph.getCellStyle(cell);
                    var shapeName = mxUtils.getValue(cellStyle, 'shape');
                    var inputMode = mxUtils.getValue(cellStyle, 'inputMode', 'display');
                    var childType = mxUtils.getValue(cellStyle, 'childType', '');
                    console.log('[Popup-Enter] shapeName:', shapeName, 'inputMode:', inputMode, 'childType:', childType);

                    // 仅当是独立的 mxRc_htmlInput 组件（非 inputPart）且处于 control 模式时，走新逻辑
                    if (shapeName === 'mxgraph.rc.mxRc_htmlInput' && inputMode === 'control' && childType !== 'inputPart') {
                        console.log('[Popup-Enter] 走 handleHtmlInputEnter 分支');
                        evt.preventDefault();
                        self.app.handleHtmlInputEnter(cell, cellStyle, evt.target.value);
                        return;
                    }

                    // 如果点击的是零件，尝试找到其触发事件的父组件
                    var triggerCell = cell;
                    var isPart = graph.isPart && graph.isPart(cell);
                    console.log('[Popup-Enter] isPart:', isPart);
                    if (isPart) {
                        triggerCell = graph.getCompositeParent(cell);
                        console.log('[Popup-Enter] compositeParent cellId:', triggerCell ? triggerCell.id : 'null');
                    }
                    // 读取 triggerCell 的 singleClickEvent
                    var triggerStyle = graph.getCellStyle(triggerCell);
                    var sceStr = mxUtils.getValue(triggerStyle, 'singleClickEvent');
                    console.log('[Popup-Enter] triggerCell:', triggerCell.id, 'singleClickEvent:', sceStr ? '有' : '无');
                    if (sceStr) {
                        try {
                            var sceObj = JSON.parse(decodeURIComponent(sceStr));
                            console.log('[Popup-Enter] singleClickEvent 解析:', JSON.stringify(sceObj));
                        } catch(e) {
                            console.log('[Popup-Enter] singleClickEvent 解析失败:', e.message);
                        }
                    }
                    console.log('[Popup-Enter] 调用 firePreviewMouseEvent, triggerCell:', triggerCell.id);
                    self.app.firePreviewMouseEvent('click', triggerCell, graph);
                }
            }
        }
    });

    // 6. 映射实时数据并替换占位符（例如：序列号 SN）
    var allCells = graph.model.cells;
    var config = this.app.GLOBAL_CONFIG || {};
    var device = config.device || {};

    // 最稳健的序列号 (SN Serial) 和设备名称检测逻辑
    var snSerial = device.snSerial || device.sn || config.snSerial || config.sn || config.deviceId || device.id || 'Unknown';
    var deviceName = device.name || device.title || config.deviceName || config.deviceTitle || '未命名设备';

    console.log('控制面板显示弹窗 - 触发控件名称:', this.triggerControlName);
    console.log('控制面板显示弹窗 - 解析出的 SN:', snSerial, '设备名称:', deviceName);

    for (var id in allCells) {
        var cell = allCells[id];
        if (!graph.getModel().isRoot(cell)) {
            // A. 标准数据绑定映射
            self.app.mappingCellDprop(graph, cell);

            // B. 静态占位符文本替换
            var val = graph.getModel().getValue(cell);
            var style = graph.getCellStyle(cell);
            var isInfoBar = style['erchenchiType'] === 'infoBar';

            if (typeof val === 'string') {
                // 1. 处理占位符
                if (val.indexOf('${snSerial}') !== -1 || val.indexOf('${deviceId}') !== -1 || val.indexOf('${deviceName}') !== -1) {
                    var newVal = val.replace(/\${snSerial}/g, snSerial)
                        .replace(/\${deviceId}/g, snSerial)
                        .replace(/\${deviceName}/g, deviceName);
                    graph.getModel().setValue(cell, newVal);
                }
                // 2. 如果是信息栏但显示内容仅为 ID，则尝试补全名称
                else if (isInfoBar && val.indexOf(' ') === -1) {
                    if (self.app.deviceMap && self.app.deviceMap[val]) {
                        graph.getModel().setValue(cell, val + ' ' + self.app.deviceMap[val]);
                    } else if (val === snSerial) {
                        graph.getModel().setValue(cell, snSerial + ' ' + deviceName);
                    }
                }
                // 3. 默认占位符替换逻辑 (兼容旧版)
                else if (val === '设备名称/标题' || val === '详细信息/编号') {
                    if (val === '设备名称/标题') {
                        graph.getModel().setValue(cell, deviceName);
                    } else if (val === '详细信息/编号') {
                        graph.getModel().setValue(cell, snSerial);
                    }
                }
            }
        }
    }

    // ==========================================
    // 精准推算边界尺寸：基于 DOM + mxGraph 引擎 + 坐标穷举 三重保障
    // ==========================================
    var prevPosition = container.style.position || 'relative';
    var prevLeft = container.style.left || '';
    var prevTop = container.style.top || '';
    
    // 隐式完全挂载，保证渲染无抖动的同时计算物理包围盒
    container.style.position = 'absolute';
    container.style.left = '-9999px';
    container.style.top = '-9999px';
    container.style.width = '2000px';
    container.style.height = '2000px';
    document.body.appendChild(container);

    // 关键修正：在刷新之前重置比例和偏移，否则 view.states 会被清空导致 bounds=0
    graph.view.scaleAndTranslate(1, 0, 0);
    graph.refresh();
    
    // 【消除窄边修复】优先寻找主面板容器 (swimlane) 的精确几何信息
    // 弃用 graph.getGraphBounds() 因为它会包含阴影、溢出标签等附加体积，从而导致画布发生整体偏移，在左侧/顶侧产生难看的窄边缺口。
    var panelBounds = null;
    var model = graph.getModel();
    var swimlaneCell = null;
    for (var key in model.cells) {
        var c = model.cells[key];
        if (c && c.style && !model.isRoot(c) && !model.isLayer(c)) {
            var cStyle = graph.getCellStyle(c);
            var cShape = mxUtils.getValue(cStyle, 'shape', '');
            if (cShape === 'swimlane' || (typeof c.style === 'string' && c.style.indexOf('swimlane') === 0)) {
                swimlaneCell = c;
                var geo = model.getGeometry(c);
                if (geo) {
                    var ax = geo.x || 0;
                    var ay = geo.y || 0;
                    var p = model.getParent(c);
                    // 确保拿到绝对坐标
                    while (p && !model.isRoot(p) && !model.isLayer(p)) {
                        var pGeo = model.getGeometry(p);
                        if (pGeo) { ax += (pGeo.x || 0); ay += (pGeo.y || 0); }
                        p = model.getParent(p);
                    }
                    panelBounds = { x: ax, y: ay, width: geo.width, height: geo.height };
                }
                break;
            }
        }
    }

    if (container.parentNode) {
        container.parentNode.removeChild(container);
    }
    container.style.position = prevPosition;
    container.style.left = prevLeft;
    container.style.top = prevTop;

    // 如果找不到指定的 swimlane (比如这是一个纯文本的自由组合组合面板)，作为兜底再读取引擎全图边界
    var bounds = panelBounds || graph.getGraphBounds();
    console.log('[控制面板诊断] 最终面板边界计算结果:', bounds);

    var w = bounds ? Math.ceil(bounds.width) : 100;
    var h = bounds ? Math.ceil(bounds.height) : 100;

    // 将内容严格对齐至面板左上角 (通过强制抵消内部坐标漂移，去除由于投影或外发光导致的窄边)
    if (bounds) {
        graph.view.setTranslate(-bounds.x, -bounds.y);
    }

    // 更新容器的尺寸数据
    w = Math.max(w, 100);
    h = Math.max(h, 100);
    container.style.width = w + 'px';
    container.style.height = h + 'px';
    graphContainer.style.width = '100%';
    graphContainer.style.height = '100%';

    // 8. 创建 mxWindow 弹窗对象
    var x = (document.body.clientWidth - w) / 2;
    var y = (document.body.clientHeight - h) / 2;

    // 获取触发组件的位置
    var triggerPos = self.getTriggerPosition();

    var wnd = new mxWindow(panel.name || '控制面板', container, x, y, w, h, false, true);

    // 9. 配置窗口行为属性
    wnd.minimizable = false;
    wnd.maximizable = false;
    wnd.setScrollable(false);
    wnd.setResizable(false);
    wnd.setClosable(true);

    // 10. 设置无边框窗口 (Chromeless) 的自定义样式
    var wndBorderColor = panelStroke || '#1e3a6e';
    if (wnd.table != null && wnd.table.rows.length > 0) {
        wnd.table.rows[0].style.display = 'none';
    }
    if (wnd.div != null) {
        wnd.div.style.boxShadow = '0 0 20px rgba(0,0,0,0.8)';
        wnd.div.style.border = '1px solid ' + wndBorderColor;
        wnd.div.style.borderRadius = '2px';
        wnd.div.style.background = container.style.background;

        // 计算从触发位置到目标位置的偏移
        var offsetX = triggerPos.x - x;
        var offsetY = triggerPos.y - y;

        // 设置初始状态：从触发位置开始，缩小
        wnd.div.style.opacity = '0';
        wnd.div.style.transformOrigin = 'center center';
        wnd.div.style.transform = 'translate(' + offsetX + 'px, ' + offsetY + 'px) scale(0.1)';
        wnd.div.style.transition = 'opacity 0.3s ease-out, transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';

        // 触发动画：扩展到目标位置
        setTimeout(function() {
            wnd.div.style.opacity = '1';
            wnd.div.style.transform = 'translate(0, 0) scale(1)';
        }, 10);
    }
    if (wnd.td != null) {
        wnd.td.style.background = 'transparent';
        wnd.td.style.border = 'none';
        wnd.td.style.padding = '0px';
    }

    // 11. 在右上角集成自定义关闭按钮
    var closeBtn = document.createElement('div');
    closeBtn.innerHTML = '✕';
    closeBtn.style.position = 'absolute';
    closeBtn.style.top = '8px';
    closeBtn.style.right = '10px';
    closeBtn.style.width = '24px';
    closeBtn.style.height = '24px';
    closeBtn.style.lineHeight = '24px';
    closeBtn.style.textAlign = 'center';
    closeBtn.style.fontSize = '16px';
    closeBtn.style.color = '#333'; // 白色页眉背景下的默认按钮颜色
    closeBtn.style.cursor = 'pointer';
    closeBtn.style.zIndex = '10000';
    closeBtn.style.transition = 'color 0.2s';
    closeBtn.title = '关闭';

    closeBtn.onmouseover = function () { this.style.color = '#ff4d4f'; };
    closeBtn.onmouseout = function () { this.style.color = '#333'; };

    mxEvent.addListener(closeBtn, 'click', function (evt) {
        evt.stopPropagation();
        self.closeWindowWithAnimation(wnd);
    });

    container.appendChild(closeBtn);

    // 点击外部关闭面板
    var outsideClickHandler = function(evt) {
        if (wnd.div && !wnd.div.contains(evt.target)) {
            self.closeWindowWithAnimation(wnd);
            document.removeEventListener('click', outsideClickHandler);
        }
    };

    // 延迟添加监听器，避免立即触发
    setTimeout(function() {
        document.addEventListener('click', outsideClickHandler);
    }, 100);

    // 窗口销毁时移除监听器
    var originalDestroy = wnd.destroy;
    wnd.destroy = function() {
        document.removeEventListener('click', outsideClickHandler);
        originalDestroy.call(wnd);
    };

    // 12. 注册数据更新监听器，实现弹窗内容实时刷新
    var updateListener = mxUtils.bind(this, function (sender, evt) {
        // 当主应用收到新 MQTT 数据时触发
        var allCells = graph.model.cells;
        for (var id in allCells) {
            var cell = allCells[id];
            if (!graph.getModel().isRoot(cell)) {
                // 重新映射数据点值
                self.app.mappingCellDprop(graph, cell);
            }
        }
    });
    self.app.addListener('deviceDataUpdated', updateListener);

    // 窗口销毁时移除监听器，防止内存泄漏
    wnd.addListener(mxEvent.DESTROY, function () {
        self.app.removeListener(updateListener);
    });

    wnd.setVisible(true);

    // 如果内容缩放比例发生变化，则重新进行验证更新
    graph.view.revalidate();

    // 【特效2】为控制面板内的交互按钮绑定按压感特效
    // 延迟 200ms 确保 mxGraph 的 SVG DOM 节点已完成渲染和挂载
    setTimeout(function () {
        self.applyButtonPressEffects(graph);
        self.applyValueControlInteractions(graph);
    }, 200);
};

// 获取触发组件的屏幕位置
ControlPanelDisplayDialog.prototype.getTriggerPosition = function() {
    if (this.triggerCell && this.app && this.app.editor && this.app.editor.graph) {
        var graph = this.app.editor.graph;
        var state = graph.view.getState(this.triggerCell);
        if (state) {
            var container = graph.container;
            var rect = container.getBoundingClientRect();
            return {
                x: rect.left + state.x + state.width / 2,
                y: rect.top + state.y + state.height / 2
            };
        }
    }
    return { x: document.body.clientWidth / 2, y: document.body.clientHeight / 2 };
};

// 带动画的关闭窗口方法
ControlPanelDisplayDialog.prototype.closeWindowWithAnimation = function(wnd) {
    if (!wnd || !wnd.div) return;

    wnd.div.style.opacity = '0';
    wnd.div.style.transform = 'scale(0.1)';

    setTimeout(function() {
        wnd.destroy();
    }, 300);
};

/**
 * 【特效2】为控制面板内的交互按钮绑定按压感特效与悬浮高亮特效
 *
 * 核心要点（修订版）：
 *  1. 使用 graph.addMouseListener 注册 mxGraph 内置鼠标事件监听器。
 *  2. 根据 isInteractiveButton 判定可交互组件，应用悬浮高亮 (brightness) 和 按下状态 (scale) 的过渡效果。
 *
 * @param {Graph} graph - 控制面板实例的 mxGraph 对象
 */
ControlPanelDisplayDialog.prototype.applyButtonPressEffects = function (graph) {
    // ── 2. 辅助：判断 cell 是否为交互按钮 ────────────────────────────
    var isInteractiveButton = function (cell) {
        if (!cell) return false;
        var style = graph.getCellStyle(cell);
        if (!style) return false;

        // a. 有绑定 singleClickEvent（最通用的按钮标识）
        if (mxUtils.getValue(style, 'singleClickEvent', null) != null) return true;

        // b. 数据属性中含交互类型
        var rcDprop = mxUtils.getValue(style, 'rcDprop', '');
        if (rcDprop.indexOf('pulseControlValues') > -1)  return true;

        // c. 二沉池特殊组件
        var et = mxUtils.getValue(style, 'erchenchiType', '');
        if (et === 'pump' || et === 'valve') return true;

        // d. 脉冲控制组件形状
        var shape = mxUtils.getValue(style, 'shape', '');
        if (shape === 'mxgraph.rc.mxRc_pulseControl') return true;
        if (shape === 'mxgraph.rc.mxRc_panelKnob') return true;
        if (shape === 'mxgraph.rc.mxRc_stepAdjuster') return true;

        // e. 圆角填充矩形（控制面板中常见的 "开启/关闭/复位" 等操作按钮）
        var rounded   = mxUtils.getValue(style, 'rounded',   '0');
        var fillColor = mxUtils.getValue(style, 'fillColor', 'none');
        if (rounded === '1' && fillColor && fillColor !== 'none') return true;

        return false;
    };

    // ── 3. 辅助：定义四种特效方法 (Hover入/退, Press入/退) ──
    var applyHover = function (state) {
        if (!state) return;
        var applyToNode = function(node) {
            if (!node) return;
            node.style.transition = 'filter 0.2s ease, transform 0.2s ease';
            // 高亮效果：提高亮度和对比度，并增加一层很淡的光晕
            node.style.filter = 'brightness(1.15) contrast(1.05) drop-shadow(0 0 3px rgba(54,162,235,0.4))';
        };
        if (state.shape && state.shape.node) applyToNode(state.shape.node);
    };

    var releaseHover = function (state) {
        if (!state) return;
        var applyToNode = function(node) {
            if (!node) return;
            node.style.transition = 'filter 0.3s ease, transform 0.3s ease';
            node.style.filter = ''; // 还原
        };
        if (state.shape && state.shape.node) applyToNode(state.shape.node);
    };

    var applyPress = function (state) {
        if (!state) return;
        var applyToNode = function(node) {
            if (!node) return;
            node.style.transformOrigin = '50% 50%';
            node.style.transition = 'transform 0.07s ease-out, filter 0.07s ease-out';
            node.style.transform  = 'scale(0.96)'; // 缩小
            node.style.filter     = 'brightness(0.70)'; // 变暗
        };
        if (state.shape && state.shape.node) applyToNode(state.shape.node);
        if (state.text && state.text.node) applyToNode(state.text.node);
    };

    var releasePress = function (state, isStillHovered) {
        if (!state) return;
        var applyToNode = function(node, isShape) {
            if (!node) return;
            node.style.transformOrigin = '50% 50%';
            node.style.transition = 'transform 0.25s cubic-bezier(0.34,1.56,0.64,1), filter 0.20s ease';
            node.style.transform  = ''; // 恢复
            if (isShape && isStillHovered) {
                node.style.filter = 'brightness(1.15) contrast(1.05) drop-shadow(0 0 3px rgba(54,162,235,0.4))';
            } else {
                node.style.filter = '';
            }
        };
        if (state.shape && state.shape.node) applyToNode(state.shape.node, true);
        if (state.text && state.text.node) applyToNode(state.text.node, false);
    };


    // ── 4. 注册 graph 级别的鼠标监听器 ──────
    var currentPressedState = null; 
    var currentPressedCell  = null; 

    var currentHoveredState = null;
    var currentHoveredCell  = null;

    var pressListener = {
        mouseDown: function (sender, me) {
            var cell = me.getCell();
            var targetCell = cell;
            if (cell && !isInteractiveButton(cell)) {
                var parentCell = graph.model.getParent(cell);
                if (parentCell && graph.model.isVertex(parentCell) && isInteractiveButton(parentCell)) {
                    targetCell = parentCell;
                } else {
                    return;
                }
            } else if (!cell) {
                return;
            }

            var state = graph.view.getState(targetCell);
            if (!state || !state.shape || !state.shape.node) return;

            currentPressedState = state;
            currentPressedCell  = targetCell;

            applyPress(state);
        },

        mouseMove: function (sender, me) {
            var cell = me.getCell();
            
            // 解析悬浮组件：支持点击子节点映射到复合父节点
            var targetCell = cell;
            if (cell && !isInteractiveButton(cell)) {
                var parentCell = graph.model.getParent(cell);
                if (parentCell && graph.model.isVertex(parentCell) && isInteractiveButton(parentCell)) {
                    targetCell = parentCell;
                } else {
                    targetCell = null;
                }
            } else if (!cell) {
                targetCell = null;
            }

            // 1. 处理 Hover 状态切换
            if (targetCell !== currentHoveredCell) {
                // 移出上一个元素
                if (currentHoveredCell && currentHoveredState) {
                    // 若不是当前按压的组件，恢复样式
                    if (currentHoveredCell !== currentPressedCell) {
                        releaseHover(currentHoveredState);
                    }
                }
                
                // 移入新元素
                currentHoveredCell = targetCell;
                currentHoveredState = targetCell ? graph.view.getState(targetCell) : null;
                
                if (currentHoveredCell && currentHoveredState) {
                    // 若不是当前按压的组件，施加高亮
                    if (currentHoveredCell !== currentPressedCell) {
                        applyHover(currentHoveredState);
                    }
                }
            }

            // 2. 处理如果在按压中拖出元素边界，则恢复正常状态
            if (currentPressedState && currentPressedCell && targetCell !== currentPressedCell) {
                releasePress(currentPressedState, false);
                currentPressedState = null;
                currentPressedCell  = null;
            }
        },

        mouseUp: function (sender, me) {
            // 释放按压状态
            if (currentPressedState) {
                // 鼠标释放时仍在组件内，保留 高亮效果
                var isStillHovered = (currentPressedCell === currentHoveredCell);
                releasePress(currentPressedState, isStillHovered);
                currentPressedState = null;
                currentPressedCell  = null;
            }
        }
    };

    graph.addMouseListener(pressListener);

    // 监听鼠标移出整个容器，避免 hover 状态卡住
    graph.container.addEventListener('mouseleave', function() {
        if (currentHoveredState) {
            releaseHover(currentHoveredState);
            currentHoveredCell = null;
            currentHoveredState = null;
        }
        if (currentPressedState) {
            releasePress(currentPressedState, false);
            currentPressedCell = null;
            currentPressedState = null;
        }
    });

    console.log('[按压与高亮特效] 监听器注册完成（支持 hover 高亮与按下缩放）。');
};

ControlPanelDisplayDialog.prototype.applyValueControlInteractions = function (graph) {
    var self = this;
    var knobDrag = null;
    var stepperPress = null;
    var knobHint = document.createElement('div');
    var stepperHoldTimer = null;
    var stepperHoldInterval = null;

    knobHint.style.position = 'absolute';
    knobHint.style.pointerEvents = 'none';
    knobHint.style.padding = '4px 8px';
    knobHint.style.borderRadius = '6px';
    knobHint.style.background = 'rgba(8, 18, 44, 0.88)';
    knobHint.style.border = '1px solid rgba(64, 158, 255, 0.7)';
    knobHint.style.color = '#ffffff';
    knobHint.style.fontSize = '12px';
    knobHint.style.boxShadow = '0 0 10px rgba(64, 158, 255, 0.35)';
    knobHint.style.zIndex = '20';
    knobHint.style.display = 'none';

    if (graph.container && graph.container.style.position === '') {
        graph.container.style.position = 'relative';
    }
    graph.container.appendChild(knobHint);

    var getTargetCell = function (cell) {
        if (!cell) return null;
        var style = graph.getCellStyle(cell);
        var shape = mxUtils.getValue(style, 'shape', '');
        if (shape === 'mxgraph.rc.mxRc_panelKnob' || shape === 'mxgraph.rc.mxRc_stepAdjuster') {
            return cell;
        }
        var parentCell = graph.model.getParent(cell);
        if (parentCell && graph.model.isVertex(parentCell)) {
            var parentStyle = graph.getCellStyle(parentCell);
            var parentShape = mxUtils.getValue(parentStyle, 'shape', '');
            if (parentShape === 'mxgraph.rc.mxRc_panelKnob' || parentShape === 'mxgraph.rc.mxRc_stepAdjuster') {
                return parentCell;
            }
        }
        return null;
    };

    var getLocalPoint = function (state, me) {
        return {
            x: me.getGraphX() - state.x,
            y: me.getGraphY() - state.y
        };
    };

    var getStepperDirection = function (state, style, pt) {
        var label = mxUtils.getValue(style, 'stepperLabel', '');
        var labelHeight = label ? 18 : 0;
        var contentY = labelHeight + 4;
        var contentH = state.height - contentY - 4;
        var btnW = Math.max(28, Math.min(44, state.width * 0.22));

        if (pt.y < contentY || pt.y > contentY + contentH) {
            return 0;
        }
        if (pt.x >= 4 && pt.x <= 4 + btnW) {
            return -1;
        }
        if (pt.x >= state.width - btnW - 4 && pt.x <= state.width - 4) {
            return 1;
        }
        return 0;
    };

    var getKnobDragValue = function (state, style, pt) {
        var cx = state.width / 2;
        var cy = state.height / 2 + 4;
        var angle = Math.atan2(pt.y - cy, pt.x - cx) * 180 / Math.PI;
        angle = Math.max(-135, Math.min(135, angle));

        var min = parseFloat(mxUtils.getValue(style, 'knobMin', 0));
        var max = parseFloat(mxUtils.getValue(style, 'knobMax', 100));
        if (isNaN(min)) min = 0;
        if (isNaN(max) || max <= min) max = min + 100;
        var percent = (angle + 135) / 270;
        var rawValue = min + percent * (max - min);
        return self.app.normalizeRuntimeControlValue(rawValue, min, max, null);
    };

    var getKnobAngle = function (state, pt) {
        var cx = state.width / 2;
        var cy = state.height / 2 + 4;
        var angle = Math.atan2(pt.y - cy, pt.x - cx) * 180 / Math.PI;
        return Math.max(-135, Math.min(135, angle));
    };

    var updateKnobHint = function (state, value, angle) {
        knobHint.innerText = '值: ' + value + ' / 角度: ' + Math.round(angle) + '°';
        knobHint.style.display = 'block';
        knobHint.style.left = (state.x + state.width / 2 - knobHint.offsetWidth / 2) + 'px';
        knobHint.style.top = (state.y - 34) + 'px';
    };

    var applyKnobGlow = function (state) {
        if (!state || !state.shape || !state.shape.node) return;
        state.shape.node.dataset.rcKnobPrevFilter = state.shape.node.style.filter || '';
        state.shape.node.style.transition = 'filter 0.12s ease';
        state.shape.node.style.filter = 'brightness(1.15) drop-shadow(0 0 10px rgba(64, 158, 255, 0.9))';
    };

    var clearKnobGlow = function (state) {
        if (!state || !state.shape || !state.shape.node) return;
        var prevFilter = state.shape.node.dataset.rcKnobPrevFilter || '';
        state.shape.node.style.filter = prevFilter;
        delete state.shape.node.dataset.rcKnobPrevFilter;
    };

    var clearStepperTimers = function () {
        if (stepperHoldTimer) {
            clearTimeout(stepperHoldTimer);
            stepperHoldTimer = null;
        }
        if (stepperHoldInterval) {
            clearInterval(stepperHoldInterval);
            stepperHoldInterval = null;
        }
    };

    var applyStepperDelta = function (cell, direction) {
        var style = graph.getCellStyle(cell);
        var currentValue = parseFloat(mxUtils.getValue(style, 'stepperValue', 0));
        var min = parseFloat(mxUtils.getValue(style, 'stepperMin', 0));
        var max = parseFloat(mxUtils.getValue(style, 'stepperMax', 100));
        var step = parseFloat(mxUtils.getValue(style, 'stepperStep', 1));
        var nextValue = self.app.normalizeRuntimeControlValue(currentValue + direction * step, min, max, step);

        if (nextValue === currentValue) {
            return;
        }

        self.app.updateRuntimeControlStyleValue(graph, cell, 'stepperValue', nextValue);
        self.app.sendRuntimeControlValue(graph.getCellStyle(cell), 'stepperValues', nextValue);
    };

    var listener = {
        mouseDown: function (sender, me) {
            var targetCell = getTargetCell(me.getCell());
            if (!targetCell) return;

            var state = graph.view.getState(targetCell);
            if (!state) return;

            var style = graph.getCellStyle(targetCell);
            var shape = mxUtils.getValue(style, 'shape', '');
            var pt = getLocalPoint(state, me);

            if (shape === 'mxgraph.rc.mxRc_panelKnob') {
                var angle = getKnobAngle(state, pt);
                knobDrag = {
                    cell: targetCell,
                    state: state,
                    value: getKnobDragValue(state, style, pt),
                    angle: angle
                };
                self.app.updateRuntimeControlStyleValue(graph, targetCell, 'knobValue', knobDrag.value);
                applyKnobGlow(state);
                updateKnobHint(state, knobDrag.value, angle);
                me.consume();
            } else if (shape === 'mxgraph.rc.mxRc_stepAdjuster') {
                var direction = getStepperDirection(state, style, pt);
                if (direction !== 0) {
                    stepperPress = {
                        cell: targetCell,
                        direction: direction
                    };
                    applyStepperDelta(targetCell, direction);
                    clearStepperTimers();
                    stepperHoldTimer = setTimeout(function () {
                        stepperHoldInterval = setInterval(function () {
                            if (stepperPress && stepperPress.cell === targetCell && stepperPress.direction === direction) {
                                applyStepperDelta(targetCell, direction);
                            }
                        }, 120);
                    }, 350);
                    me.consume();
                }
            }
        },
        mouseMove: function (sender, me) {
            if (!knobDrag) return;

            var state = graph.view.getState(knobDrag.cell);
            if (!state) return;
            var style = graph.getCellStyle(knobDrag.cell);
            var pt = getLocalPoint(state, me);
            var value = getKnobDragValue(state, style, pt);
            var angle = getKnobAngle(state, pt);

            if (value !== knobDrag.value || angle !== knobDrag.angle) {
                knobDrag.value = value;
                knobDrag.angle = angle;
                self.app.updateRuntimeControlStyleValue(graph, knobDrag.cell, 'knobValue', value);
                updateKnobHint(state, value, angle);
            }

            me.consume();
        },
        mouseUp: function (sender, me) {
            if (knobDrag) {
                var knobCell = knobDrag.cell;
                var knobValue = knobDrag.value;
                var knobState = graph.view.getState(knobCell);
                knobDrag = null;
                knobHint.style.display = 'none';
                clearKnobGlow(knobState);
                self.app.sendRuntimeControlValue(graph.getCellStyle(knobCell), 'knobValues', knobValue);
                me.consume();
                return;
            }

            if (stepperPress) {
                clearStepperTimers();
                stepperPress = null;
                me.consume();
            }
        }
    };

    graph.addMouseListener(listener);

    graph.container.addEventListener('mouseleave', function () {
        if (knobDrag) {
            var knobState = graph.view.getState(knobDrag.cell);
            clearKnobGlow(knobState);
        }
        knobHint.style.display = 'none';
        knobDrag = null;
        stepperPress = null;
        clearStepperTimers();
    });
};


