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
import { mxClient, mxEvent, mxEventObject, mxResources, mxUtils, mxPoint } from './core/mxgraph';

import { mxBasePath, rcMqttConfig, wsApiUrl } from './constant';
import request from "@/components/editor/js/utils/request.js";
import $ from "jquery";
import ErchenchiControlDialog from './js/dialogs/ErchenchiControlDialog';
import CustomControlDialog from './js/dialogs/CustomControlDialog';
import ControlPanelDisplayDialog from './js/dialogs/ControlPanelDisplayDialog';
import DataDetailPanelDialog from './js/dialogs/DataDetailPanelDialog';
import ConfigurablePanelDialog from './js/dialogs/ConfigurablePanelDialog';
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
    api.getDeviceList({page: 1, pageSize: 9999 }).then(res => {
        if (res.code === 200 && res.result && res.result.records) {
            res.result.records.forEach(device => {
                const sn = device.snSerial || device.sn || device.id;
                const name = device.name || device.title || 'Unknown';
                if (sn) this.deviceMap[sn] = name;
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
    // console.log('changeVirvarValueMap-message合并结果', JSON.stringify(this.lastPointData));

    // ========== 【核心修改】使用当前系统时间生成时分秒并缓存 ==========
    try {
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const timePart = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

        // 更新localStorage中的时间记录（保留最近10条）
        const cached = localStorage.getItem('time');
        const arr = (cached ? JSON.parse(cached) : []).concat(timePart).slice(-10);
        localStorage.setItem('time', JSON.stringify(arr));
    } catch (e) {
        console.error('当前时间记录失败:', e);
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
        if (usedArr.length > 0 && this.lastPointData && Object.keys(this.lastPointData).length > 0) {
            var suffixRepaired = 0;
            usedArr.forEach(item => {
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
            if (nextKeys.length > 0 && mxUtils.isNotNullOrUndefined(item.points) && item.points.length > 0) {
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
        for (var rawKey in next) {
            this.virvarValueMap[rawKey] = next[rawKey];
        }
    } else {
        // console.log('ajkshfgaskjfhaskjfhashjj11111111111111111111111111111111111111');
    }
    // ========== 虚拟变量逻辑结束 ==========
};
App.prototype.openClickListener = function () {
    const graph = this.editor.graph;
    const click = graph.click;
    graph.click = mxUtils.bind(this, function (evt) {
        click.apply(graph, arguments);
        if (evt && (evt.state || evt.sourceState)) {
            let oneCell = (evt.state || evt.sourceState).cell;
            if (oneCell) {
                if (this.cellSingleClickTimeOut != null) {
                    clearTimeout(this.cellSingleClickTimeOut);
                    this.cellSingleClickTimeOut = null;
                }
                this.cellSingleClickTimeOut = setTimeout(mxUtils.bind(this, function () {
                    this.firePreviewMouseEvent('click', oneCell)
                }), 300);
            }
        }
    });
    const dblClick = graph.dblClick;
    graph.dblClick = mxUtils.bind(this, function (evt, oneCell) {
        dblClick.apply(graph, arguments);
        if (this.cellSingleClickTimeOut != null) {
            clearTimeout(this.cellSingleClickTimeOut);
            this.cellSingleClickTimeOut = null;
        }
        if (evt && oneCell) {
            this.firePreviewMouseEvent('dbClick', oneCell);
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

    const applyHover = function (state) {
        if (!state) return;
        const applyToNode = function(node) {
            if (!node) return;
            node.style.transition = 'filter 0.2s ease, transform 0.2s ease';
            node.style.filter = 'brightness(1.15) contrast(1.05) drop-shadow(0 0 3px rgba(54,162,235,0.4))';
        };
        if (state.shape && state.shape.node) applyToNode(state.shape.node);
        if (state.text && state.text.node) applyToNode(state.text.node);
    };

    const releaseHover = function (state) {
        if (!state) return;
        const releaseNode = function(node) {
            if (!node) return;
            node.style.transition = 'filter 0.2s ease, transform 0.2s ease';
            node.style.filter = '';
        };
        if (state.shape && state.shape.node) releaseNode(state.shape.node);
        if (state.text && state.text.node) releaseNode(state.text.node);
    };

    graph.addMouseListener({
        mouseDown: function () {},
        mouseMove: function (sender, me) {
            let cell = me.getCell();
            let targetCell = cell;

            if (cell && !isInteractiveComponent(cell)) {
                let parentCell = graph.model.getParent(cell);
                if (parentCell && graph.model.isVertex(parentCell) && isInteractiveComponent(parentCell)) {
                    targetCell = parentCell;
                } else {
                    targetCell = null;
                }
            } else if (!cell) {
                targetCell = null;
            }

            if (targetCell !== currentHoveredCell) {
                if (currentHoveredCell && currentHoveredState) {
                    releaseHover(currentHoveredState);
                }
                currentHoveredCell = targetCell;
                currentHoveredState = targetCell ? graph.view.getState(targetCell) : null;

                if (currentHoveredCell && currentHoveredState) {
                    applyHover(currentHoveredState);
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
    });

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
    console.log('[触发名称-入口] hasUsedPointJson 虚拟变量数量:', usedArr.length);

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
    console.log('[触发名称-入口] 候选 cell 数量:', candidateCells.length);

    for (let i = 0; i < candidateCells.length; i++) {
        const currentCell = candidateCells[i];
        const cellStyle = graph.getCellStyle(currentCell);
        const rcDprop = mxUtils.getValue(cellStyle, 'rcDprop', '');
        const cellStyleStr = currentCell.getStyle ? currentCell.getStyle() : '';
        console.log('[触发名称-遍历] cell索引:', i, 'rcDprop:', rcDprop);
        console.log('[触发名称-遍历] cell完整style:', cellStyleStr);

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

                    console.log('[触发名称-dprop] propKey:', propKeys[j], 'virvarIds:', virvarIds);

                    for (let k = 0; k < virvarIds.length; k++) {
                        const name = getVirvarName(virvarIds[k]);
                        console.log('[触发名称-查找] virvarId:', virvarIds[k], '找到name:', name);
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

        const dataTitle = mxUtils.getValue(cellStyle, 'dataTitle', '');
        console.log('[触发名称-遍历] cell索引:', i, 'dataTitle:', dataTitle);
        if (dataTitle) {
            console.log('[触发名称-成功] 通过 dataTitle 找到:', dataTitle);
            return dataTitle;
        }

        const title = mxUtils.getValue(cellStyle, 'title', '');
        console.log('[触发名称-遍历] cell索引:', i, 'title:', title);
        if (title) {
            console.log('[触发名称-成功] 通过 title 找到:', title);
            return title;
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

                        let isOn = currentVal === 'ON' || currentVal === '1' || String(currentVal).toLowerCase() === 'true';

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

                        // 冻结保护：在冻结期内忽略该点位的 MQTT 推送旧值，防止开关跳回
                        if (!this._controlFreezeMap) this._controlFreezeMap = {};
                        this._controlFreezeMap[pointKey] = Date.now() + 3000; // 冻结 3 秒

                        // 立即更新由于网络延迟可能导致 UI 跳变，这里先乐观更新
                        // console.log('DEBUG: Updating switch visual');
                        // 注意：UI 更新需要的是内部映射状态（1 为开，0 为关），而不是下发的设备原值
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
                    // 【特效1】触发组件边框发光闪烁动画
                    this.triggerCellGlowEffect(oneCell, graph);
                    new ControlPanelDisplayDialog(this, clickEvent.controlPanelId, {
                        triggerCell: oneCell,
                        triggerControlName: this.getControlPanelTriggerName(oneCell, graph),
                        controlPanelBindings: clickEvent.controlPanelBindings || []
                    }).show();
                }
            } else if (clickEvent.clickType === 5) {
                // 跳转组态
                if (mxUtils.isNotNullOrUndefined(clickEvent.changeScadaId)) {
                    var baseUrl = window.location.origin + window.location.pathname;
                    var targetUrl = baseUrl + '?deviceId=' + clickEvent.changeScadaId;
                    window.open(targetUrl, '_blank');
                }
            }
        }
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
            console.log('[RC-MQTT] 收到组态数据消息', new Date().toISOString());
            localStorage.setItem(cacheKey, message);
            var t0 = performance.now();
            this.doDeviceDatas(JSON.parse(message));
            console.log('[RC-MQTT] 渲染耗时', (performance.now() - t0).toFixed(1) + 'ms');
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
                        console.log('[SxDevice-WS] 收到实时数据:', JSON.stringify(pointData));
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

    // 冻结保护：过滤掉刚下发控制的点位的旧值，防止乐观更新被延迟到达的旧数据覆盖
    if (this._controlFreezeMap) {
        var now = Date.now();
        var filtered = false;
        for (var fk in message) {
            if (this._controlFreezeMap[fk] && now < this._controlFreezeMap[fk]) {
                console.log('[冻结保护] 忽略点位', fk, '的旧值:', message[fk], '（冻结剩余', (this._controlFreezeMap[fk] - now), 'ms）');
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
    // 缓存在 localStorage 中，仅用于下一次重新运行时极速载入
    try {
        var deviceId = this.GLOBAL_CONFIG.deviceId;
        if (deviceId) {
            localStorage.setItem('rc_last_device_data_' + deviceId, JSON.stringify(this.lastPointData));
            localStorage.setItem('rc_last_device_data_time_' + deviceId, Date.now().toString());
        }
    } catch (e) {
        console.error('[initLatest] 保存本地最新数据缓存失败:', e);
    }

    const graph = this.editor.graph;
    // console.log("graph",graph);
    const allCells = graph.model.cells;
    // console.log("allCells",allCells);
    try {
        if (!allCells || Object.keys(allCells).length <= 0) return;
        // console.log('App.prototype.doDeviceDatas-allCells:', allCells);
        // 记录最新点位值
        //this.GLOBAL_CONFIG['lastData'] = event.dataPoints;
        for (let i in allCells) {
            let oneCell = allCells[i];
            // console.log('App.prototype.doDeviceDatas-for-i:', i, oneCell);
            if (!graph.getModel().isRoot(oneCell)) {
                this.mappingCellDprop(graph, oneCell);

                // 向趋势图组件推送实时数据
                try {
                    var cellState = graph.getView().getState(oneCell);
                    if (cellState && cellState.shape && cellState.shape.cst &&
                        cellState.shape.cst.SHAPE_NAME === 'mxgraph.rc.mxRc_trendChart') {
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
        let rcDpropValue = mxUtils.getValue(cellStyle, rcCommonDprops[j], null);
        try {
            if (mxUtils.isNullOrUndefined(rcDpropValue)) {
                // 如果样式中缺失该属性但它在 rcDprop 中定义了，尝试从静态配置映射中加载默认值
                if (StaticPointPropMap[rcCommonDprops[j]]) {
                    rcDpropValue = JSON.parse(JSON.stringify(StaticPointPropMap[rcCommonDprops[j]]));
                }
            } else {
                rcDpropValue = JSON.parse(decodeURIComponent(rcDpropValue));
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
                    } else if (hasValidVirvarIds && rcDpropValue.virvarIds[0]) {
                        // 对于有多个 virvarIds 的情况（如果适用），暂时取第一个值作为主要输出
                        outputValue = this.virvarValueMap[rcDpropValue.virvarIds[0]];
                    }
                    // 调试：跟踪绑定变量值读取
                    if (hasValidVirvar && outputValue === undefined) {
                        console.log('[mappingCellDprop] 未命中 virvarId:', rcDpropValue.virvarId, 'virvarValueMap keys:', Object.keys(this.virvarValueMap || {}).slice(0, 10).join(','));
                    }
                    // console.log('[mappingCellDprop-读取] cellId:', oneCell.id, 'propKey:', rcCommonDprops[j], 'virvarId:', rcDpropValue.virvarId, 'value:', outputValue, 'consType:', rcDpropValue.consType);
                    if (hasValidVirvar) {
                        console.log('[mappingCellDprop DEBUG] cellId:', oneCell.id, 'virvarId:', rcDpropValue.virvarId, 'outputValue:', outputValue, 'dpropKey:', rcDpropValue.dpropKey, 'consType:', rcDpropValue.consType);
                    }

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
                        if (rcDpropValue.outputType === 1) {
                            outputValue = rcDpropValue.prefix + outputValue;
                        } else if (rcDpropValue.outputType === 2) {
                            outputValue = outputValue + rcDpropValue.suffix;
                        } else if (rcDpropValue.outputType === 3) {
                            outputValue = rcDpropValue.prefix + outputValue + rcDpropValue.suffix;
                        }
                        this.setDpropValueKeyData(graph, oneCell, cellStyle, rcDpropValue, outputValue);
                    } else if (rcDpropValue.consType === 5) {
                        // 多变量组件：每个条件行有独立的 virvarId
                        if (rcDpropValue.dpropKey === 'multiVarStateImageValues') {
                            var mappedCon;
                            if (rcDpropValue.logicMode) {
                                mappedCon = this.evaluateMultiVarLogicConditions(rcDpropValue, this.virvarValueMap);
                            } else {
                                mappedCon = this.evaluateMultiVarConditions(rcDpropValue.cons, this.virvarValueMap);
                            }
                            if (mappedCon !== null) {
                                // 根据 valType 决定写图片还是文字
                                this.setMultiVarStateDisplay(graph, oneCell, cellStyle, mappedCon);
                            }
                        } else {
                            // 原有单变量逻辑
                            let mappedVal = mxUtils.getConditionValue(rcDpropValue.cons, outputValue);
                            if (rcDpropValue.dpropKey === 'commonFontColor') {
                                console.log('[mappingCellDprop] commonFontColor cellId:', oneCell.id, 'virvarId:', rcDpropValue.virvarId, 'outputValue:', outputValue, 'mappedVal:', mappedVal, 'cons:', JSON.stringify(rcDpropValue.cons));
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
                    // 二沉池 (Erchenchi): 如果未绑定变量，支持使用静态数值控制状态
                    if (rcDpropValue.dpropKey === 'erchenchiStatusValues') {
                        let staticVal = mxUtils.getValue(cellStyle, 'staticStatusValue', null);
                        if (staticVal === null || staticVal === undefined) {
                            // 备选方案：直接从样式字符串解析
                            let rawStyle = mxUtils.getCellStyleWithStr(oneCell.getStyle() || '');
                            staticVal = rawStyle['staticStatusValue'];
                        }

                        console.log(`[mappingCellDprop] StatusIndicator staticVal detected:`, staticVal);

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
        const fn = new Function(...varNames, 'Math', '"use strict"; return (' + formula + ')');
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

        // 反向遍历：后面的条件优先级更高（last-match-wins）
        for (var i = conditions.length - 1; i >= 0; i--) {
            var con = conditions[i];
            if (!con.virvarId) continue;
            if (con.val === null || con.val === undefined) continue;

            var outputValue = virvarValueMap[con.virvarId];
            if (outputValue === undefined || outputValue === null) continue;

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
        if (!Array.isArray(variables) || variables.length === 0) return null;
        if (!Array.isArray(cons) || cons.length === 0) return null;

        // 收集变量名和值
        var varNames = [];
        var varValues = [];
        for (var v = 0; v < variables.length; v++) {
            var vari = variables[v];
            if (!vari.name || !vari.virvarId) continue;
            varNames.push(vari.name);
            var rawValue = virvarValueMap[vari.virvarId];
            var value;
            if (rawValue !== undefined && rawValue !== null && !isNaN(Number(rawValue))) {
                value = Number(rawValue);
            } else {
                value = 0;
            }
            varValues.push(value);
        }
        if (varNames.length === 0) return null;

        // 反向遍历：后面的条件优先级更高（last-match-wins）
        for (var i = cons.length - 1; i >= 0; i--) {
            var state = cons[i];
            if (!state.val) continue;
            if (!state.formula || typeof state.formula !== 'string' || state.formula.trim() === '') continue;

            try {
                var fn = new Function(varNames, '"use strict"; return (' + state.formula + ')');
                var result = fn.apply(null, varValues);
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
    // 向下兼容：旧数据无 valType 字段时默认图片模式
    var valType = con.valType || 'image';
    graph.getModel().beginUpdate();
    try {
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
        this.fireEvent(new mxEventObject('styleChanged', 'keys', [], 'values', [], 'cells', [oneCell]));
    } finally {
        graph.getModel().endUpdate();
    }
};

App.prototype.setDpropValueKeyData = function (graph, oneCell, cellStyle, rcDpropValue, outputValue) {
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
            console.log(`setDpropValueKeyData, visible:${val}`);
            return;
        } else if (key === 'value') {
            // 二沉池 (Erchenchi) 状态指示灯专用逻辑
            let erchenchiType = mxUtils.getValue(cellStyle, 'erchenchiType', null);
            if (erchenchiType == null) {
                erchenchiType = mxUtils.getCellStyleWithStr(oneCell.getStyle() || '')['erchenchiType'];
            }

            if (erchenchiType === 'statusIndicator') {
                console.log(`[StatusIndicator] Processing value: "${outputValue}", CellID: ${oneCell.id}`);
                let targetText = null;
                let targetColor = null;

                const valStr = (outputValue != null) ? String(outputValue).trim() : '';
                const valLower = valStr.toLowerCase();
                const numVal = parseFloat(valStr);

                // Check custom conditions first
                const customStopStr = mxUtils.getValue(cellStyle, 'statusStopValues', '');
                const customRunStr = mxUtils.getValue(cellStyle, 'statusRunValues', '');

                if (customStopStr || customRunStr) {
                    const stopVals = customStopStr ? customStopStr.split(',').map(function(s) { return s.trim().toLowerCase(); }) : [];
                    const runVals = customRunStr ? customRunStr.split(',').map(function(s) { return s.trim().toLowerCase(); }) : [];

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

                        if (!domHasFocus && child.getValue() != outputValue) {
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

            if (!domHasFocus && oneCell.getValue() != outputValue) {
                // 调试：文本框值变更
                if (rcDpropValue.dpropKey === 'htmlTextInputDefaultValues') {
                    console.log('[setValue] 文本框 cellId:', oneCell.id, 'oldValue:', oneCell.getValue(), '→ newValue:', outputValue);
                }
                graph.getModel().beginUpdate();
                try {
                    graph.getModel().setValue(oneCell, outputValue);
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
                // 调试：确认值已更新到cell
                if (rcDpropValue.dpropKey === 'htmlTextInputDefaultValues') {
                    console.log('[setDpropValueKeyData] 文本框更新 cellId:', oneCell.id, 'newValue:', outputValue, 'isTextInput:', isTextInput, 'container:', !!container);
                }
            }
            // 状态指示灯或数据显示组件属性变更后，强制刷新图元显示并触发即时重绘
            if (erchenchiType === 'statusIndicator' || erchenchiType === 'dataDisplay') {
                graph.refresh(oneCell);
            }
            console.log('[setDpropValueKeyData END] cellId:', oneCell.id, 'newValue:', outputValue, 'currentCellVal:', oneCell.getValue(), 'erchenchiType:', erchenchiType);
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
            console.log(`setDpropValueKeyData, style:${key}, value:${outputValue}`);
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

EditorUi.prototype.save2Server = function (preview, server) {
    // console.log('save2Server', preview, server);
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
                window.open(`${window.location.origin}/preview?deviceId=${this.GLOBAL_CONFIG.deviceId}`);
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
    const virvarList = virvarJsonStr && virvarJsonStr.length > 0 ? JSON.parse(virvarJsonStr) : [];
    console.log('hasUsedPointJson 收集开始，virvarJson 条目数=', virvarList.length);
    const virvarById = virvarList.reduce((m, it) => {
        if (mxUtils.isNotNullOrUndefined(it.id)) {
            m[`${it.id}`] = it;
        }
        return m;
    }, {});

    // [新增] 用于通过 pointKey 查找虚拟变量（控制面板通过点位绑定，而非虚拟变量 ID）
    const virvarByPointKey = virvarList.reduce((m, it) => {
        if (it.points && it.points.length > 0) {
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
            if (it.points && it.points.length > 0) {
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
    let existingArr = [];
    const existingJson = this.GLOBAL_CONFIG.device.hasUsedPointJson;
    if (existingJson && existingJson.length > 0) {
        try {
            existingArr = JSON.parse(existingJson);
        } catch (e) {
            existingArr = [];
        }
    }
    const map = {};
    const push = (it) => {
        if (mxUtils.isNotNullOrUndefined(it) && mxUtils.isNotNullOrUndefined(it.id)) {
            map[`${it.id}`] = it;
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
    const dataSourceType = this.GLOBAL_CONFIG['DATA_SOURCE_TYPE'];
    let isConnected = false;
    if (dataSourceType === 'mqtt') {
        isConnected = !!(this.mqttClient && this.mqttClient.connected);
    } else if (dataSourceType === 'websocket') {
        isConnected = !!(this.websocketClient && this.websocketClient.connected);
    } else if (dataSourceType === 'http') {
        isConnected = !!this.httpClient;
    }
    if (!isConnected) {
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
    const savedList = json && json.length > 0 ? JSON.parse(json) : [];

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
    let savedList = json && json.length > 0 ? JSON.parse(json) : [];

    // 【核心修复】改为 upsert 策略：
    // 如果已存在相同 ID 的条目，比较其 points 是否已经是最新的。
    // - 若 points 完全一致，跳过（避免无谓的写入）。
    // - 若 points 不同（如旧条目保存了错误的 t_xxx_... 合成键），则用新数据替换旧条目，
    //   确保运行时 changeVirvarValueMap 能以正确的 key 匹配 MQTT 推送数据。
    const existingIndex = savedList.findIndex(item => item.id + '' === virvar.id + '');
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
                                controlPanelBindings: clickEvent.controlPanelBindings || []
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
                controlPanelBindings: binding.controlPanelBindings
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
