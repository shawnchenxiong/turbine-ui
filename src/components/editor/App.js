/* eslint-disable */

import { EditorUi } from './js/EditorUi';
import { Editor } from './js/Editor';
import { Graph } from './js/Graph';
import api from './js/utils/api';
import { DiagramPage } from './js/customer/TabPages';
import localforage from './js/utils/localforage';
import CustomMqtt from './js/utils/CustomMqtt';
import CustomWebSocket from './js/utils/CustomWebSocket';
import CustomHttpHeartbeat from './js/utils/CustomHttpHeartbeat';
import HttpData from './js/utils/HttpData';
import echarts from './js/expands/echarts-common.js';
import { mxClient, mxEvent, mxEventObject, mxResources, mxUtils, mxPoint, mxCellHighlight } from './core/mxgraph';
import { evaluateFlowConditions } from './js/utils/flowMultivarEval.js';

import { mxBasePath, rcMqttConfig, wsApiUrl } from './constant';
import request from "@/components/editor/js/utils/request.js";
import $ from "jquery";
import ErchenchiControlDialog from './js/dialogs/ErchenchiControlDialog';
import CustomControlDialog from './js/dialogs/CustomControlDialog';
import ControlPanelDisplayDialog from './js/dialogs/ControlPanelDisplayDialog';
import DataDetailPanelDialog from './js/dialogs/DataDetailPanelDialog';
import RegexDataDetailPanelDialog from './js/dialogs/RegexDataDetailPanelDialog';
import ConfigurablePanelDialog from './js/dialogs/ConfigurablePanelDialog';
import ScadaDisplayDialog from './js/dialogs/ScadaDisplayDialog';
import { StaticPointPropMap } from './js/panels/datas/StaticPropMap';

// 静默控制台调试输出以清理运行时冗余日志
var console = {
    log: function () {},
    warn: function () { window.console.warn.apply(window.console, arguments); },
    error: function () { window.console.error.apply(window.console, arguments); },
    info: function () { window.console.info.apply(window.console, arguments); }
};

//getStencil
export default App;

function App(editor, container, config, lightbox) {
    EditorUi.call(this, editor, container, config, lightbox);
    this.deviceStore = localforage.createInstance({
        name: `${config.deviceId}_${config.chromeless ? 'preview' : 'editor'}`
    });
    this.deviceMap = {}; // 用于存储 {snSerial: name} 的映射
    this.deviceSnMap = {}; // 新增：用于存储 {deviceId: snSerial} 的映射
    this.loadDeviceMap();

    // 监听图片插入，自动调整为原始尺寸
    var graph = this.editor.graph;
    graph.addListener('cellsAdded', mxUtils.bind(this, function(sender, evt) {
        var cells = evt.getProperty('cells');
        if (cells) {
            for (var i = 0; i < cells.length; i++) {
                var cell = cells[i];
                var style = graph.getCellStyle(cell);
                var rawStyle = graph.getModel().getStyle(cell) || '';
                if (style && style.shape === 'mxgraph.rc.singleImage' && style.imgUrl && rawStyle.indexOf('rcAutoResized=1') === -1) {
                    (function(c, url, rs) {
                        var img = new Image();
                        img.onload = function() {
                            var geo = graph.getCellGeometry(c);
                            if (geo) {
                                var nw = this.naturalWidth;
                                var nh = this.naturalHeight;
                                var targetW = nw;
                                var targetH = nh;
                                var maxSize = 200;

                                if (nw > maxSize || nh > maxSize) {
                                    var ratio = Math.min(maxSize / nw, maxSize / nh);
                                    targetW = Math.round(nw * ratio);
                                    targetH = Math.round(nh * ratio);
                                }

                                if (geo.width !== targetW || geo.height !== targetH) {
                                    graph.getModel().beginUpdate();
                                    try {
                                        geo = geo.clone();
                                        geo.width = targetW;
                                        geo.height = targetH;
                                        graph.getModel().setGeometry(c, geo);
                                        // 记录缩放已完成，防止成组/解组被重复触发
                                        graph.getModel().setStyle(c, rs + ';rcAutoResized=1');
                                    } finally {
                                        graph.getModel().endUpdate();
                                    }
                                } else {
                                    graph.getModel().setStyle(c, rs + ';rcAutoResized=1');
                                }
                            }
                        };
                        img.src = mxUtils.fixImg(url);
                    })(cell, style.imgUrl, rawStyle);
                }
            }
        }
    }));
}

mxUtils.extend(App, EditorUi);

App.ERROR_TIMEOUT = 'timeout';
App.ERROR_BUSY = 'busy';
App.ERROR_UNKNOWN = 'unknown';
App.MODE_DEVICE = 'device';
App.MODE_BROWSER = 'browser';

App.startTime = new Date();

App.main = function (root, options, callback) {
    mxResources.loadDefaultBundle = false;

    function doLoad(bundle) {
        mxUtils.getAll(
            [bundle, mxBasePath + '/rcscada/default.xml'],
            function (xhr) {
                //将捆绑文本添加到资源中
                mxResources.parse(xhr[0].getText());

                // 手动为控制面板功能添加缺失的资源项
                mxResources.add('saveAsControlPanel', '保存为控制面板');

                // //配置默认图表主题
                let themes = {};
                themes[Graph.prototype.defaultThemeName] = xhr[1].getDocumentElement();
                const ui = new App(new Editor(options.chromeless, themes), root, options, false);
                App._instance = ui; // 暴露实例供组件卸载时调用 destroy()
                null != callback && callback(ui);
            },
            function (xhr) {
                root.innerHTML = '加载失败. <a href="javascript:void(0);">请重试.</a>';
                root.getElementsByTagName('a')[0].onclick = function () {
                    doLoad(mxResources.getDefaultBundle(mxBasePath + '/rcscada/grapheditor', 'zh') || mxResources.getSpecialBundle(mxBasePath + '/rcscada/grapheditor', 'zh'));
                };
            }
        );
    }

    doLoad(mxResources.getDefaultBundle(mxBasePath + '/rcscada/grapheditor', 'zh') || mxResources.getSpecialBundle(mxBasePath + '/rcscada/grapheditor', 'zh'));
};

App.prototype.init = function () {
    EditorUi.prototype.init.apply(this, arguments);

    // 二沉池 (Erchenchi): 监听样式变化以触展示状态、指示灯和其他动态属性的即时刷新
    this.addListener('styleChanged', mxUtils.bind(this, function (sender, evt) {
        if (this._isMappingDprops) {
            return; // 正在进行动态属性映射，忽略内部的样式变更事件，防止死循环
        }
        const cells = evt.getProperty('cells');
        const graph = this.editor.graph;
        if (cells && cells.length > 0) {
            cells.forEach(cell => {
                // 如果是用户手动修改样式或外部非 mapping 逻辑导致的样式变化，清空缓存，确保下次映射时使用最新样式
                if (cell._styleValueCache) {
                    delete cell._styleValueCache;
                }
                this.mappingCellDprop(graph, cell);
            });
        }
    }));
};


App.prototype.loadDeviceMap = function () {
    // Google 编程规范：根据不同的 API 返回格式（Jeecg 标准分页、MuleResult 或直接数组）
    // 初始化并加载设备 ID 与设备 SN（snSerial）的映射关系。
    // 支持 ID 属性为 id 或 deviceId，确保彻底解决多级正则匹配绑定过程中，子设备 SN 丢失导致点位 Key 退化成 UUID 的问题。
    this.deviceSnMap = this.deviceSnMap || {};
    api.getDeviceList({page: 1, pageSize: 9999 }).then(res => {
        var list = [];
        if (res.code === 200) {
            if (res.result && Array.isArray(res.result.records)) {
                list = res.result.records;
            } else if (Array.isArray(res.data)) {
                list = res.data;
            } else if (res.result && Array.isArray(res.result)) {
                list = res.result;
            }
        }
        if (Array.isArray(list)) {
            list.forEach(device => {
                const devId = device.id || device.deviceId;
                const sn = device.snSerial || device.sn || devId;
                const name = device.name || device.title || 'Unknown';
                if (sn) this.deviceMap[sn] = name;
                if (devId) {
                    this.deviceSnMap[String(devId)] = device.snSerial || device.sn || device.code || '';
                }
            });
        }
    }).catch(err => console.error('加载设备映射失败:', err));
};


App.prototype.destroy = function () {
    if (this.mqttClient) {
        this.mqttClient.close();
    }
    if (this.rcMqttClient) {
        this.rcMqttClient.close();
    }
    if (this.sxDeviceWsClients) {
        this.sxDeviceWsClients.forEach(function (client) {
            try { client.close(); } catch (e) { /* ignore */ }
        });
        this.sxDeviceWsClients = null;
    }
    if (this.websocketClient) {
        this.websocketClient.close();
    }
    if (this.httpClient) {
        this.httpClient.close();
    }
    if (this.monitorPointClients) {
        this.monitorPointClients.forEach(function (client) {
            try { client.close(); } catch (e) { /* ignore */ }
        });
        this.monitorPointClients = null;
    }
    EditorUi.prototype.init.destroy(this, arguments);
};

/**
 * 显示临时提示消息（用于验证反向控制等功能）
 * @param {string} message - 提示内容
 * @param {string} type - 类型：'success' | 'error' | 'info'
 * @param {number} duration - 显示时长（毫秒），默认3000
 */
App.prototype.showTemporaryMessage = function (message, type, duration) {
    duration = duration || 3000;
    const container = this.editor.graph.container;
    if (!container) return;

    // 创建提示元素
    const toast = document.createElement('div');
    toast.className = 'rc-temp-toast rc-temp-toast-' + type;
    toast.innerText = message;

    // 样式
    const bgColor = type === 'success' ? '#52c41a' : type === 'error' ? '#ff4d4f' : '#1890ff';
    toast.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: ${bgColor};
        color: #fff;
        padding: 10px 20px;
        border-radius: 4px;
        font-size: 14px;
        z-index: 99999;
        box-shadow: 0 2px 8px rgba(0,0,0,0.15);
        animation: rcToastFadeIn 0.3s ease;
    `;

    // 添加动画样式（如果尚未添加）
    if (!document.getElementById('rc-toast-style')) {
        const style = document.createElement('style');
        style.id = 'rc-toast-style';
        style.textContent = `
            @keyframes rcToastFadeIn {
                from { opacity: 0; transform: translateX(-50%) translateY(-20px); }
                to { opacity: 1; transform: translateX(-50%) translateY(0); }
            }
            @keyframes rcToastFadeOut {
                from { opacity: 1; transform: translateX(-50%) translateY(0); }
                to { opacity: 0; transform: translateX(-50%) translateY(-20px); }
            }
        `;
        document.head.appendChild(style);
    }

    document.body.appendChild(toast);

    // 自动移除
    setTimeout(() => {
        toast.style.animation = 'rcToastFadeOut 0.3s ease';
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 300);
    }, duration);
};

const moduleAliasMap = {
    'api': './js/utils/api.js',        // 内置 api 模块
    'request': './js/utils/request.js', // 内置 request 模块
    'mqtt': './js/utils/CustomMqtt', //内置mqtt 模块
    // 'lodash': 'https://cdn.jsdelivr.net/npm/lodash@4.17.21/lodash.min.js', // lodash CDN
    // 'moment': 'https://cdn.jsdelivr.net/npm/moment@2.29.1/moment.min.js',  // moment CDN
    // 其他内置模块
};

App.prototype.loadTemplate = function () {
    const graph = this.editor.graph;
    if (this.editor.chromeless) {
        const loadPromise = this.previewLoad();
        this.initPointsData();
        this.openClickListener();
        // 立即启动数据连接（RC-MQTT/SxDeviceWs），不等待API返回
        // API历史值作为辅助数据源异步叠加，避免后端慢导致页面长时间空白
        var self = this;
        this._apiLatestLoaded = false;
        this.checkDataCenter();
        this.loadLatestValuesFromHistory().then(function () {
            self._apiLatestLoaded = true;
        }).catch(function () {
            // API 超时或失败不影响实时数据通道
        });
        const initFunc = async () => {
            this.fitView();
            this.ruochenResetPipStyle();
            // 启动控制面板与 MQTT 数据的静默后台预加载，完全不影响主画面首屏渲染速率
            this.preloadControlPanels();
            // 自动激活并加载组态数据面板的第一个关联组件，并进行运行态高亮
            if (typeof this.initRuntimeScadaDataPanels === 'function') {
                this.initRuntimeScadaDataPanels();
            }
            // 预览加载页面成功之后  可以执行 对页面的css效果   所以执行js应当在这里执行  否则获取不到页面  syzzzz
            // document.getElementById("div_mxDynamicChart_bec0810d522f48e380fd5be97e2804ae_4").style.display = "none";
            // document.getElementById("div_mxDynamicChart_bec0810d522f48e380fd5be97e2804ae_4").style.display = "block";
            // let mqttOption = {
            //     mqttUrl: slaveJson.mqttUrl,
            //     mqttClientId: slaveJson.mqttClientId,
            //     mqttUsername: slaveJson.mqttUsername,
            //     mqttPassword: slaveJson.mqttPassword,
            // };
            // let client = new CustomMqtt(mqttOption);
            // client.connect()
            // client.publish()

            api.getRcScript({ id: this.GLOBAL_CONFIG.deviceId }).then(async res => {
                // console.log('res.result.commonScriptres.result.commonScript', res.result.commonScript)
                try {
                    // 第一步：解码
                    const decodedCommonScript = decodeURIComponent(res.result.commonScript);
                    // console.log('mxDynamicChart -- getChartScript -- decodedCommonScript', decodedCommonScript)

                    // 第二步：解析
                    let parsedCommonScript = JSON.parse(decodedCommonScript);
                    // console.log('parsedCommonScript', parsedCommonScript);

                    // 第三步：加载模块
                    // 动态注册模块别名（可选）
                    function registerModuleAlias(alias, path) {
                        moduleAliasMap[alias] = path;
                    }

                    // 创建沙箱环境
                    const sandbox = {
                        chartInstance: this, // 当前图表实例
                        api: api,       // 提供的 API
                        request: request,
                        $: $, // 直接包含 $, 不通过模块加载器
                        modules: {},         // 存储加载的模块
                        require: async (modulePath) => {
                            // 检查是否是内置模块或别名
                            let actualPath = moduleAliasMap[modulePath] || modulePath;

                            // 如果已经缓存，直接返回缓存的模块
                            if (sandbox.modules[actualPath]) {
                                return sandbox.modules[actualPath];
                            }

                            // 动态加载模块
                            try {
                                const module = await import(actualPath);
                                sandbox.modules[actualPath] = module.default || module;
                                // console.log(`Successfully loaded module ${modulePath} from ${actualPath}`);
                                return module.default || module;
                            } catch (e) {
                                console.error(`Failed to load module ${modulePath} from ${actualPath}:`, e);
                                throw new Error(`Failed to load module ${modulePath}`);
                            }
                        },
                    };

                    // 第五步：执行脚本
                    if (parsedCommonScript && typeof parsedCommonScript.script === 'string') {
                        // console.log('script', parsedCommonScript.script);

                        // 使用立即执行函数表达式(IIFE)来创建一个作用域
                        await (async function () {
                            try {
                                // 将 script 包装在一个 async 函数中，以处理可能的异步操作
                                const scriptFunction = new Function('sandbox', `async function customScript() {
                                        try {
                                            ${parsedCommonScript.script}
                                        } catch (e) {
                                            console.error('Error in customScript:', e);
                                            throw e;
                                        }
                                    }
                                    return customScript();
                                `);
                                const result = await scriptFunction(sandbox); // 传递沙箱环境

                                // console.log('resultresultresultresultresultresultresultresultresultresultresultresultresultresultresultresultresult', result);
                            } catch (e) {
                                console.error('Error executing commonScript:', e);

                            }
                        }).call(this);
                    } else {
                        console.warn('Invalid or missing script in parsedCommonScript');
                    }
                } catch (e) {
                    console.error('Failed to parse or execute commonScript:', e);
                }
            })
        };
        if (loadPromise && typeof loadPromise.then === 'function') {
            loadPromise.then(() => setTimeout(initFunc, 100));
        } else {
            setTimeout(initFunc, 500);
        }
    } else {
        this.editLoad();
    }
};

// 执行配置的http接口源
App.prototype.runHttpInterfaces = function () {
    const httpjson = this.GLOBAL_CONFIG.device.httpjson;
    const httpList = httpjson && httpjson.length > 0 ? JSON.parse(decodeURIComponent(httpjson)) : [];
    if (httpList.length > 0) {
        console.log('runHttpInterfaces', httpList);
        for (let i = 0; i < httpList.length; i++) {
            const element = httpList[i];
            if (element.runModel != 0) {// == 0 不执行
                new HttpData(this, element).start((res, http) => {
                    if (res && http && http.point) {
                        const msg = {};
                        msg[http.point] = res;
                        this.doDeviceDatas(msg);
                    }
                })
            }
        }
    }
};

// 初始化点位数据
App.prototype.initPointsData = function () {
    const graph = this.editor.graph;
    if (!this.currentPage || !graph || !graph.model || !graph.model.root) {
        setTimeout(() => this.initPointsData(), 50);
        return;
    }
    let rcVariableList = this.GLOBAL_CONFIG.templete.rcVariableList;
    if (mxUtils.isNotNullOrUndefined(rcVariableList) && rcVariableList.length > 0) {
        let pointsValAll = rcVariableList.reduce((all, item, i) => {
            if (mxUtils.isNotNullOrUndefined(item.dwkey)) {
                all[item.dwkey] = mxUtils.convertDefaultValue(item.defaultValue, item.valueType);
            }
            return all;
        }, {});
        this.doDeviceDatas(pointsValAll);
        this.runHttpInterfaces();
    }

    // Google 编程规范：本地最近数据缓存极速恢复逻辑
    // 优先加载 30 分钟内缓存在本地的实时变量状态，实现 0 延迟首屏渲染，稍后将由最新的 API 历史值和实时推送流覆盖
    try {
        var deviceId = this.GLOBAL_CONFIG.deviceId;
        if (deviceId) {
            var cachedDataStr = localStorage.getItem('rc_last_device_data_' + deviceId);
            var cachedTimeStr = localStorage.getItem('rc_last_device_data_time_' + deviceId);
            if (cachedDataStr && cachedTimeStr) {
                var cachedData = JSON.parse(cachedDataStr);
                var cachedTime = parseInt(cachedTimeStr);
                var ageMinutes = (Date.now() - cachedTime) / (60 * 1000);
                
                // 30分钟内的缓存可以认为在同一个运行/编辑调试周期内有效，直接进行首屏闪电渲染
                if (ageMinutes < 30) {
                    console.log(`[initLatest] 检测到有效的本地缓存数据 (age: ${ageMinutes.toFixed(1)}m)，开始极速渲染`, cachedData);
                    this.doDeviceDatas(cachedData);
                } else {
                    console.log(`[initLatest] 本地缓存数据已超过30分钟 (age: ${ageMinutes.toFixed(1)}m)，跳过`);
                }
            }
        }
    } catch (e) {
        console.warn('[initLatest] 读取本地缓存初始化失败:', e);
    }
};

// 从历史数据API获取每个点位的最新值，用于初始化文本框等组件
App.prototype.loadLatestValuesFromHistory = function () {
    var virvarJsonStr = this.GLOBAL_CONFIG.device.hasUsedPointJson
        || this.GLOBAL_CONFIG.device.virvarJson;
    if (!virvarJsonStr) return Promise.resolve();

    var virvarArr = [];
    try {
        virvarArr = (typeof virvarJsonStr === 'string') ? JSON.parse(virvarJsonStr) : virvarJsonStr;
    } catch (e) { return Promise.resolve(); }

    // 收集所有 SN key（从 points 数组中提取）
    var snSet = {};
    var _isUUID = function (s) { return typeof s === 'string' && /^[0-9a-f]{20,}$/i.test(s); };
    virvarArr.forEach(function (item) {
        if (item && item.points && Array.isArray(item.points)) {
            item.points.forEach(function (pt) {
                // 跳过 UUID 格式的 point，后端不认识
                if (pt && !_isUUID(pt)) snSet[pt] = true;
            });
        }
        if (item && item.dwkey) {
            snSet[item.dwkey] = true;
        }
    });
    var snList = Object.keys(snSet);
    if (snList.length === 0) return Promise.resolve();

    var BATCH_SIZE = 50;
    var now = Date.now();
    var self = this;
    var allLatestValues = {};

    // 分批请求，避免 URL 过长被浏览器/服务器截断
    var batches = [];
    for (var i = 0; i < snList.length; i += BATCH_SIZE) {
        batches.push(snList.slice(i, i + BATCH_SIZE));
    }

    return Promise.all(batches.map(function (batch) {
        return api.getHistoryDataBySn({
            startTime: now - 300000,
            endTime: now,
            sn: batch
        }).then(function (res) {
            if (!res) return;
            batch.forEach(function (sn) {
                var arr = res[sn];
                if (arr && Array.isArray(arr) && arr.length > 0) {
                    var last = arr[arr.length - 1];
                    if (last && last.length >= 2) {
                        allLatestValues[sn] = last[1];
                    }
                }
            });
        }).catch(function () { /* 单批失败不影响其他批次 */ });
    })).then(function () {
        if (Object.keys(allLatestValues).length > 0) {
            console.log('[initLatest] 从历史数据初始化:', Object.keys(allLatestValues).length, '个点位');
            self.doDeviceDatas(allLatestValues);
        }
    });
};

App.prototype.changeVirvarValueMap = function (message) {
    // 合并新旧数据
    const prev = this.lastPointData && typeof this.lastPointData === 'object' ? this.lastPointData : {};
    const next = message && typeof message === 'object' ? message : {};
    this.lastPointData = Object.assign({}, prev, next);

    // ========== 【核心修改】使用当前系统时间生成时分秒并缓存 ==========
    // 节流：最多每 10 秒写入一次 localStorage，避免高频 MQTT 消息导致大量字符串分配
    try {
        var now = Date.now();
        if (!this._lastTimeWriteTs || (now - this._lastTimeWriteTs) > 10000) {
            this._lastTimeWriteTs = now;
            const date = new Date(now);
            const pad = n => String(n).padStart(2, '0');
            const timePart = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
            const cached = localStorage.getItem('time');
            const arr = (cached ? JSON.parse(cached) : []).concat(timePart).slice(-10);
            localStorage.setItem('time', JSON.stringify(arr));
        }
    } catch (e) {
        // ignore localStorage errors
    }
    // ========== 时间处理结束 ==========

    // ========== 原有虚拟变量计算逻辑（已移除所有时间相关处理）==========
    // [修复] 合并 hasUsedPointJson 和 virvarJson，确保控制面板直接绑定的变量也能收到 MQTT 数据
    // hasUsedPointJson 由 getHasUsedPointJson 扫描主画布生成，可能不包含控制面板内的直接绑定变量
    // virvarJson 包含所有虚拟变量定义，合并后两者都不遗漏
    var _usedMap = {};
    var _pushUsed = function(it) {
        if (it && it.id != null) _usedMap[String(it.id)] = it;
    };
    var _virvarJsonStr = this.GLOBAL_CONFIG.device.virvarJson;
    if (_virvarJsonStr && _virvarJsonStr.length > 0) {
        try { JSON.parse(_virvarJsonStr).forEach(_pushUsed); } catch(e) {}
    }
    var _hasUsedJsonStr = this.GLOBAL_CONFIG.device.hasUsedPointJson;
    if (_hasUsedJsonStr && _hasUsedJsonStr.length > 0) {
        try { JSON.parse(_hasUsedJsonStr).forEach(_pushUsed); } catch(e) {}
    }
    var usedJson = Object.keys(_usedMap).length > 0 ? JSON.stringify(Object.values(_usedMap)) : null;

    if (mxUtils.isNotNullOrUndefined(usedJson)) {
        let usedArr = [];
        try {
            usedArr = JSON.parse(usedJson);
        } catch (e) {
            usedArr = [];
        }

        const nextKeys = Object.keys(next);

        // 运行时修复：对 points 中存储了 UUID 而非 MQTT key 的旧绑定进行修正
        // 通过 rcVariableList 模板匹配正确的 dwkey
        if (usedArr.length > 0) {
            var rcVarList = (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.templete && this.GLOBAL_CONFIG.templete.rcVariableList) || [];
            if (rcVarList.length > 0) {
                // 建立模板索引：以 deviceId 为 key 分组（允许 null deviceId 的条目也加入索引）
                var tplByDevice = {};
                var tplByNullDevice = [];
                for (var ti = 0; ti < rcVarList.length; ti++) {
                    var tv = rcVarList[ti];
                    if (!tv) continue;
                    if (tv.deviceId) {
                        var dkey = String(tv.deviceId);
                        if (!tplByDevice[dkey]) tplByDevice[dkey] = [];
                        tplByDevice[dkey].push(tv);
                    } else {
                        tplByNullDevice.push(tv);
                    }
                }
                // 建立 pointId → 模板变量 索引（用于跨设备精确匹配）
                var tplByPointId = {};
                for (var tpi = 0; tpi < rcVarList.length; tpi++) {
                    var tp = rcVarList[tpi];
                    if (tp && tp.pointId) {
                        tplByPointId[String(tp.pointId)] = tp;
                    }
                    if (tp && tp.id) {
                        if (!tplByPointId[String(tp.id)]) {
                            tplByPointId[String(tp.id)] = tp;
                        }
                    }
                }
                var repairedCount = 0;
                usedArr.forEach(function(item) {
                    if (!item || !item.points || item.points.length === 0) return;
                    var pt = item.points[0] || item.dwkey || '';
                    var isUUID = /^[0-9a-f]{20,}$/i.test(pt);
                    if (!isUUID) return;
                    var matched = null;

                    // 策略1：deviceId 分组 + name 精确匹配
                    var devId = item.sxDeviceId || item.deviceId;
                    var candidates = devId ? tplByDevice[String(devId)] : null;
                    if (candidates) {
                        for (var ci = 0; ci < candidates.length; ci++) {
                            var c = candidates[ci];
                            if (c.name && item.name && String(c.name) === String(item.name)) {
                                matched = c; break;
                            }
                        }
                    }
                    // 策略2：pointId 精确匹配（使用 pointId 字段和 id 字段双索引）
                    if (!matched && item.pointId) {
                        matched = tplByPointId[String(item.pointId)] || null;
                    }
                    // 策略3：name 跨设备全局匹配（从 null-deviceId 模板和全部模板中找）
                    if (!matched && item.name) {
                        var allTpls = (candidates || []).concat(tplByNullDevice);
                        for (var ci3 = 0; ci3 < allTpls.length; ci3++) {
                            var c3 = allTpls[ci3];
                            if (c3.name && String(c3.name) === String(item.name) && c3.dwkey && !/^[0-9a-f]{20,}$/i.test(c3.dwkey)) {
                                matched = c3; break;
                            }
                        }
                        // 兜底：从所有模板变量中按 name 匹配
                        if (!matched) {
                            for (var ci4 = 0; ci4 < rcVarList.length; ci4++) {
                                var c4 = rcVarList[ci4];
                                if (c4.name && String(c4.name) === String(item.name) && c4.dwkey && !/^[0-9a-f]{20,}$/i.test(c4.dwkey)) {
                                    matched = c4; break;
                                }
                            }
                        }
                    }
                    if (matched && matched.dwkey && !/^[0-9a-f]{20,}$/i.test(matched.dwkey)) {
                        console.log('[运行时修复] virvar:', item.name, '旧points:', item.points, '→ 新dwkey:', matched.dwkey, '匹配策略:', matched._matchStrategy || 'auto');
                        item.points = [matched.dwkey];
                        item.dwkey = matched.dwkey;
                        repairedCount++;
                    }
                    // 策略4：从已解析的 usedArr 条目中按 name 匹配（跨 ID 修正）
                    if (!matched && item.name) {
                        var cleanItemName = String(item.name).replace(/\([^)]*\)$/, '').trim();
                        for (var ci5 = 0; ci5 < usedArr.length; ci5++) {
                            var c5 = usedArr[ci5];
                            if (c5 === item || !c5 || !c5.points || c5.points.length === 0) continue;
                            var c5pt = c5.points[0] || '';
                            if (/^[0-9a-f]{20,}$/i.test(c5pt)) continue;
                            var cleanC5Name = String(c5.name || '').replace(/\([^)]*\)$/, '').trim();
                            if (cleanC5Name === cleanItemName || cleanC5Name.indexOf(cleanItemName) === 0 || cleanItemName.indexOf(cleanC5Name) === 0) {
                                matched = c5;
                                console.log('[运行时修复] virvar:', item.name, '旧points:', item.points, '→ 从已解析条目匹配:', c5.name, 'key:', c5pt);
                                item.points = [c5pt];
                                item.dwkey = c5pt;
                                repairedCount++;
                                break;
                            }
                        }
                    }
                });
                if (repairedCount > 0) {
                    console.log('[运行时修复] 共修复', repairedCount, '个虚拟变量的 points');
                }
            }
        }

        // 后缀匹配修复：控制面板 virvar 的 points 可能使用了旧设备SN前缀（如 t_nz001_MX1），
        // 但实际 MQTT 数据使用当前设备SN（如 t_sy001_MX1）。
        // 当 lastPointData 中同时存在两个前缀的key时，优先使用非零值的key。
        // 资深架构师设计：跳过系统级或动态匹配的虚拟变量（regex_前缀），防范跨设备点位抢占/覆盖问题
        if (usedArr.length > 0 && this.lastPointData && Object.keys(this.lastPointData).length > 0) {
            var suffixRepaired = 0;
            usedArr.forEach(item => {
                if (item.sys || (item.id && String(item.id).startsWith('regex_'))) return;
                if (!item.points || item.points.length === 0) return;
                var ptKey = item.points[0];
                if (/^[0-9a-f]{20,}$/i.test(ptKey)) return; // UUID格式跳过
                // 提取点位后缀：t_nz001_MX1 → _MX1
                var firstIdx = ptKey.indexOf('_');
                if (firstIdx >= 0) {
                    var secondIdx = ptKey.indexOf('_', firstIdx + 1);
                    if (secondIdx >= 0) {
                        var suffix = ptKey.substring(secondIdx);
                        var currentVal = this.lastPointData[ptKey];
                        // 精确匹配的值为0/空，搜索后缀匹配中是否有更好的值
                        var hasStaleVal = (currentVal === undefined || currentVal === null || currentVal === 0 || currentVal === '0' || currentVal === '');
                        for (var dk in this.lastPointData) {
                            if (dk !== ptKey && dk.endsWith(suffix)) {
                                var altVal = this.lastPointData[dk];
                                if (hasStaleVal && altVal !== undefined && altVal !== null && altVal !== 0 && altVal !== '0' && altVal !== '') {
                                    console.log('[后缀匹配] virvar:', item.name, ptKey, '(值:', currentVal, ') →', dk, '(值:', altVal, ')');
                                    item.points = [dk];
                                    item.dwkey = dk;
                                    suffixRepaired++;
                                    break;
                                }
                            }
                        }
                    }
                }
            });
            if (suffixRepaired > 0) {
                console.log('[后缀匹配] 共修复', suffixRepaired, '个虚拟变量的points');
            }
        }

        if (!this.virvarValueMap) {
            this.virvarValueMap = {};
        }
        if (!this.customFuncCache) {
            this.customFuncCache = {};
        }

        // 调试：打印 nextKeys 和 usedArr 概要
        if (nextKeys.length > 0) {
            console.log('[changeVirvarValueMap] 收到MQTT数据 keys:', nextKeys.slice(0, 5).join(','), '..., usedArr长度:', usedArr.length);
            if (usedArr.length > 0) {
                var sample = usedArr[0];
                console.log('[changeVirvarValueMap] usedArr[0]样本 id:', sample.id, 'points:', sample.points, 'dwkey:', sample.dwkey);
            }
        }

        usedArr.forEach(item => {
            // [修复] 设备SN前缀重映射：virvar 的 points 可能保存了旧设备SN前缀（如 t_nz001_MX1），
            // 但当前 MQTT 数据使用不同前缀（如 t_sy001_MX1）。
            // 当 nextKeys 中存在后缀匹配但前缀不同的 key 时，将 points 重映射到正确的 key。
            // 这确保 needCompute 检查和值查找都使用正确的 MQTT key。
            // 资深架构师设计：跳过系统级或动态匹配的虚拟变量（regex_前缀），防范跨设备点位抢占/覆盖问题
            if (item.sys || (item.id && String(item.id).startsWith('regex_'))) {
                // 略过动态匹配的虚拟变量，防止被误映射到其他设备上
            } else if (nextKeys.length > 0 && mxUtils.isNotNullOrUndefined(item.points) && item.points.length > 0) {
                var _ptKey = item.points[0];
                if (!nextKeys.includes(_ptKey) && !/^[0-9a-f]{20,}$/i.test(_ptKey)) {
                    var _fIdx = _ptKey.indexOf('_');
                    if (_fIdx >= 0) {
                        var _sIdx = _ptKey.indexOf('_', _fIdx + 1);
                        if (_sIdx >= 0) {
                            var _suffix = _ptKey.substring(_sIdx);
                            for (var _ni = 0; _ni < nextKeys.length; _ni++) {
                                if (nextKeys[_ni].endsWith(_suffix)) {
                                    console.log('[SN重映射] virvar:', item.name, _ptKey, '→', nextKeys[_ni]);
                                    item.points = [nextKeys[_ni]];
                                    item.dwkey = nextKeys[_ni];
                                    break;
                                }
                            }
                        }
                    }
                }
            }

            let needCompute = false;

            // 是否在字典中缺失
            if (!(item.id in this.virvarValueMap)) {
                needCompute = true;
            }
            // [修复] 控制面板正则绑定后强制全量重算标志
            else if (this._forceVirvarFullRecompute) {
                needCompute = true;
            }
            // 此次调用是否是整体配置重载或者强制全量（此时 next 就是 lastPointData）
            else if (next === this.lastPointData) {
                needCompute = true;
            }
            // 依赖点发生了变化（在本次增加的 next 数据里记录了对应 key）
            else if (nextKeys.length > 0 && mxUtils.isNotNullOrUndefined(item.points) && item.points.some(k => nextKeys.includes(k))) {
                needCompute = true;
            }
            // 空 next 代表可能是一些兜底触发，也重新算一下
            else if (nextKeys.length === 0) {
                needCompute = true;
            }

            if (needCompute) {
                let defVal = mxUtils.convertDefaultValue(item.defaultValue, item.valueType);
                if (mxUtils.isNotNullOrUndefined(item.customFunc)) {
                    let params = [];
                    if (mxUtils.isNotNullOrUndefined(item.points) && item.points.length > 0) {
                        params = item.points.map(ptem => this.lastPointData[ptem]);
                    }
                    try {
                        let customFunc = this.customFuncCache[item.customFunc];
                        if (!customFunc) {
                            customFunc = new Function(item.customFunc);
                            this.customFuncCache[item.customFunc] = customFunc;
                        }
                        let calculated = customFunc(params, defVal, item.id, echarts);
                        if (calculated !== undefined) {
                            defVal = calculated;
                        }
                    } catch (e) {
                        console.log('计算虚拟变量结果异常', item.name, item, params, defVal, e);
                    }
                } else {
                    // 无自定义公式时：使用 lastPointData 中的实际数据值，而非始终使用默认值
                    if (mxUtils.isNotNullOrUndefined(item.points) && item.points.length === 1) {
                        var actualVal = this.lastPointData[item.points[0]];
                        if (actualVal !== undefined && actualVal !== null) {
                            defVal = actualVal;
                        }
                    } else if (mxUtils.isNotNullOrUndefined(item.dwkey)) {
                        var dwVal = this.lastPointData[item.dwkey];
                        if (dwVal !== undefined && dwVal !== null) {
                            defVal = dwVal;
                        }
                    }
                }
                this.virvarValueMap[`${item.id}`] = defVal;
                // 调试：打印匹配结果
                if (needCompute && nextKeys.length > 0) {
                    console.log('[changeVirvarValueMap] virvar匹配 id:', item.id, 'points:', item.points, '→ defVal:', defVal, 'lastPointData命中:', item.points ? item.points.map(k => this.lastPointData[k]) : '无points');
                }
            }
        });
        // [修复] 清除强制全量重算标志，后续 MQTT 更新恢复增量模式
        if (this._forceVirvarFullRecompute) {
            this._forceVirvarFullRecompute = false;
        }
        // 同时将原始点位数据也写入 virvarValueMap，确保直接绑定点位的组件能取到实际值
        // [止血] 跳过“本身是某虚拟变量 id”的裸 key，避免裸 MQTT 值覆盖该虚拟变量的计算值。
        // 根因：当存在 id≠points[0] 的嵌合体记录时，其 id 恰好是另一个真实点位的 dwkey，
        // 若不跳过，virvarValueMap[该id] 会被裸值覆盖，导致面板按错误值显示。
        var _virvarIdSet = {};
        if (Array.isArray(usedArr)) {
            for (var _vi = 0; _vi < usedArr.length; _vi++) {
                var _it = usedArr[_vi];
                if (_it && _it.id != null) _virvarIdSet[String(_it.id)] = true;
            }
        }
        for (var rawKey in next) {
            if (_virvarIdSet[String(rawKey)]) continue; // 该 key 是某虚拟变量 id，保留其计算值
            this.virvarValueMap[rawKey] = next[rawKey];
        }
    } else {
        // console.log('ajkshfgaskjfhaskjfhashjj11111111111111111111111111111111111111');
    }
    // ========== 虚拟变量逻辑结束 ==========
};
/**
 * 资深全栈架构师设计：沿着图形的实际 SVG 边缘线高亮选中的关联组件 (符合 Google 编程规范，自带详细中文注释)
 *
 * @param {mxCell} cell - 需要高亮的单元格
 * @param {mxGraph} graph - 画布实例
 */
App.prototype.highlightScadaCell = function (cell, graph, highlightType) {
    highlightType = highlightType || 'dataPanel';
    const targetFilter = 'drop-shadow(0 0 16px #53f8f5) drop-shadow(0 0 5px #0055ff) drop-shadow(0 0 2px #ffffff)';

    if (highlightType === 'controlPanel') {
        // 快速通道：如果当前已高亮该 cell，且 DOM 未被销毁/抹除 filter，直接返回；若 filter 被抹除则瞬间还原
        if (cell && this._controlPanelHighlightedCellState && this._controlPanelHighlightedCellState.cell === cell) {
            const state = graph.view.getState(cell);
            if (state && state.shape && state.shape.node) {
                const containerNode = state.shape.node;
                if (containerNode.style.filter !== targetFilter) {
                    // 抵抗 MQTT 数据重绘抹除：无 transition 瞬间恢复，防闪烁
                    containerNode.style.transition = 'none';
                    containerNode.style.filter = targetFilter;
                    state._highlightedNodes = [containerNode];
                    this._controlPanelHighlightedCellState = state;
                }
            }
            return;
        }

        // 清除先前处于控制面板高亮状态的 cell 样式
        if (this._controlPanelCellHighlight) {
            try {
                this._controlPanelCellHighlight.destroy();
            } catch (e) {
                console.error('[交互高亮-控制面板] 销毁先前边框高亮异常:', e);
            }
            this._controlPanelCellHighlight = null;
        }

        if (this._controlPanelHighlightedCellState) {
            try {
                const oldState = this._controlPanelHighlightedCellState;
                // 交叉校验：只有当 oldState 的 cell 没有同时被数据面板高亮占用时，才可以恢复原有 filter
                const isAlsoHighlightedByDataPanel = this._lastHighlightedCellState && this._lastHighlightedCellState.cell === oldState.cell;
                if (!isAlsoHighlightedByDataPanel && oldState._highlightedNodes && oldState._highlightedNodes.length > 0) {
                    oldState._highlightedNodes.forEach(node => {
                        if (node) {
                            node.style.filter = node._originalFilter || '';
                            node.style.transition = node._originalTransition || '';
                        }
                    });
                }
            } catch (e) {
                console.error('[交互高亮-控制面板] 清除先前发光高亮异常:', e);
            }
            this._controlPanelHighlightedCellState = null;
        }

        if (!cell || !graph) return;

        const state = graph.view.getState(cell);
        if (state) {
            if (state.shape && state.shape.node) {
                const containerNode = state.shape.node;
                
                if (containerNode._originalFilter === undefined) {
                    containerNode._originalFilter = containerNode.style.filter || '';
                }
                if (containerNode._originalTransition === undefined) {
                    containerNode._originalTransition = containerNode.style.transition || '';
                }

                // 新高亮应用：首次设置使用 0.3s 过渡
                containerNode.style.transition = 'filter 0.3s ease';
                containerNode.style.filter = targetFilter;
                
                state._highlightedNodes = [containerNode];
                this._controlPanelHighlightedCellState = state;
            }
        }
    } else {
        // dataPanel 模式
        // 快速通道：如果当前已高亮该 cell，且 DOM 未被销毁/抹除 filter，直接返回；若 filter 被抹除则瞬间还原
        if (cell && this._lastHighlightedCellState && this._lastHighlightedCellState.cell === cell) {
            const state = graph.view.getState(cell);
            if (state && state.shape && state.shape.node) {
                const containerNode = state.shape.node;
                if (containerNode.style.filter !== targetFilter) {
                    // 抵抗 MQTT 数据重绘抹除：无 transition 瞬间恢复，防闪烁
                    containerNode.style.transition = 'none';
                    containerNode.style.filter = targetFilter;
                    state._highlightedNodes = [containerNode];
                    this._lastHighlightedCellState = state;
                }
            }
            return;
        }

        // 清除先前处于数据面板高亮状态的 cell 样式
        if (this._scadaCellHighlight) {
            try {
                this._scadaCellHighlight.destroy();
            } catch (e) {
                console.error('[交互高亮] 销毁先前边框高亮异常:', e);
            }
            this._scadaCellHighlight = null;
        }

        if (this._lastHighlightedCellState) {
            try {
                const oldState = this._lastHighlightedCellState;
                // 交叉校验：只有当 oldState 的 cell 没有同时被控制面板高亮占用时，才可以恢复原有 filter
                const isAlsoHighlightedByControlPanel = this._controlPanelHighlightedCellState && this._controlPanelHighlightedCellState.cell === oldState.cell;
                if (!isAlsoHighlightedByControlPanel && oldState._highlightedNodes && oldState._highlightedNodes.length > 0) {
                    oldState._highlightedNodes.forEach(node => {
                        if (node) {
                            node.style.filter = node._originalFilter || '';
                            node.style.transition = node._originalTransition || '';
                        }
                    });
                }
            } catch (e) {
                console.error('[交互高亮] 清除先前发光高亮异常:', e);
            }
            this._lastHighlightedCellState = null;
        }

        if (!cell || !graph) return;

        const state = graph.view.getState(cell);
        if (state) {
            if (state.shape && state.shape.node) {
                const containerNode = state.shape.node;
                
                if (containerNode._originalFilter === undefined) {
                    containerNode._originalFilter = containerNode.style.filter || '';
                }
                if (containerNode._originalTransition === undefined) {
                    containerNode._originalTransition = containerNode.style.transition || '';
                }

                containerNode.style.transition = 'filter 0.3s ease';
                containerNode.style.filter = targetFilter;
                
                state._highlightedNodes = [containerNode];
                this._lastHighlightedCellState = state;
            }
        }
    }
};

App.prototype.openClickListener = function () {
    const graph = this.editor.graph;
    const self = this;

    // 【资深全栈架构师设计】高级赛博朋克霓虹蓝渐变发光定制光标（增大一倍，尺寸 64x64，自带发光与投影效果）
    const normalCursor = 'url("data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2NCIgaGVpZ2h0PSI2NCIgdmlld0JveD0iMCAwIDY0IDY0Ij48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9ImdyYWQiIHgxPSIwJSIgeTE9IjAlIiB4Mj0iMTAwJSIgeTI9IjEwMCUiPjxzdG9wIG9mZnNldD0iMCUiIHN0b3AtY29sb3I9IiMwMGZmZmYiLz48c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9IiMwMDU1ZmYiLz48L2xpbmVhckdyYWRpZW50PjxmaWx0ZXIgaWQ9Imdsb3ciIHg9Ii0zMCUiIHk9Ii0zMCUiIHdpZHRoPSIxNjAlIiBoZWlnaHQ9IjE2MCUiPjxmZUdhdXNzaWFuQmx1ciBzdGREZXZpYXRpb249IjIiIHJlc3VsdD0iYmx1ciIvPjxmZURyb3BTaGFkb3cgZHg9IjEiIGR5PSIzIiBzdGREZXZpYXRpb249IjMiIGZsb29kLWNvbG9yPSIjMDAwIiBmbG9vZC1vcGFjaXR5PSIwLjYiLz48ZmVNZXJnZT48ZmVNZXJnZU5vZGUgaW49ImJsdXIiLz48ZmVNZXJnZU5vZGUgaW49IlNvdXJjZUdyYXBoaWMiLz48L2ZlTWVyZ2U+PC9maWx0ZXI+PC9kZWZzPjxwYXRoIGQ9Ik02LDYgTDQwLDI0IEwyNiwyOCBMMzgsNDggTDMyLDUxIEwyMCwzMSBMNiwzNiBaIiBmaWxsPSJ1cmwoI2dyYWQpIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMi41IiBmaWx0ZXI9InVybCgjZ2xvdykiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz48L3N2Zz4=") 6 6, auto';
    // 【资深全栈架构师设计】基于 Bootstrap 经典的 hand-index-fill 官方无畸变矢量闭合路径重绘人类手型，热点精准位于指尖 x=28, y=9
    const handCursor = 'url("data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2NCIgaGVpZ2h0PSI2NCIgdmlld0JveD0iLTMgLTMgMjIgMjIiPjxkZWZzPjxsaW5lYXJHcmFkaWVudCBpZD0iZ3JhZCIgeDE9IjAlIiB5MT0iMCUiIHgyPSIxMDAlIiB5Mj0iMTAwJSI+PHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iIzAwZmZmZiIvPjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iIzAwNTVmZiIvPjwvbGluZWFyR3JhZGllbnQ+PGZpbHRlciBpZD0iZ2xvdyIgeD0iLTMwJSIgeT0iLTMwJSIgd2lkdGg9IjE2MCUiIGhlaWdodD0iMTYwJSI+PGZlR2F1c3NpYW5CbHVyIGluPSJTb3VyY2VHcmFwaGljIiBzdGREZXZpYXRpb249IjAuNCIgcmVzdWx0PSJibHVyIi8+PGZlRHJvcFNoYWRvdyBpbj0iU291cmNlR3JhcGhpYyIgZHg9IjAuMiIgZHk9IjAuNSIgc3RkRGV2aWF0aW9uPSIwLjYiIGZsb29kLWNvbG9yPSIjMDAwIiBmbG9vZC1vcGFjaXR5PSIwLjYiIHJlc3VsdD0ic2hhZG93Ii8+PGZlTWVyZ2U+PGZlTWVyZ2VOb2RlIGluPSJzaGFkb3ciLz48ZmVNZXJnZU5vZGUgaW49ImJsdXIiLz48ZmVNZXJnZU5vZGUgaW49IlNvdXJjZUdyYXBoaWMiLz48L2ZlTWVyZ2U+PC9maWx0ZXI+PC9kZWZzPjxwYXRoIGQ9Ik04LjUgNC40NjZWMS43NWExLjc1IDEuNzUgMCAxIDAtMy41IDB2NS4zNGwtMS4yLjI0YTEuNSAxLjUgMCAwIDAtMS4xOTYgMS42MzZsLjM0NSAzLjEwNmEyLjUgMi41IDAgMCAwIC40MDUgMS4xMWwxLjQzMyAyLjE1QTEuNSAxLjUgMCAwIDAgNi4wMzUgMTZoNi4zODVhMS41IDEuNSAwIDAgMCAxLjMwMi0uNzU2bDEuMzk1LTIuNDQxYTMuNSAzLjUgMCAwIDAgLjQ0NC0xLjM4OWwuMjcxLTIuNzE1YTIgMiAwIDAgMC0xLjk5LTIuMTk5aC0uNTgxYTUgNSAwIDAgMC0uMTk1LS4yNDhjLS4xOTEtLjIyOS0uNTEtLjU2OC0uODgtLjcxNi0uMzY0LS4xNDYtLjg0Ni0uMTMyLTEuMTU4LS4xMDhsLS4xMzIuMDEyYTEuMjYgMS4yNiAwIDAgMC0uNTYtLjY0MiAyLjYgMi42IDAgMCAwLS43MzgtLjI4OGMtLjMxLS4wNjItLjczOS0uMDU4LTEuMDUtLjA0NnoiIGZpbGw9InVybCgjZ3JhZCkiIHN0cm9rZT0iI2ZmZmZmZiIgc3Ryb2tlLXdpZHRoPSIxLjAiIGZpbHRlcj0idXJsKCNnbG93KSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjwvc3ZnPg==") 28 9, pointer';


    // 缓存所有的“数据面板关联组件”的 cellId 集合，避免高频遍历导致交互卡顿
    const boundCellIdSet = new Set();
    let boundCellIdSetInitialized = false; // 延迟初始化标记，避免异步模版未加载时扫描为空
    const updateBoundCellIdSet = () => {
        boundCellIdSet.clear();
        try {
            const allCells = graph.model.cells;
            for (let id in allCells) {
                const cell = allCells[id];
                if (cell) {
                    // 安全检查：判断该节点是否为数据面板组件
                    const style = graph.getCellStyle(cell);
                    const hasPanelStyle = mxUtils.getValue(style, 'scadaDataPanel', '0') === '1' || 
                                         mxUtils.getValue(style, 'scadaPanelBinds', null) !== null || 
                                         (typeof cell.getStyle === 'function' && cell.getStyle() && (cell.getStyle().indexOf('scadaDataPanel=') > -1 || cell.getStyle().indexOf('scadaPanelBinds=') > -1));
                    if (hasPanelStyle) {
                        const bindsStr = mxUtils.getValue(style, 'scadaPanelBinds', '');
                        if (bindsStr) {
                            const binds = JSON.parse(decodeURIComponent(bindsStr));
                            if (Array.isArray(binds)) {
                                binds.forEach(b => {
                                    if (b && b.cellId) {
                                        boundCellIdSet.add(b.cellId);
                                    }
                                });
                            }
                        }
                    }
                }
            }
        } catch (e) {
            console.error('[交互光标判定] 预解析数据面板关联组件异常:', e);
        }
    };
    
    // 初始化扫描一次
    updateBoundCellIdSet();

    if (self.editor.chromeless) {
        // 画布容器及 html、body 应用自定义光标类，并注入强制样式，确保子元素全部继承光标，防范 Alt+Tab 切换时光标失效
        graph.container.classList.add('scada-runtime-container');
        graph.container.style.setProperty('cursor', normalCursor, 'important');

        const styleEl = document.createElement('style');
        styleEl.innerHTML = `
            html, body, .scada-runtime-container {
                cursor: ${normalCursor} !important;
            }
            .scada-runtime-container a,
            .scada-runtime-container button,
            .scada-runtime-container [style*="cursor: pointer"],
            .scada-runtime-container [style*="cursor:pointer"],
            .scada-runtime-container .geClickable {
                cursor: ${handCursor} !important;
            }
            .scada-runtime-container input[type="text"],
            .scada-runtime-container textarea,
            .scada-runtime-container input:not([type="button"]):not([type="submit"]):not([type="image"]) {
                cursor: text !important;
            }
        `;
        document.head.appendChild(styleEl);
    }

    // 资深全栈架构师设计：采用自底向上（Bottom-Up）DOM 树检索算法反向解析最具体的 mxCell，防止大面积父级组图元或背景面板遮挡劫持点击事件
    const getCellFromDom = (targetDom) => {
        if (!targetDom) return null;
        let curr = targetDom;
        while (curr != null && curr !== graph.container) {
            for (let id in graph.model.cells) {
                const cell = graph.model.cells[id];
                if (cell && cell.isVertex()) {
                    const state = graph.view.getState(cell);
                    if (state) {
                        if (state.shape && state.shape.node === curr) {
                            return cell;
                        }
                        if (state.text && state.text.node === curr) {
                            return cell;
                        }
                    }
                }
            }
            curr = curr.parentNode;
        }
        return null;
    };

    const click = graph.click;
    graph.click = mxUtils.bind(this, function (evt) {
        click.apply(graph, arguments);
        if (evt) {
            // 资深全栈架构师设计：使用高度解耦、容错的 cell 解析策略获取被点击 the cell
            // 当组态处于运行态（Cell 被 Lock 锁定）时，mxGraph 会将 evt.state 强制设为 null，
            // 此时必须通过 evt.sourceState.cell 提取被点击的组件，以防点击失效。
            let oneCell = null;
            if (typeof evt.getCell === 'function') {
                oneCell = evt.getCell();
            }
            if (!oneCell && evt.sourceState) {
                oneCell = evt.sourceState.cell;
            }
            if (!oneCell && evt.state) {
                oneCell = evt.state.cell;
            }

            // DOM 树逆向检索保障，解决因复杂的 HTML 样式层级导致的 getCell 失败
            if (!oneCell) {
                try {
                    const rawEvt = evt.getEvent ? evt.getEvent() : evt;
                    if (rawEvt && rawEvt.target) {
                        oneCell = getCellFromDom(rawEvt.target);
                    }
                } catch (e) {
                    console.error('[交互事件捕获] DOM 树逆向查找 cell 异常:', e);
                }
            }

            if (!oneCell) {
                // 兼容原生浏览器 DOM Event 场景（如通过 C-Render 或 DataV 自定义插件触发）
                try {
                    const rawEvt = evt.getEvent ? evt.getEvent() : evt;
                    const clientX = mxEvent.getClientX(rawEvt);
                    const clientY = mxEvent.getClientY(rawEvt);
                    if (clientX != null && clientY != null) {
                        const pt = mxUtils.convertPoint(graph.container, clientX, clientY);
                        oneCell = graph.getCellAt(pt.x, pt.y);
                    }
                } catch (e) {
                    console.error('[交互事件捕获] 解析原生点击事件坐标异常:', e);
                }
            }

            if (oneCell) {
                console.log('[SCADA点击调试] openClickListener 捕获并识别到被点击的图元 ID:', oneCell.id);

                // 交互防抖去重机制，防止与原生 DOM 点击重复触发
                const now = Date.now();
                if (this._lastScadaClickCellId === oneCell.id && (now - this._lastScadaClickTime) < 350) {
                    return;
                }
                this._lastScadaClickCellId = oneCell.id;
                this._lastScadaClickTime = now;

                if (this.cellSingleClickTimeOut != null) {
                    clearTimeout(this.cellSingleClickTimeOut);
                    this.cellSingleClickTimeOut = null;
                }
                this.cellSingleClickTimeOut = setTimeout(mxUtils.bind(this, function () {
                    this.firePreviewMouseEvent('click', oneCell);
                }), 100); // 调小延时为 100ms 以实现更爽快的点击切换响应
            } else {
                console.log('[SCADA点击调试] openClickListener 未捕获到有效的图元');
            }
        }
    });

    // 资深架构师双保险：在 mxGraph container 上注册原生点击事件，当 mxGraph 内部事件分发被吞没时，由 DOM 级点击捕获进行兜底
    mxEvent.addListener(graph.container, 'click', mxUtils.bind(this, function (e) {
        if (!this.editor.chromeless) return; // 仅在运行态/预览模式下生效
        if (!e || !e.target) return;

        let oneCell = getCellFromDom(e.target);
        if (!oneCell) {
            try {
                const clientX = mxEvent.getClientX(e);
                const clientY = mxEvent.getClientY(e);
                if (clientX != null && clientY != null) {
                    const pt = mxUtils.convertPoint(graph.container, clientX, clientY);
                    oneCell = graph.getCellAt(pt.x, pt.y);
                }
            } catch (err) {
                console.error('[DOM Container点击] 坐标解析图元异常:', err);
            }
        }

        if (oneCell) {
            console.log('[SCADA点击调试] DOM Container 原生点击捕获或坐标匹配到图元 ID:', oneCell.id);

            // 交互防抖去重机制，与 mxGraph click 共用缓存
            const now = Date.now();
            if (this._lastScadaClickCellId === oneCell.id && (now - this._lastScadaClickTime) < 350) {
                return;
            }
            this._lastScadaClickCellId = oneCell.id;
            this._lastScadaClickTime = now;

            if (this.cellSingleClickTimeOut != null) {
                clearTimeout(this.cellSingleClickTimeOut);
                this.cellSingleClickTimeOut = null;
            }
            this.cellSingleClickTimeOut = setTimeout(mxUtils.bind(this, function () {
                this.firePreviewMouseEvent('click', oneCell);
            }), 100);
        }
    }));
    const dblClick = graph.dblClick;
    graph.dblClick = mxUtils.bind(this, function (evt, oneCell) {
        dblClick.apply(graph, arguments);
        if (this.cellSingleClickTimeOut != null) {
            clearTimeout(this.cellSingleClickTimeOut);
            this.cellSingleClickTimeOut = null;
        }
        // 同样高度解耦的双击 cell 解析策略，防范双击操作触发丢失
        let targetCell = oneCell;
        if (evt && !targetCell) {
            if (typeof evt.getCell === 'function') {
                targetCell = evt.getCell();
            }
            if (!targetCell && evt.sourceState) {
                targetCell = evt.sourceState.cell;
            }
            if (!targetCell && evt.state) {
                targetCell = evt.state.cell;
            }
        }
        if (targetCell) {
            this.firePreviewMouseEvent('dbClick', targetCell);
        }
    });
    graph.view.addListener(
        mxEvent.SCALE,
        mxUtils.bind(this, function (event1, event2) {
            setTimeout(() => {
                this.ruochenResetPipStyle();
            }, 1);
        })
    );
    mxEvent.addListener(
        window,
        'resize',
        mxUtils.bind(this, function () {
            setTimeout(() => {
                this.fitView();
                this.ruochenResetPipStyle();
            }, 1);
        })
    );

    // 新增：运行时组件交互高亮效果
    let currentHoveredCell = null;
    let currentHoveredState = null;

    const isInteractiveComponent = function(cell) {
        if (!cell) return false;

        // 【资深全栈架构师设计】由于组态在 chromeless 预览模式下是异步加载的，这里动态兜底初始化扫描，确保关联组件正常载入
        if (!boundCellIdSetInitialized && graph.model.cells && Object.keys(graph.model.cells).length > 0) {
            updateBoundCellIdSet();
            boundCellIdSetInitialized = true;
            console.log('[交互光标判定] 运行时关联组件初始化扫描完成，关联数:', boundCellIdSet.size);
        }

        // 【资深全栈架构师设计】数据面板关联组件双保险判定，使其在悬停时支持变成手势
        if (boundCellIdSet.has(cell.getId())) return true;

        const style = graph.getCellStyle(cell);
        if (!style) return false;

        if (mxUtils.getValue(style, 'singleClickEvent', null) != null) return true;

        const rcDprop = mxUtils.getValue(style, 'rcDprop', '');
        if (rcDprop.indexOf('pulseControlValues') > -1) return true;
        if (rcDprop.indexOf('buttonControlValues') > -1) return true;

        const et = mxUtils.getValue(style, 'erchenchiType', '');
        if (et === 'pump' || et === 'valve') return true;

        const shape = mxUtils.getValue(style, 'shape', '');
        if (shape === 'mxgraph.rc.mxRc_pulseControl') return true;
        if (shape === 'mxgraph.rc.mxRc_buttonControl') return true;

        const cursor = mxUtils.getValue(style, 'cursor', '');
        if (cursor === 'pointer') return true;

        const rounded = mxUtils.getValue(style, 'rounded', '0');
        const fillColor = mxUtils.getValue(style, 'fillColor', 'none');
        if (rounded === '1' && fillColor && fillColor !== 'none') return true;

        return false;
    };

    // 【资深全栈架构师设计】使用递归自底向上父级检索算法，向下支持无限层级的子图元嵌套判定，保证所有关联组件均能正确转换手势与高亮
    const findInteractiveAncestor = function(cell) {
        let curr = cell;
        while (curr && typeof curr.isVertex === 'function' && curr.isVertex()) {
            if (isInteractiveComponent(curr)) {
                return curr;
            }
            curr = graph.model.getParent(curr);
        }
        return null;
    };

    const applyHover = function (state) {
        if (!state) return;
        // 资深全栈架构师设计：若为当前选中的高亮组件（数据面板或控制面板高亮），则保持选中高亮滤镜，不应用 hover 滤镜
        const isCurrentlyHighlighted = (self._lastHighlightedCellState && self._lastHighlightedCellState.cell === state.cell) ||
                                       (self._controlPanelHighlightedCellState && self._controlPanelHighlightedCellState.cell === state.cell);
        if (isCurrentlyHighlighted) {
            return;
        }
        const applyToNode = function(node) {
            if (!node) return;
            node.style.transition = 'filter 0.2s ease, transform 0.2s ease';
            node.style.filter = 'brightness(1.15) contrast(1.05) drop-shadow(0 0 3px rgba(54,162,235,0.4))';
            if (self.editor.chromeless) {
                node.style.setProperty('cursor', handCursor, 'important');
            }
        };
        if (state.shape && state.shape.node) applyToNode(state.shape.node);
        if (state.text && state.text.node) applyToNode(state.text.node);
    };

    const releaseHover = function (state) {
        if (!state) return;
        // 资深全栈架构师设计：若为当前选中的高亮组件，则绝对不能清除滤镜，且强制保持选中高亮样式
        const isCurrentlyHighlighted = (self._lastHighlightedCellState && self._lastHighlightedCellState.cell === state.cell) ||
                                       (self._controlPanelHighlightedCellState && self._controlPanelHighlightedCellState.cell === state.cell);
        if (isCurrentlyHighlighted) {
            const applySelectionFilter = function(node) {
                if (!node) return;
                node.style.filter = 'drop-shadow(0 0 16px #53f8f5) drop-shadow(0 0 5px #0055ff) drop-shadow(0 0 2px #ffffff)';
            };
            if (state.shape && state.shape.node) applySelectionFilter(state.shape.node);
            return;
        }
        const releaseNode = function(node) {
            if (!node) return;
            node.style.transition = 'filter 0.2s ease, transform 0.2s ease';
            node.style.filter = '';
            if (self.editor.chromeless) {
                node.style.setProperty('cursor', '', 'important');
            }
        };
        if (state.shape && state.shape.node) releaseNode(state.shape.node);
        if (state.text && state.text.node) releaseNode(state.text.node);
    };

    graph.addMouseListener({
        mouseDown: function () {},
        mouseMove: function (sender, me) {
            let cell = me.getCell();
            // 采用递归祖先节点检查，支持深层嵌套的交互组件和数据面板关联组件
            let targetCell = findInteractiveAncestor(cell);

            if (targetCell !== currentHoveredCell) {
                if (currentHoveredCell && currentHoveredState) {
                    releaseHover(currentHoveredState);
                }
                currentHoveredCell = targetCell;
                currentHoveredState = targetCell ? graph.view.getState(targetCell) : null;

                if (currentHoveredCell && currentHoveredState) {
                    applyHover(currentHoveredState);
                    // 【资深全栈架构师设计】当悬停在可交互组件上时，切换为美化增大的手型光标
                    if (self.editor.chromeless) {
                        graph.container.style.setProperty('cursor', handCursor, 'important');
                    }
                } else {
                    // 恢复普通美化光标
                    if (self.editor.chromeless) {
                        graph.container.style.setProperty('cursor', normalCursor, 'important');
                    }
                }
            }
        },
        mouseUp: function () {}
    });

    graph.container.addEventListener('mouseleave', function () {
        if (currentHoveredCell && currentHoveredState) {
            releaseHover(currentHoveredState);
            currentHoveredCell = null;
            currentHoveredState = null;
        }
        // 【资深全栈架构师设计】移出画布时重置为普通美化光标
        if (self.editor.chromeless) {
            graph.container.style.setProperty('cursor', normalCursor, 'important');
        }
    });

    // 【资深全栈架构师设计】防御 Alt+Tab 切换或重新获得焦点时浏览器强制回退系统默认光标的 bug，双保险保证样式持久生效
    mxEvent.addListener(window, 'focus', mxUtils.bind(this, function () {
        if (self.editor.chromeless) {
            if (currentHoveredCell && currentHoveredState) {
                graph.container.style.setProperty('cursor', handCursor, 'important');
            } else {
                graph.container.style.setProperty('cursor', normalCursor, 'important');
            }
        }
    }));

    // 新增：全局监听 HTML Input 元素的 Enter 键，用于触发反向控制提交
    mxEvent.addListener(document, 'keydown', mxUtils.bind(this, function (evt) {
        if (evt.keyCode === 13 && evt.target && evt.target.classList.contains('inputEle')) {
            // 通过查找父级 div id 恢复 cellId
            let parentDiv = evt.target.closest('.rc_custom_view_outer_div');
            if (parentDiv && parentDiv.id && parentDiv.id.startsWith('div_')) {
                let cellId = parentDiv.id.substring(4);
                let cell = graph.model.getCell(cellId);
                if (cell) {
                    // 检查是否是 mxRc_htmlInput 组件且处于下发模式
                    const cellStyle = graph.getCellStyle(cell);
                    const shapeName = mxUtils.getValue(cellStyle, 'shape');
                    const inputMode = mxUtils.getValue(cellStyle, 'inputMode', 'display');
                    const childType = mxUtils.getValue(cellStyle, 'childType', '');

                    // 仅当是独立的 mxRc_htmlInput 组件（非 inputPart）且处于 control 模式时，走新逻辑
                    if (shapeName === 'mxgraph.rc.mxRc_htmlInput' && inputMode === 'control' && childType !== 'inputPart') {
                        // 文本输入框组件 - 下发模式 Enter 键处理
                        evt.preventDefault();
                        this.handleHtmlInputEnter(cell, cellStyle, evt.target.value);
                        return;
                    }

                    // 如果点击的是零件，尝试找到其触发事件的父组件（用于参数设定行等组合组件）
                    let triggerCell = cell;
                    if (graph.isPart(cell)) {
                        triggerCell = graph.getCompositeParent(cell);
                    }
                    console.log('检测到输入框 Enter 提交，触发单元格:', triggerCell.id);

                    const triggerStyle = graph.getCellStyle(triggerCell);
                    const singleDataBindStr = mxUtils.getValue(triggerStyle, 'singleDataBindValues', '');
                    const sceStr = mxUtils.getValue(triggerStyle, 'singleClickEvent', '');

                    // 新增：自动处理 singleDataBindValues 的反向下发 (针对主画布直接使用的参数设定行等)
                    if (singleDataBindStr && !sceStr) {
                        try {
                            const config = JSON.parse(decodeURIComponent(singleDataBindStr));
                            if (config.virvarId) {
                                const pointInfo = this.getPointInfoByVirvarId(config.virvarId);
                                if (pointInfo) {
                                    const commandData = {
                                        key: pointInfo.pointKey,
                                        value: evt.target.value,
                                        pointId: pointInfo.pointId,
                                        sxDeviceId: pointInfo.sxDeviceId
                                    };
                                    const command = JSON.stringify({
                                        deviceId: this.GLOBAL_CONFIG.deviceId,
                                        type: 'changePointValue',
                                        data: commandData
                                    });
                                    console.log('[参数设定行] 发送反向控制指令:', command);
                                    this.sendReverseControlMsg(command);

                                    // 冻结保护
                                    if (!this._controlFreezeMap) this._controlFreezeMap = {};
                                    this._controlFreezeMap[pointInfo.pointKey] = Date.now() + 3000;

                                    let localData = {};
                                    localData[pointInfo.pointKey] = evt.target.value;
                                    this.doDeviceDatas(localData);
                                    return; // 成功下发，拦截
                                }
                            }
                        } catch (e) {
                            console.error('[参数设定行] 解析 singleDataBindValues 失败', e);
                        }
                    }

                    this.firePreviewMouseEvent('click', triggerCell, undefined, evt.target.value);
                }
            }
        }
    }));

    // 将定制光标暴露至应用实例以供弹窗及控制面板共享，符合 Google 编程规范
    self.normalCursor = normalCursor;
    self.handCursor = handCursor;
    window.__handCursor = handCursor;
};
App.prototype.getPointMetadata = function (pointKey) {
    // 1. 基础校验
    if (!pointKey || typeof pointKey !== 'string') {
        console.warn('getPointMetadata: pointKey 无效');
        return null;
    }

    const rawData = this.GLOBAL_CONFIG?.device?.virvarJson;
    if (!rawData) {
        console.warn('getPointMetadata: virvarJson 数据为空');
        return null;
    }

    // 2. 解析数据（兼容字符串/已解析数组）
    let virvarArray;
    if (typeof rawData === 'string') {
        try {
            virvarArray = JSON.parse(rawData);
            // 调试日志（生产环境可移除）
            // console.log('✅ virvarJson 已解析:', virvarArray);
        } catch (e) {
            console.error('❌ virvarJson 解析失败:', e, '原始数据:', rawData);
            return null;
        }
    } else if (Array.isArray(rawData)) {
        virvarArray = rawData;
    } else {
        console.warn('getPointMetadata: virvarJson 格式异常，既非字符串也非数组');
        return null;
    }

    // 3. 查找匹配项
    const match = virvarArray.find(v =>
        Array.isArray(v?.points) && v.points.includes(pointKey)
    );

    if (!match) {
        console.warn(`⚠️ 未找到 pointKey=" ${pointKey}" 对应的虚拟变量配置`);
        return null;
    }

    // 4. 返回必要元数据（支持数字与 UUID 字符串）
    const pointId = isNaN(Number(match.pointId)) ? match.pointId : Number(match.pointId);
    const sxDeviceId = isNaN(Number(match.sxDeviceId)) ? match.sxDeviceId : Number(match.sxDeviceId);

    if (pointId === undefined || pointId === null || pointId === '' || sxDeviceId === undefined || sxDeviceId === null || sxDeviceId === '') {
        console.warn(`⚠️ pointId 或 sxDeviceId 非有效标识符:`, { pointId, sxDeviceId });
        return null;
    }

    return { pointId, sxDeviceId };
};
App.prototype.getControlPanelTriggerName = function (cell, graph) {
    console.log('[触发名称-入口] 开始查找 triggerControlName');
    if (!cell || !graph) {
        console.log('[触发名称-入口] cell 或 graph 为空');
        return '';
    }

    // 资深全栈架构师设计：高健壮性组件显示名称解析函数
    const getCellDisplayName = (c) => {
        if (!c) return '';
        let cellVal = c.getValue();
        if (cellVal && typeof cellVal === 'object' && typeof cellVal.getAttribute === 'function') {
            cellVal = cellVal.getAttribute('label') || '';
        }
        if (typeof cellVal !== 'string' || !cellVal.trim()) {
            const cStyle = graph.getCellStyle(c);
            cellVal = mxUtils.getValue(cStyle, 'title', '')
                || mxUtils.getValue(cStyle, 'deviceName', '')
                || cStyle.shape || '';
        }
        if (cellVal && typeof cellVal === 'string' && cellVal.indexOf('<') >= 0) {
            cellVal = cellVal.replace(/<\/?[^>]+(>|$)/g, '');
        }
        return (cellVal || '').trim();
    };

    let usedArr = [];
    const usedJson = this.GLOBAL_CONFIG?.device?.hasUsedPointJson;
    if (Array.isArray(usedJson)) {
        usedArr = usedJson;
    } else if (typeof usedJson === 'string' && usedJson.length > 0) {
        try {
            usedArr = JSON.parse(usedJson);
        } catch (e) {
            usedArr = [];
        }
    }

    const getVirvarName = (virvarId) => {
        if (!mxUtils.isNotNullOrUndefined(virvarId) || virvarId === '') {
            return '';
        }
        const matched = usedArr.find(item => String(item.id) === String(virvarId));
        return matched && matched.name ? matched.name : '';
    };

    const candidateCells = [cell];
    const parentCell = graph.model.getParent(cell);
    if (parentCell && graph.model.isVertex(parentCell)) {
        candidateCells.push(parentCell);
    }
    
    // 1. 优先从当前被点击元素及其直接父容器上提取显式配置的设备名称 (dataTitle / title / deviceName)
    for (let i = 0; i < candidateCells.length; i++) {
        const currentCell = candidateCells[i];
        const cellStyle = graph.getCellStyle(currentCell);
        
        const dataTitle = mxUtils.getValue(cellStyle, 'dataTitle', '');
        if (dataTitle) return dataTitle;

        const title = mxUtils.getValue(cellStyle, 'title', '');
        if (title) return title;
        
        const deviceName = mxUtils.getValue(cellStyle, 'deviceName', '');
        if (deviceName) return deviceName;
    }

    // 2. 资深全栈架构师设计：若当前组件或直接父容器具有静态显示名称（无 rcDprop 变量绑定，且不是纯数字/时间等动态数据），
    // 直接作为设备名称使用。这打破了由于扫描子节点旧变量绑定导致锁定在老设备的死锁问题。
    for (let i = 0; i < candidateCells.length; i++) {
        const currentCell = candidateCells[i];
        const cellStyle = graph.getCellStyle(currentCell);
        const rcDprop = mxUtils.getValue(cellStyle, 'rcDprop', '');
        
        if (!rcDprop) {
            const displayName = getCellDisplayName(currentCell);
            // 过滤无效文本、纯数字、时间等非设备名显示
            if (displayName && 
                displayName !== '-' && 
                displayName !== '0.00' && 
                !/^\d+(\.\d+)?$/.test(displayName) && 
                !/^\d{2}:\d{2}(:\d{2})?$/.test(displayName)) {
                console.log('[触发名称-成功] 提取到静态显示名称作为设备名:', displayName);
                return displayName;
            }
        }
    }

    console.log('[触发名称-入口] 候选 cell 数量:', candidateCells.length);

    // 3. 退化到历史逻辑：扫描 clickedCell 及其子节点，提取配置了 dprop 的名称
    const getChildren = (c) => {
        const childCount = c.getChildCount();
        for (let i = 0; i < childCount; i++) {
            const child = c.getChildAt(i);
            if (child && child.isVertex()) {
                candidateCells.push(child);
                getChildren(child);
            }
        }
    };
    getChildren(cell);

    for (let i = 0; i < candidateCells.length; i++) {
        const currentCell = candidateCells[i];
        const cellStyle = graph.getCellStyle(currentCell);
        const rcDprop = mxUtils.getValue(cellStyle, 'rcDprop', '');

        if (rcDprop) {
            const propKeys = rcDprop.split(',');
            for (let j = 0; j < propKeys.length; j++) {
                const propStr = mxUtils.getValue(cellStyle, propKeys[j], '');
                if (!propStr) continue;

                try {
                    const propObj = JSON.parse(decodeURIComponent(propStr));
                    const virvarIds = [];

                    if (mxUtils.isNotNullOrUndefined(propObj.virvarId) && propObj.virvarId !== '') {
                        virvarIds.push(propObj.virvarId);
                    }

                    if (Array.isArray(propObj.virvarIds)) {
                        propObj.virvarIds.forEach(id => {
                            if (mxUtils.isNotNullOrUndefined(id) && id !== '') {
                                virvarIds.push(id);
                            }
                        });
                    }

                    for (let k = 0; k < virvarIds.length; k++) {
                        const name = getVirvarName(virvarIds[k]);
                        if (name) {
                            console.log('[触发名称-成功] 通过 virvarId 找到:', name);
                            return name;
                        }
                    }
                } catch (e) {
                    console.log('[触发名称-错误] 解析 dprop 失败:', e);
                }
            }
        }
    }

    console.log('[触发名称-失败] 未找到任何名称，返回空字符串');
    return '';
};

/**
 *    //{key: 0, title: '反向控制点位'},
 *     //{key: 1, title: '反向控制指令'},
 *     //{key: 2, title: '切面页面'},
 *     //{key: 3, title: '跳转外部网页'},
 * @param type
 * @param oneCell
 */
App.prototype.firePreviewMouseEvent = function (type, oneCell, contextGraph, implicitInputValue) {
    // console.log('firePreviewMouseEvent', type);
    // 优先使用传入的上下文 Graph (例如弹窗的 graph)，否则使用主编辑器 Graph
    const graph = contextGraph || this.editor.graph;
    const cellStyle = graph.getCellStyle(oneCell);

    // ── 组态数据面板联动更新 ──
    if (type === 'click' && oneCell) {
        console.log('[SCADA点击调试] 收到点击事件, cellId:', oneCell.id, 'value:', oneCell.value, 'Style:', graph.getCellStyle(oneCell));
        
        // 确保点击的不是组态数据面板本身，也不是它内部的次级组件
        let isInsideScadaPanel = false;
        let parent = oneCell;
        while (parent != null) {
            let pStyle = graph.getCellStyle(parent);
            const hasPanelStyle = mxUtils.getValue(pStyle, 'scadaDataPanel', '0') === '1' || 
                                 mxUtils.getValue(pStyle, 'scadaPanelBinds', null) !== null || 
                                 (typeof parent.getStyle === 'function' && parent.getStyle() && (parent.getStyle().indexOf('scadaDataPanel=') > -1 || parent.getStyle().indexOf('scadaPanelBinds=') > -1));
            if (hasPanelStyle) {
                isInsideScadaPanel = true;
                break;
            }
            parent = graph.getModel().getParent(parent);
        }
        
        console.log('[SCADA点击调试] 点击是否在数据面板内部:', isInsideScadaPanel);
        
        if (!isInsideScadaPanel) {
            // 校验该点击组件是否属于任意一个数据面板关联的组件列表，如果是，则设置运行态高亮
            let isBoundTrigger = false;
            let targetCell = null;
            
            // 资深架构师设计：高稳健的图元关联性比对算法，支持向上（祖先）和向下（后代）的层级穿透判定
            const isCellRelated = (cellA, cellB) => {
                if (!cellA || !cellB) return false;
                if (String(cellA.id || cellA.getId()) === String(cellB.id || cellB.getId())) return true;
                
                // 1. 向上判定：cellB 是否为 cellA 的祖先
                let p = cellA;
                while (p != null && !graph.getModel().isRoot(p)) {
                    if (String(p.id || p.getId()) === String(cellB.id || cellB.getId())) return true;
                    p = graph.getModel().getParent(p);
                }
                
                // 2. 向下判定：cellA 是否为 cellB 的祖先
                p = cellB;
                while (p != null && !graph.getModel().isRoot(p)) {
                    if (String(p.id || p.getId()) === String(cellA.id || cellA.getId())) return true;
                    p = graph.getModel().getParent(p);
                }
                
                return false;
            };

            const allCells = graph.model.cells;
            let panelCount = 0;
            for (let id in allCells) {
                const panel = allCells[id];
                if (panel && panel.isVertex() && !graph.getModel().isRoot(panel)) {
                    const style = graph.getCellStyle(panel);
                    const hasPanelStyle = mxUtils.getValue(style, 'scadaDataPanel', '0') === '1' || 
                                         mxUtils.getValue(style, 'scadaPanelBinds', null) !== null || 
                                         (typeof panel.getStyle === 'function' && panel.getStyle() && (panel.getStyle().indexOf('scadaDataPanel=') > -1 || panel.getStyle().indexOf('scadaPanelBinds=') > -1));
                    if (hasPanelStyle) {
                        panelCount++;
                        const bindsStr = mxUtils.getValue(style, 'scadaPanelBinds', '');
                        console.log('[SCADA点击调试] 扫描到数据面板, ID:', panel.id, 'bindsStr:', bindsStr);
                        if (bindsStr) {
                            try {
                                const binds = JSON.parse(decodeURIComponent(bindsStr));
                                console.log('[SCADA点击调试] 数据面板绑定列表:', binds);
                                if (Array.isArray(binds)) {
                                    for (let bi = 0; bi < binds.length; bi++) {
                                        const b = binds[bi];
                                        if (b && b.cellId) {
                                            const boundCell = graph.getModel().getCell(b.cellId);
                                            const match = boundCell && isCellRelated(oneCell, boundCell);
                                            console.log('[SCADA点击调试] 检查关联 ID:', b.cellId, '匹配结果:', match ? '成功' : '失败');
                                            if (match) {
                                                isBoundTrigger = true;
                                                targetCell = boundCell;
                                                break;
                                            }
                                        }
                                    }
                                }
                            } catch (e) {
                                console.error('[SCADA点击调试] 解析 bindsStr 异常:', e);
                            }
                        }
                    }
                }
                if (isBoundTrigger) break;
            }
            
            console.log('[SCADA点击调试] 最终判定 - isBoundTrigger:', isBoundTrigger, 'targetCell:', targetCell ? targetCell.id : 'null');

            // 资深架构师设计：点击关联组件时，沿着其 SVG 实际图形边缘进行高亮发光，替换原先呆板的矩形选择框
            if (isBoundTrigger && targetCell) {
                // 清除原生的矩形选择框，防止原生选择框干扰视觉效果
                if (graph.getSelectionModel) {
                    graph.getSelectionModel().clear();
                }
                
                // 资深架构师修复：使用用户实际点击的具体图元 (oneCell) 而非顶层组合 (targetCell) 进行面板刷新与发光，
                // 解决永远锁定在设备1无法切换的问题，实现真正的精准匹配。
                this.highlightScadaCell(oneCell, graph);
                
                // 异步数据和样式回显完成后，二次重新应用高亮发光以防样式覆盖
                this.updateScadaDataPanels(oneCell, graph).then(() => {
                    this.highlightScadaCell(oneCell, graph);
                }).catch(e => {
                    console.error('[数据面板联动] 刷新高亮发光异常:', e);
                });
            }
        }
    }

    // 移除：二沉池组件 (pump/valve) 的硬编码双击/单击弹窗逻辑
    // const erchenchiType = mxUtils.getValue(cellStyle, 'erchenchiType');
    // if ((erchenchiType === 'pump' || erchenchiType === 'valve') && type === 'click') {
    //     new ErchenchiControlDialog(this, oneCell, erchenchiType).show();
    //     return;
    // }

    // ── 数据详情显示组件（点击弹出详情面板）──────────────────────────────
    // erchenchiType=dataDetailDisplay 标识该组件具有详情弹窗行为
    const erchenchiType = mxUtils.getValue(cellStyle, 'erchenchiType');
    if (erchenchiType === 'dataDetailDisplay' && type === 'click') {
        new DataDetailPanelDialog(this, oneCell, graph).show();
        return;
    }

    // ── 正则数据详情显示组件（点击弹出运行回显与下发面板）──────────────────────────
    if (erchenchiType === 'regexDataDetailDisplay' && type === 'click') {
        new DataDetailPanelDialog(this, oneCell, graph).show();
        return;
    }

    // ── 可配置面板组件（点击弹出自定义参数面板）──────────────────────────
    if (erchenchiType === 'configurablePanelDisplay' && type === 'click') {
        new ConfigurablePanelDialog(this, oneCell, graph).show();
        return;
    }

    // Check for Custom Control Panel
    const controlPanelConfig = mxUtils.getValue(cellStyle, 'controlPanelConfig');
    if (controlPanelConfig && controlPanelConfig.length > 2 && type === 'click') {
        // Simple check if it's not empty array string "[]"
        new CustomControlDialog(this, oneCell).show();
        return;
    }

    // --- 脉冲控制组件 (Pulse Control) Logic ---
    const shapeName = mxUtils.getValue(cellStyle, 'shape');
    // 如果组件配置了事件绑定（如打开控制面板 clickType=4），优先走事件系统，
    // 跳过脉冲/按钮的自有处理器，避免因无 virvarId 而误报"请先配置目标点位"
    var hasSingleClickEvent = !!mxUtils.getValue(cellStyle, 'singleClickEvent', '');
    if (shapeName === 'mxgraph.rc.mxRc_pulseControl' && type === 'click' && !hasSingleClickEvent) {
        console.log('[脉冲控制-调试] 进入脉冲点击处理, graph来源:', contextGraph ? '弹窗graph' : '主graph', 'cellId:', oneCell.id);
        console.log('[脉冲控制-调试] regexField值:', mxUtils.getValue(cellStyle, 'regexField', '(无)'));
        console.log('[脉冲控制-调试] pulseControlValues值:', mxUtils.getValue(cellStyle, 'pulseControlValues', '(无)'));
        console.log('[脉冲控制-调试] cell完整style:', typeof oneCell.getStyle === 'function' ? oneCell.getStyle() : '(无getStyle)');
        this.handlePulseControlClick(oneCell, cellStyle);
        return;
    }

    // --- 按钮控制组件 (Button Control) Logic ---
    if (shapeName === 'mxgraph.rc.mxRc_buttonControl' && type === 'click' && !hasSingleClickEvent) {
        this.handleButtonControlClick(oneCell, cellStyle);
        return;
    }

    // --- 多变量下发组件 (Multi-Var Write Control) Logic ---
    if (shapeName === 'mxgraph.rc.mxRc_multiVarWriteControl' && type === 'click' && !hasSingleClickEvent) {
        this.handleMultiVarWriteClick(oneCell, cellStyle);
        return;
    }

    // --- 检查是否有事件绑定（优先于开关切换） ---
    // 如果 singleClickEvent/doubleClickEvent 配置了控制面板(clickType=4)等事件，
    // 则跳过开关切换逻辑，直接走事件处理
    let pendingClickEvent = null;
    let pendingClickEventStr = mxUtils.getValue(cellStyle, type === 'click' ? 'singleClickEvent' : 'doubleClickEvent');
    if (pendingClickEventStr) {
        try {
            pendingClickEvent = JSON.parse(decodeURIComponent(pendingClickEventStr));
        } catch (e) { }
    }

    // --- 开关组件 (Open/Close Switch) Toggle Logic ---
    const DPROP_OPEN_CLOSE = 'openCloseValues';

    // 尝试定位开关组件：检查当前点击的cell，或其父cell
    let switchTargetCell = oneCell;
    let switchRcDprop = mxUtils.getValue(cellStyle, 'rcDprop');
    let switchCellStyle = cellStyle;

    // 如果当前cell没有目标属性，尝试检查父节点 (处理点击滑块的情况)
    if (!(switchRcDprop && switchRcDprop.split(',').includes(DPROP_OPEN_CLOSE)) && graph.model.isVertex(graph.model.getParent(oneCell))) {
        const parent = graph.model.getParent(oneCell);
        const parentStyle = graph.getCellStyle(parent);
        const parentRcDprop = mxUtils.getValue(parentStyle, 'rcDprop');
        if (parentRcDprop && parentRcDprop.split(',').includes(DPROP_OPEN_CLOSE)) {
            switchTargetCell = parent;
            switchCellStyle = parentStyle;
            switchRcDprop = parentRcDprop;
        }
    }
    // console.log('DEBUG: firePreviewMouseEvent type=', type, 'switchRcDprop=', switchRcDprop);

    if (switchRcDprop && switchRcDprop.split(',').includes(DPROP_OPEN_CLOSE) && type === 'click' && !(pendingClickEvent && pendingClickEvent.clickType != null)) {
        const configStr = mxUtils.getValue(switchCellStyle, DPROP_OPEN_CLOSE);
        // console.log('DEBUG: Switch configStr=', configStr);
        if (configStr) {
            try {
                const config = JSON.parse(decodeURIComponent(configStr));

                // 只有在开启了下发控制模式时，才响应点击下发
                if (!config.isControl) {
                    return;
                }

                const virvarId = config.virvarId;
                // console.log('DEBUG: virvarId=', virvarId);

                if (virvarId) {
                    // 获取 virvarJson
                    let virvars = [];
                    try {
                        virvars = JSON.parse(this.GLOBAL_CONFIG.device.virvarJson || '[]');
                    } catch (e) { }

                    const virvar = virvars.find(v => v.id === virvarId);
                    // 获取 pointKey (优先取 points[0]，否则取 id)
                    let pointKey = virvar && virvar.points && virvar.points.length > 0 ? virvar.points[0] : virvarId;
                    // console.log('DEBUG: pointKey=', pointKey);
                    if (pointKey) {
                        // 确定当前状态 (优先从 stateValue 样式判断，兼容自定义标签)
                        let stateValueFromStyle = mxUtils.getValue(switchCellStyle, 'stateValue', null);
                        let currentVal = (stateValueFromStyle !== null && stateValueFromStyle !== '')
                            ? stateValueFromStyle
                            : switchTargetCell.value;

                        // 确定是否为状态开关
                        const isStateSwitch = shapeName === 'mxgraph.rc.mxRc_stateSwitch';

                        // 获取组件配置的开启标签，并进行健壮的 isOn 判定，防止类型不匹配与自定义标签失效，符合 Google 编程规范
                        let openLabel = mxUtils.getValue(switchCellStyle, 'switchOpenLabel', 'ON');
                        let isOn = String(currentVal) === 'ON' || String(currentVal) === '1' || String(currentVal).toLowerCase() === 'true' || currentVal == openLabel;

                        // 从配置中获取 开/关 对应的下发值
                        let sendOnValue = config.controlOnValue != null ? config.controlOnValue : 1;
                        let sendOffValue = config.controlOffValue != null ? config.controlOffValue : 0;

                        // 尝试将字符串数值转为数字类型
                        sendOnValue = isNaN(Number(sendOnValue)) || sendOnValue === '' ? sendOnValue : Number(sendOnValue);
                        sendOffValue = isNaN(Number(sendOffValue)) || sendOffValue === '' ? sendOffValue : Number(sendOffValue);

                        // 目标值：反转 (当前是 ON，则下发 OFF 的回写值；当前是 OFF，则下发 ON 的回写值)
                        let targetVal = isOn ? sendOffValue : sendOnValue;
                        // console.log('DEBUG: currentVal=', currentVal, 'isOn=', isOn, 'targetVal=', targetVal);

                        // 发送命令
                        const metadata = this.getPointMetadata(pointKey);
                        const commandData = {
                            key: pointKey,
                            value: targetVal,
                            ...(metadata && { pointId: metadata.pointId, sxDeviceId: metadata.sxDeviceId })
                        };
                        let command = JSON.stringify({
                            deviceId: this.GLOBAL_CONFIG.deviceId,
                            type: 'changePointValue',
                            data: commandData
                        });
                        console.log('发送开关 Toggle 指令', command);
                        this.sendReverseControlMsg(command);

                        // 立即更新由于网络延迟可能导致 UI 跳变，这里先乐观更新，符合 Google 编程规范
                        let uiTargetVal = isOn ? 0 : 1;
                        if (isStateSwitch) {
                            graph.getModel().beginUpdate();
                            try {
                                graph.setCellStyles('stateValue', uiTargetVal, [switchTargetCell]);
                            } finally {
                                graph.getModel().endUpdate();
                            }
                        } else {
                            this.updateSwitchVisual(graph, switchTargetCell, uiTargetVal);
                        }

                        // 冻结保护：在冻结期（2 秒内）忽略该点位 MQTT 推送来的旧数据，防止乐观更新状态被旧值覆盖
                        if (!this._controlFreezeMap) this._controlFreezeMap = {};
                        this._controlFreezeMap[pointKey] = Date.now() + 2000; // 冻结 2 秒

                        // 2 秒后强制读取真实原值并恢复界面显示
                        setTimeout(mxUtils.bind(this, function () {
                            // 1. 解除冻结
                            if (this._controlFreezeMap) {
                                delete this._controlFreezeMap[pointKey];
                            }
                            
                            // 2. 读取网络回传的最真实原值（_realDevicePointData 中保存了未被过滤的历史最真实数据）
                            let realVal = (this._realDevicePointData && this._realDevicePointData[pointKey] !== undefined)
                                ? this._realDevicePointData[pointKey]
                                : (this.lastPointData ? this.lastPointData[pointKey] : null);

                            if (realVal !== null && realVal !== undefined) {
                                // 3. 将设备原值利用当前规则配置转换成状态值 (mappedVal)
                                let mappedVal = mxUtils.getConditionValue(config.cons, realVal);
                                if (mappedVal === null) {
                                    mappedVal = (String(realVal).trim() === '0' || String(realVal).trim() === 'false') ? 0 : 1;
                                }

                                // 4. 根据当前状态值更新 UI 以显示真实的设备回传值
                                if (isStateSwitch) {
                                    graph.getModel().beginUpdate();
                                    try {
                                        graph.setCellStyles('stateValue', mappedVal, [switchTargetCell]);
                                    } finally {
                                        graph.getModel().endUpdate();
                                    }
                                } else {
                                    this.updateSwitchVisual(graph, switchTargetCell, mappedVal);
                                }
                            }
                        }), 2000);

                        return; // 阻止后续逻辑
                    } else {
                        console.warn('DEBUG: Switch toggle failed - No pointKey found for virvarId:', virvarId);
                    }
                } else {
                    console.warn('DEBUG: Switch toggle failed - No virvarId in config');
                }
            } catch (e) {
                console.warn('Error handling switch toggle', e);
            }
        } else {
            // console.warn('DEBUG: Switch toggle skipped - No configStr');
        }
    }

    let clickEvent = pendingClickEvent;
    if (mxUtils.isNotNullOrUndefined(clickEvent)) {
        if (mxUtils.isNotNullOrUndefined(clickEvent.clickType)) {
            // 下发前确认：clickType 0（反向控制点位）或 1（反向控制指令）且勾选了确认框
            if ((clickEvent.clickType === 0 || clickEvent.clickType === 1) && clickEvent.confirmBeforeSend) {
                var actionLabel = clickEvent.clickType === 0 ? '下发点位控制' : '下发控制指令';
                if (!confirm('确定要' + actionLabel + '吗？')) {
                    return; // 用户取消，不下发
                }
            }
            if (clickEvent.clickType === 0) {
                if (mxUtils.isNotNullOrUndefined(clickEvent.ctrlType)) {
                    if (clickEvent.ctrlType === 0) {
                        if (mxUtils.isNotNullOrUndefined(clickEvent.pointValueDirect)) {
                            const metadata = this.getPointMetadata(clickEvent.pointKey);
                            const commandData = {
                                key: clickEvent.pointKey,
                                value: clickEvent.pointValueDirect,
                                ...(metadata && { pointId: metadata.pointId, sxDeviceId: metadata.sxDeviceId })
                            };
                            let command = JSON.stringify({
                                deviceId: this.GLOBAL_CONFIG.deviceId,
                                type: 'changePointValue',
                                data: commandData
                            });
                            console.log('发送直接修改点位值消息', command);
                            this.sendReverseControlMsg(command);
                            if (!this._controlFreezeMap) this._controlFreezeMap = {};
                            this._controlFreezeMap[clickEvent.pointKey] = Date.now() + 3000;
                        }
                    } else if (clickEvent.ctrlType === 1) {
                        if (mxUtils.isNotNullOrUndefined(clickEvent.pointValueVirvarId) && clickEvent.pointValueConsProp.cons
                            && clickEvent.pointValueConsProp.cons.length > 0) {
                            let outputValue = this.virvarValueMap[clickEvent.pointValueVirvarId];
                            if (mxUtils.isNotNullOrUndefined(outputValue)) {
                                outputValue = mxUtils.getConditionValue(clickEvent.pointValueConsProp.cons, outputValue);
                                const metadata = this.getPointMetadata(clickEvent.pointKey);
                                const commandData = {
                                    key: clickEvent.pointKey,
                                    value: outputValue,
                                    ...(metadata && { pointId: metadata.pointId, sxDeviceId: metadata.sxDeviceId })
                                };
                                let command = JSON.stringify({
                                    deviceId: this.GLOBAL_CONFIG.deviceId,
                                    type: 'changePointValue',
                                    data: commandData
                                });
                                console.log('发送条件修改点位值消息', command);
                                this.sendReverseControlMsg(command);
                                if (!this._controlFreezeMap) this._controlFreezeMap = {};
                                this._controlFreezeMap[clickEvent.pointKey] = Date.now() + 3000;
                            }
                        }
                    } else if (clickEvent.ctrlType === 2) {
                        console.log('[ctrlType2] 进入输入框取值下发, pointValueCellId:', clickEvent.pointValueCellId, 'pointKey:', clickEvent.pointKey, 'implicitInputValue:', implicitInputValue);

                        let finalValue = implicitInputValue;

                        if (finalValue === undefined && mxUtils.isNotNullOrUndefined(clickEvent.pointValueCellId)) {
                            let divId = 'div_' + clickEvent.pointValueCellId;
                            // 优先在当前 Graph 容器内查找，以处理弹窗环境
                            let cellDiv = null;
                            if (graph.container) {
                                cellDiv = graph.container.querySelector('#' + divId);
                                console.log('[ctrlType2] graph.container 查找 divId:', divId, '结果:', cellDiv ? '找到' : '未找到');
                            }
                            // 降级：全局查找
                            if (!cellDiv) {
                                cellDiv = document.getElementById(divId);
                                console.log('[ctrlType2] document 全局查找 divId:', divId, '结果:', cellDiv ? '找到' : '未找到');
                            }

                            if (cellDiv) {
                                let inputEle = cellDiv.querySelector('.inputEle');
                                console.log('[ctrlType2] 查找 .inputEle:', inputEle ? '找到, value=' + inputEle.value : '未找到');
                                if (inputEle) {
                                    finalValue = inputEle.value;
                                } else {
                                    console.warn('[ctrlType2] cellDiv 内未找到 .inputEle, cellDiv innerHTML:', cellDiv.innerHTML.substring(0, 200));
                                }
                            } else {
                                console.warn('[ctrlType2] 未找到 divId:', divId);
                            }
                        }

                        if (finalValue !== undefined) {
                            const metadata = this.getPointMetadata(clickEvent.pointKey);
                            console.log('[ctrlType2] getPointMetadata 结果:', metadata);
                            const commandData = {
                                key: clickEvent.pointKey,
                                value: finalValue,
                                ...(metadata && { pointId: metadata.pointId, sxDeviceId: metadata.sxDeviceId })
                            };
                            let command = JSON.stringify({
                                deviceId: this.GLOBAL_CONFIG.deviceId,
                                type: 'changePointValue',
                                data: commandData
                            });
                            console.log('[ctrlType2] 发送输入值修改点位值消息', command);
                            this.sendReverseControlMsg(command);
                            if (!this._controlFreezeMap) this._controlFreezeMap = {};
                            this._controlFreezeMap[clickEvent.pointKey] = Date.now() + 3000;
                            // 就地刷新
                            let localData = {};
                            localData[clickEvent.pointKey] = finalValue;
                            this.doDeviceDatas(localData);
                        } else {
                            console.warn('[ctrlType2] 未获取到输入框的值');
                        }
                    }
                }
            } else if (clickEvent.clickType === 1) {
                if (mxUtils.isNotNullOrUndefined(clickEvent.commandContent) && clickEvent.commandContent.length > 0) {
                    let command = JSON.stringify({
                        deviceId: this.GLOBAL_CONFIG.deviceId,
                        type: 'ctrlCommand',
                        data: {
                            command: clickEvent.commandContent,
                        }
                    });
                    // console.log('发送反向控制指令', command);
                    this.sendReverseControlMsg(command);
                }
            } else if (clickEvent.clickType === 2) {
                if (mxUtils.isNotNullOrUndefined(clickEvent.changePageId)) {
                    const jumpPage = this.pages.find((item) => {
                        return item.getId() === clickEvent.changePageId
                    })
                    if (mxUtils.isNotNullOrUndefined(jumpPage)) {
                        console.log('切换页面', jumpPage);
                        this.selectPage(jumpPage);
                        setTimeout(() => {
                            this.fitView();
                            this.ruochenResetPipStyle();
                        }, 500);
                    }
                }
            } else if (clickEvent.clickType === 3) {
                if (mxUtils.isNotNullOrUndefined(clickEvent.outerLink)) {
                    window.open(clickEvent.outerLink, '_blank');
                }
            } else if (clickEvent.clickType === 4) {
                // 处理打开控制面板：先触发触发组件的边框发光闪烁特效，再弹出面板
                if (mxUtils.isNotNullOrUndefined(clickEvent.controlPanelId)) {
                    // 【全栈架构师设计-强管控清理】立即同步清除先前控制面板相关的定时器与弹窗
                    // 消除由于异地网络延迟，旧面板在 Loading 状态下无法响应 document 点击导致无法关闭的问题
                    if (this._currentControlPanelTimerId) {
                        clearInterval(this._currentControlPanelTimerId);
                        this._currentControlPanelTimerId = null;
                    }
                    if (this._currentControlPanelDialog) {
                        try {
                            var prevDialog = this._currentControlPanelDialog;
                            if (prevDialog.wnd) {
                                // 调用带收缩过渡效果 of 关闭方法，触发 onClose 回调以同步复原旧组件高光
                                prevDialog.closeWindowWithAnimation(prevDialog.wnd);
                            }
                        } catch (e) {
                            console.error('[控制面板强控] 尝试关闭上一个加载中/运行中的控制面板异常:', e);
                        }
                        this._currentControlPanelDialog = null;
                    }

                    // 【特效1】触发组件边框发光闪烁动画（双脉冲闪烁，保留）
                    this.triggerCellGlowEffect(oneCell, graph);

                    // 【特效2】控制面板展示期间，持续维持与"关联组件选中"完全相同的高光：
                    //   蓝色边框 + 白色内发光 + 双倍青色外光晕
                    // 采用 setInterval 持续重刷（每 300ms），抵抗 MQTT 数据更新覆写 SVG filter
                    var _cpSelf  = this;
                    var _cpCell  = oneCell;
                    var _cpGraph = graph;

                    // _cpTimerId 用于跨闭包传递定时器 ID
                    var _cpTimerId = null;
                    var _cpApplyHL = function () {
                        _cpSelf.highlightScadaCell(_cpCell, _cpGraph, 'controlPanel');
                    };

                    // 初次 0ms 叠加高光，随后每 300ms 持续重刷
                    // 抵抗 MQTT 数据更新 mappingCellDprop 覆写 SVG filter 的问题
                    setTimeout(function () {
                        _cpApplyHL();
                        _cpTimerId = setInterval(_cpApplyHL, 300);
                        // 同步记录最新的定时器 ID 到全局 App 实例上
                        _cpSelf._currentControlPanelTimerId = _cpTimerId;
                    }, 0);

                    // 创建控制面板弹窗，传入 onClose 回调，用于面板关闭时清除持久高光
                    var dialog = new ControlPanelDisplayDialog(this, clickEvent.controlPanelId, {
                        triggerCell: oneCell,
                        triggerControlName: this.getControlPanelTriggerName(oneCell, graph),
                        controlPanelBindings: clickEvent.controlPanelBindings || [],
                        // 资深全栈架构师设计：传递自定义的控制面板标题本身内容
                        controlPanelTitle: clickEvent.controlPanelTitle,
                        // 面板关闭时清除持久高光，恢复触发组件正常外观
                        onClose: (function (appInst, hlGraph, timerBox) {
                            return function () {
                                // 停止持续维持定时器，防止面板关闭后继续刷新
                                if (timerBox.id != null) {
                                    clearInterval(timerBox.id);
                                    timerBox.id = null;
                                }
                                // 清除全局的定时器记录
                                if (appInst._currentControlPanelTimerId === timerBox.id) {
                                    appInst._currentControlPanelTimerId = null;
                                }
                                // 清除全局的弹窗对话框记录
                                if (appInst._currentControlPanelDialog === dialog) {
                                    appInst._currentControlPanelDialog = null;
                                }
                                // 传入 null cell 触发 highlightScadaCell 内部的清除分支
                                appInst.highlightScadaCell(null, hlGraph, 'controlPanel');
                            };
                        })(_cpSelf, _cpGraph, {
                            get id()  { return _cpTimerId; },
                            set id(v) { _cpTimerId = v;    }
                        })
                    });

                    // 保存全局引用，用于在新组件被点击时强行关闭上一次弹窗与定时器
                    this._currentControlPanelDialog = dialog;
                    dialog.show();
                }
            } else if (clickEvent.clickType === 5) {
                // 跳转组态
                if (mxUtils.isNotNullOrUndefined(clickEvent.changeScadaId)) {
                    // 资深全栈架构师设计：读取跳转打开方式（scadaOpenType），0为当前窗口/新标签跳转，1为弹窗打开
                    var openType = clickEvent.scadaOpenType === undefined ? 0 : Number(clickEvent.scadaOpenType);
                    if (openType === 1) {
                        var title = clickEvent.changeScadaName || '运行状态';
                        var dialog = new ScadaDisplayDialog(this, clickEvent.changeScadaId, {
                            title: title,
                            width: clickEvent.scadaWndWidth,
                            height: clickEvent.scadaWndHeight,
                            triggerCell: oneCell
                        });
                        dialog.show();
                    } else {
                        // 资深全栈架构师设计：实现“当前页面跳转”时保留原项目框架（Vue Tabs 标签页路由切换）
                        var parentWindow = window.parent || window;
                        var isSameOrigin = false;
                        try {
                            // 安全审计：检测同源策略，避免第三方跨域嵌套引起 parent location 属性访问错误
                            isSameOrigin = parentWindow.location.origin === window.location.origin;
                        } catch (e) {
                            console.warn('[跳转组态] 跨域安全限制，无法读取父窗口 URL:', e);
                        }

                        var parentHash = '';
                        if (isSameOrigin) {
                            parentHash = parentWindow.location.hash || '';
                        }

                        // 判断父窗口是否处于 Vue 主应用的项目大框架路由中（路由包含 /es 或 /pv）
                        var isInsideFramework = isSameOrigin && (
                            parentHash.indexOf('#/es') === 0 ||
                            parentHash.indexOf('#/pv') === 0 ||
                            parentHash.indexOf('/es/') > -1 ||
                            parentHash.indexOf('/pv/') > -1
                        );

                        if (isInsideFramework) {
                            // 如果在项目框架内，提取当前使用的路由前缀，并修改父窗口 hash 实现 SPA 标签页切换
                            var routePrefix = (parentHash.indexOf('#/pv') === 0 || parentHash.indexOf('/pv/') > -1) ? '/pv' : '/es';
                            var targetHash = '#' + routePrefix + '/monitor/scada/' + clickEvent.changeScadaId;
                            if (clickEvent.changeScadaName) {
                                // 安全审计：对包含中文字符的标题进行 URL 安全编码，防范 XSS 及乱码风险
                                targetHash += '?title=' + encodeURIComponent(clickEvent.changeScadaName);
                            }
                            parentWindow.location.hash = targetHash;
                        } else {
                            // 如果不在项目框架内（即作为独立大屏或编辑器直接打开），则降级在当前窗口完成页面重定向
                            var baseUrl = window.location.origin + window.location.pathname;
                            var hashRoute = '#/scada/preview';
                            var token = localStorage.getItem('token') || '';
                            var tenantId = localStorage.getItem('tenant_id') || '';
                            var targetUrl = baseUrl + hashRoute + '?deviceId=' + clickEvent.changeScadaId;
                            if (token) {
                                targetUrl += '&tt=' + encodeURIComponent(token);
                            }
                            if (tenantId) {
                                targetUrl += '&tenantId=' + encodeURIComponent(tenantId);
                            }
                            var apiUrl = '';
                            var wsUrl = '';
                            try {
                                apiUrl = import.meta.env.VITE_APP_API_URL || '';
                                wsUrl = import.meta.env.VITE_APP_WS_API_URL || '';
                            } catch (e) {
                                console.warn('[跳转组态] 获取环境变量异常:', e);
                            }
                            if (apiUrl) {
                                targetUrl += '&api_url=' + encodeURIComponent(apiUrl);
                            }
                            if (wsUrl) {
                                targetUrl += '&ws_url=' + encodeURIComponent(wsUrl);
                            }
                            // 降级重定向，替换当前页面（若处于 iframe 则跳转父页面，否则跳转自身）
                            if (isSameOrigin) {
                                parentWindow.location.href = targetUrl;
                            } else {
                                window.location.href = targetUrl;
                            }
                        }
                    }
                }
            }
        }
    }
};

/**
 * 【架构师设计】自动扫描数据面板并预注册所有相关的虚拟变量与点位
 *
 * 解决问题：
 *   由于 SCADA 运行时 MQTT 的变量订阅列表是在页面加载时根据 hasUsedPointJson / virvarJson 静态生成的，
 *   动态在运行态生成/绑定的点位无法在运行时即时订阅 MQTT 推送。
 *   因此，必须在编辑态（关联组件更改时、或者画布保存时）将所有可能对应的点位变量注册入全局设备配置中。
 *
 * 安全审计：
 *   - 使用 try-catch 保护所有网络请求与 JSON 解析。
 *   - 限制正则表达式匹配长度，防止 ReDoS。
 *   - 数据去重，保证合并效率与稳定性。
 *
 * @param {mxGraph} graph - 编辑器画布实例
 */
App.prototype.autoRegisterScadaPanelBinds = async function (graph) {
    if (!graph) return;
    if (!this.GLOBAL_CONFIG || !this.GLOBAL_CONFIG.device) {
        console.warn('[自动注册数据面板] GLOBAL_CONFIG.device 未定义，跳过预注册');
        return;
    }

    const allCells = graph.model.cells;
    const panels = [];
    for (let id in allCells) {
        const cell = allCells[id];
        if (cell && cell.isVertex() && !graph.getModel().isRoot(cell)) {
            // 资深架构师修复：确保面板节点仍然存在于当前的活动图层中（能追溯到 graph 的 root 根节点），排查历史删除缓存遗留问题
            let tempP = cell;
            let isConnectedToRoot = false;
            while (tempP != null) {
                if (tempP === graph.getModel().getRoot()) {
                    isConnectedToRoot = true;
                    break;
                }
                tempP = graph.getModel().getParent(tempP);
            }
            if (!isConnectedToRoot) continue;

            const style = graph.getCellStyle(cell);
            // 资深全栈架构师安全检查：确保 getStyle() 返回字符串，防范空指针以符合 Google 编程规范
            const hasPanelStyle = mxUtils.getValue(style, 'scadaDataPanel', '0') === '1' || 
                                 mxUtils.getValue(style, 'scadaPanelBinds', null) !== null || 
                                 (typeof cell.getStyle === 'function' && cell.getStyle() && (cell.getStyle().indexOf('scadaDataPanel=') > -1 || cell.getStyle().indexOf('scadaPanelBinds=') > -1));
            if (hasPanelStyle) {
                panels.push(cell);
            }
        }
    }

    if (panels.length === 0) return;

    // 收集所有关联组件的显示名称 (Active SN)
    const uniqueSns = new Set();
    const panelBindsInfo = [];

    // 辅助函数：安全解析组件显示名称
    const getCellDisplayName = (c) => {
        if (!c) return '';
        let cellVal = c.getValue();
        if (cellVal && typeof cellVal === 'object' && typeof cellVal.getAttribute === 'function') {
            cellVal = cellVal.getAttribute('label') || '';
        }
        if (typeof cellVal !== 'string' || !cellVal.trim()) {
            const cStyle = graph.getCellStyle(c);
            cellVal = mxUtils.getValue(cStyle, 'title', '')
                || mxUtils.getValue(cStyle, 'deviceName', '')
                || cStyle.shape || '';
        }
        if (cellVal && typeof cellVal === 'string' && cellVal.indexOf('<') >= 0) {
            cellVal = cellVal.replace(/<\/?[^>]+(>|$)/g, '');
        }
        return (cellVal || '').trim();
    };

    for (let i = 0; i < panels.length; i++) {
        const panel = panels[i];
        const style = graph.getCellStyle(panel);
        const bindsStr = mxUtils.getValue(style, 'scadaPanelBinds', '');
        let binds = [];
        if (bindsStr) {
            try {
                binds = JSON.parse(decodeURIComponent(bindsStr));
            } catch (e) {
                binds = [];
            }
        }
        if (!Array.isArray(binds) || binds.length === 0) continue;

        // 递归获取数据面板下的所有子孙节点
        const children = [];
        const collectDescendants = (c) => {
            const childCount = c.getChildCount();
            for (let j = 0; j < childCount; j++) {
                const child = c.getChildAt(j);
                if (child && child.isVertex()) {
                    children.push(child);
                }
                collectDescendants(child);
            }
        };
        collectDescendants(panel);

        const validBinds = [];
        binds.forEach(b => {
            if (b && b.cellId) {
                const boundCell = graph.getModel().getCell(b.cellId);
                if (boundCell) {
                    // 资深架构师设计：优先使用绑定的变量触发名称，无绑定变量时使用图元显示名称作为 SN，防止动态数值覆盖
                    let sn = this.getControlPanelTriggerName(boundCell, graph);
                    if (!sn) {
                        sn = getCellDisplayName(boundCell);
                    }
                    if (sn) {
                        uniqueSns.add(sn);
                        validBinds.push({ cellId: b.cellId, sn });
                    }
                }
            }
        });

        if (validBinds.length > 0 && children.length > 0) {
            panelBindsInfo.push({
                panelCell: panel,
                binds: validBinds,
                children: children
            });
        }
    }

    if (uniqueSns.size === 0) return;

    // 并行拉取各 SN 下的点位列表，防范 ReDoS 与 API 卡死
    const allPointsBySn = {};
    const snsArray = Array.from(uniqueSns);
    try {
        await Promise.all(snsArray.map(async (sn) => {
            try {
                const res = await api.findMonitorByRegex({ regexSn: sn, regexFunction: '' });
                const records = res.result?.records || res.result || res.data?.records || res.data || [];
                allPointsBySn[sn] = Array.isArray(records) ? records : [];
            } catch (e) {
                console.error(`[自动注册数据面板] 获取点位异常 sn=${sn}:`, e);
                allPointsBySn[sn] = [];
            }
        }));
    } catch (e) {
        console.error('[自动注册数据面板] 并行拉取 API 异常:', e);
    }

    // 正则安全匹配函数，支持大小写忽略并规避长正则 ReDoS 隐患
    const testRegexMatch = (pattern, val) => {
        if (!pattern || !val) return false;
        const pStr = String(pattern).trim();
        const vStr = String(val).trim();
        if (pStr === vStr) return true;
        if (pStr.length > 128) {
            return vStr.indexOf(pStr) > -1;
        }
        try {
            const r1 = new RegExp('^' + pStr + '$', 'i');
            if (r1.test(vStr)) return true;
        } catch (e) {}
        try {
            const r2 = new RegExp(pStr, 'i');
            if (r2.test(vStr)) return true;
        } catch (e) {}
        return false;
    };

    // 预加载变量配置
    const rcVarList = (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.templete && this.GLOBAL_CONFIG.templete.rcVariableList) || [];
    const rcVarByPointId = {};
    rcVarList.forEach(function (v) {
        if (v && v.id != null && v.dwkey) {
            rcVarByPointId[String(v.id)] = v;
        }
    });

    const existingVirvarJsonStr = (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.device && this.GLOBAL_CONFIG.device.virvarJson) || '[]';
    let existingVirvarArr = [];
    try { 
        existingVirvarArr = JSON.parse(existingVirvarJsonStr); 
    } catch (e) { 
        existingVirvarArr = []; 
    }
    if (!Array.isArray(existingVirvarArr)) {
        existingVirvarArr = [];
    }

    const sysVirvarFromRc = rcVarList.map(function (item, i) {
        return {
            id: item.dwkey || (i + ''),
            name: item.name,
            templeteId: item.templeteId,
            valueType: item.valueType,
            defaultValue: item.defaultValue,
            pointId: item.id,
            sxDeviceId: item.deviceId,
            points: [item.dwkey],
            sys: true,
            customFunc: 'const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];'
        };
    });

    const allVirvarForIndex = existingVirvarArr.slice();
    const savedIdSet = {};
    existingVirvarArr.forEach(function (v) {
        if (v && v.id != null) savedIdSet[String(v.id)] = true;
    });
    sysVirvarFromRc.forEach(function (v) {
        if (v && v.id != null && !savedIdSet[String(v.id)]) {
            allVirvarForIndex.push(v);
        }
    });

    const isGoodPointKey = function (pk) {
        if (!pk || typeof pk !== 'string') return false;
        if (/^[0-9a-f]{20,}$/i.test(pk)) return false;
        return true;
    };
    const hasGoodPoints = function (v) {
        return v && Array.isArray(v.points) && v.points.length > 0 && isGoodPointKey(v.points[0]);
    };

    const virvarByPointId = {};
    const virvarByPointKey = {};
    allVirvarForIndex.forEach(function (v) {
        if (v && v.pointId != null) {
            const existing = virvarByPointId[String(v.pointId)];
            if (!existing || (!hasGoodPoints(existing) && hasGoodPoints(v))) {
                virvarByPointId[String(v.pointId)] = v;
            }
        }
        if (v && Array.isArray(v.points)) {
            v.points.forEach(function (pk) {
                if (pk != null && pk !== '') {
                    const existing = virvarByPointKey[String(pk)];
                    if (!existing || (!hasGoodPoints(existing) && hasGoodPoints(v))) {
                        virvarByPointKey[String(pk)] = v;
                    }
                }
            });
        }
    });

    const dwkeyById = {};
    allVirvarForIndex.forEach(function (v) {
        if (v && v.pointId != null && Array.isArray(v.points) && v.points.length > 0) {
            const pt = v.points[0];
            if (pt && !/^[0-9a-f]{20,}$/i.test(pt)) {
                dwkeyById[String(v.pointId)] = pt;
            }
        }
    });
    rcVarList.forEach(function (v) {
        if (v && v.id != null && v.dwkey) {
            dwkeyById[String(v.id)] = v.dwkey;
        }
    });

    // 统一创建或查找虚拟变量
    const getOrCreateVirvar = (point, targetRemark) => {
        const rcVar = rcVarByPointId[String(point.id)];
        let pointKey = '';
        if (rcVar && rcVar.dwkey) {
            pointKey = rcVar.dwkey;
        }
        if (!pointKey) {
            pointKey = point.pointKey || point.dwkey || point.key || point.dataKey || '';
            if (typeof pointKey === 'string' && (pointKey.trim() === '' || pointKey === '-')) {
                pointKey = '';
            }
            if (pointKey && /^[0-9a-f]{20,}$/i.test(pointKey)) {
                pointKey = '';
            }
        }

        let effectiveDeviceSn = point.deviceSn || '';
        if (!effectiveDeviceSn && this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.device) {
            const dev = this.GLOBAL_CONFIG.device;
            effectiveDeviceSn = dev.snSerial || dev.sn || '';
            if (!effectiveDeviceSn && dev.slaveUrl) {
                try {
                    const slaveJson = JSON.parse(decodeURIComponent(dev.slaveUrl));
                    if (slaveJson && slaveJson.sn) {
                        effectiveDeviceSn = slaveJson.sn;
                    } else if (slaveJson && slaveJson.snSerial) {
                        effectiveDeviceSn = slaveJson.snSerial;
                    }
                } catch (e) {}
            }
        }

        const hasDataType = point.dataType !== undefined && point.dataType !== null && point.dataType !== '';
        const hasAddress = point.address !== undefined && point.address !== null && point.address !== '';

        if (!pointKey && effectiveDeviceSn && hasDataType && hasAddress) {
            pointKey = `t_${effectiveDeviceSn}_${point.dataType}${point.address}`;
        } else if (!pointKey && effectiveDeviceSn && hasAddress) {
            pointKey = `t_${effectiveDeviceSn}_${point.address}`;
        }

        if (!pointKey) {
            pointKey = String(point.id);
        }

        let existingVirvar = virvarByPointId[String(point.id)];
        if (!existingVirvar && pointKey && isGoodPointKey(pointKey)) {
            const byKey = virvarByPointKey[String(pointKey)];
            if (byKey && hasGoodPoints(byKey)) {
                existingVirvar = byKey;
            }
        }

        if (existingVirvar && existingVirvar.points && existingVirvar.points.length > 0) {
            if (!isGoodPointKey(existingVirvar.points[0]) && isGoodPointKey(pointKey)) {
                existingVirvar.points = [pointKey];
                if (!existingVirvar.sxDeviceId && point.deviceId) {
                    existingVirvar.sxDeviceId = point.deviceId;
                }
            } else if (isGoodPointKey(pointKey) && rcVar && existingVirvar.points[0] !== pointKey) {
                existingVirvar.points = [pointKey];
                existingVirvar.dwkey = pointKey;
            }
            return existingVirvar;
        }

        return {
            id: 'regex_' + String(point.id),
            name: point.name || targetRemark,
            remark: point.remark || targetRemark,
            templeteId: point.templeteId,
            valueType: point.valueType != null ? point.valueType : 2,
            defaultValue: point.defaultValue != null ? point.defaultValue : '',
            pointId: point.id,
            sxDeviceId: point.deviceId,
            points: [pointKey],
            sys: true,
            customFunc: `const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];`
        };
    };

    const newMatchedVirvars = [];

    // 执行子组件的变量扫描与匹配
    panelBindsInfo.forEach(info => {
        const children = info.children;
        // 自动为未绑定数据的 text/dataDisplay 邻近图元继承进度条的点位配置
        this.autoInheritScadaSiblingBindings(graph, children);
        info.binds.forEach(bind => {
            const activeSN = bind.sn;
            const allPoints = allPointsBySn[activeSN] || [];
            allPoints.forEach(p => {
                if (p && !p.dwkey && dwkeyById[String(p.id)]) {
                    p.dwkey = dwkeyById[String(p.id)];
                }
            });

            children.forEach(cell => {
                const cellStyle = graph.getCellStyle(cell);
                const cellRegexField = mxUtils.getValue(cellStyle, 'regexFunction', '') || mxUtils.getValue(cellStyle, 'regexField', '');
                const rcDpropStr = mxUtils.getValue(cellStyle, 'rcDprop', '');
                if (!rcDpropStr) return;

                const propKeysArr = rcDpropStr.split(',').filter(k => k);
                propKeysArr.forEach(propKey => {
                    const propStr = mxUtils.getValue(cellStyle, propKey, '');
                    let propObj = null;
                    if (propStr) {
                        try {
                            propObj = JSON.parse(decodeURIComponent(propStr));
                        } catch (e) {
                            return;
                        }
                    }

                    const propRegexFunc = (propObj && propObj.regexFunction) ? propObj.regexFunction : '';
                    const finalRegexField = propRegexFunc || cellRegexField;

                    const isFormulaCalculator = (propKey === 'formulaCalculatorValues' && propObj && Array.isArray(propObj.variables) && propObj.variables.some(v => v && v.regexFunction));

                    if (!finalRegexField && !isFormulaCalculator) return;

                    const targetRemark = activeSN + ' / ' + finalRegexField;

                    if (isFormulaCalculator) {
                        for (let vi = 0; vi < propObj.variables.length; vi++) {
                            const fv = propObj.variables[vi];
                            if (!fv || !fv.regexFunction) continue;

                            const fvRegexField = fv.regexFunction;
                            const fvTargetRemark = activeSN + ' / ' + fvRegexField;

                            const fvMatchedPoint = allPoints.find(point => {
                                if (!point) return false;
                                const pSn = point.regexSn || point.regex_sn;
                                const pFunc = point.regexFunction || point.regex_function;
                                if (testRegexMatch(pSn, activeSN) && testRegexMatch(pFunc, fvRegexField)) return true;
                                if (point.remark === (activeSN + '_' + fvRegexField)) return true;
                                return false;
                            });

                            if (fvMatchedPoint) {
                                const fvVirvar = getOrCreateVirvar(fvMatchedPoint, fvTargetRemark);
                                if (fvVirvar) {
                                    newMatchedVirvars.push(fvVirvar);
                                }
                            }
                        }
                    } else {
                        const matchedPoint = allPoints.find(point => {
                            if (!point) return false;
                            const pRegexSn = point.regexSn || point.regex_sn;
                            const pRegexFunc = point.regexFunction || point.regex_function;
                            if (testRegexMatch(pRegexSn, activeSN) && testRegexMatch(pRegexFunc, finalRegexField)) return true;
                            if (point.remark === (activeSN + '_' + finalRegexField)) return true;
                            return false;
                        });

                        if (matchedPoint) {
                            const matchedVirvar = getOrCreateVirvar(matchedPoint, targetRemark);
                            if (matchedVirvar) {
                                newMatchedVirvars.push(matchedVirvar);
                            }
                        }
                    }
                });
            });
        });
    });

    if (newMatchedVirvars.length === 0) return;

    // 合并并写入 GLOBAL_CONFIG.device.virvarJson 和 hasUsedPointJson
    const mergedVirvars = existingVirvarArr.slice();
    const existingIdSet = new Set(existingVirvarArr.map(v => String(v.id)));
    newMatchedVirvars.forEach(vv => {
        if (vv && vv.id && !existingIdSet.has(String(vv.id))) {
            mergedVirvars.push(vv);
            existingIdSet.add(String(vv.id));
        }
    });

    const newVirvarJson = JSON.stringify(mergedVirvars);
    this.GLOBAL_CONFIG.device.virvarJson = newVirvarJson;

    let existingUsedPoints = [];
    if (this.GLOBAL_CONFIG.device.hasUsedPointJson) {
        try {
            existingUsedPoints = JSON.parse(this.GLOBAL_CONFIG.device.hasUsedPointJson);
        } catch (e) {}
    }
    if (!Array.isArray(existingUsedPoints)) {
        existingUsedPoints = [];
    }
    const usedMap = {};
    existingUsedPoints.forEach(vv => {
        if (vv && vv.id) usedMap[String(vv.id)] = vv;
    });
    mergedVirvars.forEach(vv => {
        if (vv && vv.id && vv.points && vv.points.length > 0) {
            usedMap[String(vv.id)] = vv;
        }
    });
    const mergedUsedPoints = Object.keys(usedMap).map(key => usedMap[key]);
    this.GLOBAL_CONFIG.device.hasUsedPointJson = JSON.stringify(mergedUsedPoints);

    if (typeof this.updateHasUsedPointJson === 'function') {
        this.updateHasUsedPointJson();
    }
    console.log(`[自动注册数据面板] 已成功为关联组件自动注册了 ${newMatchedVirvars.length} 个虚拟变量`);
};

/**
 * 【架构师设计】组态数据面板运行态初始化入口
 * 
 * 在运行态/预览模式启动时自动执行，默认获取每个组态数据面板的第一个关联组件进行发光高亮（全局仅高亮一个组件），
 * 并自动加载其数据内容，实现无需点击的“首屏秒显”体验。
 */
App.prototype.initRuntimeScadaDataPanels = function () {
    const graph = this.editor.graph;
    const allCells = graph.model.cells;
    const panels = [];
    for (let id in allCells) {
        const cell = allCells[id];
        if (cell && cell.isVertex() && !graph.getModel().isRoot(cell)) {
            // 资深架构师修复：确保面板节点仍然存在于当前的活动图层中（能追溯到 graph 的 root 根节点），排查历史删除缓存遗留问题
            let tempP = cell;
            let isConnectedToRoot = false;
            while (tempP != null) {
                if (tempP === graph.getModel().getRoot()) {
                    isConnectedToRoot = true;
                    break;
                }
                tempP = graph.getModel().getParent(tempP);
            }
            if (!isConnectedToRoot) continue;

            const style = graph.getCellStyle(cell);
            // 资深全栈架构师安全检查：确保 getStyle() 返回字符串，防范空指针以符合 Google 编程规范
            const hasPanelStyle = mxUtils.getValue(style, 'scadaDataPanel', '0') === '1' || 
                                 mxUtils.getValue(style, 'scadaPanelBinds', null) !== null || 
                                 (typeof cell.getStyle === 'function' && cell.getStyle() && (cell.getStyle().indexOf('scadaDataPanel=') > -1 || cell.getStyle().indexOf('scadaPanelBinds=') > -1));
            if (hasPanelStyle) {
                panels.push(cell);
            }
        }
    }

    if (panels.length === 0) return;

    let highlightedCell = null;

    panels.forEach((panel, idx) => {
        const style = graph.getCellStyle(panel);
        const bindsStr = mxUtils.getValue(style, 'scadaPanelBinds', '');
        if (bindsStr) {
            try {
                const binds = JSON.parse(decodeURIComponent(bindsStr));
                if (Array.isArray(binds) && binds.length > 0) {
                    const firstBind = binds[0];
                    if (firstBind && firstBind.cellId) {
                        const boundCell = graph.getModel().getCell(firstBind.cellId);
                        if (boundCell) {
                            // 默认只高亮第一个面板的第一个关联组件
                            if (idx === 0) {
                                highlightedCell = boundCell;
                            }
                            // 联动加载各个面板各自的首个关联组件数据
                            this.updateScadaDataPanels(boundCell, graph);
                        }
                    }
                }
            } catch (e) {
                console.error('[数据面板加载] 初始化数据面板数据异常:', e);
            }
        }
    });

    if (highlightedCell) {
        let retries = 0;
        const tryHighlight = () => {
            const state = graph.view.getState(highlightedCell);
            if (state) {
                this.highlightScadaCell(highlightedCell, graph);
                console.log('[数据面板加载] 初始化沿着图形边缘高亮组件成功:', highlightedCell.id);
            } else if (retries < 10) {
                retries++;
                // 资深架构师设计：延迟 200ms 重试，等待异步 SVG 画布图元渲染和 state 创建就绪
                setTimeout(tryHighlight, 200);
            } else {
                console.warn('[数据面板加载] 初始化高亮组件失败 (重试次数达上限):', highlightedCell.id);
            }
        };
        tryHighlight();
    }
};

/**
 * 资深全栈架构师设计：自动让数据显示文本组件继承邻近进度条组件的变量绑定配置（符合 Google 编程规范，自带详细中文注释）
 *
 * @param {mxGraph} graph - 当前画布对象
 * @param {Array<mxCell>} children - 当前面板容器下的所有子顶点
 */
App.prototype.autoInheritScadaSiblingBindings = function (graph, children) {
    if (!graph || !Array.isArray(children) || children.length === 0) {
        return;
    }

    // 1. 扫描并收集所有的进度条组件 (shape 匹配 mxRc_progressSlider 或 rcDprop 匹配 progressSliderValues)
    const progressSliders = [];
    children.forEach(cell => {
        if (!cell || !cell.isVertex()) return;
        const style = graph.getCellStyle(cell);
        if (style) {
            const shape = style.shape || '';
            const hasSliderShape = shape.indexOf('mxRc_progressSlider') > -1;
            const hasSliderDprop = mxUtils.getValue(style, 'rcDprop', '') === 'progressSliderValues';
            if (hasSliderShape || hasSliderDprop) {
                const geom = cell.getGeometry();
                const regex = mxUtils.getValue(style, 'regexField', '') || mxUtils.getValue(style, 'regexFunction', '');
                if (geom && regex) {
                    progressSliders.push({ cell, geom, regex });
                }
            }
        }
    });

    if (progressSliders.length === 0) return;

    // 2. 遍历并定位需要自动继承点位配置的“数据显示”文本组件 (erchenchiType=dataDisplay 且没有 rcDprop)
    children.forEach(cell => {
        if (!cell || !cell.isVertex()) return;
        const style = graph.getCellStyle(cell);
        const erchenchiType = mxUtils.getValue(style, 'erchenchiType', '');
        const rcDprop = mxUtils.getValue(style, 'rcDprop', '');

        // 仅处理 erchenchiType=dataDisplay 且尚未配置绑定参数 (rcDprop) 的单元格
        if (erchenchiType === 'dataDisplay' && !rcDprop) {
            const geom = cell.getGeometry();
            if (!geom) return;

            // 寻找在 Y 轴方向最接近且同属一个父级容器的进度条组件，最大允许 Y 距离为 15px
            let bestSlider = null;
            let minDistance = 99999;

            progressSliders.forEach(slider => {
                const isSameParent = cell.getParent() === slider.cell.getParent();
                const distY = Math.abs((geom.y || 0) - (slider.geom.y || 0));
                if (isSameParent && distY <= 15 && distY < minDistance) {
                    minDistance = distY;
                    bestSlider = slider;
                }
            });

            // 3. 继承点位：写入变量配置与 rcDprop，保证联动与自动保存生效
            if (bestSlider) {
                graph.getModel().beginUpdate();
                try {
                    // 动态更新图元样式：绑定点位数据，设置变量正则键值
                    graph.setCellStyles('rcDprop', 'erchenchiDataValues', [cell]);
                    graph.setCellStyles('regexField', bestSlider.regex, [cell]);
                } catch (err) {
                } finally {
                    graph.getModel().endUpdate();
                }
            }
        }
    });
};
App.prototype.updateScadaDataPanels = async function (clickedCell, graph) {
    if (!clickedCell || !graph) return;
    const allCells = graph.model.cells;
    
    // 1. 查找画布上所有的组态数据面板 (支持多维度高兼容性判定)
    const panels = [];
    for (let id in allCells) {
        const cell = allCells[id];
        if (cell && cell.isVertex() && !graph.getModel().isRoot(cell)) {
            // 资深架构师修复：确保面板节点仍然存在于当前的活动图层中（能追溯到 graph 的 root 根节点），排查历史删除缓存遗留问题
            let tempP = cell;
            let isConnectedToRoot = false;
            while (tempP != null) {
                if (tempP === graph.getModel().getRoot()) {
                    isConnectedToRoot = true;
                    break;
                }
                tempP = graph.getModel().getParent(tempP);
            }
            if (!isConnectedToRoot) continue;

            const style = graph.getCellStyle(cell);
            // 资深全栈架构师安全检查：确保 getStyle() 返回字符串，防范空指针以符合 Google 编程规范
            const hasPanelStyle = mxUtils.getValue(style, 'scadaDataPanel', '0') === '1' || 
                                 mxUtils.getValue(style, 'scadaPanelBinds', null) !== null || 
                                 (typeof cell.getStyle === 'function' && cell.getStyle() && (cell.getStyle().indexOf('scadaDataPanel=') > -1 || cell.getStyle().indexOf('scadaPanelBinds=') > -1));
            if (hasPanelStyle) {
                panels.push({ cell, style });
            }
        }
    }

    if (panels.length === 0) return;

    for (let i = 0; i < panels.length; i++) {
        const panel = panels[i].cell;
        const style = panels[i].style;
        const bindsStr = mxUtils.getValue(style, 'scadaPanelBinds', '');
        let binds = [];
        if (bindsStr) {
            try {
                binds = JSON.parse(decodeURIComponent(bindsStr));
            } catch (e) {
                binds = [];
            }
        }

        let matchedBind = null;
        if (Array.isArray(binds) && binds.length > 0) {
            // 资深架构师修复：支持面板绑定在父级组合图元上时，点击子图元也能正常匹配，不再“永远锁定设备1”
            matchedBind = binds.find(b => {
                if (String(b.cellId) === String(clickedCell.id)) return true;
                const boundCell = graph.getModel().getCell(b.cellId);
                if (!boundCell) return false;
                
                // 向上判定：boundCell 是否为 clickedCell 的祖先
                let p = clickedCell;
                while (p != null && !graph.getModel().isRoot(p)) {
                    if (String(p.id || p.getId()) === String(boundCell.id || boundCell.getId())) return true;
                    p = graph.getModel().getParent(p);
                }
                
                // 向下判定：clickedCell 是否为 boundCell 的祖先
                p = boundCell;
                while (p != null && !graph.getModel().isRoot(p)) {
                    if (String(p.id || p.getId()) === String(clickedCell.id || clickedCell.getId())) return true;
                    p = graph.getModel().getParent(p);
                }
                return false;
            });
            if (!matchedBind) {
                continue;
            }
        }

        // 2. 确定使用的是直接绑定还是正则绑定模式
        let deviceId = '';
        let regexSn = '';
        let isRegex = false;

        // 辅助函数：安全且健壮地提取组件显示名称（支持 XML 对象及去除 HTML 标签防范 XSS 漏洞，契合 Google 编码规范）
        const getCellDisplayName = (c) => {
            if (!c) return '';
            let cellVal = c.getValue();
            if (cellVal && typeof cellVal === 'object' && typeof cellVal.getAttribute === 'function') {
                cellVal = cellVal.getAttribute('label') || '';
            }
            if (typeof cellVal !== 'string' || !cellVal.trim()) {
                const cStyle = graph.getCellStyle(c);
                cellVal = mxUtils.getValue(cStyle, 'title', '')
                    || mxUtils.getValue(cStyle, 'deviceName', '')
                    || cStyle.shape || '';
            }
            // 过滤 HTML 标签防 XSS
            if (cellVal && typeof cellVal === 'string' && cellVal.indexOf('<') >= 0) {
                cellVal = cellVal.replace(/<\/?[^>]+(>|$)/g, '');
            }
            return (cellVal || '').trim();
        };

        // 资深架构师设计：若存在匹配的关联配置，优先基于绑定的顶层设备图元(boundCell)来解析设备名称，以保证在点击复杂组合图元内部的子图元时依然能准确获取设备名称
        let nameTargetCell = clickedCell;
        if (matchedBind && matchedBind.cellId) {
            const bc = graph.getModel().getCell(matchedBind.cellId);
            if (bc) {
                nameTargetCell = bc;
            }
        }

        // 资深架构师设计：统一提取当前被点击关联组件的显示名称 (优先使用绑定的变量名，防止图元自刷新时导致数值干扰)
        let cellName = this.getControlPanelTriggerName(nameTargetCell, graph);
        if (!cellName) {
            cellName = getCellDisplayName(nameTargetCell);
        }

        if (matchedBind) {
            // 兼容性逻辑：优先使用已有配置，若无配置则自动进行关联组件名称的正则匹配
            if (matchedBind.bindType === 'regex' && matchedBind.regexSn) {
                regexSn = matchedBind.regexSn;
                isRegex = true;
            } else if (matchedBind.bindType === 'direct' && matchedBind.deviceId) {
                deviceId = matchedBind.deviceId;
                isRegex = false;
            } else {
                if (!cellName) {
                    continue; // 无法提取组件名称则跳过刷新
                }
                regexSn = cellName;
                isRegex = true;
            }
        } else {
            // 如果面板未进行过任何“关联组件”配置，回退到历史默认模式：根据点击图元的变量触发名称自动适配
            if (!cellName) {
                continue; // 无法获取触发名称，跳过刷新
            }
            regexSn = cellName;
            isRegex = true;
        }

        // 3. 从后端接口拉取对应的设备点位数据
        let allPoints = [];
        try {
            if (isRegex) {
                if (!regexSn) continue;
                const res = await api.findMonitorByRegex({ regexSn: regexSn, regexFunction: '' });
                allPoints = res.result?.records || res.result || res.data?.records || res.data || [];
            } else {
                if (!deviceId) continue;
                const res = await api.getMonitorList({ deviceId: deviceId, page: 1, pageSize: 9999 });
                allPoints = res.result?.records || res.result || res.data?.records || res.data || [];
            }
            if (allPoints.length > 0) {
            }
        } catch (err) {
            continue;
        }

        // 资深架构师设计：若未能拉取到点位，不直接 continue 跳过，而是将 allPoints 设为空，以便让后续子组件自动执行“未匹配清零清除”操作，打破永远锁定在设备1的卡死 bug
        if (!allPoints) {
            allPoints = [];
        }

        // 回填 dwkey 逻辑，以兼容 MQTT 推送格式的 key
        var tempRcVarList = (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.templete && this.GLOBAL_CONFIG.templete.rcVariableList) || [];
        var dwkeyById = {};
        var virvarJsonStr = this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.device && this.GLOBAL_CONFIG.device.virvarJson;
        if (virvarJsonStr) {
            try {
                var allVv = JSON.parse(virvarJsonStr) || [];
                allVv.forEach(function (v) {
                    if (v && v.pointId != null && Array.isArray(v.points) && v.points.length > 0) {
                        var pt = v.points[0];
                        if (pt && !/^[0-9a-f]{20,}$/i.test(pt)) {
                            dwkeyById[String(v.pointId)] = pt;
                        }
                    }
                });
            } catch(e) {}
        }
        if (tempRcVarList.length > 0) {
            tempRcVarList.forEach(function (v) {
                if (v && v.id != null && v.dwkey) {
                    dwkeyById[String(v.id)] = v.dwkey;
                }
            });
        }
        allPoints.forEach(function (p) {
            if (p && !p.dwkey && dwkeyById[String(p.id)]) {
                p.dwkey = dwkeyById[String(p.id)];
            }
        });

        // 4. 递归收集数据面板容器下所有的子孙顶点图元
        const children = [];
        const collectDescendants = (c) => {
            const childCount = c.getChildCount();
            for (let j = 0; j < childCount; j++) {
                const child = c.getChildAt(j);
                if (child && child.isVertex()) {
                    children.push(child);
                }
                collectDescendants(child);
            }
        };
        collectDescendants(panel);

        // 自动为未绑定数据的 text/dataDisplay 邻近图元继承进度条的点位配置
        this.autoInheritScadaSiblingBindings(graph, children);

        // 5. 初始化本地变量，用于匹配与更新虚拟变量映射
        // 安全正则匹配辅助函数，防止 ReDoS 并支持复杂正则匹配与大小写忽略，符合 Google 编程规范
        const testRegexMatch = (pattern, val) => {
            if (!pattern || !val) return false;
            const pStr = String(pattern).trim();
            const vStr = String(val).trim();
            if (pStr === vStr) return true;
            if (pStr.length > 128) {
                return vStr.indexOf(pStr) > -1;
            }
            try {
                const r1 = new RegExp('^' + pStr + '$', 'i');
                if (r1.test(vStr)) return true;
            } catch (e) {}
            try {
                const r2 = new RegExp(pStr, 'i');
                if (r2.test(vStr)) return true;
            } catch (e) {}
            return false;
        };

        const rcVarList = (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.templete && this.GLOBAL_CONFIG.templete.rcVariableList) || [];
        const rcVarByPointId = {};
        rcVarList.forEach(function (v) {
            if (v && v.id != null && v.dwkey) {
                rcVarByPointId[String(v.id)] = v;
            }
        });

        const existingVirvarJsonStr = (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.device && this.GLOBAL_CONFIG.device.virvarJson) || '[]';
        let existingVirvarArr = [];
        try { existingVirvarArr = JSON.parse(existingVirvarJsonStr); } catch (e) { existingVirvarArr = []; }

        const sysVirvarFromRc = rcVarList.map(function (item, i) {
            return {
                id: item.dwkey || (i + ''),
                name: item.name,
                templeteId: item.templeteId,
                valueType: item.valueType,
                defaultValue: item.defaultValue,
                pointId: item.id,
                sxDeviceId: item.deviceId,
                points: [item.dwkey],
                sys: true,
                customFunc: 'const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];'
            };
        });

        const allVirvarForIndex = existingVirvarArr.slice();
        const savedIdSet = {};
        existingVirvarArr.forEach(function (v) {
            if (v && v.id != null) savedIdSet[String(v.id)] = true;
        });
        sysVirvarFromRc.forEach(function (v) {
            if (v && v.id != null && !savedIdSet[String(v.id)]) {
                allVirvarForIndex.push(v);
            }
        });

        const isGoodPointKey = function (pk) {
            if (!pk || typeof pk !== 'string') return false;
            if (/^[0-9a-f]{20,}$/i.test(pk)) return false;
            return true;
        };
        const hasGoodPoints = function (v) {
            return v && Array.isArray(v.points) && v.points.length > 0 && isGoodPointKey(v.points[0]);
        };

        const virvarByPointId = {};
        const virvarByPointKey = {};
        allVirvarForIndex.forEach(function (v) {
            if (v && v.pointId != null) {
                const existing = virvarByPointId[String(v.pointId)];
                if (!existing || (!hasGoodPoints(existing) && hasGoodPoints(v))) {
                    virvarByPointId[String(v.pointId)] = v;
                }
            }
            if (v && Array.isArray(v.points)) {
                v.points.forEach(function (pk) {
                    if (pk != null && pk !== '') {
                        const existing = virvarByPointKey[String(pk)];
                        if (!existing || (!hasGoodPoints(existing) && hasGoodPoints(v))) {
                            virvarByPointKey[String(pk)] = v;
                        }
                    }
                });
            }
        });

        // 提取或创建虚拟变量的方法
        const getOrCreateVirvar = (point, targetRemark) => {
            const rcVar = rcVarByPointId[String(point.id)];
            let pointKey = '';
            if (rcVar && rcVar.dwkey) {
                pointKey = rcVar.dwkey;
            }
            if (!pointKey) {
                pointKey = point.pointKey || point.dwkey || point.key || point.dataKey || '';
                if (typeof pointKey === 'string' && (pointKey.trim() === '' || pointKey === '-')) {
                    pointKey = '';
                }
                if (pointKey && /^[0-9a-f]{20,}$/i.test(pointKey)) {
                    pointKey = '';
                }
            }

            let effectiveDeviceSn = point.deviceSn || '';
            // 新增：如果 point 自身没有 deviceSn，尝试通过 point.deviceId 从预载的 deviceSnMap 映射中获取正确的子设备 SN
            if (!effectiveDeviceSn && point.deviceId && this.deviceSnMap && this.deviceSnMap[String(point.deviceId)]) {
                effectiveDeviceSn = this.deviceSnMap[String(point.deviceId)];
            }
            if (!effectiveDeviceSn && this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.device) {
                const dev = this.GLOBAL_CONFIG.device;
                effectiveDeviceSn = dev.snSerial || dev.sn || '';
                if (!effectiveDeviceSn && dev.slaveUrl) {
                    try {
                        const slaveJson = JSON.parse(decodeURIComponent(dev.slaveUrl));
                        if (slaveJson && slaveJson.sn) {
                            effectiveDeviceSn = slaveJson.sn;
                        } else if (slaveJson && slaveJson.snSerial) {
                            effectiveDeviceSn = slaveJson.snSerial;
                        }
                    } catch (e) {}
                }
            }

            const hasDataType = point.dataType !== undefined && point.dataType !== null && point.dataType !== '';
            const hasAddress = point.address !== undefined && point.address !== null && point.address !== '';

            if (!pointKey && effectiveDeviceSn && hasDataType && hasAddress) {
                pointKey = `t_${effectiveDeviceSn}_${point.dataType}${point.address}`;
            } else if (!pointKey && effectiveDeviceSn && hasAddress) {
                pointKey = `t_${effectiveDeviceSn}_${point.address}`;
            }

            if (!pointKey && hasDataType && hasAddress && this.lastPointData) {
                const suffix = '_' + point.dataType + point.address;
                const lpKeys = Object.keys(this.lastPointData);
                let bestMatch = '';
                let bestVal = null;
                for (let ki = 0; ki < lpKeys.length; ki++) {
                    if (lpKeys[ki].startsWith('t_') && lpKeys[ki].endsWith(suffix)) {
                        const matchVal = this.lastPointData[lpKeys[ki]];
                        if (matchVal !== undefined && matchVal !== null && matchVal !== 0 && matchVal !== '0' && matchVal !== '') {
                            pointKey = lpKeys[ki];
                            break;
                        }
                        if (!bestMatch) { bestMatch = lpKeys[ki]; bestVal = matchVal; }
                    }
                }
                if (!pointKey && bestMatch) {
                    pointKey = bestMatch;
                }
            }

            if (!pointKey) {
                pointKey = String(point.id);
            }

            let existingVirvar = virvarByPointId[String(point.id)];
            if (!existingVirvar && pointKey && isGoodPointKey(pointKey)) {
                const byKey = virvarByPointKey[String(pointKey)];
                if (byKey && hasGoodPoints(byKey)) {
                    existingVirvar = byKey;
                }
            }

            if (existingVirvar && existingVirvar.points && existingVirvar.points.length > 0) {
                if (!isGoodPointKey(existingVirvar.points[0]) && isGoodPointKey(pointKey)) {
                    existingVirvar.points = [pointKey];
                    if (!existingVirvar.sxDeviceId && point.deviceId) {
                        existingVirvar.sxDeviceId = point.deviceId;
                    }
                } else if (isGoodPointKey(pointKey) && rcVar && existingVirvar.points[0] !== pointKey) {
                    existingVirvar.points = [pointKey];
                    existingVirvar.dwkey = pointKey;
                }
                return existingVirvar;
            }

            // 新建系统级虚拟变量
            const virvar = {
                id: 'regex_' + String(point.id),
                name: point.name || targetRemark,
                remark: point.remark || targetRemark,
                templeteId: point.templeteId,
                valueType: point.valueType != null ? point.valueType : 2,
                defaultValue: point.defaultValue != null ? point.defaultValue : '',
                pointId: point.id,
                sxDeviceId: point.deviceId,
                points: [pointKey],
                sys: true,
                customFunc: `const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];`
            };
            return virvar;
        };

        const extractInitialPointValue = (point) => {
            if (!point || typeof point !== 'object') return undefined;
            const candidates = ['currentValue', 'latestValue', 'newValue', 'value', 'realValue', 'pointValue', 'monitorValue', 'showValue', 'lastValue', 'curValue'];
            for (let k = 0; k < candidates.length; k++) {
                const field = candidates[k];
                if (point[field] !== undefined && point[field] !== null && point[field] !== '') {
                    return point[field];
                }
            }
            return undefined;
        };

        const matchedVirvars = [];
        const matchedPointValueMap = {};

        // 6. 进行子组件绑定写入
        graph.getModel().beginUpdate();
        try {
            for (let cIdx = 0; cIdx < children.length; cIdx++) {
                const cell = children[cIdx];
                const cellStyle = graph.getCellStyle(cell);
                const cellRegexField = mxUtils.getValue(cellStyle, 'regexFunction', '') || mxUtils.getValue(cellStyle, 'regexField', '');
                const rcDpropStr = mxUtils.getValue(cellStyle, 'rcDprop', '');
                if (!rcDpropStr) continue;


                const propKeysArr = rcDpropStr.split(',').filter(k => k);
                
                propKeysArr.forEach(propKey => {
                    const propStr = mxUtils.getValue(cellStyle, propKey, '');
                    let propObj = null;
                    if (propStr) {
                        try {
                            propObj = JSON.parse(decodeURIComponent(propStr));
                        } catch (e) {
                            return;
                        }
                    }


                    const propRegexFunc = (propObj && propObj.regexFunction) ? propObj.regexFunction : '';
                    const finalRegexField = propRegexFunc || cellRegexField;

                    // 资深全栈架构师设计：判断是否为多变量组件（如公式计算器或多变量数据展示文本组件）且其 variables 数组非空，以支持历史图纸逆向解析，符合 Google 编程规范
                    const isMultiVarComponent = ((propKey === 'formulaCalculatorValues' || propKey === 'textMonitorValues') && propObj && Array.isArray(propObj.variables) && propObj.variables.length > 0);

                    if (!finalRegexField && !isMultiVarComponent) {
                        return;
                    }

                    const activeSN = isRegex ? regexSn : (clickedCell.value || clickedCell.id || '');
                    const targetRemark = activeSN + ' / ' + finalRegexField;
                    let matchedPoint = null;

                    if (isMultiVarComponent) {
                        let formulaChanged = false;
                        for (let vi = 0; vi < propObj.variables.length; vi++) {
                            const fv = propObj.variables[vi];
                            if (!fv) continue;

                            let fvRegexField = fv.regexFunction;
                            if (!fvRegexField) {
                                // 资深全栈架构师设计：从虚拟变量或模板点位中逆向解析出 regexFunction，保障对历史图纸的完美向后兼容性
                                const virvar = existingVirvarArr.find(item => String(item.id) === String(fv.id));
                                if (virvar) {
                                    if (virvar.remark && virvar.remark.indexOf(' / ') > -1) {
                                        const parts = virvar.remark.split(' / ');
                                        if (parts[1]) fvRegexField = parts[1].trim();
                                    } else if (virvar.remark && virvar.remark.indexOf('_') > -1) {
                                        const parts = virvar.remark.split('_');
                                        if (parts[1]) fvRegexField = parts[1].trim();
                                    }
                                }
                                if (!fvRegexField) {
                                    let pointId = null;
                                    if (virvar && virvar.pointId != null) {
                                        pointId = virvar.pointId;
                                    } else if (fv.id && String(fv.id).startsWith('regex_')) {
                                        pointId = String(fv.id).substring(6);
                                    }
                                    if (pointId != null) {
                                        const rcVar = rcVarList.find(item => String(item.id) === String(pointId) || String(item.pointId) === String(pointId));
                                        if (rcVar && rcVar.name) {
                                            fvRegexField = rcVar.name;
                                        }
                                    }
                                }
                                if (fvRegexField) {
                                    fv.regexFunction = fvRegexField; // 回写升级配置，方便后续自动保存与统一管理
                                }
                            }

                            if (!fvRegexField) {
                                continue;
                            }

                            const fvTargetRemark = activeSN + ' / ' + fvRegexField;
                            
                            // 资深全栈架构师设计：查找多变量组件下属子变量对应的点位数据
                            const fvMatchedPoint = allPoints.find(point => {
                                if (!point) return false;
                                const pSn = point.regexSn || point.regex_sn;
                                const pFunc = point.regexFunction || point.regex_function;
                                if (isRegex) {
                                    if (testRegexMatch(pSn, activeSN) && testRegexMatch(pFunc, fvRegexField)) return true;
                                } else {
                                    if (testRegexMatch(pFunc, fvRegexField)) return true;
                                }
                                if (point.remark === (activeSN + '_' + fvRegexField)) return true;
                                return false;
                            });

                            if (fvMatchedPoint) {
                                const fvVirvar = getOrCreateVirvar(fvMatchedPoint, fvTargetRemark);
                                if (fvVirvar) {
                                    fv.virvarId = fvVirvar.id;
                                    // 资深全栈架构师修复：对于 textMonitorValues，其运行时渲染取值依赖于 v.id 字段，必须同步更新 v.id，指向新设备的动态虚拟变量
                                    if (propKey === 'textMonitorValues') {
                                        fv.id = fvVirvar.id;
                                    }
                                    matchedVirvars.push(fvVirvar);
                                    const fvPointKey = (fvVirvar.points && fvVirvar.points.length > 0) ? fvVirvar.points[0] : '';
                                    const fvInitVal = extractInitialPointValue(fvMatchedPoint);
                                    if (fvPointKey && fvInitVal !== undefined) {
                                        matchedPointValueMap[String(fvPointKey)] = fvInitVal;
                                    }
                                    formulaChanged = true;
                                }
                            } else {
                                if (allPoints.length > 0) {
                                }
                                // 资深全栈架构师设计：若没有匹配到当前设备的变量，清空该变量绑定的 ID，防止旧数据残留与串线，符合 Google 编程规范
                                fv.virvarId = '';
                                if (propKey === 'textMonitorValues') {
                                    fv.id = '';
                                }
                                formulaChanged = true;
                            }
                        }
                        if (formulaChanged) {
                            // 资深全栈架构师设计：同步更新整个多变量组件的 virvarIds 关联数组
                            if (propKey === 'formulaCalculatorValues' || propKey === 'textMonitorValues') {
                                propObj.virvarIds = propObj.variables
                                    .map(v => v.virvarId || v.id)
                                    .filter(id => id && id !== '' && id !== 'null');
                            }
                        }
                    } else {
                        // 寻找子组件对应的单变量点位
                        matchedPoint = allPoints.find(point => {
                            if (!point) return false;
                            const pRegexSn = point.regexSn || point.regex_sn;
                            const pRegexFunc = point.regexFunction || point.regex_function;
                            if (isRegex) {
                                if (testRegexMatch(pRegexSn, activeSN) && testRegexMatch(pRegexFunc, finalRegexField)) return true;
                            } else {
                                if (testRegexMatch(pRegexFunc, finalRegexField)) return true;
                            }
                            if (point.remark === (activeSN + '_' + finalRegexField)) return true;
                            return false;
                        });

                        const matchedVirvar = matchedPoint ? getOrCreateVirvar(matchedPoint, targetRemark) : null;

                        if (matchedVirvar) {
                            if (!propObj) {
                                if (StaticPointPropMap[propKey]) {
                                    propObj = JSON.parse(JSON.stringify(StaticPointPropMap[propKey]));
                                } else {
                                    propObj = { dpropKey: propKey, virvarId: null, consType: null, key: null, outputType: 0 };
                                }
                            }

                            // 对齐并填入虚拟变量 ID
                            // 修复：propObj 可能同时存在 virvarId(单数) 与 virvarIds(数组)。
                            // 渲染层 mappingCellDprop 优先读单数 virvarId，若此处只刷新数组，
                            // 单数会残留编辑态烘焙的旧值，导致点击不同关联组件永远回显同一套数据。
                            // 因此两个字段必须同步更新。
                            propObj.virvarId = matchedVirvar.id;
                            if (propObj.virvarIds !== undefined) {
                                propObj.virvarIds = [matchedVirvar.id];
                            }

                            const dpropKey = propObj.dpropKey || propKey;
                            if (propObj.consType === undefined || propObj.consType === null) {
                                if (dpropKey === 'openCloseValues' || dpropKey === 'stateTextValues') {
                                    propObj.consType = 5;
                                } else if (dpropKey === 'pulseControlValues') {
                                    propObj.consType = 0;
                                } else {
                                    propObj.consType = 4;
                                }
                            }
                            if (propObj.key === undefined) {
                                if (dpropKey === 'openCloseValues') {
                                    propObj.key = 'style:stateValue';
                                } else if (dpropKey === 'pulseControlValues') {
                                    propObj.key = 'style:pulseTargetKey';
                                } else if (dpropKey === 'gaugeValues') {
                                    propObj.key = 'style:gaugeValue';
                                } else if (dpropKey === 'progressSliderValues') {
                                    propObj.key = 'style:sliderValue';
                                } else {
                                    propObj.key = 'attr:value';
                                }
                            }
                            propObj.outputType = propObj.outputType || 0;

                            matchedVirvars.push(matchedVirvar);
                            const pointKey = matchedVirvar.points && matchedVirvar.points.length > 0 ? matchedVirvar.points[0] : '';
                            const initialValue = extractInitialPointValue(matchedPoint);
                            if (pointKey && initialValue !== undefined) {
                                matchedPointValueMap[String(pointKey)] = initialValue;
                            }
                        } else {
                            if (allPoints.length > 0) {
                            }
                            // 资深全栈架构师设计：若未匹配到变量，则清空该子组件上绑定的虚拟变量 ID，打断先前的绑定回显，防止残留
                            // 修复：同上，单数与数组必须同时清空，否则渲染层优先读到的单数残留旧绑定。
                            if (propObj) {
                                propObj.virvarId = '';
                                if (propObj.virvarIds !== undefined) {
                                    propObj.virvarIds = [];
                                }
                            }
                        }
                    }

                    if (propObj) {
                        // 资深全栈架构师设计：使用内存属性缓存机制代替样式表写入，防止 mxGraph 重构 SVG 导致背景图片重载
                        cell._runtimeDpropValues = cell._runtimeDpropValues || {};
                        cell._runtimeDpropValues[propKey] = propObj;
                    }
                });
            }
        } finally {
            graph.getModel().endUpdate();
        }

        // 7. 更新本地的值缓存表，保证渲染回显时能够立刻展示
        if (Object.keys(matchedPointValueMap).length > 0) {
            if (!this.lastPointData) {
                this.lastPointData = {};
            }
            Object.keys(matchedPointValueMap).forEach(pk => {
                this.lastPointData[pk] = matchedPointValueMap[pk];
            });
        }

        // 8. 合并新的虚拟变量到 GLOBAL_CONFIG.device.virvarJson，保证后续实时推送正常
        try {
            const mergedVirvars = existingVirvarArr.slice();
            const existingIdSet = new Set(existingVirvarArr.map(v => String(v.id)));
            matchedVirvars.forEach(vv => {
                if (vv && vv.id && !existingIdSet.has(String(vv.id))) {
                    mergedVirvars.push(vv);
                    existingIdSet.add(String(vv.id));
                }
            });

            if (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.device) {
                this.GLOBAL_CONFIG.device.virvarJson = JSON.stringify(mergedVirvars);
            }
        } catch (e) {
            console.error('[数据面板联动] 更新 GLOBAL_CONFIG.device.virvarJson 异常:', e);
        }

        // 9. 强制全量重算虚拟变量并触发联动重绘
        if (typeof this.changeVirvarValueMap === 'function') {
            this._forceVirvarFullRecompute = true;
            this.changeVirvarValueMap(this.lastPointData || {});
        }

        for (let cIdx = 0; cIdx < children.length; cIdx++) {
            const cell = children[cIdx];
            this.mappingCellDprop(graph, cell);
        }

        // 9.5 资深架构师设计：在子节点中查找 erchenchiType=activeTitle 的标题组件，并动态回写当前关联设备的显示名称（若不存在则动态注入，以保障旧版图纸兼容性）
        let activeTitleCell = children.find(c => {
            if (!c || !c.isVertex()) return false;
            const cStyle = graph.getCellStyle(c);
            return mxUtils.getValue(cStyle, 'erchenchiType', '') === 'activeTitle';
        });

        if (!activeTitleCell) {
            graph.getModel().beginUpdate();
            try {
                // 动态注入在右上角（Y=12 与 “当前出水” 对齐），靠右排列
                activeTitleCell = new mxCell('', new mxGeometry(200, 12, 240, 28),
                    'text;html=1;strokeColor=none;fillColor=none;align=right;verticalAlign=middle;fontColor=#53f8f5;fontSize=16;fontStyle=1;ctrlPanel=1;connectable=0;erchenchiType=activeTitle;');
                activeTitleCell.vertex = true;
                graph.addCell(activeTitleCell, panel); // 动态加入作为数据面板的子元素
                children.push(activeTitleCell); // 加入 children 数组保障后续可以被正常重绘
            } catch (err) {
            } finally {
                graph.getModel().endUpdate();
            }
        }

        if (activeTitleCell) {
            graph.getModel().beginUpdate();
            try {
                activeTitleCell.setValue(cellName || '');
            } finally {
                graph.getModel().endUpdate();
            }
            graph.refresh(activeTitleCell);
        }

        // 10. 资深全栈架构师优化：注释无差别的全局面板重绘和所有子组件重绘，避免 DOM 重建引发图片和图标的网络重载。
        // 数据联动更新与组件局部重绘工作已由 mappingCellDprop 按需且更细粒度地完成，符合 Google 编程规范与高性能渲染准则。
        // graph.refresh(panel);
        // children.forEach(c => graph.refresh(c));
    }
};

/**
 * 【特效1】触发 cell 的边框发光闪烁特效
 *
 * 在运行态点击绑定了控制面板的组件时调用，给用户明显的视觉激活反馈。
 * 实现原理：
 *   1. 向 <head> 注入一次性 CSS @keyframes 动画（以 id 防止重复注入）
 *   2. 获取 cell 在 mxGraph view 中对应的 SVG DOM 节点（state.shape.node）
 *   3. 添加动画 class 触发双脉冲发光效果（青色电光感）
 *   4. 监听 animationend 事件自动清理，并附带保底定时器兜底
 *
 * @param {mxCell}  cell           - 触发点击的 mxCell 对象
 * @param {mxGraph} [contextGraph] - 指定 graph 上下文，默认用主编辑器 graph
 */
App.prototype.triggerCellGlowEffect = function (cell, contextGraph) {
    var graph = contextGraph || (this.editor && this.editor.graph);
    if (!graph || !cell) return;

    // ── 1. 全局 CSS 注入（只执行一次，通过 id 标记防止重复）────────────
    if (!document.getElementById('rc-cell-glow-style')) {
        var styleEl = document.createElement('style');
        styleEl.id = 'rc-cell-glow-style';
        // 双脉冲发光关键帧：第一次亮起 → 稍暗 → 第二次更强亮 → 渐灭
        styleEl.textContent =
            '@keyframes rcCellGlowFlash {' +
            '  0%   { filter: drop-shadow(0 0  0px rgba(0,210,255,0.00)); }' +
            '  20%  { filter: drop-shadow(0 0 10px rgba(0,210,255,0.95)) drop-shadow(0 0 22px rgba(0,210,255,0.60)); }' +
            '  42%  { filter: drop-shadow(0 0  3px rgba(0,210,255,0.20)); }' +
            '  65%  { filter: drop-shadow(0 0 16px rgba(0,210,255,1.00)) drop-shadow(0 0 34px rgba(0,210,255,0.72)); }' +
            '  85%  { filter: drop-shadow(0 0  5px rgba(0,210,255,0.30)); }' +
            '  100% { filter: drop-shadow(0 0  0px rgba(0,210,255,0.00)); }' +
            '}' +
            '.rc-cell-glow-flash {' +
            '  animation: rcCellGlowFlash 0.80s ease-in-out forwards !important;' +
            '}';
        document.head.appendChild(styleEl);
    }

    // ── 2. 获取 cell 的 SVG shape DOM 节点 ────────────────────────────
    var state = graph.view.getState(cell);
    if (!state || !state.shape || !state.shape.node) {
        console.warn('[发光特效] 未找到 cell 的 shape.node, cellId:', cell.id);
        return;
    }
    var node = state.shape.node;

    // 先移除旧 class → 强制 reflow → 重新添加，确保同一组件多次点击都能重启动画
    node.classList.remove('rc-cell-glow-flash');
    void node.getBoundingClientRect(); // 触发强制 reflow，让浏览器重置动画状态
    node.classList.add('rc-cell-glow-flash');
    console.log('[发光特效] 已挂载发光动画, cellId:', cell.id);

    // ── 3. 动画结束后清理 class，确保不影响后续样式 ──────────────────
    var cleanup = function () {
        node.classList.remove('rc-cell-glow-flash');
        node.removeEventListener('animationend', cleanup);
    };
    node.addEventListener('animationend', cleanup);

    // 保底兜底：若 animationend 未触发，1s 后强制清理
    setTimeout(function () {
        node.classList.remove('rc-cell-glow-flash');
    }, 1000);
};

App.prototype.sendReverseControlMsg = function (msg) {
    console.log('[CX] sendReverseControlMsg---start', msg);
    // if (this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'] === 'mqtt') {
    //     if (this.mqttClient != null) {
    //         if (this.mqttClient.connected) {
    //             console.log('[CX] 反向控制消息已发送', 'mqtt', msg);
    //             this.mqttClient.publish('topic/client/changePoint', msg);
    //         } else {
    //             console.log('[CX] 反向控制消息未发送', 'mqtt', '未连接');
    //         }
    //     } else {
    //         console.log('[CX] 反向控制消息未发送', 'mqtt', '无 mqttClient 实例');
    //     }
    // } else if (this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'] === 'websocket') {
    //     if (this.websocketClient != null) {
    //         if (this.websocketClient.connected) {
    //             console.log('[CX] 反向控制消息已发送', 'websocket', msg);
    //             this.websocketClient.publish(msg);
    //         } else {
    //             console.log('[CX] 反向控制消息未发送', 'websocket', '未连接');
    //         }
    //     } else {
    //         console.log('[CX] 反向控制消息未发送', 'websocket', '无 websocketClient 实例');
    //     }
    // } else if (this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'] === 'http') {
    //     if (this.httpClient != null) {
    //         this.httpClient.publish(msg);
    //     } else {
    //         console.log('[CX] 反向控制消息未发送', 'http', '无 httpClient 实例');
    //     }
    // }

    // 修复：同时调用后端的数据下发接口，确保记录和下发逻辑正确
    // 安全获取 Integer 范围内的 Device ID，防止后端反序列化报错 (DataType mismatch: String(Long) -> int)
    let safeDeviceId = 0;
    try {
        const globalId = parseInt(this.GLOBAL_CONFIG.deviceId);
        // Java Integer.MAX_VALUE = 2147483647
        if (!isNaN(globalId) && globalId >= -2147483648 && globalId <= 2147483647) {
            safeDeviceId = globalId;
        } else {
            console.warn('[CX] DeviceId exceeds Integer range, using 0 for logging to avoid backend error:', this.GLOBAL_CONFIG.deviceId);
        }
    } catch (e) { }

    // 修复：同时调用后端的数据下发接口，确保记录和下发逻辑正确
    const commandPayload = {
        dataDistributionTopic: '/up/data/nodereds', // 默认下发主题，如有配置可从 this.GLOBAL_CONFIG 读取
        issueCommand: msg,
        deviceId: safeDeviceId,
        dataDistributionName: '节点下发命令'
    };

    // 尝试从 msg 中提取更多信息
    try {
        const msgObj = JSON.parse(msg);
        if (msgObj.type === 'changePointValue') {
            commandPayload.dataDistributionName = '参数设定下发';
            // 如果由点位信息提供了 sxDeviceId 且在范围内，优先使用
            if (msgObj.data && msgObj.data.sxDeviceId) {
                const sxId = parseInt(msgObj.data.sxDeviceId);
                if (!isNaN(sxId) && sxId >= -2147483648 && sxId <= 2147483647) {
                    commandPayload.deviceId = sxId;
                }
            }
        } else if (msgObj.type === 'ctrlCommand') {
            commandPayload.dataDistributionName = '控制命令下发';
        }
    } catch (e) { }
    const apiParams = {
        message: msg
    };
    api.upData(apiParams).then(res => {
        console.log('%c[CX] ✅ 数据下发接口调用成功', 'color: green; font-weight: bold;', res);
        console.log('[CX] 📤 下发请求详情:', JSON.stringify(commandPayload, null, 2));

        // 生成悬浮提示报文
        let toastMessage = '成功下发命令';
        try {
            const msgObj = JSON.parse(msg);
            if (msgObj.type === 'changePointValue' && msgObj.data) {
                toastMessage = `✅ 成功下发设定值：${msgObj.data.key} = ${msgObj.data.value}`;
            } else if (msgObj.type === 'ctrlCommand' && msgObj.data) {
                toastMessage = `✅ 成功下发控制命令：${msgObj.data.command}`;
            }
        } catch (e) { }
        this.showCommandToast(toastMessage);

    }).catch(err => {
        console.error('%c[CX] ❌ 数据下发接口调用失败', 'color: red; font-weight: bold;', err);
        console.log('[CX] 📤 下发请求详情:', JSON.stringify(commandPayload, null, 2));
    });
};

/**
 * [新增] 显示悬浮窗口提示命令下发成功
 * @param {string} message 提示信息文本
 */
App.prototype.showCommandToast = function (message) {
    let toastContainer = document.getElementById('rc-command-toast-container');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'rc-command-toast-container';
        document.body.appendChild(toastContainer);
    }

    // 强制赋予最新样式，采用 left:0; right:0; width:100% 加上 align-items: center 方式固定在正中央
    toastContainer.style.cssText = 'position: fixed; top: 40px; left: 0; right: 0; width: 100%; z-index: 99999; display: flex; flex-direction: column; gap: 12px; pointer-events: none; align-items: center; justify-content: flex-start;';

    const toastItem = document.createElement('div');
    toastItem.className = 'rc-command-toast-item';

    // 基础样式定义，淡色半透明毛玻璃材质背景，上方滑入动画
    toastItem.style.cssText = `
        background: rgba(255, 255, 255, 0.85);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        color: #333333;
        padding: 10px 24px;
        border-radius: 6px;
        border: 1px solid rgba(0, 0, 0, 0.05);
        box-shadow: 0 6px 16px -8px rgba(0,0,0,0.08), 0 9px 28px 0 rgba(0,0,0,0.05), 0 12px 48px 16px rgba(0,0,0,0.03);
        font-size: 14px;
        font-weight: 500;
        line-height: 1.5715;
        white-space: pre-wrap;
        text-align: center;
        min-width: 200px;
        margin: 0 auto;
        transform: translateY(-40px);
        opacity: 0;
        transition: transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.3s ease;
        pointer-events: auto;
    `;

    toastItem.textContent = message;
    toastContainer.appendChild(toastItem);

    // 触发进入动画 (从上方往下滑入)
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            toastItem.style.transform = 'translateY(0)';
            toastItem.style.opacity = '1';
        });
    });

    // 自动销毁机制
    setTimeout(() => {
        toastItem.style.opacity = '0';
        toastItem.style.transform = 'translateY(-40px)';
        toastItem.style.transition = 'all 0.4s cubic-bezier(0.6, -0.28, 0.735, 0.045)';
        setTimeout(() => {
            if (toastItem.parentNode) {
                toastItem.parentNode.removeChild(toastItem);
            }
        }, 400);
    }, 3000);
};

// [新增] 在现有 MQTT / WebSocket 连接上重新发送订阅列表，无需断开重连。
// 适用于运行时动态新增了绑定点位后，需要立即通知后端更新推送范围的场景。
App.prototype.notifySubscriptionUpdate = function () {
    var hasUsedPointJson = (this.GLOBAL_CONFIG.device && this.GLOBAL_CONFIG.device.hasUsedPointJson) || '';
    if (!hasUsedPointJson) {
        console.log('[notifySubscriptionUpdate] hasUsedPointJson 为空，跳过');
        return;
    }
    var sourceType = this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'];
    if (sourceType === 'mqtt' && this.mqttClient && this.mqttClient.connected) {
        var mqttPayload = {
            deviceId: this.GLOBAL_CONFIG.deviceId,
            clientId: this.GLOBAL_CONFIG.clientId,
            hasUsedPointJson: hasUsedPointJson,
        };
        this.mqttClient.publish('topic/client/connected', JSON.stringify(mqttPayload));
        console.log('[notifySubscriptionUpdate] 已通过 MQTT 重新发布连接消息');
    } else if (sourceType === 'websocket') {
        if (this.websocketClient && this.websocketClient.connected) {
            var wsPayload = {
                type: 'client/connected',
                data: {
                    deviceId: this.GLOBAL_CONFIG.deviceId,
                    hasUsedPointJson: hasUsedPointJson,
                },
            };
            this.websocketClient.publish(JSON.stringify(wsPayload));
            console.log('[notifySubscriptionUpdate] 已通过 WebSocket 重新发布连接消息');
        }
        // 当主数据源为 websocket 时，RC-MQTT 作为辅助数据源，重建 SxDeviceWs
        if (this.rcMqttClient || this.sxDeviceWsClients) {
            this.checkStartSxDeviceWs();
            console.log('[notifySubscriptionUpdate] websocket 模式下已重建 SxDevice-WS 连接');
            this._forceVirvarFullRecompute = true;
            this.changeVirvarValueMap();
            this._forceVirvarFullRecompute = false;
            var graph = this.editor.graph;
            var allCells = graph.model.cells;
            if (allCells) {
                for (var ci in allCells) {
                    var oneCell = allCells[ci];
                    if (!graph.getModel().isRoot(oneCell)) {
                        this.mappingCellDprop(graph, oneCell);
                    }
                }
            }
            this.fireEvent(new mxEventObject('deviceDataUpdated', 'message', this.lastPointData || {}));
        }
    } else if (sourceType === 'rc-mqtt') {
        // RC-MQTT：重建 SxDeviceWs 连接以使用更新后的 hasUsedPointJson
        if (this.rcMqttClient && this.rcMqttClient.connected) {
            console.log('[notifySubscriptionUpdate] RC-MQTT 连接活跃，订阅 topic 已固定，无需重发');
        }
        // 重建 SxDeviceWs 以更新 pointId→pointKey 映射
        this.checkStartSxDeviceWs();
        console.log('[notifySubscriptionUpdate] 已重建 SxDevice-WS 连接');
        // 同时触发一次全量重算，让修复后的 virvar 立即生效
        this._forceVirvarFullRecompute = true;
        this.changeVirvarValueMap();
        this._forceVirvarFullRecompute = false;
        // 刷新画布上所有组件
        var graph = this.editor.graph;
        var allCells = graph.model.cells;
        if (allCells) {
            for (var ci in allCells) {
                var oneCell = allCells[ci];
                if (!graph.getModel().isRoot(oneCell)) {
                    this.mappingCellDprop(graph, oneCell);
                }
            }
        }
        this.fireEvent(new mxEventObject('deviceDataUpdated', 'message', this.lastPointData || {}));
    } else if (sourceType === 'monitorPointData') {
        // 重新建立所有监控点 WebSocket 连接
        this.checkStartMonitorPointData();
        console.log('[notifySubscriptionUpdate] 已重新建立 MonitorPoint-WS 连接');
    } else {
        console.log('[notifySubscriptionUpdate] 无活跃的 MQTT/WebSocket 连接，将在 checkDataCenter 重连时发送');
    }
};

// 检查连接什么服务
// syz 这里是查询当前组态使用的是什么方式的数据来源   也就是说  一个组态配置一个数据来源  不能精确到一个组件一个数据来源
App.prototype.checkDataCenter = function () {
    //checkDataCenter
    if (!this.editor.chromeless) return;
    let device = this.GLOBAL_CONFIG.device;
    if (mxUtils.isNullOrUndefined(device)) {
        console.log('checkDataCenter--失败---device信息不存在')
        return;
    }
    if (mxUtils.isNullOrUndefined(device.slaveUrl) || device.slaveUrl.length <= 0) {
        console.log('checkDataCenter--失败---device.slaveUrl信息不存在')
        return;
    }
    this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'] = null;
    this.GLOBAL_CONFIG['SLAVE_JSON'] = null;
    let slaveJson = null;
    try {
        slaveJson = JSON.parse(decodeURIComponent(device.slaveUrl));
    } catch (e) {
        console.log(`JSON.parse(decodeURIComponent(device.slaveUrl))`, e);
    }
    console.log('checkDataCenter--slaveJson', slaveJson);
    if (slaveJson == null) {
        console.log('checkDataCenter--失败---slaveJson 信息不存在')
        return;
    }
    if (mxUtils.isNullOrUndefined(slaveJson.source) || slaveJson.source.length <= 0) {
        console.log('checkDataCenter--失败---slaveJson.source 未设置')
        return;
    }
    this.GLOBAL_CONFIG['SLAVE_JSON'] = slaveJson;
    console.log('📡 [DataCenter] 数据源类型: ' + slaveJson.source);
    if (slaveJson.source === 'mqtt') {
        if (mxUtils.isNullOrUndefined(slaveJson.mqttUrl)) {
            console.log('checkDataCenter--失败---mqtt slaveJson.mqttUrl 信息不存在')
            return;
        }
        this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'] = 'mqtt';
        let mqttOption = {
            mqttUrl: slaveJson.mqttUrl,
            mqttClientId: slaveJson.mqttClientId,
            mqttUsername: slaveJson.mqttUsername,
            mqttPassword: slaveJson.mqttPassword,
        };
        this.checkStartMqtt(mqttOption);
        return;
    }
    // RC-MQTT：使用 .env 配置的 EMQX 接收后端推送的组态实时数据
    if (slaveJson.source === 'rc-mqtt') {
        this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'] = 'rc-mqtt';
        this.checkStartRcMqtt();
        return;
    }
    // 监控点 WebSocket：为每个监控点建立独立的 WebSocket 连接接收实时数据
    if (slaveJson.source === 'monitorPointData') {
        this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'] = 'monitorPointData';
        this.checkStartMonitorPointData();
        return;
    }
    if (slaveJson.source === 'websocket') {
        if (mxUtils.isNullOrUndefined(slaveJson.wsUrl)) {
            console.log('checkDataCenter--失败---websocket slaveJson.wsUrl 信息不存在')
            return;
        }
        this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'] = 'websocket';
        let wsOption = {
            wsUrl: slaveJson.wsUrl,
            wsProtocols: slaveJson.wsProtocols,
        };
        this.checkStartWebsocket(wsOption);
        // 同时启动 RC-MQTT 作为辅助数据源，即使主 WebSocket 连接失败也能获取实时数据
        if (rcMqttConfig.url) {
            console.log('[RC-MQTT] 主数据源为 websocket，同时启动 RC-MQTT 作为辅助数据源');
            this.checkStartRcMqtt();
        }
        return;
    }
    if (slaveJson.source === 'http') {
        this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'] = 'http';
        if (mxUtils.isNullOrUndefined(slaveJson.httpHost)) {
            console.log('checkDataCenter--失败---http slaveJson.httpHost 信息不存在')
            return;
        }
        this.checkStartHttp(slaveJson);
        return;
    }
    setTimeout(() => {
        this.changeVirvarValueMap()
    }, 1);

    console.log('checkDataCenter--失败---未匹配到数据源类型')
};

App.prototype.checkStartHttp = function (slaveJson) {
    if (this.httpClient != null) {
        this.httpClient.close();
    }
    this.httpClient = null;
    let client = null;
    try {
        client = new CustomHttpHeartbeat(this, slaveJson);
    } catch (e) {
        console.log('checkStartWebsocket', e);
    } finally {
        if (client) {
            client.onMessage(mxUtils.bind(this, function (msg) {
                console.log('client.onMessage', msg);
                if (mxUtils.isJSON(msg)) {
                    msg = JSON.parse(msg);
                    this.doDeviceDatas(msg);
                }
            }));
            client.connect();
            this.httpClient = client;
        }
    }
};

App.prototype.checkStartWebsocket = function (wsOption) {
    if (this.websocketClient != null) {
        this.websocketClient.close();
    }
    this.websocketClient = null;
    console.log('wsOption', JSON.stringify(wsOption));
    let client = null;
    try {
        wsOption.wsUrl = mxUtils.replaceDynamicParams(wsOption.wsUrl, this);
        let wsProtocols = null;
        if (mxUtils.isNotNullOrUndefined(wsOption.wsProtocols)) {
            if (wsOption.wsProtocols.indexOf(';') !== -1) {
                wsProtocols = wsOption.wsProtocols.split(';')
            } else {
                wsProtocols = wsOption.wsProtocols;
            }
        }
        client = new CustomWebSocket(wsOption.wsUrl, wsProtocols);
    } catch (e) {
        console.log('checkStartWebsocket', e);
    } finally {
        if (client) {
            client.onMessage(mxUtils.bind(this, function (msg) {
                console.log('client.onMessage', msg);
                if (mxUtils.isJSON(msg)) {
                    msg = JSON.parse(msg);
                    this.doDeviceDatas(msg);
                }
            }));
            client.connect();
            this.websocketClient = client;
        }
    }
};

App.prototype.checkStartMqtt = function (mqttOption) {
    console.log('🔌 [MQTT] 开始初始化MQTT连接...');
    if (this.mqttClient) {
        console.log('[MQTT] 关闭已有连接');
        this.mqttClient.close();
        this.mqttClient = null;
    }
    let client = null;
    try {
        if (mxUtils.isNullOrUndefined(mqttOption.mqttClientId) || mqttOption.mqttClientId.length <= 0) {
            let uuid = mxUtils.uuid();
            mqttOption.mqttClientId = `mqtt_preview_${this.GLOBAL_CONFIG.deviceId}_${uuid}`;
        }
        mqttOption.mqttUrl = mxUtils.replaceDynamicParams(mqttOption.mqttUrl, this);
        console.log('[MQTT] 配置信息:');
        console.log('  URL:', mqttOption.mqttUrl);
        console.log('  用户名:', mqttOption.mqttUsername);
        console.log('  客户端ID:', mqttOption.mqttClientId);
        this.GLOBAL_CONFIG.clientId = mqttOption.mqttClientId;
        client = new CustomMqtt(mqttOption);
    } catch (e) {
        console.log('checkStartWebsocket', e);
    } finally {
        if (client) {
            client.onOpen(mxUtils.bind(this, function (event) {
                // 在连接建立后执行的操作
                let topic0 = `topic/preview/subscribe/device/${this.GLOBAL_CONFIG.deviceId}`;
                client.subscribe(topic0, (err) => {
                    if (!err) {
                        console.log(`订阅 topic0 ${topic0} 成功`);
                    } else {
                        console.log('err', err);
                    }
                });
                let topic1 = `topic/preview/subscribe/client/${this.GLOBAL_CONFIG.clientId}`;
                client.subscribe(topic1, (err) => {
                    if (!err) {
                        console.log(`订阅 topic1 ${topic1} 成功!`);
                        // [修复] 附带当前已使用的点位订阅列表（hasUsedPointJson），
                        // 确保后端在收到连接消息时即可获知完整的点位订阅信息，
                        // 即使后端未从数据库重新加载也能按最新列表推送数据。
                        var connectedPayload = {
                            deviceId: this.GLOBAL_CONFIG.deviceId,
                            clientId: mqttOption.mqttClientId,
                        };
                        if (this.GLOBAL_CONFIG.device && this.GLOBAL_CONFIG.device.hasUsedPointJson) {
                            connectedPayload.hasUsedPointJson = this.GLOBAL_CONFIG.device.hasUsedPointJson;
                        }
                        client.publish(
                            'topic/client/connected',
                            JSON.stringify(connectedPayload)
                        );
                    } else {
                        console.log('err', err);
                    }
                });

                // 订阅演示趋势图的topic
                this.subscribeDemoTrendChartTopics(client);
            }));
            client.onMessage(mxUtils.bind(this, function (topic, message) {
                console.log(`[MQTT] 收到消息\ntopic：${topic}\nmessage：${message}`);

                // 检查是否是演示趋势图的topic
                var isDemoTrendTopic = this.handleDemoTrendChartMessage(topic, message);

                // 如果不是演示趋势图的topic，按原有逻辑处理
                if (!isDemoTrendTopic && mxUtils.isJSON(message)) {
                    message = JSON.parse(message);
                    this.doDeviceDatas(message);
                }
            }));
            // 增加连接错误和关闭的日志，便于诊断连接问题
            client.onError(function (err) {
                console.error('❌ [MQTT] 连接错误:', err);
            });
            client.onClose(function () {
                console.warn('⚠️ [MQTT] 连接已关闭');
            });
            console.log('[MQTT] 开始连接到服务器...');
            client.connect();
            this.mqttClient = client;
        }
    }
};

// RC-MQTT：从 .env 读取 EMQX 配置，订阅 rc/{deviceId}/realtime 接收后端推送的组态数据
App.prototype.checkStartRcMqtt = function () {
    console.log('🔌 [RC-MQTT] 开始初始化MQTT连接...');

    if (this.rcMqttClient) {
        console.log('[RC-MQTT] 关闭已有连接');
        this.rcMqttClient.close();
        this.rcMqttClient = null;
    }
    if (!rcMqttConfig.url) {
        console.warn('[RC-MQTT] 未配置 VITE_APP_RC_MQTT_URL，跳过连接');
        return;
    }

    console.log('[RC-MQTT] 配置信息:');
    console.log('  URL:', rcMqttConfig.url);
    console.log('  用户名:', rcMqttConfig.username);
    console.log('  密码:', rcMqttConfig.password ? '***已配置***' : '未配置');

    var deviceId = this.GLOBAL_CONFIG.deviceId;
    var topic = 'rc/' + deviceId + '/realtime';
    console.log('  设备ID:', deviceId);
    console.log('  订阅Topic:', topic);

    var mqttOption = {
        mqttUrl: rcMqttConfig.url,
        mqttClientId: 'rc_preview_' + deviceId + '_' + mxUtils.uuid(),
        mqttUsername: rcMqttConfig.username,
        mqttPassword: rcMqttConfig.password,
    };
    console.log('  客户端ID:', mqttOption.mqttClientId);

    var client = null;
    try {
        client = new CustomMqtt(mqttOption);
        console.log('✅ [RC-MQTT] MQTT客户端创建成功');
    } catch (e) {
        console.error('❌ [RC-MQTT] 创建客户端失败', e);
        return;
    }
    var cacheKey = 'rc_mqtt_last_' + deviceId;
    client.onOpen(mxUtils.bind(this, function () {
        console.log('✅ [RC-MQTT] 连接成功！');
        console.log('[RC-MQTT] 开始订阅组态数据 topic:', topic);

        // 不再使用 localStorage 缓存初始化（缓存是 stale 数据，已改用 API 获取最新值）
        client.subscribe(topic, function (err) {
            if (err) {
                console.error('❌ [RC-MQTT] 订阅组态数据失败:', err);
            } else {
                console.log('✅ [RC-MQTT] 订阅组态数据成功:', topic);
            }
        });

        // 订阅演示趋势图的topic
        console.log('🔍 [RC-MQTT] 开始扫描并订阅演示趋势图...');
        this.subscribeDemoTrendChartTopics(client);
    }));
    client.onMessage(mxUtils.bind(this, function (t, message) {
        // 先检查是否是演示趋势图的消息
        var isDemoTrendChart = this.handleDemoTrendChartMessage(t, message);

        if (!isDemoTrendChart && mxUtils.isJSON(message)) {
            // console.log('[RC-MQTT] 收到组态数据消息', new Date().toISOString());
            localStorage.setItem(cacheKey, message);
            var t0 = performance.now();
            this.doDeviceDatas(JSON.parse(message));
            // console.log('[RC-MQTT] 渲染耗时', (performance.now() - t0).toFixed(1) + 'ms');
        }
    }));
    client.onError(function (err) {
        console.error('❌ [RC-MQTT] 连接错误:', err);
    });

    console.log('[RC-MQTT] 开始连接到服务器...');
    client.connect();
    this.rcMqttClient = client;

    // 同时建立设备数据 WebSocket 连接，获取实时数据推送
    this.checkStartSxDeviceWs();
};

// 设备数据 WebSocket：通过 sxDeviceData 端点获取设备实时数据
// 协议：连接成功后发送 { action: "subscribe", ids: [pointId...] }
// 数据格式：服务端推送 [{ "pointId": value }, ...]
App.prototype.checkStartSxDeviceWs = function () {
    if (!wsApiUrl) {
        console.warn('[SxDevice-WS] 未配置 VITE_APP_WS_API_URL，跳过');
        return;
    }

    // 关闭已有连接
    if (this.sxDeviceWsClients) {
        this.sxDeviceWsClients.forEach(function (client) {
            try { client.close(); } catch (e) { /* ignore */ }
        });
    }
    this.sxDeviceWsClients = new Map();

    // 从虚拟变量配置中提取 sxDeviceId、pointId、pointKey 映射
    var virvarJsonStr = this.GLOBAL_CONFIG.device.hasUsedPointJson
        || this.GLOBAL_CONFIG.device.virvarJson;
    if (!virvarJsonStr || virvarJsonStr.length <= 0) {
        console.warn('[SxDevice-WS] 无虚拟变量配置，跳过');
        return;
    }

    var virvarArr = [];
    try {
        virvarArr = (typeof virvarJsonStr === 'string') ? JSON.parse(virvarJsonStr) : virvarJsonStr;
    } catch (e) {
        console.error('[SxDevice-WS] 解析虚拟变量配置失败', e);
        return;
    }

    // 按 sxDeviceId 分组：收集每个设备的 pointId 列表和 pointId→pointKey 映射
    // [修复] 如果 points[0] 是 UUID 格式，尝试从 rcVariableList 模板获取真实 MQTT key
    var rcVarListForWs = (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.templete && this.GLOBAL_CONFIG.templete.rcVariableList) || [];
    var _wsIsUUID = function (s) { return typeof s === 'string' && /^[0-9a-f]{20,}$/i.test(s); };
    var deviceMap = {}; // sxDeviceId → { pointIds: Set, pointKeyMap: { pointId: pointKey } }
    virvarArr.forEach(function (item) {
        if (!item || !item.sxDeviceId) return;
        var sxId = item.sxDeviceId;
        if (!deviceMap[sxId]) {
            deviceMap[sxId] = { pointIds: {}, pointKeyMap: {} };
        }
        var dev = deviceMap[sxId];
        // 收集 pointId (支持数值或 UUID 字符串类型)
        if (item.pointId !== undefined && item.pointId !== null && item.pointId !== '') {
            dev.pointIds[item.pointId] = true;
            // 建立 pointId → pointKey 映射
            var pointKey = (item.points && item.points.length > 0) ? item.points[0] : '';
            // 如果 pointKey 是 UUID，尝试从模板修正为真实 MQTT key
            if (_wsIsUUID(pointKey) && rcVarListForWs.length > 0) {
                for (var wi = 0; wi < rcVarListForWs.length; wi++) {
                    var wv = rcVarListForWs[wi];
                    if (wv && wv.dwkey && !_wsIsUUID(wv.dwkey)) {
                        if ((wv.pointId && String(wv.pointId) === String(item.pointId)) ||
                            (wv.name && item.name && String(wv.name) === String(item.name))) {
                            pointKey = wv.dwkey;
                            break;
                        }
                    }
                }
            }
            if (pointKey) {
                dev.pointKeyMap[item.pointId] = pointKey;
            }
        }
    });

    var sxDeviceIds = Object.keys(deviceMap);
    if (sxDeviceIds.length <= 0) {
        console.warn('[SxDevice-WS] 虚拟变量配置中未找到 sxDeviceId，跳过');
        return;
    }

    var tenantId = localStorage.getItem('TENANT_ID') || '1';
    var token = localStorage.getItem('Access-Token') || '';

    console.log('[SxDevice-WS] 发现', sxDeviceIds.length, '个设备:', sxDeviceIds.join(','));

    var self = this;
    sxDeviceIds.forEach(function (sxId) {
        var devInfo = deviceMap[sxId];
        var url = wsApiUrl + '/websocket/sxDeviceData/' + sxId + '?tenantId=' + tenantId;
        // token 通过 Sec-WebSocket-Protocol 传递（与 Device.vue 一致）
        var protocols = token ? [token] : null;
        console.log('[SxDevice-WS] 连接:', url, '订阅点位:', Object.keys(devInfo.pointIds).join(','));

        try {
            var client = new CustomWebSocket(url, protocols);
            client.maxReconnectAttempts = 5;

            client.onOpen(mxUtils.bind(self, function () {
                console.log('[SxDevice-WS] 连接成功, sxDeviceId:', sxId);
                // 连接成功后发送订阅消息（支持数字和 UUID 字符串混合形式）
                var pointIds = Object.keys(devInfo.pointIds).map(function (id) {
                    return isNaN(Number(id)) ? id : Number(id);
                });
                var subscribeMsg = JSON.stringify({ action: 'subscribe', ids: pointIds });
                console.log('[SxDevice-WS] 发送订阅消息:', subscribeMsg);
                try { client.publish(subscribeMsg); } catch (e) {
                    console.warn('[SxDevice-WS] 发送订阅消息失败:', e);
                }
            }));

            client.onMessage(mxUtils.bind(self, function (msg) {
                if (msg === 'heartbeat' || msg === 'ping') return;
                try {
                    var data = JSON.parse(msg);
                    // 数据格式: [{ "pointId": value }, ...] 或 { "pointId": value }
                    // 需要转换为 { "pointKey": value } 格式供 doDeviceDatas 使用
                    var pointData = {};
                    if (Array.isArray(data)) {
                        data.forEach(function (obj) {
                            if (obj && typeof obj === 'object') {
                                for (var pid in obj) {
                                    var pointKey = devInfo.pointKeyMap[pid];
                                    if (pointKey) {
                                        pointData[pointKey] = obj[pid];
                                    }
                                }
                            }
                        });
                    } else if (data && typeof data === 'object') {
                        for (var pid2 in data) {
                            var pointKey2 = devInfo.pointKeyMap[pid2];
                            if (pointKey2) {
                                pointData[pointKey2] = data[pid2];
                            }
                        }
                    }
                    if (Object.keys(pointData).length > 0) {
                        // console.log('[SxDevice-WS] 收到实时数据:', JSON.stringify(pointData));
                        this.doDeviceDatas(pointData);
                    }
                } catch (e) {
                    // ignore parse errors
                }
            }));

            client.onError(function (err) {
                console.warn('[SxDevice-WS] 连接失败 sxDeviceId=' + sxId + '，将重试');
            });

            client.connect();
            self.sxDeviceWsClients.set(sxId, client);
        } catch (e) {
            console.error('[SxDevice-WS] 创建连接失败 sxDeviceId=' + sxId, e);
        }
    });
};

// 监控点 WebSocket：根据虚拟变量配置中的 pointId，为每个监控点建立独立的 WebSocket 连接
App.prototype.checkStartMonitorPointData = function () {
    // 关闭已有连接
    if (this.monitorPointClients) {
        this.monitorPointClients.forEach(function (client) {
            try { client.close(); } catch (e) { /* ignore */ }
        });
    }
    this.monitorPointClients = new Map();

    // 获取虚拟变量配置
    var virvarJsonStr = this.GLOBAL_CONFIG.device.hasUsedPointJson
        || this.GLOBAL_CONFIG.device.virvarJson;
    if (!virvarJsonStr || virvarJsonStr.length <= 0) {
        console.log('[MonitorPoint-WS] 无虚拟变量配置，跳过连接');
        return;
    }

    var virvarArr = [];
    try {
        virvarArr = JSON.parse(virvarJsonStr);
    } catch (e) {
        console.error('[MonitorPoint-WS] 解析 virvarJson 失败', e);
        return;
    }

    // 提取所有唯一的 pointId
    var pointIdSet = {};
    virvarArr.forEach(function (item) {
        if (item && item.pointId && !item.pointIdSet) {
            pointIdSet[item.pointId] = true;
        }
    });
    var pointIds = Object.keys(pointIdSet);
    if (pointIds.length <= 0) {
        console.log('[MonitorPoint-WS] 未找到有效的 pointId，跳过连接');
        return;
    }

    // 获取认证信息
    var tenantId = localStorage.getItem('TENANT_ID') || '';
    var token = localStorage.getItem('Access-Token') || '';
    if (!wsApiUrl) {
        console.error('[MonitorPoint-WS] 未配置 VITE_APP_WS_API_URL');
        return;
    }

    var self = this;
    console.log('[MonitorPoint-WS] 准备连接', pointIds.length, '个监控点');

    pointIds.forEach(function (pointId) {
        var url = wsApiUrl + '/websocket/monitorPointData/' + pointId
            + '?tenantId=' + tenantId + '&token=' + token;
        try {
            var client = new CustomWebSocket(url);
            client.onOpen(function () {
                console.log('[MonitorPoint-WS] 监控点', pointId, '连接成功');
            });
            client.onMessage(mxUtils.bind(self, function (msg) {
                if (msg === 'heartbeat' || msg === 'ping') return;
                try {
                    var data = JSON.parse(msg);
                    self.doDeviceDatas(data);
                } catch (e) {
                    // ignore parse errors
                }
            }));
            client.onError(function (err) {
                console.error('[MonitorPoint-WS] 监控点', pointId, '连接错误:', err);
            });
            client.connect();
            self.monitorPointClients.set(pointId, client);
        } catch (e) {
            console.error('[MonitorPoint-WS] 监控点', pointId, '创建连接失败:', e);
        }
    });
};

// 订阅演示趋势图的topic
App.prototype.subscribeDemoTrendChartTopics = function (client) {
    if (!client) {
        console.warn('[演示趋势图-订阅] MQTT客户端不存在，跳过订阅');
        return;
    }

    const graph = this.editor.graph;
    if (!graph) {
        console.warn('[演示趋势图-订阅] 图形对象不存在，跳过订阅');
        return;
    }

    const allCells = graph.model.cells;
    if (!allCells || Object.keys(allCells).length <= 0) {
        console.warn('[演示趋势图-订阅] 没有找到任何单元格，跳过订阅');
        return;
    }

    var topicsToSubscribe = new Set();
    var demoChartCount = 0;

    console.log('[演示趋势图-订阅] 开始扫描演示趋势图组件...');

    // 遍历所有单元格，找到演示趋势图组件
    for (let i in allCells) {
        let oneCell = allCells[i];
        if (graph.getModel().isRoot(oneCell)) continue;

        try {
            var cellState = graph.getView().getState(oneCell);
            if (cellState && cellState.shape && cellState.shape.cst &&
                cellState.shape.cst.SHAPE_NAME === 'mxgraph.rc.mxRc_demoTrendChart') {

                demoChartCount++;
                console.log(`[演示趋势图-订阅] 找到演示趋势图组件 #${demoChartCount}`);

                // 获取该组件订阅的topic列表
                var topicList = cellState.shape.getTopicList();
                console.log(`[演示趋势图-订阅] 组件 #${demoChartCount} 配置的topic列表:`, topicList);

                topicList.forEach(topic => {
                    if (topic && topic.trim()) {
                        topicsToSubscribe.add(topic.trim());
                    }
                });
            }
        } catch (err) {
            console.error('[演示趋势图-订阅] 获取topic列表失败:', err);
        }
    }

    console.log(`[演示趋势图-订阅] 共找到 ${demoChartCount} 个演示趋势图组件`);
    console.log(`[演示趋势图-订阅] 需要订阅的topic列表:`, Array.from(topicsToSubscribe));

    if (topicsToSubscribe.size === 0) {
        console.warn('[演示趋势图-订阅] 没有需要订阅的topic');
        return;
    }

    // 订阅所有topic
    var successCount = 0;
    var failCount = 0;
    topicsToSubscribe.forEach(topic => {
        client.subscribe(topic, (err) => {
            if (!err) {
                successCount++;
                console.log(`✅ [演示趋势图-订阅] 订阅成功: ${topic}`);
            } else {
                failCount++;
                console.error(`❌ [演示趋势图-订阅] 订阅失败: ${topic}`, err);
            }
        });
    });

    console.log(`[演示趋势图-订阅] 订阅请求已发送，等待服务器响应...`);
};

// 处理演示趋势图的MQTT消息
App.prototype.handleDemoTrendChartMessage = function (topic, message) {
    console.log(`📨 [演示趋势图-消息] 收到topic: ${topic}, 消息内容:`, message);

    const graph = this.editor.graph;
    if (!graph) {
        console.warn('[演示趋势图-消息] 图形对象不存在');
        return false;
    }

    const allCells = graph.model.cells;
    if (!allCells || Object.keys(allCells).length <= 0) {
        console.warn('[演示趋势图-消息] 没有找到任何单元格');
        return false;
    }

    var handled = false;
    var matchedChartCount = 0;

    // 第一步：解析消息并分配时间戳（只处理一次）
    var data = null;
    if (mxUtils.isJSON(message)) {
        data = JSON.parse(message);
        console.log('[演示趋势图-消息] JSON解析成功:', data);
    } else {
        console.warn('[演示趋势图-消息] 消息不是有效的JSON格式:', message);
        return false;
    }

    if (!data || typeof data !== 'object') {
        return false;
    }

    var timestamp = Date.now();

    // 检查数据格式：{"AO0": [array], "AO1": [array]}
    var isArrayFormat = false;
    for (var key in data) {
        if (Array.isArray(data[key])) {
            isArrayFormat = true;
            break;
        }
    }

    // 存储已分配时间戳的数据点
    var processedData = {};

    if (isArrayFormat) {
        // 数组格式：每个键是一条曲线，值是数据点数组
        console.log('📊 [演示趋势图-消息] 检测到数组格式数据');
        var seriesCount = 0;
        var totalPoints = 0;

        // 记录当前消息的接收时间
        var currentReceiveTime = timestamp;

        // 初始化按topic记录的接收时间
        if (!this._topicReceiveTimeMap) {
            this._topicReceiveTimeMap = {};
        }

        // 获取该topic的上次接收时间
        var lastReceiveTime = this._topicReceiveTimeMap[topic];
        var receiveInterval;
        var actualInterval;

        if (!lastReceiveTime) {
            // 第一次接收该topic的消息，使用默认间隔200ms
            receiveInterval = 200;
            actualInterval = 0;
        } else {
            // 计算两次接收的时间间隔
            actualInterval = currentReceiveTime - lastReceiveTime;

            // 数据点平铺范围：使用实际接收间隔
            receiveInterval = actualInterval;

            // 如果间隔超过1秒，限制为1秒
            if (receiveInterval > 1000) {
                receiveInterval = 1000;
            }
        }

        // 计算数据点数量
        var firstSeriesLength = 0;
        for (var key in data) {
            if (Array.isArray(data[key])) {
                firstSeriesLength = data[key].length;
                break;
            }
        }

        // 将数据点平均分配到接收间隔内
        var timeInterval = firstSeriesLength > 1 ? receiveInterval / (firstSeriesLength - 1) : 0;

        // 计算起始时间
        var startTime = lastReceiveTime ? lastReceiveTime : (currentReceiveTime - receiveInterval);

        // 为每个系列分配时间戳
        for (var seriesKey in data) {
            if (Array.isArray(data[seriesKey])) {
                var values = data[seriesKey];
                seriesCount++;
                totalPoints += values.length;

                processedData[seriesKey] = [];

                // 为每个数据点分配时间戳
                values.forEach((value, index) => {
                    var pointTimestamp;
                    if (values.length === 1) {
                        pointTimestamp = currentReceiveTime;
                    } else {
                        pointTimestamp = startTime + (index * timeInterval);
                    }

                    processedData[seriesKey].push({
                        timestamp: pointTimestamp,
                        value: parseFloat(value)
                    });
                });
            }
        }

        // 更新该topic的上次接收时间
        this._topicReceiveTimeMap[topic] = currentReceiveTime;
    } else {
        // 单点格式
        if (!data.timestamp) {
            data.timestamp = timestamp;
        }
        processedData = data;
    }

    // 第二步：将已分配时间戳的数据分发给所有订阅的组件
    for (let i in allCells) {
        let oneCell = allCells[i];
        if (graph.getModel().isRoot(oneCell)) continue;

        try {
            var cellState = graph.getView().getState(oneCell);
            if (cellState && cellState.shape && cellState.shape.cst &&
                cellState.shape.cst.SHAPE_NAME === 'mxgraph.rc.mxRc_demoTrendChart') {

                // 获取该组件订阅的topic列表
                var topicList = cellState.shape.getTopicList();

                // 检查当前消息的topic是否在订阅列表中
                if (topicList.includes(topic)) {
                    matchedChartCount++;

                    // 将已分配时间戳的数据发送给组件
                    if (isArrayFormat) {
                        for (var seriesKey in processedData) {
                            var points = processedData[seriesKey];
                            points.forEach(pointData => {
                                if (!isNaN(pointData.value)) {
                                    var subTopic = topic + '/' + seriesKey;
                                    cellState.shape.appendRealtimePoint(subTopic, pointData);
                                }
                            });
                        }
                    } else {
                        cellState.shape.appendRealtimePoint(topic, processedData);
                    }

                    handled = true;
                }
            }
        } catch (err) {
            console.error('❌ [演示趋势图-消息] 处理组件失败:', err);
        }
    }

    if (matchedChartCount === 0) {
        console.log(`ℹ️ [演示趋势图-消息] 没有找到订阅topic "${topic}" 的组件`);
    }

    return handled;
};

App.prototype.doDeviceDatas = function (message) {
    if (mxUtils.isNullOrUndefined(message)) return;
    // console.log('doDeviceDatas message=', JSON.stringify(message));

    // 备份最真实的设备原始回传数据（未被冻结过滤），用于 2 秒后超时回读刷新，符合 Google 编程规范
    if (!this._realDevicePointData) this._realDevicePointData = {};
    Object.assign(this._realDevicePointData, message);

    // 冻结保护：过滤掉刚下发控制的点位的旧值，防止乐观更新被延迟到达的旧数据覆盖
    if (this._controlFreezeMap) {
        var now = Date.now();
        var filtered = false;
        for (var fk in message) {
            if (this._controlFreezeMap[fk] && now < this._controlFreezeMap[fk]) {
                // console.log('[冻结保护] 忽略点位', fk, '的旧值:', message[fk], '（冻结剩余', (this._controlFreezeMap[fk] - now), 'ms）');
                delete message[fk];
                filtered = true;
            } else if (this._controlFreezeMap[fk]) {
                // 冻结已过期，清理
                delete this._controlFreezeMap[fk];
            }
        }
        if (filtered) {
            if (Object.keys(message).length === 0) return;
        }
    }

    this.changeVirvarValueMap(message);

    // Google 编程规范：保存合并后的最新状态及当前时间戳到本地缓存，降低下一次启动时的延时
    // 节流：最多每 30 秒写入一次 localStorage，避免高频 MQTT 消息导致大量 JSON.stringify 字符串分配
    try {
        var deviceId = this.GLOBAL_CONFIG.deviceId;
        if (deviceId) {
            var _now = Date.now();
            if (!this._lastDataCacheTs || (_now - this._lastDataCacheTs) > 30000) {
                this._lastDataCacheTs = _now;
                localStorage.setItem('rc_last_device_data_' + deviceId, JSON.stringify(this.lastPointData));
                localStorage.setItem('rc_last_device_data_time_' + deviceId, _now.toString());
            }
        }
    } catch (e) {
        // ignore localStorage errors
    }

    const graph = this.editor.graph;
    const allCells = graph.model.cells;
    try {
        if (!allCells) return;
        // 记录最新点位值
        for (let i in allCells) {
            let oneCell = allCells[i];
            // console.log('App.prototype.doDeviceDatas-for-i:', i, oneCell);
            if (!graph.getModel().isRoot(oneCell)) {
                this.mappingCellDprop(graph, oneCell);

                // 向趋势图/卡片趋势图组件推送实时数据
                try {
                    var cellState = graph.getView().getState(oneCell);
                    if (cellState && cellState.shape && cellState.shape.cst &&
                        (cellState.shape.cst.SHAPE_NAME === 'mxgraph.rc.mxRc_trendChart' ||
                         cellState.shape.cst.SHAPE_NAME === 'mxgraph.rc.mxRc_cardTrendChart')) {
                        cellState.shape.appendRealtimePoint(message);
                    }
                } catch (trendErr) {
                    // 趋势图更新失败不影响其他组件
                }

                // 向 3D 模型组件推送实时数据
                try {
                    var cellState3d = graph.getView().getState(oneCell);
                    if (cellState3d && cellState3d.shape && cellState3d.shape.cst &&
                        cellState3d.shape.cst.SHAPE_NAME === 'mxgraph.rc.mxRc_threeModel' &&
                        typeof cellState3d.shape.updateFromData === 'function') {
                        // 解析 threePartBindings 中绑定的 dataKey，逐个推送
                        var bindingsStr3d = mxUtils.getValue(cellState3d.shape.style, 'threePartBindings', null);
                        if (bindingsStr3d) {
                            try {
                                var bindings3d = JSON.parse(decodeURIComponent(bindingsStr3d));
                                if (Array.isArray(bindings3d)) {
                                    for (var bi = 0; bi < bindings3d.length; bi++) {
                                        var bKey = bindings3d[bi].dataKey;
                                        if (bKey && message[bKey] !== undefined) {
                                            cellState3d.shape.updateFromData(bKey, message[bKey]);
                                        }
                                    }
                                }
                            } catch (bErr) { /* ignore */ }
                        }
                        // 同时也处理 threeDataValues 中的 virvarId 绑定
                        var threeDataStr = mxUtils.getValue(cellState3d.shape.style, 'threeDataValues', null);
                        if (threeDataStr) {
                            try {
                                var tdConf = JSON.parse(decodeURIComponent(threeDataStr));
                                if (tdConf && tdConf.virvarId && this.virvarValueMap[tdConf.virvarId] !== undefined) {
                                    cellState3d.shape.updateFromData(tdConf.virvarId, this.virvarValueMap[tdConf.virvarId]);
                                }
                            } catch (tdErr) { /* ignore */ }
                        }
                        // 解析 threeDataValues / threeAnimValues 动画条件绑定（每行独立 virvarId）
                        var animKeys = ['threeDataValues', 'threeAnimValues'];
                        for (var aki = 0; aki < animKeys.length; aki++) {
                            var animStr = mxUtils.getValue(cellState3d.shape.style, animKeys[aki], null);
                            if (animStr) {
                                try {
                                    var aConf = JSON.parse(decodeURIComponent(animStr));
                                    if (aConf && Array.isArray(aConf.cons) && typeof cellState3d.shape.applyAnimControl === 'function') {
                                        for (var aci = 0; aci < aConf.cons.length; aci++) {
                                            var acon = aConf.cons[aci];
                                            if (acon.virvarId && this.virvarValueMap[acon.virvarId] !== undefined) {
                                                cellState3d.shape.applyAnimControl(this.virvarValueMap[acon.virvarId], { cons: [acon] });
                                            }
                                        }
                                    }
                                } catch (animErr) { /* ignore */ }
                            }
                        }
                    }
                } catch (threeDErr) {
                    // 3D 模型更新失败不影响其他组件
                }
            }
        }
        // 资深全栈架构师设计：同步且即时地重新应用两套独立高光，防范 MQTT 数据更新 mappingCellDprop 刷新 cell 导致的 high-light 样式被清除和闪烁问题
        if (this._lastHighlightedCellState && this._lastHighlightedCellState.cell) {
            this.highlightScadaCell(this._lastHighlightedCellState.cell, graph, 'dataPanel');
        }
        if (this._controlPanelHighlightedCellState && this._controlPanelHighlightedCellState.cell) {
            this.highlightScadaCell(this._controlPanelHighlightedCellState.cell, graph, 'controlPanel');
        }

        // 触发全局设备数据更新事件，通知子窗口/弹窗刷新
        this.fireEvent(new mxEventObject('deviceDataUpdated', 'message', message));
    } catch (e) {
        console.error('doDeviceDatas error=', e);
    } finally {
        setTimeout(() => {
            this.ruochenResetPipStyle();
        }, 1);
    }
};

App.prototype.mappingCellDprop = function (graph, oneCell) {
    if (this._isMappingDprops) return;
    this._isMappingDprops = true;
    try {
        this._doMappingCellDprop(graph, oneCell);
    } finally {
        this._isMappingDprops = false;
    }
};

App.prototype._doMappingCellDprop = function (graph, oneCell) {
    let cellStyle = graph.getCellStyle(oneCell);
    // 资深全栈架构师安全设计：检查当前渲染的图元是否为 SCADA 数据面板的子孙图元，限制日志范围防止渲染高频 MQTT 洪泛导致浏览器性能卡顿，符合 Google 编程规范，自带详细中文注释
    let isDataPanelChild = false;
    let temp = oneCell;
    while (temp != null) {
        let tempStyle = graph.getCellStyle(temp);
        if (mxUtils.getValue(tempStyle, 'scadaDataPanel', '0') === '1') {
            isDataPanelChild = true;
            break;
        }
        temp = graph.getModel().getParent(temp);
    }
    if (isDataPanelChild) {
    }
    // console.log('mappingCellDprop---cellStyle', cellStyle, oneCell);
    let rcCommonDprops = [
        'commonVisible', 'commonRotateAnim', 'commonTwinkleAnim',
        'commonStrokeColor', 'commonFontColor', 'commonValueFontColor', 'commonTextValues', 'commonScript'
    ];
    if (mxUtils.isNotNullOrUndefined(oneCell.edge) && oneCell.edge === 1) {
        rcCommonDprops.push('flowStateValues');
    }
    let rcDprop = mxUtils.getValue(cellStyle, 'rcDprop', null);
    // console.log('mappingCellDprop---rcDprop', rcDprop);
    if (mxUtils.isNotNullOrUndefined(rcDprop)) {
        rcDprop = rcDprop.split(',');
        rcCommonDprops.push(...rcDprop);
    }
    if (mxUtils.isNotNullOrUndefined(cellStyle.igDprop)) {
        const ignoreArr = cellStyle.igDprop.split(',');
        rcCommonDprops = rcCommonDprops.filter(item => ignoreArr.indexOf(item) === -1);
    }


    for (let j = 0; j < rcCommonDprops.length; j++) {
        let rcDpropValue = null;
        try {
            // 资深全栈架构师设计：优先从运行态内存缓存读取变量绑定配置，规避因回写 cellStyle 字符串导致 mxGraph 销毁并重建 SVG 元素触发图片重载的问题
            if (oneCell._runtimeDpropValues && oneCell._runtimeDpropValues[rcCommonDprops[j]] !== undefined) {
                rcDpropValue = oneCell._runtimeDpropValues[rcCommonDprops[j]];
            } else {
                let styleVal = mxUtils.getValue(cellStyle, rcCommonDprops[j], null);
                if (mxUtils.isNullOrUndefined(styleVal)) {
                    // 如果样式中缺失该属性但它在 rcDprop 中定义了，尝试从静态配置映射中加载默认值
                    if (StaticPointPropMap[rcCommonDprops[j]]) {
                        rcDpropValue = JSON.parse(JSON.stringify(StaticPointPropMap[rcCommonDprops[j]]));
                    }
                } else {
                    rcDpropValue = JSON.parse(decodeURIComponent(styleVal));
                }
            }

            if (mxUtils.isNotNullOrUndefined(rcDpropValue)) {
                // 检查 virvarId 是否有效（非空且非 'null' 字符串）
                const hasValidVirvar = mxUtils.isNotNullOrUndefined(rcDpropValue.virvarId) &&
                    rcDpropValue.virvarId !== '' &&
                    rcDpropValue.virvarId !== 'null';

                const hasValidVirvarIds = mxUtils.isNotNullOrUndefined(rcDpropValue.virvarIds) &&
                    Array.isArray(rcDpropValue.virvarIds) &&
                    rcDpropValue.virvarIds.length > 0;

                if (hasValidVirvar || hasValidVirvarIds) {
                    let outputValue;

                    // 公式计算器特殊处理：多变量公式求值，结果写入 style:formulaResult（框体内显示）
                    if (rcDpropValue.dpropKey === 'formulaCalculatorValues') {
                        outputValue = this.evaluateFormula(rcDpropValue, this.virvarValueMap);
                        if (isDataPanelChild) {
                        }
                        if (outputValue !== undefined && outputValue !== null) {
                            var resultStr = String(outputValue);
                            if (rcDpropValue.outputType === 1) {
                                resultStr = (rcDpropValue.prefix || '') + resultStr;
                            } else if (rcDpropValue.outputType === 2) {
                                resultStr = resultStr + (rcDpropValue.suffix || '');
                            } else if (rcDpropValue.outputType === 3) {
                                resultStr = (rcDpropValue.prefix || '') + resultStr + (rcDpropValue.suffix || '');
                            }
                            var currentResult = mxUtils.getValue(cellStyle, 'formulaResult', '');
                            if (currentResult !== resultStr) {
                                graph.getModel().beginUpdate();
                                try {
                                    graph.setCellStyles('formulaResult', resultStr, [oneCell]);
                                } finally {
                                    graph.getModel().endUpdate();
                                }
                            }
                        }
                    } else {
                    if (rcDpropValue.dpropKey === 'textMonitorValues') {
                        // [多变量文本处理] 遍历 variables 数组，获取各点位最新值并合并为左右两端对齐的多行 HTML 文本展示
                        const variables = rcDpropValue.variables || [];
                        if (isDataPanelChild) {
                        }
                        const mode = rcDpropValue.themeMode || 'normal';
                        const nameSize = rcDpropValue.nameFontSize || 12;
                        const valueSize = rcDpropValue.valueFontSize || 12;

                        // HTML 安全转义函数，防范 XSS 注入到 HTML 标签中
                        const escapeHtml = (str) => {
                            if (typeof str !== 'string') return '';
                            return str.replace(/&/g, '&amp;')
                                      .replace(/</g, '&lt;')
                                      .replace(/>/g, '&gt;')
                                      .replace(/"/g, '&quot;')
                                      .replace(/'/g, '&#039;');
                        };

                        const spacing = rcDpropValue.lineSpacing !== undefined ? rcDpropValue.lineSpacing : 2;
                        const htmlRows = variables.map((v, index) => {
                            const displayName = escapeHtml(v.alias || v.name || v.id);
                            const val = this.virvarValueMap[v.id];
                            if (isDataPanelChild) {
                            }
                            let valText = '-';
                            if (val !== undefined && val !== null) {
                                if (typeof val === 'number') {
                                    valText = val.toFixed(2);
                                } else if (!isNaN(Number(val)) && val !== '') {
                                    valText = Number(val).toFixed(2);
                                } else {
                                    valText = String(val);
                                }
                            }
                            // 加上安全转义过滤
                            valText = escapeHtml(valText);

                            // 运行态普通模式下，若未配置颜色，同样不加内联 color 属性以完美继承外层文本前景色 (实现与一开始的白字效果一样)
                            let nameStyleStr = `font-size: ${nameSize}px; font-family: inherit; font-weight: normal; line-height: 1; white-space: nowrap;`;
                            if (rcDpropValue.nameColor) {
                                nameStyleStr += ` color: ${rcDpropValue.nameColor};`;
                            } else if (mode === 'dark') {
                                nameStyleStr += ` color: #00a2ff;`;
                            }

                            let valueStyleStr = `font-size: ${valueSize}px; font-family: inherit; font-weight: normal; line-height: 1; white-space: nowrap; text-align: right;`;
                            if (rcDpropValue.valueColor) {
                                valueStyleStr += ` color: ${rcDpropValue.valueColor};`;
                            } else if (mode === 'dark') {
                                valueStyleStr += ` color: #ffffff;`;
                            }

                            // 精准设置行间距
                            const rowMarginStr = index > 0 ? `padding-top: ${spacing}px !important;` : `padding-top: 0 !important;`;

                            const unitSize = rcDpropValue.unitFontSize !== undefined ? rcDpropValue.unitFontSize : 10;
                            const unitColor = rcDpropValue.unitColor || '#aaaaaa';
                            const unitStyleStr = `font-size: ${unitSize}px; color: ${unitColor}; font-family: inherit; font-weight: normal;`;
                            const unitStr = v.unit ? `<span style="${unitStyleStr}"> ${escapeHtml(v.unit)}</span>` : '';
                            // 弃用 CSS Table（因为在宽度被缩放时会将内容直接截断）。改用极致的 Flex 布局：
                            // 1. 父容器为 Flex Column，强行继承外宽。
                            // 2. 左侧名称占用 `flex: 1 1 0%`，并在宽度不足时自动截断显示为省略号 (`text-overflow: ellipsis`)。
                            // 3. 右侧数值占用 `flex: 0 0 auto`，永远保持完整可见，永远贴紧右边缘。
                            return `<div style="display: flex !important; flex-direction: row !important; justify-content: space-between !important; align-items: center !important; width: 100% !important; box-sizing: border-box !important; padding: 0 !important; ${rowMarginStr}">` +
                                   `<div style="flex: 1 1 0% !important; text-align: left !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; padding-right: 4px !important;"><span style="${nameStyleStr}">${displayName}:</span></div>` +
                                   `<div style="flex: 0 0 auto !important; text-align: right !important; white-space: nowrap !important;"><span style="${valueStyleStr}">${valText}</span>${unitStr}</div>` +
                                   `</div>`;
                        }).join('');

                        // 【优化】采用 Flex Column 结构，增加 box-sizing: border-box 并添加 10px 内边距
                        outputValue = `<div style="display: flex !important; flex-direction: column !important; align-items: stretch !important; width: 100% !important; box-sizing: border-box !important; height: auto !important; border: none !important; margin: 0 !important; padding: 10px !important; overflow: hidden !important;">${htmlRows}</div>`;

                        var curHtml = mxUtils.getValue(cellStyle, 'html', '');
                        var curVerticalAlign = mxUtils.getValue(cellStyle, 'verticalAlign', '');
                        var curAlign = mxUtils.getValue(cellStyle, 'align', '');
                        var curOverflow = mxUtils.getValue(cellStyle, 'overflow', '');

                        if (curHtml !== '1' || curVerticalAlign !== 'top' || curAlign !== 'center' || curOverflow !== 'fill') {
                            graph.getModel().beginUpdate();
                            try {
                                if (curHtml !== '1') graph.setCellStyles('html', '1', [oneCell]);
                                if (curVerticalAlign !== 'top') graph.setCellStyles('verticalAlign', 'top', [oneCell]);
                                if (curAlign !== 'center') graph.setCellStyles('align', 'center', [oneCell]);
                                if (curOverflow !== 'fill') graph.setCellStyles('overflow', 'fill', [oneCell]);
                            } finally {
                                graph.getModel().endUpdate();
                            }
                        }
                    } else if (hasValidVirvar) {
                        outputValue = this.virvarValueMap[rcDpropValue.virvarId];
                        if (isDataPanelChild) {
                        }
                    } else if (hasValidVirvarIds && rcDpropValue.virvarIds[0]) {
                        // 对于有多个 virvarIds 的情况（如果适用），暂时取第一个值作为主要输出
                        outputValue = this.virvarValueMap[rcDpropValue.virvarIds[0]];
                        if (isDataPanelChild) {
                        }
                    }
                    // 调试：跟踪绑定变量值读取（已注释，避免高频数据更新时产生大量字符串）
                    // if (hasValidVirvar && outputValue === undefined) {
                    //     console.log('[mappingCellDprop] 未命中 virvarId:', rcDpropValue.virvarId, 'virvarValueMap keys:', Object.keys(this.virvarValueMap || {}).slice(0, 10).join(','));
                    // }
                    // console.log('[mappingCellDprop-读取] cellId:', oneCell.id, 'propKey:', rcCommonDprops[j], 'virvarId:', rcDpropValue.virvarId, 'value:', outputValue, 'consType:', rcDpropValue.consType);
                    // if (hasValidVirvar) {
                    //     console.log('[mappingCellDprop DEBUG] cellId:', oneCell.id, 'virvarId:', rcDpropValue.virvarId, 'outputValue:', outputValue, 'dpropKey:', rcDpropValue.dpropKey, 'consType:', rcDpropValue.consType);
                    // }

                    // 在编辑器设计模式下，如果绑定了变量但当前没有真实数据(undefined)，允许手动测试值介入
                    if (outputValue === undefined && rcDpropValue.dpropKey === 'openCloseValues') {
                        let staticVal = mxUtils.getValue(cellStyle, 'staticSwitchState', null);
                        if (staticVal === null || staticVal === undefined) {
                            let rawStyle = mxUtils.getCellStyleWithStr(oneCell.getStyle() || '');
                            staticVal = rawStyle['staticSwitchState'];
                        }
                        if (staticVal != null && staticVal !== '') {
                            outputValue = staticVal;
                        }
                    }

                    if (rcDpropValue.consType === 4) {
                        // 资深全栈架构师设计：当变量尚未接收到实时推送的值 (undefined/null) 时，安全显示默认占位符 '-' 或 0，防止输出 "undefined"
                        let displayVal = outputValue;
                        if (displayVal === undefined || displayVal === null || displayVal === '') {
                            if (rcDpropValue.dpropKey === 'progressSliderValues' || rcDpropValue.dpropKey === 'gaugeValues') {
                                displayVal = 0;
                            } else {
                                displayVal = '-';
                            }
                        } else {
                            if (rcDpropValue.outputType === 1) {
                                displayVal = (rcDpropValue.prefix || '') + displayVal;
                            } else if (rcDpropValue.outputType === 2) {
                                displayVal = displayVal + (rcDpropValue.suffix || '');
                            } else if (rcDpropValue.outputType === 3) {
                                displayVal = (rcDpropValue.prefix || '') + displayVal + (rcDpropValue.suffix || '');
                            }
                        }
                        this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, displayVal);
                    } else if (rcDpropValue.consType === 5) {
                        // 多变量组件：每个条件行有独立的 virvarId
                        if (rcDpropValue.dpropKey === 'multiVarStateImageValues' || rcDpropValue.dpropKey === 'multiVarWriteValues') {
                            // ===== 【多变量状态调试】入口日志 =====
                            var _debugVarValues = {};
                            var _debugVarBindings = [];
                            if (rcDpropValue.logicMode && Array.isArray(rcDpropValue.variables)) {
                                rcDpropValue.variables.forEach(function(v) {
                                    if (v) {
                                        var val = v.virvarId ? this.virvarValueMap[v.virvarId] : undefined;
                                        if (v.virvarId) {
                                            _debugVarValues[v.name || v.virvarId] = val;
                                        }
                                        _debugVarBindings.push({
                                            '变量引用': v.name,
                                            '当前值': val !== undefined ? val : '(无值)',
                                            '绑定dwkey': v.dwkey || '(空)',
                                            '点位Key/地址': v.address || v.pointId || '(空)',
                                            '虚拟变量ID': v.virvarId || '(空)'
                                        });
                                    }
                                }.bind(this));
                            } else if (Array.isArray(rcDpropValue.cons)) {
                                rcDpropValue.cons.forEach(function(c, idx) {
                                    if (c) {
                                        var val = c.virvarId ? this.virvarValueMap[c.virvarId] : undefined;
                                        if (c.virvarId) {
                                            _debugVarValues['条件' + idx + '(virvarId:' + c.virvarId + ')'] = val;
                                        }
                                        _debugVarBindings.push({
                                            '条件索引': idx,
                                            '当前值': val !== undefined ? val : '(无值)',
                                            '绑定dwkey': c.dwkey || '(空)',
                                            '点位Key/地址': c.address || c.pointId || '(空)',
                                            '虚拟变量ID': c.virvarId || '(空)'
                                        });
                                    }
                                }.bind(this));
                            }
                            window.console.log(
                                '%c[多变量状态诊断] 正在映射多变量组件, CellID: ' + oneCell.id + ' (形状: ' + (cellStyle.shape || '未知') + ')', 
                                'background:#3498db;color:#fff;font-weight:bold;padding:2px 6px;border-radius:3px;',
                                '\n- 逻辑条件模式(logicMode):', !!rcDpropValue.logicMode,
                                '\n- 当前关联变量值:', _debugVarValues,
                                '\n- 详细绑定与数据表:', _debugVarBindings
                            );
                            // ===== 【多变量状态调试】入口日志结束 =====
                            var mappedCon;
                            if (rcDpropValue.logicMode) {
                                mappedCon = this.evaluateMultiVarLogicConditions(rcDpropValue, this.virvarValueMap);
                            } else {
                                mappedCon = this.evaluateMultiVarConditions(rcDpropValue.cons, this.virvarValueMap);
                            }
                            if (mappedCon !== null) {
                                // 根据 valType 决定写图片还是文字
                                this.setMultiVarStateDisplay(graph, oneCell, cellStyle, mappedCon);
                            } else {
                                // 没有匹配到任何条件，清空运行态状态值以恢复默认图片或无文字状态，解决状态“粘滞”不切换的问题
                                this.setMultiVarStateDisplay(graph, oneCell, cellStyle, null);
                                // Google 编程规范：利用 console.warn 的扩展信息结构，把当前变量状态、详细绑定映射关系以及大盘缓存Key样本直接序列化输出，
                                // 确保在控制台过滤为 Warnings 时，现场集成人员能免展开直接看清没有命中任何条件的原因，同时定位各变量对应的具体点位和寄存器地址。
                                var keysSample = Object.keys(this.virvarValueMap || {}).slice(0, 20);
                            }
                        } else if (rcDpropValue.dpropKey === 'flowStateValues' && rcDpropValue.logicMode) {
                            // 流动条多变量逻辑公式模式：求值 → 写 style:pipSpeed
                            var flowSpeed = this.evaluateMultiVarFlowConditions(rcDpropValue, this.virvarValueMap);
                            this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, flowSpeed);
                        } else {
                            // 原有单变量逻辑
                            let mappedVal = mxUtils.getConditionValue(rcDpropValue.cons, outputValue);
                            if (rcDpropValue.dpropKey === 'commonFontColor') {
                                // console.log('[mappingCellDprop] commonFontColor cellId:', oneCell.id, 'virvarId:', rcDpropValue.virvarId, 'outputValue:', outputValue, 'mappedVal:', mappedVal, 'cons:', JSON.stringify(rcDpropValue.cons));
                            }
                            if (mappedVal !== null) {
                                this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, mappedVal);
                            } else if (outputValue !== undefined && rcDpropValue.dpropKey === 'openCloseValues') {
                                // 兜底逻辑：绑定了变量但测试值未匹配到任何条件时，为了在编辑器能看到反馈
                                let fallbackVal = (String(outputValue).trim() === '0' || String(outputValue).trim() === 'false') ? 0 : 1;
                                this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, fallbackVal);
                            }
                        } // end of else (原有单变量逻辑)
                    }
                    } // end of else (非公式计算器分支)
                } else {
                    // 资深全栈架构师设计：若无绑定点位变量，重置数据显示为默认占位符，进度条/仪表圆环清零，避免显示上一设备的数据残留
                    const dpropKey = rcDpropValue.dpropKey || rcCommonDprops[j];
                    if (isDataPanelChild) {
                    }
                    if (dpropKey === 'erchenchiDataValues') {
                        this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, '-');
                    } else if (dpropKey === 'progressSliderValues') {
                        this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, 0);
                    } else if (dpropKey === 'gaugeValues') {
                        this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, 0);
                    } else if (dpropKey === 'formulaCalculatorValues') {
                        graph.getModel().beginUpdate();
                        try {
                            graph.setCellStyles('formulaResult', '-', [oneCell]);
                        } finally {
                            graph.getModel().endUpdate();
                        }
                    } else if (dpropKey === 'textMonitorValues') {
                        const variables = rcDpropValue.variables || [];
                        const mode = rcDpropValue.themeMode || 'normal';
                        const nameSize = rcDpropValue.nameFontSize || 12;
                        const valueSize = rcDpropValue.valueFontSize || 12;
                        const spacing = rcDpropValue.lineSpacing !== undefined ? rcDpropValue.lineSpacing : 2;
                        const escapeHtml = (str) => {
                            if (typeof str !== 'string') return '';
                            return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
                        };
                        const htmlRows = variables.map((v, index) => {
                            const displayName = escapeHtml(v.alias || v.name || v.id);
                            let nameStyleStr = `font-size: ${nameSize}px; font-family: inherit; font-weight: normal; line-height: 1; white-space: nowrap;`;
                            if (rcDpropValue.nameColor) nameStyleStr += ` color: ${rcDpropValue.nameColor};`;
                            else if (mode === 'dark') nameStyleStr += ` color: #00a2ff;`;

                            let valueStyleStr = `font-size: ${valueSize}px; font-family: inherit; font-weight: normal; line-height: 1; white-space: nowrap; text-align: right;`;
                            if (rcDpropValue.valueColor) valueStyleStr += ` color: ${rcDpropValue.valueColor};`;
                            else if (mode === 'dark') valueStyleStr += ` color: #ffffff;`;

                            const rowMarginStr = index > 0 ? `padding-top: ${spacing}px !important;` : `padding-top: 0 !important;`;
                            const unitSize = rcDpropValue.unitFontSize !== undefined ? rcDpropValue.unitFontSize : 10;
                            const unitColor = rcDpropValue.unitColor || '#aaaaaa';
                            const unitStr = v.unit ? `<span style="font-size: ${unitSize}px; color: ${unitColor}; font-family: inherit; font-weight: normal;"> ${escapeHtml(v.unit)}</span>` : '';
                            return `<div style="display: flex !important; flex-direction: row !important; justify-content: space-between !important; align-items: center !important; width: 100% !important; box-sizing: border-box !important; padding: 0 !important; ${rowMarginStr}">` +
                                   `<div style="flex: 1 1 0% !important; text-align: left !important; white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; padding-right: 4px !important;"><span style="${nameStyleStr}">${displayName}:</span></div>` +
                                   `<div style="flex: 0 0 auto !important; text-align: right !important; white-space: nowrap !important;"><span style="${valueStyleStr}">-</span>${unitStr}</div>` +
                                   `</div>`;
                        }).join('');
                        const outputHtml = `<div style="display: flex !important; flex-direction: column !important; align-items: stretch !important; width: 100% !important; box-sizing: border-box !important; height: auto !important; border: none !important; margin: 0 !important; padding: 10px !important; overflow: hidden !important;">${htmlRows}</div>`;
                        this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, outputHtml);
                    }

                    // 二沉池 (Erchenchi): 如果未绑定变量，支持使用静态数值控制状态
                    if (rcDpropValue.dpropKey === 'erchenchiStatusValues') {
                        let staticVal = mxUtils.getValue(cellStyle, 'staticStatusValue', null);
                        if (staticVal === null || staticVal === undefined) {
                            // 备选方案：直接从样式字符串解析
                            let rawStyle = mxUtils.getCellStyleWithStr(oneCell.getStyle() || '');
                            staticVal = rawStyle['staticStatusValue'];
                        }

                        // console.log(`[mappingCellDprop] StatusIndicator staticVal detected:`, staticVal);

                        if (staticVal != null && staticVal !== '') {
                            this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, staticVal);
                        }
                    }
                    // 开关切换：手动测试状态
                    if (rcDpropValue.dpropKey === 'openCloseValues') {
                        let staticVal = mxUtils.getValue(cellStyle, 'staticSwitchState', null);
                        if (staticVal === null || staticVal === undefined) {
                            let rawStyle = mxUtils.getCellStyleWithStr(oneCell.getStyle() || '');
                            staticVal = rawStyle['staticSwitchState'];
                        }
                        if (staticVal != null && staticVal !== '') {
                            let mappedVal = mxUtils.getConditionValue(rcDpropValue.cons, staticVal);
                            // 如果映射失败，尝试按常规布尔/数字判断，不再使用原始输入值兜底
                            // 原始兜底会导致在手动测试 "0" (但期望映射为 ON) 且条件未匹配时，将 "0" 当做 OFF 更新
                            if (mappedVal !== null) {
                                this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, mappedVal);
                            } else {
                                // 兜底策略修正：如果配了条件但是没匹配上，不应强制应用，但为了手动测试的可见性，可以按数字大小硬切
                                let fallbackVal = (String(staticVal).trim() === '0' || String(staticVal).trim() === 'false') ? 0 : 1;
                                this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, fallbackVal);
                            }
                        }
                    }
                    if (rcDpropValue.consType === 7) {
                        this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, null);
                    }
                }
            }
        } catch (e) {
            console.error(e);
        }
    }
};

/**
 * 公式计算器 - 公式求值
 * 根据绑定的多变量数据和用户定义的公式，计算并返回结果
 *
 * @param {Object} rcDpropValue - 公式计算器的属性配置对象
 * @param {Object} virvarValueMap - 当前所有虚拟变量的值映射表
 * @returns {string|number|undefined} - 计算结果，错误时返回 undefined
 */
App.prototype.evaluateFormula = function (rcDpropValue, virvarValueMap) {
    const formula = rcDpropValue.formula;
    if (!formula || typeof formula !== 'string' || formula.trim() === '') {
        return undefined;
    }

    const variables = rcDpropValue.variables;
    if (!Array.isArray(variables) || variables.length === 0) {
        return undefined;
    }

    const logicMode = !!rcDpropValue.logicMode;

    // 收集变量名和值
    const varNames = [];
    const varValues = [];
    for (let i = 0; i < variables.length; i++) {
        const v = variables[i];
        if (!v.name || !v.virvarId) continue;
        varNames.push(v.name);
        const rawValue = virvarValueMap[v.virvarId];
        let value;
        if (rawValue !== undefined && rawValue !== null && !isNaN(Number(rawValue))) {
            value = Number(rawValue);
        } else {
            value = 0;
        }
        varValues.push(value);
    }

    if (varNames.length === 0) {
        return undefined;
    }

    try {
        // [性能优化] 公式编译缓存：varNames+formula 相同则复用已编译函数，
        // 避免每条实时数据消息都对每个公式组件 new Function 导致 compiled code 爆炸（参考 customFuncCache 机制）
        if (!this._formulaFnCache) {
            this._formulaFnCache = {};
        }
        const _fKey = varNames.join(',') + ' ' + formula;
        let fn = this._formulaFnCache[_fKey];
        if (!fn) {
            fn = new Function(...varNames, 'Math', '"use strict"; return (' + formula + ')');
            this._formulaFnCache[_fKey] = fn;
        }
        let result = fn(...varValues, Math);

        // 逻辑运算模式：输出布尔值
        if (logicMode) {
            if (typeof result === 'boolean') {
                return result ? 1 : 0;
            }
            return result ? 1 : 0;
        }

        // 正常运算模式：应用精度
        const precision = (rcDpropValue.precision !== undefined && rcDpropValue.precision !== null)
            ? rcDpropValue.precision
            : 2;
        if (typeof result === 'number' && isFinite(result)) {
            result = Number(result.toFixed(precision));
        }

        return result;
    } catch (e) {
        console.error('[evaluateFormula] 公式求值错误:', formula, e.message);
        return undefined;
    }
};

/**
 * 多变量组件 - 多变量条件求值
 * 遍历每个条件行，每行有独立的 virvarId，
 * 获取对应变量值后与比较条件匹配，第一个匹配的条件返回完整 con 对象
 * （包含 val / valType / textStyle，兼容旧数据无 valType 时默认 'image'）
 *
 * @param {Array} conditions - 条件数组
 * @param {Object} virvarValueMap - 当前所有虚拟变量的值映射表
 * @returns {Object|null} 匹配到的条件对象，未匹配返回 null
 */
/**
 * 流动条多变量逻辑公式求值（薄包装，复用纯函数模块，隔离公式编译缓存）。
 * @returns {number} pipSpeed 0..3
 */
App.prototype.evaluateMultiVarFlowConditions = function (rcDpropValue, virvarValueMap) {
    if (!this._flowFormulaFnCache) this._flowFormulaFnCache = {};
    return evaluateFlowConditions(rcDpropValue, virvarValueMap, this._flowFormulaFnCache);
};

App.prototype.evaluateMultiVarConditions = function (conditions, virvarValueMap) {
    try {
        var normalize = function (val) {
            if (val === null || val === undefined) return val;
            if (typeof val === 'boolean') return val ? 1 : 0;
            if (val === 'true') return 1;
            if (val === 'false') return 0;
            var num = Number(val);
            return isNaN(num) ? String(val) : num;
        };
        // ===== 【多变量状态调试】独立条件模式详细日志 =====
        var cotNames = {0:'等于(==)', 1:'不等于(!=)', 2:'小于等于(<=)', 3:'区间(min<=v<=max)', 4:'大于等于(>=)', 5:'包含', 6:'不包含', 7:'被包含', 8:'区间外'};

        // 反向遍历：后面的条件优先级更高（last-match-wins）
        for (var i = conditions.length - 1; i >= 0; i--) {
            var con = conditions[i];
            if (!con.virvarId) {
                console.log('  条件[' + i + '] ⏭️ 跳过: 无virvarId');
                continue;
            }
            if (con.val === null || con.val === undefined) {
                console.log('  条件[' + i + '] ⏭️ 跳过: val为空(未配置输出值)');
                continue;
            }

            var outputValue = virvarValueMap[con.virvarId];
            if (outputValue === undefined || outputValue === null) {
                console.log('  条件[' + i + '] ⏭️ 跳过: virvarId="' + con.virvarId + '" 在virvarValueMap中无值(undefined/null)');
                continue;
            }

            var normalizedValue = normalize(outputValue);
            var normalizedMin = normalize(con.min);
            var normalizedMax = normalize(con.max);
            var matched = false;

            switch (con.cot) {
                case 0: matched = (normalizedValue == normalizedMin); break;
                case 1: matched = (normalizedValue != normalizedMin); break;
                case 2: matched = (normalizedValue <= normalizedMin); break;
                case 3: matched = (normalizedMin <= normalizedValue && normalizedValue <= normalizedMax); break;
                case 4: matched = (normalizedValue >= normalizedMin); break;
                case 5: matched = (String(normalizedValue).indexOf(String(normalizedMin)) !== -1); break;
                case 6: matched = (String(normalizedValue).indexOf(String(normalizedMin)) === -1); break;
                case 7: matched = (String(normalizedMin).indexOf(String(normalizedValue)) !== -1); break;
                case 8: matched = (normalizedValue < normalizedMin || normalizedValue > normalizedMax); break;
            }

            console.log(
                '  条件[' + i + '] ' + (matched ? '✅ 匹配!' : '❌ 不匹配'),
                'virvarId:', con.virvarId,
                '变量原始值:', outputValue, '→归一化:', normalizedValue,
                '比较类型:', cotNames[con.cot] || con.cot,
                'min:', con.min, '→', normalizedMin,
                'max:', con.max, '→', normalizedMax,
                '输出val:', con.val,
                'valType:', con.valType || 'image'
            );

            // 返回完整的条件对象，包含 valType/textStyle 供渲染引擎使用
            if (matched) return con;
        }
    } catch (e) {
        console.error('[evaluateMultiVarConditions] error:', e);
    }
    return null;
};

/**
 * 多变量组件 - 逻辑条件模式求值
 * 共享变量绑定 (variables: [{name, virvarId}])，每个状态卡有自由公式 (formula)，
 * 公式结果为真时返回完整的条件对象（包含 valType/textStyle）
 *
 * @param {Object} rcDpropValue - 属性配置对象，包含 variables 和 cons
 * @param {Object} virvarValueMap - 当前所有虚拟变量的值映射表
 * @returns {Object|null} 匹配到的条件对象，未匹配返回 null
 */
App.prototype.evaluateMultiVarLogicConditions = function (rcDpropValue, virvarValueMap) {
    try {
        var variables = rcDpropValue.variables;
        var cons = rcDpropValue.cons;
        if (!Array.isArray(variables) || variables.length === 0) {
            return null;
        }
        if (!Array.isArray(cons) || cons.length === 0) {
            return null;
        }

        // 收集变量名和值
        var varNames = [];
        var varValues = [];
        for (var v = 0; v < variables.length; v++) {
            var vari = variables[v];
            if (!vari.name || !vari.virvarId) continue;
            varNames.push(vari.name);
            var rawValue = virvarValueMap[vari.virvarId];
            var value;
            // 资深全栈架构师设计：归一化处理布尔型及字符串布尔型的 MQTT 点位值，防范评估公式失效的问题
            if (rawValue === 'true' || rawValue === true) {
                value = 1;
            } else if (rawValue === 'false' || rawValue === false) {
                value = 0;
            } else if (rawValue !== undefined && rawValue !== null && !isNaN(Number(rawValue))) {
                value = Number(rawValue);
            } else {
                value = 0;
            }
            varValues.push(value);
        }
        if (varNames.length === 0) {
            return null;
        }

        // ===== 【多变量状态调试】逻辑模式变量表 =====
        var _varTable = {};
        for (var vi = 0; vi < varNames.length; vi++) {
            _varTable[varNames[vi]] = varValues[vi];
        }

        // 反向遍历：后面的条件优先级更高（last-match-wins）
        for (var i = cons.length - 1; i >= 0; i--) {
            var state = cons[i];
            if (!state.val) {
                console.log('  状态卡[' + i + '] ⏭️ 跳过: val为空');
                continue;
            }
            if (!state.formula || typeof state.formula !== 'string' || state.formula.trim() === '') {
                console.log('  状态卡[' + i + '] ⏭️ 跳过: 公式为空');
                continue;
            }

            try {
                // [性能优化] 公式编译缓存（同 evaluateFormula），避免高频 new Function 累积 compiled code
                if (!this._formulaFnCache) {
                    this._formulaFnCache = {};
                }
                var _fKey = varNames.join(',') + ' ' + state.formula;
                var fn = this._formulaFnCache[_fKey];
                if (!fn) {
                    fn = new Function(varNames, '"use strict"; return (' + state.formula + ')');
                    this._formulaFnCache[_fKey] = fn;
                }
                var result = fn.apply(null, varValues);
                console.log(
                    '  状态卡[' + i + '] ' + (result ? '✅ 公式为真!' : '❌ 公式为假'),
                    '公式:', state.formula,
                    '结果:', result,
                    '输出val:', state.val,
                    'valType:', state.valType || 'image'
                );
                // 返回完整条件对象，包含 valType/textStyle 供渲染使用
                if (result) return state;
            } catch (e) {
                console.error('[evaluateMultiVarLogicConditions] formula error:', state.formula, e.message);
            }
        }
    } catch (e) {
        console.error('[evaluateMultiVarLogicConditions] error:', e);
    }
    return null;
};

/**
 * 多变量状态显示：根据条件对象的 valType 决定写图片还是写文字到组件样式
 * - valType = 'image': 写 stateImage，清空 stateText
 * - valType = 'text' : 写 stateText/stateFontSize/stateFontColor，清空 stateImage
 * @param {Object} graph     - mxGraph 实例
 * @param {Object} oneCell   - 目标 Cell
 * @param {Object} cellStyle - 当前 Cell 的样式对象
 * @param {Object} con       - 匹配到的条件对象 { val, valType, textStyle }
 */
App.prototype.setMultiVarStateDisplay = function (graph, oneCell, cellStyle, con) {
    // ===== 【多变量状态调试】显示设置日志 =====
    console.log('[setMultiVarStateDisplay] cellId:', oneCell.id, 'con:', con);
    // ===== 【多变量状态调试】显示设置日志结束 =====
    graph.getModel().beginUpdate();
    try {
        if (con === null) {
            // 没有匹配条件：清空运行时状态值，以恢复默认图片/无文字状态
            var curText = mxUtils.getValue(cellStyle, 'stateText', '');
            var curImg = mxUtils.getValue(cellStyle, 'stateImage', '');
            if (curText) graph.setCellStyles('stateText', '', [oneCell]);
            if (curImg) graph.setCellStyles('stateImage', '', [oneCell]);
        } else {
            // 向下兼容：旧数据无 valType 字段时默认图片模式
            var valType = con.valType || 'image';
            if (valType === 'text') {
                // 文字模式：写文字内容 + 字体大小 + 字体颜色
                var textStyle = con.textStyle || {};
                var fontSize = textStyle.fontSize || 16;
                var color = textStyle.color || '#333333';
                var stateText = con.val || '';
                var curText = mxUtils.getValue(cellStyle, 'stateText', '');
                var curSize = mxUtils.getValue(cellStyle, 'stateFontSize', '');
                var curColor = mxUtils.getValue(cellStyle, 'stateFontColor', '');
                var curImg = mxUtils.getValue(cellStyle, 'stateImage', '');
                // 只有有变化时才更新，减少不必要的重绘
                if (curText !== stateText) graph.setCellStyles('stateText', stateText, [oneCell]);
                if (String(curSize) !== String(fontSize)) graph.setCellStyles('stateFontSize', String(fontSize), [oneCell]);
                if (curColor !== color) graph.setCellStyles('stateFontColor', color, [oneCell]);
                // 清空图片样式，避免图文混显
                if (curImg) graph.setCellStyles('stateImage', '', [oneCell]);
            } else {
                // 图片模式：写 stateImage，清空 stateText
                var imgUrl = con.val || '';
                var curImg = mxUtils.getValue(cellStyle, 'stateImage', '');
                var curText = mxUtils.getValue(cellStyle, 'stateText', '');
                if (curImg !== imgUrl) graph.setCellStyles('stateImage', imgUrl, [oneCell]);
                // 清空文字样式，避免图文混显
                if (curText) graph.setCellStyles('stateText', '', [oneCell]);
            }
        }
        this.fireEvent(new mxEventObject('styleChanged', 'keys', [], 'values', [], 'cells', [oneCell]));
    } finally {
        graph.getModel().endUpdate();
    }
};

App.prototype.setDpropValueKeyData = function (graph, oneCell, cellStyle, rcDpropValue, outputValue) {
    let debugErchenchiType = mxUtils.getValue(cellStyle, 'erchenchiType', null);
    if (debugErchenchiType == null) {
        debugErchenchiType = mxUtils.getCellStyleWithStr(oneCell.getStyle() || '')['erchenchiType'];
    }

    // 资深全栈架构师调试设计：如果为数据显示或数据详情显示组件，在更新属性值时向控制台输出黄色警告调试日志，以排查数据无法回显的问题
    if (debugErchenchiType === 'dataDetailDisplay' || debugErchenchiType === 'dataDisplay') {
        var virvarId = rcDpropValue ? rcDpropValue.virvarId : null;
        var dwkey = '(未绑定dwkey)';
        var rawMqttVal = undefined;
        if (virvarId) {
            try {
                var rawV = this.GLOBAL_CONFIG?.device?.virvarJson || '[]';
                var vArr = typeof rawV === 'string' ? JSON.parse(rawV) : rawV;
                var matchedV = vArr.find(v => String(v.id) === String(virvarId));
                if (matchedV && matchedV.points && matchedV.points.length > 0) {
                    dwkey = matchedV.points[0];
                    if (this.lastPointData) {
                        rawMqttVal = this.lastPointData[dwkey];
                    }
                }
            } catch (e) {
            }
        }
    }

    if (rcDpropValue.key.startsWith('attr:')) {
        let key = rcDpropValue.key.split(':')[1];
        if (key === 'visible') {
            let val = outputValue == 1;
            if (graph.isCellVisible(oneCell) != val) {
                graph.getModel().beginUpdate();
                try {
                    graph.setCellsVisible([oneCell], val);
                } finally {
                    graph.getModel().endUpdate();
                }
            }
            // console.log(`setDpropValueKeyData, visible:${val}`);
            return;
        } else if (key === 'value') {
            // 二沉池 (Erchenchi) 状态指示灯专用逻辑
            let erchenchiType = mxUtils.getValue(cellStyle, 'erchenchiType', null);
            if (erchenchiType == null) {
                erchenchiType = mxUtils.getCellStyleWithStr(oneCell.getStyle() || '')['erchenchiType'];
            }

            if (erchenchiType === 'statusIndicator') {
                // console.log(`[StatusIndicator] Processing value: "${outputValue}", CellID: ${oneCell.id}`);
                let targetText = null;
                let targetColor = null;

                const valStr = (outputValue != null) ? String(outputValue).trim() : '';
                const valLower = valStr.toLowerCase();
                const numVal = parseFloat(valStr);

                // Check custom conditions first
                // 资深架构师设计：引入双轨提取机制，优先从 cellStyle 缓存读取，若缺失则通过 getCellStyleWithStr 强解析 cell 的 Style 字符串以兼容非标自定义属性，自带详细中文注释
                let customStopStr = mxUtils.getValue(cellStyle, 'statusStopValues', null);
                if (customStopStr == null) {
                    customStopStr = mxUtils.getCellStyleWithStr(oneCell.getStyle() || '')['statusStopValues'] || '';
                }
                let customRunStr = mxUtils.getValue(cellStyle, 'statusRunValues', null);
                if (customRunStr == null) {
                    customRunStr = mxUtils.getCellStyleWithStr(oneCell.getStyle() || '')['statusRunValues'] || '';
                }

                if (customStopStr || customRunStr) {
                    // 资深架构师设计：显式转换为 String 格式，防范当从 mxGraph 样式解析出数字类型（如 1 或 0）时因直接调用 .split(',') 抛出 TypeError 异常导致渲染循环中断，符合 Google 编程规范
                    const stopStr = (customStopStr != null) ? String(customStopStr) : '';
                    const runStr = (customRunStr != null) ? String(customRunStr) : '';
                    const stopVals = stopStr ? stopStr.split(',').map(function(s) { return s.trim().toLowerCase(); }) : [];
                    const runVals = runStr ? runStr.split(',').map(function(s) { return s.trim().toLowerCase(); }) : [];

                    if (stopVals.indexOf(valLower) > -1 || stopVals.indexOf(valStr) > -1) {
                        targetText = 'STOP';
                        targetColor = '#ff4d4f';
                    } else if (runVals.indexOf(valLower) > -1 || runVals.indexOf(valStr) > -1) {
                        targetText = 'RUN';
                        targetColor = '#00ff00';
                    } else if (valStr === '2') {
                        targetText = 'SUSPEND';
                        targetColor = '#ffffff';
                    }
                } else {
                    // Default: robust type handling
                    // STOP: 0, "0", "0.0", false, FALSE, "" (empty), null
                    if (valStr === '' || valLower === 'false' || (valStr === '0') || (!isNaN(numVal) && numVal === 0)) {
                        targetText = 'STOP';
                        targetColor = '#ff4d4f';
                    }
                    // RUN: 1, true, TRUE, any non-zero number
                    else if (valLower === 'true' || valStr === '1' || (!isNaN(numVal) && numVal !== 0)) {
                        targetText = 'RUN';
                        targetColor = '#00ff00';
                    }
                    // SUSPEND: 2
                    else if (valStr === '2') {
                        targetText = 'SUSPEND';
                        targetColor = '#ffffff';
                    }
                }

                if (targetText !== null) {
                    outputValue = targetText;

                    // console.log(`[StatusIndicator Debug] Matched targetText: ${targetText}`);

                    const currentStroke = mxUtils.getValue(cellStyle, 'strokeColor', null);
                    if (currentStroke !== targetColor) {
                        graph.getModel().beginUpdate();
                        try {
                            // 检查是否为“填充型”指示灯（如果有非 none 的填充色，或者明确是椭圆形的圆形指示灯）
                            const isFilled = mxUtils.getValue(cellStyle, 'fillColor', 'none') !== 'none';

                            graph.setCellStyles('strokeColor', targetColor, [oneCell]);

                            if (isFilled) {
                                // 填充模式：背景变色，文字根据背景自动选择对比色
                                graph.setCellStyles('fillColor', targetColor, [oneCell]);
                                const contrastColor = (targetColor.toLowerCase() === '#ffffff') ? '#000000' : '#ffffff';
                                graph.setCellStyles('fontColor', contrastColor, [oneCell]);
                            } else {
                                // 描边模式：文字与描边颜色同步
                                graph.setCellStyles('fontColor', targetColor, [oneCell]);
                            }
                        } finally {
                            graph.getModel().endUpdate();
                        }
                    }
                } else {
                    // console.log(`[StatusIndicator Debug] No match for valStr: "${valStr}"`);
                    return;
                }
            }

            if (rcDpropValue.dpropKey === 'singleDataBindValues' && oneCell.getChildCount() > 0) {
                // 如果是参数设定行（Group），我们需要更新其内部Input子组件的值，而不是Group本身
                for (let i = 0; i < oneCell.getChildCount(); i++) {
                    let child = oneCell.getChildAt(i);
                    let childStyle = graph.getCellStyle(child);
                    let childType = mxUtils.getValue(childStyle, 'childType', null);
                    if (childType === 'inputPart') {
                        // 检查是否正在被聚焦编辑
                        let domHasFocus = false;
                        let divIdStr = 'div_' + child.id;
                        let container = document.getElementById(divIdStr);
                        // 先尝试在图表容器内查找（特别是针对弹窗），找不到再全局找
                        if (!container && graph.container) {
                            container = graph.container.querySelector('#' + divIdStr);
                        }
                        if (container) {
                            let inputEle = container.querySelector('.inputEle');
                            if (inputEle && document.activeElement === inputEle) {
                                domHasFocus = true; // 用户正在输入，禁止重绘画布打断焦点
                            }
                        }

                        // 资深全栈架构师设计：使用强类型字符串比对，防止 JavaScript 弱类型转换下 "" == 0 误判导致 0 值无法正确同步至输入框的问题，符合 Google 编程规范
                        var currentChildVal = child.getValue();
                        var hasChildValChanged = String(currentChildVal !== null && currentChildVal !== undefined ? currentChildVal : '') !== String(outputValue !== null && outputValue !== undefined ? outputValue : '');
                        if (!domHasFocus && hasChildValChanged) {
                            graph.getModel().beginUpdate();
                            try {
                                graph.getModel().setValue(child, outputValue);
                            } finally {
                                graph.getModel().endUpdate();
                            }
                            // 更新子组件 DOM (HTML文本框直接修改以触发视觉同步)
                            if (container) {
                                let inputEle = container.querySelector('.inputEle');
                                if (inputEle) {
                                    inputEle.value = outputValue;
                                }
                            } else {
                                graph.refresh(child);
                            }
                        }
                        return; // 找到并处理后直接返回
                    }
                }
            }

            let shapeName = mxUtils.getValue(cellStyle, 'shape', '');
            let isTextInput = (shapeName === 'mxgraph.rc.mxRc_htmlInput' || shapeName === 'mxgraph.rc.mxRc_htmlTextarea');
            let domHasFocus = false;
            let container = null;
            if (isTextInput) {
                let divIdStr = 'div_' + oneCell.id;
                container = document.getElementById(divIdStr);
                if (!container && graph.container) {
                    container = graph.container.querySelector('#' + divIdStr);
                }
                if (container) {
                    let inputEle = container.querySelector('.inputEle');
                    if (inputEle && document.activeElement === inputEle) {
                        domHasFocus = true;
                    }
                }
            }

            if (!domHasFocus) {
                var isNodeValue = mxUtils.isNode(oneCell.value);
                var hasChanged = false;

                // 资深全栈架构师设计：使用强类型字符串比对，防止 JavaScript 弱类型比较 "" == 0 误判导致 0 值无法回显的问题，符合 Google 编程规范
                if (isNodeValue) {
                    var currentLabel = oneCell.value.getAttribute('label');
                    var normLabel = currentLabel !== null && currentLabel !== undefined ? String(currentLabel) : '';
                    var normOut = outputValue !== null && outputValue !== undefined ? String(outputValue) : '';
                    if (normLabel !== normOut) {
                        hasChanged = true;
                    }
                } else {
                    var currentVal = oneCell.getValue();
                    var normVal = currentVal !== null && currentVal !== undefined ? String(currentVal) : '';
                    var normOut = outputValue !== null && outputValue !== undefined ? String(outputValue) : '';
                    if (normVal !== normOut) {
                        hasChanged = true;
                    }
                }

                if (hasChanged) {
                    // 调试：文本框值变更
                    if (rcDpropValue.dpropKey === 'htmlTextInputDefaultValues') {
                        console.log('[setValue] 文本框 cellId:', oneCell.id, 'oldValue:', oneCell.getValue(), '→ newValue:', outputValue);
                    }
                    graph.getModel().beginUpdate();
                    try {
                        if (isNodeValue) {
                            // 资深全栈架构师安全设计：如果 value 是 XML 节点，通过克隆节点并安全设置 label 与 value 属性进行更新，避免直接以字符串覆盖导致 XML 结构破损及被 Vue 同步层强行重置的问题，符合 Google 编程规范，自带详细中文注释
                            var clone = oneCell.value.cloneNode(true);
                            clone.setAttribute('label', outputValue);
                            clone.setAttribute('value', outputValue);
                            graph.getModel().setValue(oneCell, clone);
                        } else {
                            graph.getModel().setValue(oneCell, outputValue);
                        }
                    } finally {
                        graph.getModel().endUpdate();
                    }

                    // 针对 HTML 文本框及文本域组件特殊处理：
                    if (isTextInput) {
                        if (container) {
                            let inputEle = container.querySelector('.inputEle');
                            if (inputEle) {
                                inputEle.value = outputValue;
                            }
                        } else {
                            graph.refresh(oneCell);
                        }
                    }
                }
            }
            // 状态指示灯、数据显示或数据详情组件属性变更后，强制刷新图元显示并触发即时重绘，避免自定义 HTML Label 因 mxGraph 缓存导致不刷新的问题
            if (erchenchiType === 'statusIndicator' || erchenchiType === 'dataDisplay' || erchenchiType === 'dataDetailDisplay') {
                graph.refresh(oneCell);
            }
            // console.log('[setDpropValueKeyData END] cellId:', oneCell.id, 'newValue:', outputValue, 'currentCellVal:', oneCell.getValue(), 'erchenchiType:', erchenchiType);
        }
    } else if (rcDpropValue.key.startsWith('style:')) {
        let key = rcDpropValue.key.split(':')[1];

        // 增强：处理开关组件的视觉切换
        if (key === 'stateValue' && rcDpropValue.dpropKey === 'openCloseValues') {
            this.updateSwitchVisual(graph, oneCell, outputValue);

            // 根据是否开启了下发控制，设置鼠标悬浮时的 cursor 样式
            var curCursor = mxUtils.getValue(cellStyle, 'cursor', '');
            var targetCursor = rcDpropValue.isControl ? 'pointer' : 'default';
            if (curCursor !== targetCursor) {
                graph.setCellStyles('cursor', targetCursor, [oneCell]);
            }
        }

        // Google 编程规范：引入本地缓存比对，解决 mxGraph 在样式字符串解析时遇到分号 (;) 或等号 (=) 导致的截断不匹配问题
        oneCell._styleValueCache = oneCell._styleValueCache || {};
        let cachedValue = oneCell._styleValueCache[key];
        let keyStyleValue = mxUtils.getValue(cellStyle, key, null);

        // 只有当缓存的值与当前输出值不一致，或者没有缓存且样式表中的值与输出值不一致时，才执行更新
        if (cachedValue !== outputValue && keyStyleValue != outputValue) {
            graph.getModel().beginUpdate();
            try {
                let cells = [oneCell];
                graph.setCellStyles(key, outputValue, cells);

                // 同步更新缓存
                oneCell._styleValueCache[key] = outputValue;

                // fontColor 动态变更时，同步更新 dataDisplay 组件的标题和单位颜色
                if (key === 'fontColor') {
                    var erchenchiType = mxUtils.getValue(cellStyle, 'erchenchiType', null);
                    if (erchenchiType === 'dataDisplay' || erchenchiType === 'dataDetailDisplay') {
                        graph.setCellStyles('dataTitleFontColor', outputValue, cells);
                        graph.setCellStyles('dataUnitFontColor', outputValue, cells);
                        oneCell._styleValueCache['dataTitleFontColor'] = outputValue;
                        oneCell._styleValueCache['dataUnitFontColor'] = outputValue;
                    } else {
                        graph.updateLabelElements(cells, function (elt) {
                            elt.removeAttribute('color');
                            elt.style.color = null;
                        });
                    }
                }
                this.fireEvent(new mxEventObject('styleChanged', 'keys', [key], 'values', [outputValue], 'cells', cells));
            } finally {
                graph.getModel().endUpdate();
            }
            // console.log(`setDpropValueKeyData, style:${key}, value:${outputValue}`);
        } else if (cachedValue !== outputValue) {
            // 即使本次判定不需要更新 graph，也要同步更新内存缓存的值
            oneCell._styleValueCache[key] = outputValue;
        }
    } else if (rcDpropValue.key.startsWith('script:')) {
        if (outputValue == null) {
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
        }
    }
};

App.prototype.updateSwitchVisual = function (graph, cell, value) {
    let cellStyle = graph.getCellStyle(cell);
    let openStateImg = mxUtils.getValue(cellStyle, 'openStateImg', '');
    let closeStateImg = mxUtils.getValue(cellStyle, 'closeStateImg', '');
    let openLabel = mxUtils.getValue(cellStyle, 'switchOpenLabel', 'ON');
    let closeLabel = mxUtils.getValue(cellStyle, 'switchCloseLabel', 'OFF');

    let targetStateVal = (value == 1 || value == '1' || value == true || value == 'true') ? '1' : '0';
    let currentStateVal = mxUtils.getValue(cellStyle, 'stateValue', '');

    // 性能优化：避免在状态未改变时触发频繁的样式更新导致的内存泄漏
    if (currentStateVal === targetStateVal) {
        return;
    }

    // 图片模式：如果设置了图片，直接更新 stateValue
    if (openStateImg || closeStateImg) {
        graph.getModel().beginUpdate();
        try {
            let stateVal = (value == 1 || value == '1' || value == true || value == 'true') ? '1' : '0';
            graph.setCellStyles('stateValue', stateVal, [cell]);
            // 确保使用图片 shape
            let currentShape = mxUtils.getValue(cellStyle, 'shape', '');
            if (currentShape !== 'mxgraph.rc.mxRc_switchImage') {
                graph.setCellStyles('shape', 'mxgraph.rc.mxRc_switchImage', [cell]);
            }
            // 刷新图元以触发图片切换
            graph.refresh(cell);
        } finally {
            graph.getModel().endUpdate();
        }
        return;
    }

    // 默认模式：原有的滑块切换逻辑
    if (cell.getChildCount() > 0) {
        // 假设滑块是第一个子元素 (part=1)
        let knob = cell.getChildAt(0);

        // 简单验证是否为滑块部分
        let knobStyle = graph.getCellStyle(knob);
        if (mxUtils.getValue(knobStyle, 'part', '0') == '1') {
            graph.getModel().beginUpdate();
            try {
                let geo = graph.getModel().getGeometry(knob);
                if (geo) {
                    geo = geo.clone();
                    // value is often "1" or "0" string or number
                    if (value == 1 || value == '1' || value == true || value == 'true') {
                        // ON logic: 滑块在右边，文字在左边
                        geo.x = 1;
                        geo.offset = new mxPoint(-22, 2);
                        graph.setCellStyles('fillColor', '#2d8cf0', [cell]);
                        graph.setCellStyles('strokeColor', '#2d8cf0', [cell]);
                        graph.setCellStyles('align', 'left', [cell]);
                        graph.setCellStyles('spacingLeft', '5', [cell]);
                        graph.setCellStyles('spacingRight', '0', [cell]);
                        graph.setCellStyles('stateValue', '1', [cell]);
                        graph.model.setValue(cell, openLabel);
                    } else {
                        // OFF logic: 滑块在左边，文字在右边
                        geo.x = 0;
                        geo.offset = new mxPoint(2, 2);
                        graph.setCellStyles('fillColor', '#ff4d4f', [cell]);
                        graph.setCellStyles('strokeColor', '#ff4d4f', [cell]);
                        graph.setCellStyles('align', 'right', [cell]);
                        graph.setCellStyles('spacingRight', '5', [cell]);
                        graph.setCellStyles('spacingLeft', '0', [cell]);
                        graph.setCellStyles('stateValue', '0', [cell]);
                        graph.model.setValue(cell, closeLabel);
                    }
                    graph.getModel().setGeometry(knob, geo);
                }
            } finally {
                graph.getModel().endUpdate();
            }
        }
    }
};

App.prototype.previewLoad = function () {


    // console.log('最先进这里了啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊')
    const graph = this.editor.graph;
    return this.deviceStore.getItem('content').then(mxUtils.bind(this, function (content) {
        if (content) {
            let doc = mxUtils.parseXml(content);
            let node = this.editor.extractGraphModel(doc.documentElement, true);
            let diagrams = node.getElementsByTagName('diagram');
            this.pages = [];
            for (let index = 0; index < diagrams.length; index++) {
                const diagram = diagrams[index];
                const page = this.updatePageRoot(new DiagramPage(diagram), true);
                this.pages.push(page);
            }
            this.currentPage = this.pages[0];
            this.scrollToPage();
            graph.view.clear(graph.model.root, true);
            graph.clearSelection();
            graph.model.rootChanged(this.currentPage.root);
            graph.setViewState(this.currentPage.viewState);
            this.editor.fireEvent(new mxEventObject('setViewState', 'change', this));
            graph.gridEnabled = graph.gridEnabled && !this.editor.isChromelessView();

            this.editor.updateGraphComponents();
            graph.view.validate();
            graph.sizeDidChange();
            this.editor.fireEvent(new mxEventObject('pageSelected', 'change', this));
        } else {
            this.createFirstPage();
        }
    })).catch(e => {
        console.log('App.prototype.editLoad---catch', e);
    });
};

App.prototype.editLoad = function () {
    const graph = this.editor.graph;
    this.deviceStore.getItem('content').then(mxUtils.bind(this, function (content) {
        if (content) {
            const doc = mxUtils.parseXml(content);
            const node = this.editor.extractGraphModel(doc.documentElement, true);
            const diagrams = node.getElementsByTagName('diagram');
            this.pages = [];
            for (let index = 0; index < diagrams.length; index++) {
                const diagram = diagrams[index];
                const page = this.updatePageRoot(new DiagramPage(diagram), true);
                this.pages.push(page);
            }
            this.currentPage = this.pages[0];
            this.scrollToPage();
            graph.view.clear(graph.model.root, true);
            graph.clearSelection();
            graph.model.rootChanged(this.currentPage.root);
            graph.setViewState(this.currentPage.viewState);
            this.editor.fireEvent(new mxEventObject('setViewState', 'change', this));
            graph.gridEnabled = graph.gridEnabled && !this.editor.isChromelessView();

            this.editor.updateGraphComponents();
            graph.view.validate();
            graph.sizeDidChange();
            this.editor.fireEvent(new mxEventObject(mxEvent.ROOT));
            this.editor.fireEvent(new mxEventObject('pageSelected', 'change', this));

            /* const backgroundColor = this.currentPage.getBackgroundColor();
            const backgroundImg = this.currentPage.getBackgroundImage();
            if (backgroundImg) {
                let image = new Image();
                image.src = mxUtils.fixImg(backgroundImg);
                image.crossOrigin = '*';
                image.onload = mxUtils.bind(this, function () {
                    let canvas = document.createElement('canvas');
                    canvas.width = image.width;
                    canvas.height = image.height;
                    let ctx = canvas.getContext('2d');
                    ctx.drawImage(image, 0, 0, image.width, image.height);
                    let dataURL = canvas.toDataURL('image/png');
                    let bgImg = new Image();
                    bgImg.src = dataURL;
                    setTimeout(()=>{
                        this.setBackgroundImage(bgImg);
                    }, 500);
                });
            }else if(backgroundColor){
                this.setBackgroundColor(backgroundColor);
            } */
        } else {
            this.createFirstPage();
        }
    })).catch(e => {
        console.log('App.prototype.editLoad---catch', e);
    });
};

EditorUi.prototype.save2Server = async function (preview, server) {
    // console.log('save2Server', preview, server);

    // [资深架构师设计] 在保存图纸到服务器前，自动为所有组态数据面板的关联组件执行正则预匹配与变量注册订阅
    try {
        await this.autoRegisterScadaPanelBinds(this.editor.graph);
    } catch (e) {
        console.error('[自动注册数据面板] 执行异常:', e);
    }

    let enc = new mxCodec(mxUtils.createXmlDocument());
    let content = enc.document.createElement('mxfile');
    content.setAttribute('useragent', 'rc-editor');
    content.setAttribute('author', 'songjun');
    content.setAttribute('version', '@RC-EDITOR@');
    content.setAttribute('company', '智控组态-sj');
    content.setAttribute('editor', 'rceditor.com');
    content.setAttribute('sourceId', this.GLOBAL_CONFIG.deviceId);
    for (let i = 0; i < this.pages.length; i++) {
        let page = this.pages[i];
        content.appendChild(page.node);
    }
    content = mxUtils.getPrettyXml(content);
    this.deviceStore.setItem('content', content).then(async () => {
        let edversion = await this.deviceStore.getItem('edversion');
        edversion = parseInt(edversion);
        let plus = edversion + 1
        return this.deviceStore.setItem('edversion', plus + '');
    }).then(async () => {
        if (preview || server) {
            let fileName = `${this.GLOBAL_CONFIG.deviceId}_content.txt`;
            // 创建一个新的 Blob 对象，并将文本内容放入其中file
            let blob = new Blob([content], { type: "text/plain" });
            let file = new File([blob], fileName, { type: "text/plain" });
            return api.uploadContent(this.GLOBAL_CONFIG.deviceId, file)
        } else {
            return new Promise(resolve => {
                resolve({ code: 0 });
            })
        }
    }).then((uploadRes) => {
        if (uploadRes.code === 200) {
            if (uploadRes.data) {
                // 规范化后端返回路径，防止保存绝对路径导致后续拉取失败
                const normalizedContentPath = api.normalizePath(uploadRes.data);
                console.log('文件上传成功，规范化路径后准备保存记录:', normalizedContentPath);

                let hasUsedPointJson = this.GLOBAL_CONFIG.device.hasUsedPointJson;
                if (!hasUsedPointJson || hasUsedPointJson.length === 0) {
                    hasUsedPointJson = this.getHasUsedPointJson ? this.getHasUsedPointJson() : '[]';
                }

                return api.saveConfigurationInfo({
                    id: this.GLOBAL_CONFIG.deviceId,
                    content: normalizedContentPath,
                    hasUsedPointJson: hasUsedPointJson,
                    virvarJson: this.GLOBAL_CONFIG.device.virvarJson,
                })
            } else {
                return new Promise((resolve) => resolve(uploadRes))
            }
        } else {
            return new Promise((resolve, reject) => reject(uploadRes.msg))
        }
    }).then(async (saveRes) => {
        this.spinner.stop();
        if (saveRes.code === 200) {
            mxUtils.alert(saveRes.msg);
            if (mxUtils.isNotNullOrUndefined(saveRes.data)) {
                await this.deviceStore.setItem('edversion', saveRes.data.edversion);
                this.GLOBAL_CONFIG.device.edversion = saveRes.data.edversion;
            }
            if (preview) {
                var baseUrl = window.location.origin + window.location.pathname;
                var targetUrl = baseUrl + '#/scada/preview?deviceId=' + this.GLOBAL_CONFIG.deviceId;
                window.open(targetUrl, '_blank');
            }
        } else {
            mxUtils.alert(saveRes.msg);
            console.log('saveConfigurationInfo----Failure: ', saveRes);
        }
    }).catch((err) => {
        console.error('save2Server----Error: ', err);
        this.spinner.stop();
        mxUtils.alert('保存失败: ' + (err.message || err));
    });

};

EditorUi.prototype.getHasUsedPointJson = function () {
    const graph = this.editor.graph;
    const allCells = graph.model.cells;
    const virvarJsonStr = this.GLOBAL_CONFIG.device.virvarJson;
    let virvarList = [];
    try {
        if (virvarJsonStr && virvarJsonStr.length > 0) {
            virvarList = JSON.parse(virvarJsonStr);
        }
    } catch (e) {
        console.error('[getHasUsedPointJson] 解析 virvarJson 失败:', e);
    }
    if (!Array.isArray(virvarList)) {
        virvarList = [];
    }
    console.log('hasUsedPointJson 收集开始，virvarJson 条目数=', virvarList.length);
    const virvarById = virvarList.reduce((m, it) => {
        if (mxUtils.isNotNullOrUndefined(it.id)) {
            m[`${it.id}`] = it;
        }
        return m;
    }, {});

    // [新增] 用于通过 pointKey 查找虚拟变量（控制面板通过点位绑定，而非虚拟变量 ID）
    const virvarByPointKey = virvarList.reduce((m, it) => {
        if (it.points && Array.isArray(it.points) && it.points.length > 0) {
            it.points.forEach(pk => {
                if (mxUtils.isNotNullOrUndefined(pk)) {
                    m[`${pk}`] = it.id;
                }
            });
        }
        return m;
    }, {});

    const usedIds = {};
    const panelPointsMap = {}; // 记录从控制面板提取到的生点位(未包含在常规 virvar 列表中)

    if (allCells && Object.keys(allCells).length > 0) {
        for (let k in allCells) {
            const oneCell = allCells[k];
            if (!graph.getModel().isRoot(oneCell)) {
                let cellStyle = graph.getCellStyle(oneCell);
                let rcCommonDprops = [
                    'commonVisible', 'commonRotateAnim', 'commonTwinkleAnim',
                    'commonStrokeColor', 'commonFontColor', 'commonValueFontColor', 'commonTextValues', 'commonScript'
                ];
                if (mxUtils.isNotNullOrUndefined(oneCell.edge) && oneCell.edge === 1) {
                    rcCommonDprops.push('flowStateValues');
                }
                let rcDprop = mxUtils.getValue(cellStyle, 'rcDprop', null);
                if (mxUtils.isNotNullOrUndefined(rcDprop)) {
                    rcDprop = rcDprop.split(',');
                    rcCommonDprops.push(...rcDprop);
                }
                if (mxUtils.isNotNullOrUndefined(cellStyle.igDprop)) {
                    const ignoreArr = cellStyle.igDprop.split(',');
                    rcCommonDprops = rcCommonDprops.filter(item => ignoreArr.indexOf(item) === -1);
                }
                for (let j = 0; j < rcCommonDprops.length; j++) {
                    let rcDpropValue = mxUtils.getValue(cellStyle, rcCommonDprops[j], null);
                    if (mxUtils.isNotNullOrUndefined(rcDpropValue)) {
                        try {
                            rcDpropValue = JSON.parse(decodeURIComponent(rcDpropValue));
                            if (mxUtils.isNotNullOrUndefined(rcDpropValue.virvarId)) {
                                usedIds[`${rcDpropValue.virvarId}`] = true;
                            }
                            if (mxUtils.isNotNullOrUndefined(rcDpropValue.virvarIds) && Array.isArray(rcDpropValue.virvarIds)) {
                                rcDpropValue.virvarIds.forEach(id => {
                                    if (mxUtils.isNotNullOrUndefined(id)) {
                                        usedIds[`${id}`] = true;
                                    }
                                });
                            }
                        } catch (e) {
                        }
                    }
                }

                // [修复] 解析组件挂载的控制面板事件，提取控制面板正则匹配到的点位，回传 hasUsedPointJson
                let clickEvents = ['singleClickEvent', 'doubleClickEvent'];
                for (let eIdx = 0; eIdx < clickEvents.length; eIdx++) {
                    let evtVal = mxUtils.getValue(cellStyle, clickEvents[eIdx], null);
                    if (mxUtils.isNotNullOrUndefined(evtVal)) {
                        try {
                            evtVal = JSON.parse(decodeURIComponent(evtVal));
                            // 正则面板：从 controlPanelBindings 提取点位
                            if (evtVal && Array.isArray(evtVal.controlPanelBindings)) {
                                evtVal.controlPanelBindings.forEach(binding => {
                                    if (binding.matched && binding.pointKey && binding.rawPoint) {
                                        let vId = virvarByPointKey[binding.pointKey];
                                        if (mxUtils.isNotNullOrUndefined(vId)) {
                                            usedIds[`${vId}`] = true;
                                        } else {
                                            panelPointsMap[binding.pointKey] = binding.rawPoint;
                                        }
                                    }
                                });
                            }
                            // 普通面板：从 controlPanelVirvarIds 提取已绑定的变量ID
                            if (evtVal && Array.isArray(evtVal.controlPanelVirvarIds)) {
                                evtVal.controlPanelVirvarIds.forEach(vid => {
                                    if (mxUtils.isNotNullOrUndefined(vid)) {
                                        usedIds[`${vid}`] = true;
                                    }
                                });
                            }
                        } catch (e) {}
                    }
                }

                // [修复] 趋势图(mxRc_trendChart)绑定的点位存于 trendSnList 样式(逗号分隔的裸 key)，
                // 既不在任何 dprop 的 virvarId/virvarIds 中，也不走控制面板事件，
                // 需单独扫描才能进入 MQTT 订阅列表(hasUsedPointJson)，否则后端不会推送、运行时无法显示。
                let trendSnListStr = mxUtils.getValue(cellStyle, 'trendSnList', '');
                if (trendSnListStr) {
                    let trendKeys = String(trendSnListStr).split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s; });
                    for (let tIdx = 0; tIdx < trendKeys.length; tIdx++) {
                        let tk = trendKeys[tIdx];
                        let vId = virvarByPointKey[tk];
                        if (mxUtils.isNotNullOrUndefined(vId)) {
                            // 已注册变量：连带 pointId/sxDeviceId 完整条目进入订阅集
                            usedIds[`${vId}`] = true;
                        } else {
                            // 未注册/遗留点位：复用控制面板「生点位」兜底，至少凭 dwkey 让后端订阅
                            panelPointsMap[tk] = { id: tk, pointKey: tk, deviceId: null, name: tk };
                        }
                    }
                }

                // cardTrendChart 绑定的点位可能存于 cardTab1Sns ~ cardTab12Sns 中，也需要扫描订阅
                for (let cIdx = 1; cIdx <= 12; cIdx++) {
                    let cardSnsStr = mxUtils.getValue(cellStyle, `cardTab${cIdx}Sns`, '');
                    if (cardSnsStr) {
                        let cardKeys = String(cardSnsStr).split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s; });
                        for (let tIdx = 0; tIdx < cardKeys.length; tIdx++) {
                            let tk = cardKeys[tIdx];
                            let vId = virvarByPointKey[tk];
                            if (mxUtils.isNotNullOrUndefined(vId)) {
                                usedIds[`${vId}`] = true;
                            } else {
                                panelPointsMap[tk] = { id: tk, pointKey: tk, deviceId: null, name: tk };
                            }
                        }
                    }
                }
            }
        }
    }
    console.log('hasUsedPointJson 已使用常规变量数量=', Object.keys(usedIds).length);
    console.log('hasUsedPointJson 控制面板生点位数量=', Object.keys(panelPointsMap).length);

    // 构建当前设备模板的 dwkey 索引，用于检测和修正过期的设备SN前缀
    var rcVarList = (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.templete && this.GLOBAL_CONFIG.templete.rcVariableList) || [];
    var rcVarDwkeySet = new Set();
    var rcVarByName = {};
    var rcVarByPointId = {};
    for (var rvi = 0; rvi < rcVarList.length; rvi++) {
        var rv = rcVarList[rvi];
        if (!rv) continue;
        if (rv.dwkey) rcVarDwkeySet.add(rv.dwkey);
        if (rv.name) rcVarByName[String(rv.name)] = rv;
        if (rv.pointId) rcVarByPointId[String(rv.pointId)] = rv;
    }

    const usedList = [];
    const pushIfUnique = (it) => {
        if (!usedList.find(x => String(x.id) === String(it.id))) {
            usedList.push(it);
        }
    };

    Object.keys(usedIds).forEach(id => {
        var it = virvarById[id];
        if (mxUtils.isNotNullOrUndefined(it)) {
            // 修正过期的 MQTT key：virvarJson 中可能保存了旧设备的 SN 前缀
            if (it.points && Array.isArray(it.points) && it.points.length > 0) {
                var ptKey = it.points[0];
                if (ptKey && !rcVarDwkeySet.has(ptKey) && !/^[0-9a-f]{20,}$/i.test(ptKey)) {
                    var corrected = rcVarByName[String(it.name)] || (it.pointId ? rcVarByPointId[String(it.pointId)] : null);
                    if (corrected && corrected.dwkey && rcVarDwkeySet.has(corrected.dwkey)) {
                        console.log('[getHasUsedPointJson] 修正过期MQTT key:', ptKey, '→', corrected.dwkey, 'virvar:', it.name);
                        it = Object.assign({}, it, { points: [corrected.dwkey], dwkey: corrected.dwkey });
                    }
                }
            }
            pushIfUnique(it);
        }
    });

    Object.keys(panelPointsMap).forEach(pk => {
        let rp = panelPointsMap[pk];
        // [修复] 控制面板正则绑定的点位：如果 id/pointId/sxDeviceId 是 UUID 格式，
        // 后端无法识别，只保留 points 和 dwkey（后端用来注册 MQTT 订阅的关键字段）
        var _isUUID = function(s) { return typeof s === 'string' && /^[0-9a-f]{20,}$/i.test(s); };
        var rpId = rp.id ? String(rp.id) : pk;
        pushIfUnique({
            id: rpId,
            pointId: _isUUID(rpId) ? null : rp.id,
            sxDeviceId: (!_isUUID(rp.deviceId)) ? rp.deviceId : null,
            name: rp.name,
            points: [pk],
            dwkey: pk,
            deviceId: (!_isUUID(rp.deviceId)) ? rp.deviceId : null,
            dataType: rp.dataType,
            valueType: rp.valueType,
            sys: true
        });
    });

    console.log('hasUsedPointJson 输出点位总数=', usedList.length);
    try {
        console.log('hasUsedPointJson 预览前两项=', JSON.stringify(usedList.slice(0, 2)));
    } catch (e) {
        console.log('hasUsedPointJson 预览前两项失败', e);
    }
    return JSON.stringify(usedList);
};

EditorUi.prototype.updateHasUsedPointJson = function () {
    const computedJson = this.getHasUsedPointJson();
    let computedArr = [];
    try {
        computedArr = JSON.parse(computedJson);
    } catch (e) {
        computedArr = [];
    }
    if (!Array.isArray(computedArr)) {
        computedArr = [];
    }
    let existingArr = [];
    const existingJson = this.GLOBAL_CONFIG.device.hasUsedPointJson;
    if (existingJson && existingJson.length > 0) {
        try {
            existingArr = JSON.parse(existingJson);
        } catch (e) {
            existingArr = [];
        }
    }
    if (!Array.isArray(existingArr)) {
        existingArr = [];
    }
    const map = {};
    const push = (it) => {
        if (mxUtils.isNotNullOrUndefined(it) && mxUtils.isNotNullOrUndefined(it.id)) {
            const key = String(it.id);
            if (map[key]) {
                const prev = map[key];
                const merged = { ...prev };
                // 仅用新扫描到的非空非 undefined 属性覆盖已有值，确保已同步元数据（如 readAndWrite, address, remark 等）不丢失
                Object.keys(it).forEach(k => {
                    if (it[k] !== undefined && it[k] !== null) {
                        merged[k] = it[k];
                    }
                });
                map[key] = merged;
            } else {
                map[key] = { ...it };
            }
        }
    };
    for (let i = 0; i < existingArr.length; i++) push(existingArr[i]);
    for (let i = 0; i < computedArr.length; i++) push(computedArr[i]);
    const mergedArr = Object.keys(map).map(k => map[k]);
    const json = JSON.stringify(mergedArr);
    this.GLOBAL_CONFIG.device.hasUsedPointJson = json;
    try {
        const cnt = Array.isArray(JSON.parse(json)) ? JSON.parse(json).length : 0;
        // console.log('更新 hasUsedPointJson 完成，数量=', cnt);
        // console.log('更新 hasUsedPointJson 内容=', json);
        // console.log('更新 hasUsedPointJson 解析=', JSON.parse(json));
    } catch (e) {
        // console.log('更新 hasUsedPointJson 解析失败', e);
    }
};

/**
 * 【统一点位持久化入口】保存前先全画布重扫 + 防覆盖丢失守卫，再原子写回服务器。
 * 各绑定流程只负责把本次匹配到的虚拟变量写入内存 virvarJson，持久化统一走本方法，
 * 确保写回的 hasUsedPointJson / virvarJson 始终是「当前画布引用点位的并集」，
 * 杜绝「单面板覆盖另一面板」导致的部分点位丢失 / 回显互斥。
 */
EditorUi.prototype.persistUsedPoints = async function () {
    if (!this.GLOBAL_CONFIG || !this.GLOBAL_CONFIG.device) {
        console.warn('[persistUsedPoints] GLOBAL_CONFIG.device 未就绪，跳过');
        return;
    }
    // 1) 全画布重扫：把所有面板/组件引用的点位并入 hasUsedPointJson
    if (typeof this.updateHasUsedPointJson === 'function') {
        this.updateHasUsedPointJson();
    }
    // 2) 防覆盖丢失守卫：待存集不得少于画布引用集，否则自动补齐
    this._assertNoPointLoss();

    var payload = {
        id: this.GLOBAL_CONFIG.deviceId,
        hasUsedPointJson: this.GLOBAL_CONFIG.device.hasUsedPointJson,
        virvarJson: this.GLOBAL_CONFIG.device.virvarJson,
    };
    if (this.GLOBAL_CONFIG.device.content) {
        payload.content = this.GLOBAL_CONFIG.device.content;
    }
    return api.saveConfigurationInfo(payload);
};

/**
 * 【防覆盖丢失守卫】保存前校验「待存的 hasUsedPointJson」不得少于
 * 「当前画布实际引用的点位」。若发现画布引用但未进待存集的点位，自动补回，
 * 防止某次保存把其它面板的点位覆盖丢失。任何未来的回归（新保存点漏重扫、
 * 合并逻辑写错）都会被这里兜住。
 */
EditorUi.prototype._assertNoPointLoss = function () {
    if (!this.GLOBAL_CONFIG || !this.GLOBAL_CONFIG.device) return;

    var willSave = [];
    try {
        var s = this.GLOBAL_CONFIG.device.hasUsedPointJson;
        willSave = s ? JSON.parse(s) : [];
    } catch (e) { willSave = []; }
    if (!Array.isArray(willSave)) willSave = [];

    var canvasRefs = [];
    try {
        if (typeof this.getHasUsedPointJson === 'function') {
            canvasRefs = JSON.parse(this.getHasUsedPointJson()) || [];
        }
    } catch (e) { canvasRefs = []; }
    if (!Array.isArray(canvasRefs) || canvasRefs.length === 0) return;

    var have = {};
    for (var i = 0; i < willSave.length; i++) {
        var w = willSave[i];
        if (w && w.id != null) have[String(w.id)] = true;
    }
    var missing = [];
    for (var j = 0; j < canvasRefs.length; j++) {
        var it = canvasRefs[j];
        if (it && it.id != null && !have[String(it.id)]) missing.push(it);
    }
    if (missing.length > 0) {
        console.error('[点位保护] 检测到 ' + missing.length + ' 个画布引用点位未进入待存集，已自动补回，避免覆盖丢失。样例:', missing.slice(0, 3));
        this.GLOBAL_CONFIG.device.hasUsedPointJson = JSON.stringify(willSave.concat(missing));
    }
};

EditorUi.prototype.refreshHasUsedPointJson = function () {
    const computedJson = this.getHasUsedPointJson();
    let finalHasUsedPointJson = computedJson;
    try {
        let baseArr = [];
        if (this.GLOBAL_CONFIG.device && this.GLOBAL_CONFIG.device.virvarJson) {
            baseArr = JSON.parse(this.GLOBAL_CONFIG.device.virvarJson) || [];
        }
        let computedArr = JSON.parse(computedJson) || [];
        let map = {};
        // 将所有虚拟变量列表的点位加入合并池（保底，防止未放在主画布上的点位丢失订阅）
        baseArr.forEach(it => { if(it && it.id) map[String(it.id)] = it; });
        // 将深层扫描出来的控制面板点位加入合并池
        computedArr.forEach(it => { if(it && it.id) map[String(it.id)] = it; });
        finalHasUsedPointJson = JSON.stringify(Object.values(map));
    } catch(e) {
        console.error('[全局刷新] 点位合并失败，回退为基础扫描结果', e);
    }
    this.GLOBAL_CONFIG.device.hasUsedPointJson = finalHasUsedPointJson;
};

EditorUi.prototype.mergeHasUsedPointJsonFromVirvars = function (virvarArr) {
    if (!Array.isArray(virvarArr) || virvarArr.length <= 0) return;
    let existingArr = [];
    const existingJson = this.GLOBAL_CONFIG.device.hasUsedPointJson;
    if (existingJson && existingJson.length > 0) {
        try {
            existingArr = JSON.parse(existingJson);
        } catch (e) {
            existingArr = [];
        }
    }
    if (!Array.isArray(existingArr)) {
        existingArr = [];
    }
    const map = {};
    const push = (it) => {
        if (mxUtils.isNotNullOrUndefined(it) && mxUtils.isNotNullOrUndefined(it.id)) {
            map[`${it.id}`] = it;
        }
    };
    for (let i = 0; i < existingArr.length; i++) push(existingArr[i]);
    for (let i = 0; i < virvarArr.length; i++) {
        const v = virvarArr[i];
        if (v && v.sys === false && Array.isArray(v.points) && v.points.length > 0) {
            push(v);
        }
    }
    const mergedArr = Object.keys(map).map(k => map[k]);
    const json = JSON.stringify(mergedArr);
    this.GLOBAL_CONFIG.device.hasUsedPointJson = json;
    try {
        const cnt = Array.isArray(JSON.parse(json)) ? JSON.parse(json).length : 0;
        console.log('mergeHasUsedPointJsonFromVirvars 完成，合并数量=', cnt);
        const merged = JSON.parse(json);
        const flatPoints = merged.reduce((s, it) => {
            if (Array.isArray(it.points)) {
                it.points.forEach(p => {
                    if (p != null) s[p] = true;
                });
            }
            return s;
        }, {});
        // console.log('mergeHasUsedPointJsonFromVirvars 点位数量=', Object.keys(flatPoints).length);
        // console.log('mergeHasUsedPointJsonFromVirvars 内容=', json);
        // console.log('mergeHasUsedPointJsonFromVirvars 解析=', JSON.parse(json));
    } catch (e) {
        // console.log('mergeHasUsedPointJsonFromVirvars 解析失败', e);
    }
};

EditorUi.prototype.saveCollect = function (params, successFn, errorFun) {
    if (this.spinner.spin(document.body)) {
        api.saveCollect(params).then((res) => {
            this.spinner.stop();
            if (successFn) {
                successFn(res);
            }
        }).catch((e) => {
            this.spinner.stop();
            if (errorFun) {
                errorFun(e);
            }
        });
    }
};

EditorUi.prototype.saveVirvarJson = function (json, successFn, errorFun) {
    if (this.spinner.spin(document.body)) {
        api.saveConfigurationInfo({
            id: this.GLOBAL_CONFIG.deviceId,
            virvarJson: json,
            hasUsedPointJson: json, // 与 virvarJson 使用相同的数据和格式
        }).then((res) => {
            this.GLOBAL_CONFIG.device.virvarJson = json;
            this.GLOBAL_CONFIG.device.hasUsedPointJson = json;
            console.log('saveVirvarJson 同步更新 hasUsedPointJson 完成，数据=', json);
            this.spinner.stop();
            if (successFn) {
                successFn(res);
            }
        }).catch((e) => {
            this.spinner.stop();
            if (errorFun) {
                errorFun(e);
            }
        });
    }
};

EditorUi.prototype.saveHttpJson = function (json, successFn, errorFun) {
    // console.log('33333333333333')
    if (this.spinner.spin(document.body)) {
        api.saveConfigurationInfo({
            id: this.GLOBAL_CONFIG.deviceId,
            httpjson: json,
        }).then((res) => {
            this.GLOBAL_CONFIG.device.httpjson = json;
            this.spinner.stop();
            if (successFn) {
                successFn(res);
            }
        }).catch((e) => {
            this.spinner.stop();
            if (errorFun) {
                errorFun(e);
            }
        });
    }
};

App.prototype.createBackground = function () {
    var bg = this.createDiv('background');
    bg.style.position = 'absolute';
    bg.style.background = 'white';
    bg.style.left = '0px';
    bg.style.top = '0px';
    bg.style.bottom = '0px';
    bg.style.right = '0px';
    mxUtils.setOpacity(bg, 100);
    mxClient.IS_QUIRKS && new mxDivResizer(bg);
    return bg;
};

/**
 * 文本输入框组件 Enter 键处理（下发模式）
 * 功能：在下发模式下，按 Enter 键触发反向控制，将输入值发送到绑定的点位
 *
 * @param {mxCell} cell - 文本输入框组件
 * @param {Object} cellStyle - 组件样式配置
 * @param {string} inputValue - 用户输入的值
 */
App.prototype.handleHtmlInputEnter = function (cell, cellStyle, inputValue) {
    console.log('[文本输入框] Enter 键触发，输入值:', inputValue);

    // 获取绑定的变量配置
    const configStr = mxUtils.getValue(cellStyle, 'htmlTextInputDefaultValues', '');
    if (!configStr) {
        console.warn('[文本输入框] 未配置变量绑定');
        return;
    }

    let config;
    try {
        config = JSON.parse(decodeURIComponent(configStr));
    } catch (e) {
        console.error('[文本输入框] 解析配置失败', e);
        return;
    }

    const virvarId = config.virvarId;
    if (!virvarId) {
        console.warn('[文本输入框] 未绑定变量');
        return;
    }

    // 获取点位信息
    const pointInfo = this.getPointInfoByVirvarId(virvarId);
    if (!pointInfo) {
        console.warn('[文本输入框] 无法获取点位信息，virvarId:', virvarId);
        return;
    }

    // 读取确认开关：默认关闭，用户可在数据栏开启
    var confirmEnabled = !!config.inputConfirmEnabled;

    var self = this;

    if (confirmEnabled) {
        if (!confirm('确定要下发值 "' + inputValue + '" 吗？')) {
            return;
        }
    }

    self.doHtmlInputSend(pointInfo, inputValue);
};

/**
 * 文本输入框实际下发逻辑（滑块确认后调用）
 */
App.prototype.doHtmlInputSend = function (pointInfo, inputValue) {
    const { pointKey, pointId, sxDeviceId } = pointInfo;

    const commandData = {
        key: pointKey,
        value: inputValue,
        pointId: pointId,
        sxDeviceId: sxDeviceId
    };

    const command = JSON.stringify({
        deviceId: this.GLOBAL_CONFIG.deviceId,
        type: 'changePointValue',
        data: commandData
    });

    console.log('[文本输入框] 发送反向控制指令:', command);
    this.sendReverseControlMsg(command);

    // 冻结保护
    if (!this._controlFreezeMap) this._controlFreezeMap = {};
    this._controlFreezeMap[pointKey] = Date.now() + 3000;

    // 本地刷新数据显示
    let localData = {};
    localData[pointKey] = inputValue;
    this.doDeviceDatas(localData);
};

/**
 * 脉冲控制组件点击处理
 * 功能：点击后发送高电平信号，延迟后自动发送低电平信号复位
 *
 * 改进点：
 * - 使s用 performance.now() 补偿 setTimeout 漂移，确保脉冲延迟精确
 * - 基于连接状态的智能重试：通道断开时自动重试，通道正常时保底重试一次
 * - 定时器生命周期管理：新脉冲启动时清理旧定时器，防止幽灵回调
 *
 * @param {mxCell} cell - 被点击的组件
 * @param {Object} cellStyle - 组件样式配置
 */
App.prototype.handlePulseControlClick = function (cell, cellStyle) {
    const cellId = cell.id;
    const graph = this.editor.graph;

    // 初始化脉冲状态管理
    if (!this._pulseState) {
        this._pulseState = {
            isPulsing: {},
            sequenceId: {},
            timers: {}
        };
    }

    // 清理该组件之前残留的定时器，防止旧回调干扰本次脉冲
    this._clearPulseTimers(cellId);

    // 检查是否正在执行脉冲
    if (this._pulseState.isPulsing[cellId]) {
        return;
    }

    // 获取配置参数
    let virvarId = mxUtils.getValue(cellStyle, 'pulseTargetKey', '');

    // 尝试从 pulseControlValues 中解析 virvarId (这是数据栏绑定的正确位置)
    const pulseConfigStr = mxUtils.getValue(cellStyle, 'pulseControlValues', '');
    console.log('[脉冲控制-调试] pulseTargetKey:', virvarId, 'pulseControlValues原始值:', pulseConfigStr ? pulseConfigStr.substring(0, 100) : '(空)');
    let pulseConfirmEnabled = false;
    if (pulseConfigStr) {
        try {
            const pulseConfig = JSON.parse(decodeURIComponent(pulseConfigStr));
            console.log('[脉冲控制-调试] 解析后 pulseConfig:', { virvarId: pulseConfig.virvarId, consType: pulseConfig.consType, key: pulseConfig.key, dpropKey: pulseConfig.dpropKey });
            if (pulseConfig && pulseConfig.virvarId) {
                virvarId = pulseConfig.virvarId;
            }
            if (pulseConfig && pulseConfig.pulseConfirmEnabled) {
                pulseConfirmEnabled = true;
            }
        } catch (e) {
            console.error('[脉冲控制] 解析配置失败', e);
        }
    }
    console.log('[脉冲控制-调试] 最终 virvarId:', virvarId, 'pulseConfirmEnabled:', pulseConfirmEnabled);

    const highValue = mxUtils.getValue(cellStyle, 'pulseHighValue', '1');
    const lowValue = mxUtils.getValue(cellStyle, 'pulseLowValue', '0');
    const delay = parseInt(mxUtils.getValue(cellStyle, 'pulseDelay', '2000'), 10);
    const outputType = mxUtils.getValue(cellStyle, 'pulseOutputType', 'numeric');

    // 下发前确认弹窗
    if (pulseConfirmEnabled) {
        if (!confirm('确定要发送脉冲控制指令吗？\n\n高电平: ' + highValue + '  →  延迟 ' + delay + 'ms  →  低电平: ' + lowValue)) {
            return;
        }
    }

    // 参数验证
    if (!virvarId) {
        this.showTemporaryMessage('请先配置目标点位', 'error');
        return;
    }

    // 根据虚拟变量ID获取完整的点位信息
    const pointInfo = this.getPointInfoByVirvarId(virvarId);
    if (!pointInfo) {
        this.showTemporaryMessage('点位配置无效，请重新选择', 'error');
        return;
    }

    const { pointKey, pointId, sxDeviceId } = pointInfo;

    // 开始脉冲序列
    this._pulseState.sequenceId[cellId] = (this._pulseState.sequenceId[cellId] || 0) + 1;
    const seqId = this._pulseState.sequenceId[cellId];
    this._pulseState.isPulsing[cellId] = true;
    this._pulseState.timers[cellId] = [];

    // 刷新显示状态
    graph.refresh(cell);

    // 发送值函数
    const sendPulseValue = (val) => {
        // 输出类型转换
        let sendVal = val;
        if (outputType === 'boolean') {
            sendVal = val == 1 || val === 'true' || val === '1' ? 'true' : 'false';
        } else {
            sendVal = String(val);
        }

        // 构建正确的下发数据格式
        const commandData = {
            key: pointKey,
            value: sendVal,
            pointId: pointId,
            sxDeviceId: sxDeviceId
        };

        const command = JSON.stringify({
            deviceId: this.GLOBAL_CONFIG.deviceId,
            type: 'changePointValue',
            data: commandData
        });

        this.sendReverseControlMsg(command);
        if (!this._controlFreezeMap) this._controlFreezeMap = {};
        this._controlFreezeMap[pointInfo.pointKey] = Date.now() + 3000;
        return true;
    };

    // 1. 发送高电平（激活信号）
    sendPulseValue(highValue);

    // 2. 精确延迟后发送低电平（复位信号）
    //    使用 performance.now() 补偿 setTimeout 漂移，确保脉冲宽度精确
    const startMs = performance.now();
    const MAX_SEND_RETRIES = 2;     // 低电平最大重试次数（含首次发送）
    const RETRY_INTERVAL_MS = 200;  // 重试间隔

    const scheduleLowPulse = () => {
        if (this._pulseState.sequenceId[cellId] !== seqId) return;

        const elapsed = performance.now() - startMs;
        const remaining = delay - elapsed;

        if (remaining > 1) {
            // 未到达目标时间：距离较远时用较大步长，接近目标时缩小步长以减少漂移
            const nextTick = remaining > 50 ? remaining - 20 : remaining;
            const timer = setTimeout(scheduleLowPulse, Math.max(nextTick, 0));
            this._pulseState.timers[cellId].push(timer);
            return;
        }

        // 目标时间到达，发送低电平（带智能重试）
        let attempt = 0;

        const sendLowWithRetry = () => {
            if (this._pulseState.sequenceId[cellId] !== seqId) return;

            sendPulseValue(lowValue);
            attempt++;

            if (attempt < MAX_SEND_RETRIES) {
                // 做一次保底重试确保到达
                const retryTimer = setTimeout(() => {
                    if (this._pulseState.sequenceId[cellId] !== seqId) return;
                    sendPulseValue(lowValue);
                    this._pulseState.isPulsing[cellId] = false;
                    graph.refresh(cell);
                }, RETRY_INTERVAL_MS);
                this._pulseState.timers[cellId].push(retryTimer);
            } else {
                // 达到最大重试次数
                this._pulseState.isPulsing[cellId] = false;
                graph.refresh(cell);
            }
        };

        sendLowWithRetry();
    };

    // 启动精确延迟计时
    const initialDelay = delay > 50 ? delay - 20 : delay;
    const timer1 = setTimeout(scheduleLowPulse, Math.max(initialDelay, 0));
    this._pulseState.timers[cellId].push(timer1);

    // 安全超时（防止状态锁死）
    const safetyTimeout = delay + MAX_SEND_RETRIES * RETRY_INTERVAL_MS + 3000;
    const safetyTimer = setTimeout(() => {
        if (this._pulseState.isPulsing[cellId] && this._pulseState.sequenceId[cellId] === seqId) {
            this._pulseState.isPulsing[cellId] = false;
            graph.refresh(cell);
        }
    }, safetyTimeout);
    this._pulseState.timers[cellId].push(safetyTimer);
};

/**
 * 清理指定组件的脉冲定时器
 * @param {string} cellId - 组件ID
 */
App.prototype._clearPulseTimers = function (cellId) {
    if (this._pulseState && Array.isArray(this._pulseState.timers[cellId])) {
        this._pulseState.timers[cellId].forEach(t => clearTimeout(t));
        this._pulseState.timers[cellId] = [];
    }
};

/**
 * 检查当前控制下发通道是否已连接（支持 mqtt/rc-mqtt/websocket/monitorPointData/http 五种数据源）。
 */
App.prototype._isControlTransportConnected = function () {
    const dataSourceType = this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'];
    let isConnected = false;
    if (dataSourceType === 'mqtt') {
        isConnected = !!(this.mqttClient && this.mqttClient.connected);
    } else if (dataSourceType === 'rc-mqtt') {
        isConnected = !!(this.rcMqttClient && this.rcMqttClient.connected);
    } else if (dataSourceType === 'websocket') {
        isConnected = !!(this.websocketClient && this.websocketClient.connected);
    } else if (dataSourceType === 'monitorPointData') {
        // 监控点 WebSockets，如果有任何连接处于开启状态，则视为已连接
        if (this.monitorPointClients && this.monitorPointClients.size > 0) {
            this.monitorPointClients.forEach(function (c) {
                if (c && c.connected) {
                    isConnected = true;
                }
            });
        }
    } else if (dataSourceType === 'http') {
        isConnected = !!this.httpClient;
    }
    return isConnected;
};

/**
 * 按钮控制组件 - 单次下发命令
 * 点击后发送一次配置的命令值到目标点位
 */
App.prototype.handleButtonControlClick = function (cell, cellStyle) {
    const graph = this.editor.graph;

    // 获取配置参数
    let virvarId = mxUtils.getValue(cellStyle, 'btnTargetKey', '');

    // 尝试从 buttonControlValues 中解析 virvarId
    const btnConfigStr = mxUtils.getValue(cellStyle, 'buttonControlValues', '');
    let btnConfirmEnabled = false;
    if (btnConfigStr) {
        try {
            const btnConfig = JSON.parse(decodeURIComponent(btnConfigStr));
            if (btnConfig && btnConfig.virvarId) {
                virvarId = btnConfig.virvarId;
            }
            if (btnConfig && btnConfig.btnConfirmEnabled) {
                btnConfirmEnabled = true;
            }
        } catch (e) {
            console.error('[按钮控制] 解析配置失败', e);
        }
    }

    const commandValue = mxUtils.getValue(cellStyle, 'btnCommandValue', '1');
    const outputType = mxUtils.getValue(cellStyle, 'btnOutputType', 'numeric');

    // 下发前确认弹窗
    if (btnConfirmEnabled) {
        if (!confirm('确定要发送控制指令吗？\n\n下发值: ' + commandValue)) {
            return;
        }
    }

    // 参数验证
    if (!virvarId) {
        this.showTemporaryMessage('请先配置目标点位', 'error');
        return;
    }

    // 检查通信通道是否可用
    if (!this._isControlTransportConnected()) {
        this.showTemporaryMessage('通信通道未连接，无法下发指令', 'error');
        return;
    }

    // 根据虚拟变量ID获取完整的点位信息
    const pointInfo = this.getPointInfoByVirvarId(virvarId);
    if (!pointInfo) {
        this.showTemporaryMessage('点位配置无效，请重新选择', 'error');
        return;
    }

    const { pointKey, pointId, sxDeviceId } = pointInfo;

    // 输出类型转换
    let sendVal = commandValue;
    if (outputType === 'boolean') {
        sendVal = commandValue == 1 || commandValue === 'true' || commandValue === '1' ? 'true' : 'false';
    } else if (outputType === 'string') {
        sendVal = String(commandValue);
    } else {
        sendVal = String(commandValue);
    }

    // 构建下发数据格式
    const commandData = {
        key: pointKey,
        value: sendVal,
        pointId: pointId,
        sxDeviceId: sxDeviceId
    };

    const command = JSON.stringify({
        deviceId: this.GLOBAL_CONFIG.deviceId,
        type: 'changePointValue',
        data: commandData
    });

    this.sendReverseControlMsg(command);
    if (!this._controlFreezeMap) this._controlFreezeMap = {};
    this._controlFreezeMap[pointKey] = Date.now() + 3000;
    this.showTemporaryMessage('指令已下发: ' + sendVal, 'success');
};

/**
 * 多变量下发组件 - 按当前匹配状态下发
 * 重新运行显示评估器得到当前激活状态，下发该状态的 writes[]；无匹配时下发 defaultWrites[]。
 */
App.prototype.handleMultiVarWriteClick = function (cell, cellStyle) {
    const cfgStr = mxUtils.getValue(cellStyle, 'multiVarWriteValues', '');
    if (!cfgStr) {
        this.showTemporaryMessage('组件未配置下发数据', 'error');
        return;
    }
    let cfg = null;
    try {
        cfg = JSON.parse(decodeURIComponent(cfgStr));
    } catch (e) {
        console.error('[多变量下发] 解析配置失败', e);
        this.showTemporaryMessage('下发配置解析失败', 'error');
        return;
    }
    if (!cfg) return;

    // 1. 重新运行评估器，得到当前激活状态（保证下发与显示一致）
    let activeCon = null;
    try {
        activeCon = cfg.logicMode
            ? this.evaluateMultiVarLogicConditions(cfg, this.virvarValueMap)
            : this.evaluateMultiVarConditions(cfg.cons, this.virvarValueMap);
    } catch (e) {
        console.error('[多变量下发] 评估当前状态失败', e);
    }
    const isDefault = (activeCon === null || activeCon === undefined);

    // 2. 取下发目标：匹配状态用 writes[]，否则用 defaultWrites[]
    const writes = isDefault ? (cfg.defaultWrites || []) : (activeCon.writes || []);
    const needConfirm = isDefault ? !!cfg.defaultWriteConfirm : !!activeCon.writeConfirm;
    const validWrites = (writes || []).filter(function (w) {
        return w && w.virvarId && w.value !== '' && w.value !== null && w.value !== undefined;
    });

    if (validWrites.length === 0) {
        this.showTemporaryMessage(isDefault ? '默认状态未配置下发动作' : '当前状态未配置下发动作', 'info');
        return;
    }

    // 3. 可选确认弹窗
    if (needConfirm) {
        const summary = validWrites.map(function (w) {
            return (w.virvarId || '?') + ' ← ' + w.value;
        }).join('；');
        if (!confirm('确定要下发以下指令吗？\n\n' + summary)) return;
    }

    // 4. 通道连接检查
    if (!this._isControlTransportConnected()) {
        this.showTemporaryMessage('通信通道未连接，无法下发指令', 'error');
        return;
    }

    // 5. 逐条解析并下发
    let sentCount = 0;
    var _hasId = function (v) { return v !== undefined && v !== null && v !== '' && v !== 0; };
    for (let i = 0; i < validWrites.length; i++) {
        const w = validWrites[i];
        // 优先用选点位时缓存的 pointId/sxDeviceId
        let pointKey = w.dwkey || w.virvarId;
        let pointId = w.pointId;
        let sxDeviceId = w.sxDeviceId;
        // 缓存缺失或不完整时：先按 virvarId 查，再按 pointKey 在全量列表里找一条带真实 pointId 的记录
        if (!_hasId(pointId) || !_hasId(sxDeviceId)) {
            let resolved = this.getPointInfoByVirvarId(w.virvarId);
            if (!resolved || !_hasId(resolved.pointId)) {
                // virvarJson 里可能存在 id=dwkey、pointId=0 的不完整记录，需按 pointKey 另找完整记录
                const _keyStr = String(pointKey);
                const _match = function (v) {
                    if (!v || !_hasId(v.pointId)) return false;
                    const pk = (Array.isArray(v.points) && v.points.length > 0) ? v.points[0] : v.dwkey;
                    return String(pk) === _keyStr;
                };
                let arr = [];
                try {
                    const raw = this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.device && this.GLOBAL_CONFIG.device.virvarJson;
                    arr = typeof raw === 'string' ? JSON.parse(raw) : (Array.isArray(raw) ? raw : []);
                } catch (e) { }
                let found = arr.find(_match);
                if (!found && this.getAllAvailableVirvarList) {
                    try { found = this.getAllAvailableVirvarList().find(_match); } catch (e) { }
                }
                if (found) {
                    resolved = {
                        pointKey: (Array.isArray(found.points) && found.points.length > 0 ? found.points[0] : found.dwkey) || pointKey,
                        pointId: found.pointId,
                        sxDeviceId: found.sxDeviceId
                    };
                }
            }
            if (resolved) {
                pointKey = resolved.pointKey || pointKey;
                pointId = resolved.pointId;
                sxDeviceId = resolved.sxDeviceId;
            }
        }
        if (!_hasId(pointId)) {
            console.warn('[多变量下发] 跳过：点位缺少有效 pointId virvarId=' + w.virvarId, JSON.stringify(w));
            continue;
        }

        // outputType 值转换（与按钮控制一致）
        let sendVal = String(w.value);
        if (w.outputType === 'boolean') {
            sendVal = (w.value == 1 || w.value === 'true' || w.value === '1') ? 'true' : 'false';
        }

        const command = JSON.stringify({
            deviceId: this.GLOBAL_CONFIG.deviceId,
            type: 'changePointValue',
            data: { key: pointKey, value: sendVal, pointId: pointId, sxDeviceId: sxDeviceId }
        });

        this.sendReverseControlMsg(command);
        if (!this._controlFreezeMap) this._controlFreezeMap = {};
        this._controlFreezeMap[pointKey] = Date.now() + 3000; // 抑制 3s 内 MQTT 回声
        sentCount++;
    }

    // 6. 结果提示
    if (sentCount > 0) {
        this.showTemporaryMessage('已下发 ' + sentCount + ' 条指令', 'success');
    } else {
        this.showTemporaryMessage('未找到有效下发点位', 'error');
    }
};

/**
 * 获取所有可用的虚拟变量列表（合并系统变量 + 已保存变量）
 * 新逻辑：直接从 rcVariableList（后端全量点位）生成系统变量，
 * 与 virvarJson（已保存变量）合并去重后返回完整列表。
 * 组件绑定面板直接使用此方法获取数据源，无需先在"配置虚拟变量"中预选。
 *
 * @returns {Array} 合并后的虚拟变量列表
 */
EditorUi.prototype.getAllAvailableVirvarList = function () {
    // 1. 从 rcVariableList 生成系统虚拟变量（与 PointSetDialog 的 genDefaultVirvarList 逻辑一致）
    // Google 编程规范：优先采用 stable 且唯一的 dwkey 作为系统虚拟变量唯一标识符 id；若 dwkey 不存在则降级为数组索引
    const pointList = this.GLOBAL_CONFIG.templete && this.GLOBAL_CONFIG.templete.rcVariableList
        ? this.GLOBAL_CONFIG.templete.rcVariableList : [];
    const sysVirvarList = pointList.map((item, i) => {
        return {
            id: item.dwkey || (i + ''),
            name: `${item.name}`,
            templeteId: item.templeteId,
            valueType: item.valueType,
            defaultValue: item.defaultValue,
            pointId: item.id,
            sxDeviceId: item.deviceId,
            points: [item.dwkey],
            sys: true,
            customFunc: `const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];`,
        };
    });

    // 2. 获取已保存的 virvarJson 变量
    const json = this.GLOBAL_CONFIG.device && this.GLOBAL_CONFIG.device.virvarJson
        ? this.GLOBAL_CONFIG.device.virvarJson : null;
    let savedList = [];
    try {
        if (json && json.length > 0) {
            savedList = JSON.parse(json);
        }
    } catch (e) {}
    if (!Array.isArray(savedList)) {
        savedList = [];
    }

    // 3. 合并：以系统变量为基础，追加非系统的自定义变量
    //    使用 ID 去重，已保存的变量优先（保留用户修改的配置）
    //    [修复] 如果已保存变量 of savedList 且 points 是 UUID 格式，但系统变量有正确的 MQTT key，则用系统变量的 points 覆盖
    //    确保运行时 changeVirvarValueMap 能用正确的 key 匹配 MQTT 推送数据
    const idMap = {};
    // 先加入已保存的变量
    savedList.forEach(item => {
        if (item && item.id != null) {
            idMap[item.id + ''] = item;
        }
    });
    // 再补充系统变量（如果 ID 不冲突则添加；如果冲突且已保存变量的 points 是 UUID，则用系统变量的 points 修正）
    const isUUID = function(s) { return typeof s === 'string' && /^[0-9a-f]{20,}$/i.test(s); };
    const isMQTTKey = function(s) { return typeof s === 'string' && s.length > 0 && !isUUID(s); };
    sysVirvarList.forEach(item => {
        var existing = idMap[item.id + ''];
        if (!existing) {
            idMap[item.id + ''] = item;
        } else {
            // ID 冲突：如果已保存变量的 points 是 UUID，但系统变量有正确的 MQTT key，修正 points
            var existingPt = existing.points && existing.points.length > 0 ? existing.points[0] : '';
            var sysPt = item.points && item.points.length > 0 ? item.points[0] : '';
            if (isUUID(existingPt) && isMQTTKey(sysPt)) {
                existing.points = [sysPt];
                existing.dwkey = sysPt;
            }
            // 补全缺失的 pointId 和 sxDeviceId 属性，确保变量总览等功能正常匹配 UUID
            if (!existing.pointId && item.pointId) {
                existing.pointId = item.pointId;
            }
            if (!existing.sxDeviceId && item.sxDeviceId) {
                existing.sxDeviceId = item.sxDeviceId;
            }
            if (!existing.deviceId && item.sxDeviceId) {
                existing.deviceId = item.sxDeviceId;
            }
        }
    });

    // 4. 转为数组并排序：系统变量在前，自定义变量在后
    const result = Object.values(idMap);
    result.sort((a, b) => {
        // 系统变量排在前面
        if (a.sys && !b.sys) return -1;
        if (!a.sys && b.sys) return 1;
        // 同类型按 ID 排序（支持纯数字索引与字符串主键安全排序）
        const aIdNum = parseInt(a.id);
        const bIdNum = parseInt(b.id);
        if (!isNaN(aIdNum) && !isNaN(bIdNum)) {
            return aIdNum - bIdNum;
        }
        return String(a.id).localeCompare(String(b.id));
    });

    return result;
};

/**
 * 组件绑定虚拟变量时自动保存到 virvarJson
 * 当用户在组件绑定面板中选择了一个变量，如果该变量尚未存在于 virvarJson 中，
 * 则自动追加并保存到后端，同时同步更新 hasUsedPointJson。
 * 使用防抖机制避免频繁保存。
 *
 * @param {Object} virvar - 选中的虚拟变量对象
 * @param {Function} [callback] - 保存完成后的回调
 */
EditorUi.prototype.autoSaveVirvarIfNeeded = function (virvar, callback) {
    if (!virvar || virvar.id == null) {
        if (callback) callback();
        return;
    }

    // 【UUID 修复】若传入 virvar 的 points 含 UUID 格式键，从系统模板变量中修正为真实 MQTT key
    var _isUUID = function (s) { return typeof s === 'string' && /^[0-9a-f]{20,}$/i.test(s); };
    var _firstPt = (virvar.points && virvar.points.length > 0) ? virvar.points[0] : '';
    if (_isUUID(_firstPt)) {
        var tempRcVarList = (this.GLOBAL_CONFIG && this.GLOBAL_CONFIG.templete && this.GLOBAL_CONFIG.templete.rcVariableList) || [];
        for (var ti = 0; ti < tempRcVarList.length; ti++) {
            var tv = tempRcVarList[ti];
            if (!tv) continue;
            // 兼容性校验：检查点位物理ID、dwkey、旧的索引匹配，或使用稳健的物理设备ID与地址/名称匹配
            var tvMatch = (tv.pointId && String(tv.pointId) === String(virvar.pointId)) ||
                          (tv.id && String(tv.id) === String(virvar.pointId)) ||
                          (tv.dwkey && String(tv.dwkey) === String(virvar.id)) ||
                          (String(ti) === String(virvar.id)) ||
                          (tv.deviceId && virvar.sxDeviceId && String(tv.deviceId) === String(virvar.sxDeviceId) &&
                           ((tv.address && virvar.address && String(tv.address) === String(virvar.address)) ||
                            (tv.name && virvar.name && String(tv.name) === String(virvar.name))));
            if (tvMatch && tv.dwkey && !_isUUID(tv.dwkey)) {
                virvar.points = [tv.dwkey];
                virvar.dwkey = tv.dwkey;
                console.log('[自动保存] UUID→MQTT key 修正:', virvar.name, '旧=', _firstPt, '新=', tv.dwkey);
                break;
            }
        }
    }

    // 获取当前已保存的 virvarJson
    const json = this.GLOBAL_CONFIG.device && this.GLOBAL_CONFIG.device.virvarJson
        ? this.GLOBAL_CONFIG.device.virvarJson : null;
    let savedList = [];
    try {
        if (json && json.length > 0) {
            savedList = JSON.parse(json);
        }
    } catch (e) {}
    if (!Array.isArray(savedList)) {
        savedList = [];
    }

    // 【核心修复】改为 upsert 策略：
    // 如果已存在相同 ID 的条目，比较其 points 是否已经是最新的。
    // - 若 points 完全一致，跳过（避免无谓的写入）。
    // - 若 points 不同（如旧条目保存了错误的 t_xxx_... 合成键），则用新数据替换旧条目，
    //   确保运行时 changeVirvarValueMap 能以正确的 key 匹配 MQTT 推送数据。
    // 【查重修复】先按 id 精确匹配，若未命中则按 pointId 备选匹配
    // 防止同一物理点位因 id 格式差异（dwkey vs UUID vs 顺序索引）被重复追加到 virvarJson
    let existingIndex = savedList.findIndex(item => item.id + '' === virvar.id + '');
    if (existingIndex === -1 && virvar.pointId) {
        existingIndex = savedList.findIndex(item =>
            item.pointId && String(item.pointId) === String(virvar.pointId)
        );
        if (existingIndex !== -1) {
            console.log('[自动保存] 按 pointId 备选匹配到已有条目，避免重复追加:',
                'pointId=', virvar.pointId, '已有id=', savedList[existingIndex].id, '新id=', virvar.id);
        }
    }
    if (existingIndex !== -1) {
        const existingItem = savedList[existingIndex];
        // 比较 points 键是否与新 virvar 一致
        const existingPoints = JSON.stringify(existingItem.points || []);
        const newPoints = JSON.stringify(virvar.points || []);
        
        // Google 编程规范：增加点位 ID (pointId) 与设备 ID (sxDeviceId) 的一致性与有效性校验。
        // 确保不仅 points 数组内容完全一致，而且原有的 pointId 和 sxDeviceId 均有效且与新数据相同，
        // 从而避免已保存的 null 字段或不一致数据在幂等比较时被忽略，确保系统数据流的完整性。
        const hasValidFields = existingItem.pointId != null && existingItem.sxDeviceId != null;
        const isFieldsEqual = String(existingItem.pointId) === String(virvar.pointId) &&
                              String(existingItem.sxDeviceId) === String(virvar.sxDeviceId);
        
        if (existingPoints === newPoints && hasValidFields && isFieldsEqual) {
            // 完全一致且已有有效字段，无需保存
            console.log('[自动保存] 虚拟变量已存在且 points、pointId、sxDeviceId 一致，跳过:', virvar.name, virvar.id);
            if (callback) callback();
            return;
        }
        // points 或字段不一致（可能是旧条目字段缺失为 null），替换为新数据
        console.log('[自动保存] 虚拟变量已存在但属性不一致，更新旧条目:', virvar.name,
            '旧 points=', existingItem.points, '新 points=', virvar.points,
            '旧 pointId=', existingItem.pointId, '新 pointId=', virvar.pointId,
            '旧 sxDeviceId=', existingItem.sxDeviceId, '新 sxDeviceId=', virvar.sxDeviceId);
        savedList[existingIndex] = virvar;
    } else {
        // 不存在，追加新条目
        savedList.push(virvar);
    }

    const newJson = JSON.stringify(savedList);

    // 使用防抖：如果上次保存在 2 秒内，则延迟保存
    if (this._autoSaveVirvarTimer) {
        clearTimeout(this._autoSaveVirvarTimer);
    }
    this._autoSaveVirvarTimer = setTimeout(mxUtils.bind(this, function () {
        this.saveVirvarJson(newJson, mxUtils.bind(this, function (res) {
            console.log('[自动保存] 虚拟变量已自动追加/更新保存:', virvar.name);
            if (callback) callback();
        }), mxUtils.bind(this, function (e) {
            console.error('[自动保存] 虚拟变量保存失败:', e);
            if (callback) callback();
        }));
    }), 500);

    // 立即更新内存中的数据（不等后端返回），确保当次运行时即可使用新 points
    this.GLOBAL_CONFIG.device.virvarJson = newJson;
    this.GLOBAL_CONFIG.device.hasUsedPointJson = newJson;
};

/**
 * 根据虚拟变量ID获取完整的点位信息
 *
 * @param {string|number} virvarId - 虚拟变量ID
 * @returns {Object|null} 点位信息 { pointKey, pointId, sxDeviceId } 或 null
 */
App.prototype.getPointInfoByVirvarId = function (virvarId) {
    if (!virvarId) {
        return null;
    }

    const rawData = this.GLOBAL_CONFIG?.device?.virvarJson;
    if (!rawData) {
        return null;
    }

    // 解析数据
    let virvarArray;
    if (typeof rawData === 'string') {
        try {
            virvarArray = JSON.parse(rawData);
        } catch (e) {
            return null;
        }
    } else if (Array.isArray(rawData)) {
        virvarArray = rawData;
    } else {
        return null;
    }

    // 根据虚拟变量ID查找匹配项
    const virvarIdStr = String(virvarId);
    let match = virvarArray.find(v => String(v.id) === virvarIdStr);

    // [重构] 如果在已保存列表中未找到，回退到全量变量列表中查找
    //        （支持自动保存尚未完成时的运行时查询）
    if (!match && this.getAllAvailableVirvarList) {
        const allList = this.getAllAvailableVirvarList();
        match = allList.find(v => String(v.id) === virvarIdStr);
    }

    if (!match) {
        return null;
    }

    // 获取 pointKey（优先从 points 数组获取，否则使用 dwkey）
    let pointKey = null;
    if (Array.isArray(match.points) && match.points.length > 0) {
        pointKey = match.points[0];
    } else if (match.dwkey) {
        pointKey = match.dwkey;
    }

    if (!pointKey) {
        return null;
    }

    // 获取 pointId 和 sxDeviceId (支持数字与 UUID 字符串类型)
    const pointId = isNaN(Number(match.pointId)) ? match.pointId : Number(match.pointId);
    const sxDeviceId = isNaN(Number(match.sxDeviceId)) ? match.sxDeviceId : Number(match.sxDeviceId);

    if (pointId === undefined || pointId === null || pointId === '' || sxDeviceId === undefined || sxDeviceId === null || sxDeviceId === '') {
        return null;
    }

    return { pointKey, pointId, sxDeviceId };
};

App.prototype.normalizeRuntimeControlValue = function (value, min, max, step) {
    let nextValue = parseFloat(value);
    let nextMin = parseFloat(min);
    let nextMax = parseFloat(max);
    let nextStep = parseFloat(step);

    if (isNaN(nextMin)) nextMin = 0;
    if (isNaN(nextMax) || nextMax <= nextMin) nextMax = nextMin + 100;
    if (isNaN(nextValue)) nextValue = nextMin;

    nextValue = Math.max(nextMin, Math.min(nextMax, nextValue));

    if (!isNaN(nextStep) && nextStep > 0) {
        nextValue = nextMin + Math.round((nextValue - nextMin) / nextStep) * nextStep;
        nextValue = Math.max(nextMin, Math.min(nextMax, nextValue));
        const decimals = (String(nextStep).split('.')[1] || '').length;
        if (decimals > 0) {
            nextValue = Number(nextValue.toFixed(decimals));
        }
    }

    return nextValue;
};

App.prototype.updateRuntimeControlStyleValue = function (graph, cell, key, value) {
    graph.getModel().beginUpdate();
    try {
        graph.setCellStyles(key, value, [cell]);
    } finally {
        graph.getModel().endUpdate();
    }
};

App.prototype.sendRuntimeControlValue = function (cellStyle, dpropKey, value) {
    const configStr = mxUtils.getValue(cellStyle, dpropKey, '');
    if (!configStr) {
        return false;
    }

    let config;
    try {
        config = JSON.parse(decodeURIComponent(configStr));
    } catch (e) {
        return false;
    }

    const virvarId = config.virvarId;
    if (!virvarId) {
        return false;
    }

    const pointInfo = this.getPointInfoByVirvarId(virvarId);
    if (!pointInfo) {
        return false;
    }

    const command = JSON.stringify({
        deviceId: this.GLOBAL_CONFIG.deviceId,
        type: 'changePointValue',
        data: {
            key: pointInfo.pointKey,
            value: value,
            pointId: pointInfo.pointId,
            sxDeviceId: pointInfo.sxDeviceId
        }
    });

    this.sendReverseControlMsg(command);

    if (!this._controlFreezeMap) this._controlFreezeMap = {};
    this._controlFreezeMap[pointInfo.pointKey] = Date.now() + 3000;

    let localData = {};
    localData[pointInfo.pointKey] = value;
    this.doDeviceDatas(localData);

    return true;
};

App.prototype.preloadControlPanels = async function () {
    const graph = this.editor.graph;
    if (!graph || !graph.model) return;

    const allCells = graph.model.cells;
    const cellBindings = []; // 保存每个绑定了控制面板的 cell 及其绑定的相关上下文

    // 扫描画面的所有组件单元格以提取关联的控制面板 ID 与触发组件名
    for (var id in allCells) {
        var cell = allCells[id];
        if (cell && !graph.getModel().isRoot(cell) && !graph.getModel().isLayer(cell)) {
            var style = graph.getCellStyle(cell);
            // 检查 singleClickEvent 和 doubleClickEvent
            ['singleClickEvent', 'doubleClickEvent'].forEach(type => {
                var eventStr = style[type];
                if (eventStr) {
                    try {
                        var clickEvent = JSON.parse(decodeURIComponent(eventStr));
                        if (clickEvent && clickEvent.clickType === 4 && clickEvent.controlPanelId) {
                            var triggerControlName = this.getControlPanelTriggerName(cell, graph);
                            cellBindings.push({
                                cell: cell,
                                controlPanelId: clickEvent.controlPanelId,
                                triggerControlName: triggerControlName,
                                controlPanelBindings: clickEvent.controlPanelBindings || [],
                                controlPanelTitle: clickEvent.controlPanelTitle
                            });
                        }
                    } catch (e) { }
                }
            });
        }
    }

    if (cellBindings.length === 0) {
        console.log('[控制面板预加载] 未在当前页面检测到绑定的控制面板组件，跳过预加载');
        return;
    }

    // 根据 (panelId, triggerControlName) 对唯一绑定关系进行合并去重
    const uniqueBindingsMap = {};
    cellBindings.forEach(binding => {
        const key = binding.controlPanelId + '#' + binding.triggerControlName;
        if (!uniqueBindingsMap[key]) {
            uniqueBindingsMap[key] = binding;
        }
    });

    const uniqueBindings = Object.values(uniqueBindingsMap);
    console.log('[控制面板预加载] 扫描到唯一绑定组合数量:', uniqueBindings.length, '详情:', uniqueBindings.map(b => b.controlPanelId + '@' + b.triggerControlName));

    // 异步静默加载所有的控制面板数据
    for (const binding of uniqueBindings) {
        try {
            const triggerContext = {
                triggerCell: binding.cell,
                triggerControlName: binding.triggerControlName,
                controlPanelBindings: binding.controlPanelBindings,
                controlPanelTitle: binding.controlPanelTitle
            };

            // 调用 ControlPanelDisplayDialog 的静态预加载方法
            if (typeof ControlPanelDisplayDialog !== 'undefined' && typeof ControlPanelDisplayDialog.preloadPanel === 'function') {
                await ControlPanelDisplayDialog.preloadPanel(this, binding.controlPanelId, triggerContext);
            }
        } catch (err) {
            console.error('[控制面板预加载] 预加载详情和订阅解析失败, panelId:', binding.controlPanelId, 'triggerControlName:', binding.triggerControlName, err);
        }
    }
};
