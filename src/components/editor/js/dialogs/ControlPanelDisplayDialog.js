import { mxWindow, mxUtils, mxCodec, mxEvent, mxConstants } from "../../core/mxgraph";
import { Graph } from "../Graph";
import api from "../utils/api";
import { StaticPointPropMap } from "../panels/datas/StaticPropMap";
import { strictRegexMatch } from "../utils/regexStrictMatch";

// 限制控制台调试输出以清理运行时冗余日志，但允许诊断及调试输出以定位回显问题，符合 Google 编程规范
var console = {
    log: function () {
        var args = Array.prototype.slice.call(arguments);
        if (args.length > 0 && typeof args[0] === 'string') {
            var msg = args[0];
            // 允许控制面板加载、缓存、正则绑定、UUID修正、API拉取、诊断、数据重算等关键日志输出
            if (msg.indexOf('[控制面板') > -1 || 
                msg.indexOf('[正则') > -1 || 
                msg.indexOf('[诊断') > -1 || 
                msg.indexOf('[运行时') > -1 || 
                msg.indexOf('[后缀') > -1 || 
                msg.indexOf('[SN') > -1 || 
                msg.indexOf('[Popup') > -1 || 
                msg.indexOf('控制面板') > -1 || 
                window.RUOCHEN_DEBUG) {
                window.console.log.apply(window.console, arguments);
            }
        }
    },
    warn: function () { window.console.warn.apply(window.console, arguments); },
    error: function () { window.console.error.apply(window.console, arguments); },
    info: function () { window.console.info.apply(window.console, arguments); }
};

/**
 * 规避编译打包 drop_console 消除的诊断日志包装器 (已按需静默，符合 Google 编程规范)
 */
var safeLog = function () {
    // 拖拽功能调试已验证完毕，此处设为静默以保持控制台清洁
};

export default ControlPanelDisplayDialog;

// 页面 session 级内存缓存：原始 XML 缓存和预载绑定后的 XML 缓存
var _rawPanelCache = {};
var _boundPanelCache = {};

// 监听编辑页保存面板的跨 Tab 广播，收到后清除对应缓存，下次打开时重新拉取
if (typeof BroadcastChannel !== 'undefined') {
    var _panelUpdateChannel = new BroadcastChannel('rc-scada-panel-updates');
    _panelUpdateChannel.onmessage = function (e) {
        if (e.data && e.data.type === 'panel-updated' && e.data.panelId) {
            delete _rawPanelCache[e.data.panelId];
            for (var key in _boundPanelCache) {
                if (key.startsWith(e.data.panelId + '#') || key === e.data.panelId) {
                    delete _boundPanelCache[key];
                }
            }
            console.log('[控制面板缓存] 跨Tab通知：已清除缓存, panelId:', e.data.panelId);
        }
    };
}

/**
 * 静默预加载控制面板内容与样式，并异步进行正则点位绑定与 MQTT 订阅更新
 * 符合 Google 编程规范，包含详细 the 中文注释
 * @param {App} app - 主应用实例
 * @param {string} panelId - 控制面板 ID
 * @param {Object} triggerContext - 触发上下文
 */
ControlPanelDisplayDialog.preloadPanel = async function (app, panelId, triggerContext) {
    if (!panelId) return;

    var triggerControlName = triggerContext ? triggerContext.triggerControlName || '' : '';
    var cacheKey = panelId + '#' + triggerControlName;

    // 如果已经在预绑定缓存中，说明已经加载过了，跳过重复载入与计算
    if (_boundPanelCache[cacheKey] && _boundPanelCache[cacheKey].content) {
        return;
    }

    try {
        console.log('[控制面板预加载] 开始静默加载与绑定, panelId:', panelId, 'triggerControlName:', triggerControlName);
        
        // 1. 获取 raw 面板详情（带缓存，避免同个 panelId 多次重复发起网络请求）
        var panel = null;
        if (_rawPanelCache[panelId]) {
            panel = _rawPanelCache[panelId];
        } else {
            var directRes = await api.getControlPanelByIdRemote({ id: panelId });
            var directData = directRes.data || directRes;
            if (directData) {
                if (directData.result && directData.result.content) panel = directData.result;
                else if (directData.content) panel = directData;
                else if (directData.data && directData.data.content) panel = directData.data;
            }
            if (panel && panel.content) {
                _rawPanelCache[panelId] = panel;
                console.log('[控制面板预加载] 成功下载并缓存原始 XML 数据, panelId:', panelId);
            }
        }

        if (panel && panel.content) {
            // 2. 针对具有正则绑定的面板，离屏创建临时 mxGraph 解析绑定并触发 MQTT 订阅更新
            var dialog = new ControlPanelDisplayDialog(app, panel, triggerContext);
            
            // 离屏渲染容器和 Graph，确保不渲染到可见 DOM 中，无任何闪烁
            var tempDiv = document.createElement('div');
            tempDiv.style.width = '1000px';
            tempDiv.style.height = '1000px';
            var tempGraph = new Graph(tempDiv, null, null, app.editor.graph.getStylesheet(), app.editor.graph.themes);
            tempGraph.isChromeless = true;
            tempGraph.isControlPanel = true; // 标记此图表为控制面板图表，便于调试和日志输出

            // 解码 XML 载入 model 并初始化图层关系
            var doc = mxUtils.parseXml(panel.content);
            var codec = new mxCodec(doc);
            codec.decode(doc.documentElement, tempGraph.getModel());
            tempGraph.setDefaultParent(null);

            // 触发静默正则绑定、变量合成与 MQTT 数据预订阅
            console.log('[控制面板预加载] 开始执行离屏正则绑定解析, panelId:', panelId, 'triggerControlName:', triggerControlName);
            await dialog.applyRegexBindings(tempGraph);
            console.log('[控制面板预加载] 离屏正则绑定解析与预订阅完成, panelId:', panelId, 'triggerControlName:', triggerControlName);

            // 3. 将绑定后的 model 重新序列化为 XML 写入预绑定缓存中，以便在点击时能同步渲染
            var enc = new mxCodec();
            var node = enc.encode(tempGraph.getModel());
            var boundXml = mxUtils.getXml(node);

            _boundPanelCache[cacheKey] = {
                content: boundXml,
                updateTime: panel.updateTime || 0,
                id: panel.id,
                name: panel.name,
                remark: panel.remark,
                isBound: true
            };
            console.log('[控制面板预加载] 已成功缓存预绑定后的面板模型, cacheKey:', cacheKey);
        }
    } catch (e) {
        console.warn('[控制面板预加载] 静默加载失败, panelId:', panelId, 'triggerControlName:', triggerControlName, e);
    }
};

function ControlPanelDisplayDialog(app, panelOrId, triggerContext) {
    this.app = app;
    this.triggerContext = triggerContext || {};
    this.triggerControlName = this.triggerContext.triggerControlName || '';
    this.triggerCell = this.triggerContext.triggerCell || null;
    // 提取面板关闭时的回调（由 App.js 传入，用于关闭后清除触发组件的持久高光）
    this.onClose = typeof this.triggerContext.onClose === 'function'
        ? this.triggerContext.onClose
        : null;
    if (typeof panelOrId === 'object') {
        this.panel = panelOrId;
        this.panelId = panelOrId.id;
    } else {
        this.panelId = panelOrId;
        this.panel = null;
    }
}

/**
 * 获取全屏状态下的挂载父容器和视口尺寸。
 * 全屏模式下，mxWindow 必须追加到全屏容器内（top layer），否则会被全屏元素遮挡。
 */
ControlPanelDisplayDialog.prototype.getFullscreenContext = function() {
    var fsElement = document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.msFullscreenElement ||
        document.mozFullScreenElement ||
        null;
    if (fsElement) {
        return {
            mountParent: fsElement,
            viewportWidth: fsElement.clientWidth,
            viewportHeight: fsElement.clientHeight
        };
    }
    return {
        mountParent: document.body,
        viewportWidth: document.body.clientWidth,
        viewportHeight: document.body.clientHeight
    };
};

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

/**
 * 计算控制面板 swimlane 的圆角半径，与 mxSwimlane.getSwimlaneArcSize / paintVertexShape 保持一致。
 * 用于让外层 mxWindow 外壳的 border-radius 跟随面板圆角，避免外层"直角背景"在底部透出多余直角。
 * 非圆角面板返回小圆角(2px)兜底。
 */
function computeSwimlaneArcRadius(swimlaneCell, graph, w, h) {
    var fallback = 2;
    try {
        if (!swimlaneCell || !graph) return fallback;
        var style = graph.getCellStyle(swimlaneCell);
        var rounded = mxUtils.getValue(style, 'rounded', 0);
        if (rounded != 1 && rounded != '1') return fallback; // 非圆角面板保持小圆角
        var start = parseFloat(mxUtils.getValue(style, 'startSize', 30)) || 30;
        var horizontal = mxUtils.getValue(style, 'horizontal', 1) == 1;
        start = Math.min(start, horizontal ? h : w);
        var r;
        if (mxUtils.getValue(style, 'absoluteArcSize', 0) == 1) {
            var absArc = parseFloat(mxUtils.getValue(style, 'arcSize', 10)) || 10;
            r = Math.min(w / 2, Math.min(h / 2, absArc / 2));
        } else {
            // 默认 arcSize = RECTANGLE_ROUNDING_FACTOR(0.15) * 100 = 15
            var f = parseFloat(mxUtils.getValue(style, 'arcSize', 15)) / 100;
            r = start * f * 3;
        }
        r = Math.min((horizontal ? h : w) - start, Math.min(start, r));
        if (!isFinite(r) || r < 0) r = fallback;
        return Math.round(r);
    } catch (e) {
        return fallback;
    }
}

ControlPanelDisplayDialog.prototype.show = async function () {
    var self = this;
    
    // ====================================================================
    // 防止连续点击导致弹出多个控制面板，要求只有第一个点击生效
    // 使用 panelId 和 triggerCell 的 id 作为唯一标识
    // ====================================================================
    var singletonId = 'rc-cp-wnd-' + this.panelId + '-' + (this.triggerCell ? this.triggerCell.id : '');
    if (document.getElementById(singletonId)) {
        return;
    }

    var panel = null;
    var isBound = false;
    var cacheKey = this.panelId + '#' + this.triggerControlName;

    // 优先从预绑定缓存中获取，这样可以跳过后续的接口请求和正则绑定解析过程
    var cachedBound = _boundPanelCache[cacheKey];
    if (cachedBound && cachedBound.content) {
        panel = cachedBound;
        isBound = true;
        console.log('[控制面板缓存] 命中预绑定缓存, cacheKey:', cacheKey);
    } else {
        var cachedRaw = _rawPanelCache[this.panelId];
        if (cachedRaw && cachedRaw.content) {
            panel = cachedRaw;
            console.log('[控制面板缓存] 命中原始面板缓存, panelId:', this.panelId);
        }
    }

    // ====================================================================
    // 【重构】步骤1：立即计算触发组件位置，创建窗口壳体并展示 loading 动画
    //         让用户在点击瞬间就能看到面板窗口弹出，消除感知延迟
    // ====================================================================
    var triggerGeo = this.getTriggerGeometry();

    // ====================================================================
    // 【优化】在创建 shell 前，尝试同步获取面板数据并解析真实尺寸
    // 第二次打开时缓存命中，shell 直接用真实尺寸，展开动画即最终尺寸，
    // 避免"先展开到默认大小，再过渡到真实大小"的两段动画问题
    // ====================================================================
    var targetW = 280;
    var targetH = 400;

    // 同步解析面板 XML 中的 swimlane 尺寸
    var parsePanelSize = function (content) {
        try {
            var doc = mxUtils.parseXml(content);
            var root = doc.documentElement;
            var swimlane = root.querySelector('mxCell[style*="swimlane"]');
            if (swimlane) {
                var geo = swimlane.querySelector('mxGeometry');
                if (geo) {
                    return {
                        w: parseFloat(geo.getAttribute('width')) || 0,
                        h: parseFloat(geo.getAttribute('height')) || 0
                    };
                }
            }
        } catch (e) { /* ignore */ }
        return null;
    };

    // 按优先级同步获取面板内容：构造函数传入 > 内存缓存
    var earlyPanel = panel || (this.panel && this.panel.content ? this.panel : null);
    if (earlyPanel) {
        var size = parsePanelSize(earlyPanel.content);
        if (size && size.w > 0 && size.h > 0) {
            targetW = size.w;
            targetH = size.h;
        }
    }

    var shellResult = this.createLoadingShell(triggerGeo, targetW, targetH);
    var wnd = shellResult.wnd;
    this.wnd = wnd; // 保存 wnd 引用，以便 App.js 跨组件对其进行强制关闭

    // 覆盖销毁方法以记录状态，防止异步渲染时在已被销毁的窗口上继续渲染造成内存泄露或报错
    var originalDestroy = wnd.destroy;
    wnd.destroy = function () {
        wnd._destroyed = true;
        // 清理 resize 重定位监听，避免窗口关闭后残留空回调
        if (wnd._rcRecenterOnResize) {
            mxEvent.removeListener(window, 'resize', wnd._rcRecenterOnResize);
            wnd._rcRecenterOnResize = null;
        }
        originalDestroy.call(wnd);
    };
    
    // 给窗口壳体赋予唯一 ID
    if (wnd && wnd.div) {
        wnd.div.id = singletonId;
    }

    var shellContainer = shellResult.container;
    var loadingEl = shellResult.loadingEl;

    // ====================================================================
    // 步骤2：异步加载面板数据（窗口已可见，用户不再感到延迟）
    // ====================================================================
    if (this.panel && this.panel.content) {
        panel = this.panel;
    }

    if (!panel) {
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

        // 再次检查缓存（防止前后台异步竞争情况）
        if (_boundPanelCache[cacheKey] && _boundPanelCache[cacheKey].content) {
            panel = _boundPanelCache[cacheKey];
            isBound = true;
        } else if (_rawPanelCache[panelId] && _rawPanelCache[panelId].content) {
            panel = _rawPanelCache[panelId];
        } else {
            try {
                var directRes = await api.getControlPanelByIdRemote({ id: panelId });
                var directData = directRes.data || directRes;
                if (directData) {
                    var directPanel = null;
                    if (directData.result && directData.result.content) directPanel = directData.result;
                    else if (directData.content) directPanel = directData;
                    else if (directData.data && directData.data.content) directPanel = directData.data;
                    if (directPanel && directPanel.content) {
                        var remoteTime = directPanel.updateTime || 0;
                        _rawPanelCache[panelId] = directPanel;
                        console.log('[控制面板缓存] 已写入原始面板缓存, panelId:', panelId, 'updateTime:', remoteTime);
                        panel = directPanel;
                    }
                }
            } catch (directErr) {
                console.warn('[控制面板加载] queryById 失败, 降级:', directErr);
                if (_rawPanelCache[panelId]) {
                    console.log('[控制面板缓存] API 失败，使用原始面板缓存降级, panelId:', panelId);
                    panel = _rawPanelCache[panelId];
                }
            }
        }

        if (!panel) {
            var scadaId = getQueryParam('scadaId') || getQueryParam('id') || getQueryParam('deviceId');
            var extractList = function (res) {
                var data = res.data || res;
                var list = [];
                if (data && (data.code === 200 || data.success)) {
                    if (data.result && Array.isArray(data.result.records)) list = data.result.records;
                    else if (data.result && Array.isArray(data.result)) list = data.result;
                    else if (data.data && Array.isArray(data.data)) list = data.data;
                } else if (Array.isArray(data)) {
                    list = data;
                }
                return list;
            };
            try {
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
                globalList = globalList.filter(function (p) { return !p.scadaId; });
                panel = projectList.concat(globalList).find(function (p) { return String(p.id) === String(panelId); });
                if (panel && panel.content) {
                    var remoteTime = panel.updateTime || 0;
                    _rawPanelCache[panelId] = panel;
                    console.log('[控制面板缓存] list fallback 已写入原始面板缓存, panelId:', panelId);
                }
                if (!panel || !panel.content) {
                    // 加载失败，关闭 loading 壳体
                    self.closeWindowWithAnimation(wnd);
                    mxUtils.alert('无法加载控制面板数据 (ID: ' + panelId + ')');
                    return;
                }
            } catch (listErr) {
                self.closeWindowWithAnimation(wnd);
                mxUtils.alert('无法加载控制面板数据');
                return;
            }
        }
    }

    // ====================================================================
    // 步骤3：数据就绪，填充真实内容到已展开的窗口中
    // ====================================================================
    // 在 API 异步等待结束后，必须检查窗口是否已在加载期间被用户或新打开的面板销毁，防止重复注册事件监听器导致内存泄露
    if (wnd._destroyed) {
        console.log('[控制面板] 数据准备就绪，但窗口已被提前关闭/销毁，终止渲染。');
        return;
    }

    try {
        self.isBound = isBound;
        await self.createDialog(panel, wnd, shellContainer, loadingEl, triggerGeo);
    } catch (e) {
        console.error('[控制面板] createDialog 渲染失败:', e);
        self.closeWindowWithAnimation(wnd);
        mxUtils.alert('渲染控制面板失败');
    }
};

/**
 * 【新增】获取触发组件的完整几何信息（屏幕坐标 + 尺寸）
 * 用于计算动画的起始状态（位置、大小比例）
 * @returns {{ x: number, y: number, width: number, height: number, centerX: number, centerY: number }}
 */
ControlPanelDisplayDialog.prototype.getTriggerGeometry = function() {
    if (this.triggerCell && this.app && this.app.editor && this.app.editor.graph) {
        var graph = this.app.editor.graph;
        var state = graph.view.getState(this.triggerCell);
        if (state) {
            var container = graph.container;
            var rect = container.getBoundingClientRect();
            // 考虑滚动偏移量，获取组件在视口中的精确位置
            var scrollLeft = container.scrollLeft || 0;
            var scrollTop = container.scrollTop || 0;
            var compX = rect.left + state.x - scrollLeft;
            var compY = rect.top + state.y - scrollTop;
            var compW = state.width;
            var compH = state.height;
            return {
                x: compX,
                y: compY,
                width: compW,
                height: compH,
                centerX: compX + compW / 2,
                centerY: compY + compH / 2
            };
        }
    }
    // 降级：返回视口中心点（兼容全屏模式）
    var ctx = this.getFullscreenContext();
    return {
        x: ctx.viewportWidth / 2 - 40,
        y: ctx.viewportHeight / 2 - 40,
        width: 80,
        height: 80,
        centerX: ctx.viewportWidth / 2,
        centerY: ctx.viewportHeight / 2
    };
};

/**
 * 【新增】立即创建窗口壳体（loading态），点击瞬间展示
 * 从触发组件的位置+尺寸开始，做平移放大动画展开到屏幕中央
 * @param {Object} triggerGeo - 触发组件的几何信息
 * @returns {{ wnd: mxWindow, container: HTMLElement, loadingEl: HTMLElement }}
 */
ControlPanelDisplayDialog.prototype.createLoadingShell = function(triggerGeo, targetW, targetH) {
    var self = this;

    // 注入全局 CSS 动画定义（仅首次）
    if (!document.getElementById('rc-panel-anim-style')) {
        var styleEl = document.createElement('style');
        styleEl.id = 'rc-panel-anim-style';
        styleEl.textContent =
            // loading 旋转动画
            '@keyframes rcPanelLoadingSpin {' +
            '  0%   { transform: rotate(0deg); }' +
            '  100% { transform: rotate(360deg); }' +
            '}' +
            // loading 脉冲光晕
            '@keyframes rcPanelLoadingPulse {' +
            '  0%,100% { opacity: 0.3; }' +
            '  50%     { opacity: 1.0; }' +
            '}';
        document.head.appendChild(styleEl);
    }

    // loading 壳体初始尺寸（数据加载期间的待展示尺寸）
    var shellW = targetW || 280;
    var shellH = targetH || 400;

    // 创建 loading 容器
    var container = document.createElement('div');
    container.style.overflow = 'hidden';
    container.style.background = '#0a1a3c';
    container.style.position = 'relative';
    container.style.width = shellW + 'px';
    container.style.height = shellH + 'px';
    container.style.display = 'flex';
    container.style.alignItems = 'center';
    container.style.justifyContent = 'center';

    // loading 动画元素
    var loadingEl = document.createElement('div');
    loadingEl.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:14px;';
    loadingEl.innerHTML =
        '<div style="width:36px;height:36px;border:3px solid rgba(0,210,255,0.2);border-top-color:rgba(0,210,255,0.9);border-radius:50%;animation:rcPanelLoadingSpin 0.8s linear infinite;"></div>' +
        '<div style="color:rgba(0,210,255,0.7);font-size:13px;font-family:Arial,sans-serif;animation:rcPanelLoadingPulse 1.5s ease-in-out infinite;">加载控制面板...</div>';
    container.appendChild(loadingEl);

    // 窗口最终位置(屏幕中央)——兼容全屏模式
    var fsCtx = this.getFullscreenContext();
    var finalX = (fsCtx.viewportWidth - shellW) / 2;
    var finalY = (fsCtx.viewportHeight - shellH) / 2;

    // 创建 mxWindow（放置在最终位置）
    var wnd = new mxWindow('控制面板', container, finalX, finalY, shellW, shellH, false, true);

    // 【全屏兼容】将窗口追加到全屏容器内，避免被 top layer 遮挡
    if (fsCtx.mountParent !== document.body && wnd.div) {
        fsCtx.mountParent.appendChild(wnd.div);
        // 全屏容器通常 position 非static，absolute定位的子元素相对它定位，无需额外调整
    }
    wnd.minimizable = false;
    wnd.maximizable = false;
    wnd.setScrollable(false);
    wnd.setResizable(false);
    wnd.setClosable(true);

    // 隐藏标题栏
    if (wnd.table != null && wnd.table.rows.length > 0) {
        wnd.table.rows[0].style.display = 'none';
    }

    // ── 先让窗口可见，再设置动画初始态 ──
    wnd.setVisible(true);

    // ── 动画核心：从组件位置/尺寸 → 屏幕中央 ──
    if (wnd.div != null) {
        wnd.div.style.boxShadow = '0 0 20px rgba(0,0,0,0.8)';
        wnd.div.style.border = '1px solid #1e3a6e';
        wnd.div.style.borderRadius = '2px';
        wnd.div.style.background = '#0a1a3c';
        wnd.div.style.overflow = 'hidden';

        // 计算缩放比例：组件尺寸 / 窗口尺寸
        var scaleX = triggerGeo.width / shellW;
        var scaleY = triggerGeo.height / shellH;
        var initScale = Math.max(0.05, Math.min(scaleX, scaleY));

        // 计算位移：从窗口最终中心到组件中心的偏移
        var wndCenterX = finalX + shellW / 2;
        var wndCenterY = finalY + shellH / 2;
        var offsetX = triggerGeo.centerX - wndCenterX;
        var offsetY = triggerGeo.centerY - wndCenterY;

        // 第一步：显式禁用 transition，设置初始状态（组件位置 + 缩小 + 半透明）
        wnd.div.style.transition = 'none';
        wnd.div.style.transformOrigin = '50% 50%';
        wnd.div.style.transform = 'translate(' + offsetX + 'px, ' + offsetY + 'px) scale(' + initScale + ')';
        wnd.div.style.opacity = '0.2';

        // 第二步：强制浏览器同步计算布局，确保初始状态已提交到渲染引擎
        void wnd.div.getBoundingClientRect();

        // 第三步：启用 transition 并设置最终状态，浏览器检测到状态变化触发过渡动画
        wnd.div.style.transition = 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease-out';
        wnd.div.style.transform = 'translate(0, 0) scale(1)';
        wnd.div.style.opacity = '1';

        // 保存触发几何信息和窗口位置，供关闭动画和后续内容填充时使用
        wnd._rcTriggerGeo = triggerGeo;
        wnd._rcFinalPos = { x: finalX, y: finalY, w: shellW, h: shellH };

        // 【Bug修复·固定】分辨率/窗口尺寸变化时重新居中浮窗，避免画布 fitView 缩放后浮窗位置脱钩错位
        // 设计上控制面板浮窗始终居中于视口，故 resize 时按当前视口与窗口尺寸重新计算中心坐标
        wnd._rcRecenterOnResize = function () {
            if (!wnd.div || wnd._destroyed) return;
            var fs = self.getFullscreenContext();
            var curW = wnd.div.offsetWidth || (wnd._rcFinalPos ? wnd._rcFinalPos.w : shellW);
            var curH = wnd.div.offsetHeight || (wnd._rcFinalPos ? wnd._rcFinalPos.h : shellH);
            var nx = (fs.viewportWidth - curW) / 2;
            var ny = (fs.viewportHeight - curH) / 2;
            wnd.div.style.transition = 'none';
            wnd.div.style.left = nx + 'px';
            wnd.div.style.top = ny + 'px';
            wnd._rcFinalPos = { x: nx, y: ny, w: curW, h: curH };
        };
        mxEvent.addListener(window, 'resize', wnd._rcRecenterOnResize);
    }
    if (wnd.td != null) {
        wnd.td.style.background = 'transparent';
        wnd.td.style.border = 'none';
        wnd.td.style.padding = '0px';
    }

    // 关闭按钮
    var closeBtn = document.createElement('div');
    closeBtn.className = 'rc-close-btn';
    closeBtn.innerHTML = '✕';
    closeBtn.style.cssText = 'position:absolute;top:8px;right:10px;width:24px;height:24px;line-height:24px;text-align:center;font-size:16px;color:#ccc;cursor:pointer;z-index:10000;transition:color 0.2s;';
    closeBtn.title = '关闭';
    closeBtn.onmouseover = function () { this.style.color = '#ff4d4f'; };
    closeBtn.onmouseout = function () { this.style.color = '#ccc'; };
    mxEvent.addListener(closeBtn, 'click', function (evt) {
        evt.stopPropagation();
        self.closeWindowWithAnimation(wnd);
    });
    container.appendChild(closeBtn);

    // 【注意】点击外部关闭在 createDialog 中注册，此处暂不注册，避免 loading 态被误关闭

    return { wnd: wnd, container: container, loadingEl: loadingEl };
};

// ============================================================
// [重构] 使用 findMonitorByRegex 接口替代全量遍历
// 旧方案：获取所有设备 → 遍历所有设备的所有点位 → 客户端过滤
// 新方案：直接调用 /device/findMonitorByRegex 接口，由服务端返回匹配结果
// ============================================================
ControlPanelDisplayDialog.prototype.fetchMonitorByRegex = async function (regexSn, regexFunction) {
    try {
        const res = await api.findMonitorByRegex({
            regexSn: regexSn || '',
            regexFunction: regexFunction || ''
        });
        const points = normalizeListResponse(res);
        console.log('[正则绑定] findMonitorByRegex 返回点位数:', points.length, 'regexSn:', regexSn, 'regexFunction:', regexFunction);
        return points;
    } catch (e) {
        console.error('[正则绑定] findMonitorByRegex 接口调用失败:', e);
        return [];
    }
};

ControlPanelDisplayDialog.prototype.applyRegexBindings = async function (graph) {
    var self = this; // [修复] 保存 this 引用，供嵌套的普通函数（非箭头函数）使用
    const allCells = graph.model.cells;

    // 正则字段严格匹配：转发到共享工具 regexStrictMatch（禁止子串/部分匹配）
    const testRegexMatch = (pattern, val) => strictRegexMatch(pattern, val);

    // [重构] 不再从面板读取 regexSn，改为直接使用触发组件的控件名称
    // 控件名称即为 regexSn，与面板组件上的 regexFunction 共同定位绑定点位
    const activeRegexSn = this.triggerControlName;

    console.log('[正则绑定-入口] activeRegexSn:', JSON.stringify(activeRegexSn));
    if (!activeRegexSn) {
        console.log('[正则绑定-入口] activeRegexSn 为空，直接退出');
        return;
    }

    // 先快速遍历检查是否有配置了 regexField 或 regexFunction 的控件，如果没有则直接退出，省去大量的网络请求和后端遍历
    // [修复] 编辑器实际使用 'regexFunction' 作为 style key（见 ElementRegexComponentPanel），必须同时检查
    let hasRegexField = false;
    for (var id in allCells) {
        var cell = allCells[id];
        if (!graph.getModel().isRoot(cell)) {
            const regexField = getStyleProp(cell, graph, 'regexField', '') || getStyleProp(cell, graph, 'regexFunction', '');
            if (regexField) {
                hasRegexField = true;
                console.log('[正则绑定-入口] 发现正则组件, cellId:', cell.id, 'regexField/regexFunction:', regexField);
                break;
            }
            
            // 检查 rcDprop 中是否包含 regexFunction
            const rcDpropStr = getStyleProp(cell, graph, 'rcDprop', '');
            if (rcDpropStr) {
                var propKeysArr = rcDpropStr.split(',').filter(k => k);
                // 对组件实际配过的通用属性也加入遍历（避免漏掉显示隐藏等不在 rcDprop 上的属性，保持与绑定逻辑一致）
                if (typeof StaticPointPropMap !== 'undefined' && StaticPointPropMap) {
                    Object.keys(StaticPointPropMap).forEach(k => {
                        if (!propKeysArr.includes(k) && getStyleProp(cell, graph, k, '')) {
                            propKeysArr.push(k);
                        }
                    });
                }
                for (let i = 0; i < propKeysArr.length; i++) {
                    const propStr = getStyleProp(cell, graph, propKeysArr[i], '');
                    if (propStr) {
                        try {
                            const propObj = JSON.parse(decodeURIComponent(propStr));
                            if (propObj && propObj.regexFunction) {
                                hasRegexField = true;
                                console.log('[正则绑定-入口] 发现正则组件(通过属性级配置), cellId:', cell.id, 'propKey:', propKeysArr[i], 'regexFunction:', propObj.regexFunction);
                                break;
                            }
                        } catch (e) { }
                    }
                }
                // 公式计算器与多变量状态组件：检查 variables/cons 数组中每个变量/条件的 regexFunction
                if (!hasRegexField) {
                    for (let i = 0; i < propKeysArr.length; i++) {
                        const propStr = getStyleProp(cell, graph, propKeysArr[i], '');
                        if (propStr) {
                            try {
                                const propObj = JSON.parse(decodeURIComponent(propStr));
                                if (propObj) {
                                    if (propKeysArr[i] === 'formulaCalculatorValues' && Array.isArray(propObj.variables)) {
                                        for (var fvi = 0; fvi < propObj.variables.length; fvi++) {
                                            if (propObj.variables[fvi] && propObj.variables[fvi].regexFunction) {
                                                hasRegexField = true;
                                                console.log('[正则绑定-入口] 发现公式计算器变量正则, cellId:', cell.id, 'variable:', propObj.variables[fvi].name, 'regexFunction:', propObj.variables[fvi].regexFunction);
                                                break;
                                            }
                                        }
                                    } else if (propKeysArr[i] === 'multiVarStateImageValues') {
                                        if (propObj.logicMode && Array.isArray(propObj.variables)) {
                                            for (var mvi = 0; mvi < propObj.variables.length; mvi++) {
                                                if (propObj.variables[mvi] && propObj.variables[mvi].regexFunction) {
                                                    hasRegexField = true;
                                                    console.log('[正则绑定-入口] 发现多变量状态逻辑变量正则, cellId:', cell.id, 'variable:', propObj.variables[mvi].name, 'regexFunction:', propObj.variables[mvi].regexFunction);
                                                    break;
                                                }
                                            }
                                        } else if (!propObj.logicMode && Array.isArray(propObj.cons)) {
                                            for (var mci = 0; mci < propObj.cons.length; mci++) {
                                                if (propObj.cons[mci] && propObj.cons[mci].regexFunction) {
                                                    hasRegexField = true;
                                                    console.log('[正则绑定-入口] 发现多变量状态条件变量正则, cellId:', cell.id, 'conditionIndex:', mci, 'regexFunction:', propObj.cons[mci].regexFunction);
                                                    break;
                                                }
                                            }
                                        }
                                    }
                                }
                            } catch (e) { }
                            if (hasRegexField) break;
                        }
                    }
                }
                if (hasRegexField) break;
            }
        }
    }

    if (!hasRegexField) {
        console.log('[正则控制面板] 当前控制面板是普通面板(未配置 regexField/regexFunction)，跳过所有后端点位匹配数据遍历。');
        return;
    }

    let staticBindings = this.triggerContext.controlPanelBindings;
    let allPoints = [];

    // [兼容性修复] 检测旧版 staticBindings 是否缺少 deviceId 或 dataType
    if (staticBindings && staticBindings.length > 0) {
        // 资深全栈架构师安全检查：检查点位信息是否完全缺失（即 undefined），防范老版本导出数据缺项。
        // 对于直接挂在主设备下而没有子设备ID的物理变量，deviceId 字段其值可能为 null，这不属于未定义的旧版数据，因此应该被认定为有效绑定。
        const isOldVersion = staticBindings.some(b => b.rawPoint && (b.rawPoint.deviceId === undefined || b.rawPoint.dataType === undefined));
        if (isOldVersion) {
            console.warn('[正则绑定-兼容] 检测到控制面板绑定的旧缓存数据（缺少 deviceId 或 dataType），已忽略旧缓存并强制重新进行网络匹配');
            staticBindings = null; // 忽略不完整的静态绑定，强制走 allPoints 匹配
        }
    }
    
    if (staticBindings && staticBindings.length > 0) {
        console.log('[正则绑定-入口] 采用编辑态预缓存的点位映射，直接装载，跳过网络查询');
    } else {
        // [重构] 使用 findMonitorByRegex 接口，传入 regexSn 由服务端直接过滤
        // 不再遍历所有设备的所有点位，大幅减少网络请求和数据传输
        allPoints = await this.fetchMonitorByRegex(activeRegexSn, '');
        console.log('[正则绑定-入口] findMonitorByRegex 返回点位数:', allPoints ? allPoints.length : 0);
        if (!Array.isArray(allPoints) || allPoints.length === 0) {
            console.log('[正则绑定-入口] 点位列表为空，直接退出');
            return;
        }
        // [修复] 将 rcVariableList 中的 dwkey 回填到 monitor point 上
        // 确保后续 getOrCreateVirvarFromPoint 和其他使用 point.dwkey 的地方都能拿到正确的 key
        var tempRcVarList = (this.app.GLOBAL_CONFIG && this.app.GLOBAL_CONFIG.templete && this.app.GLOBAL_CONFIG.templete.rcVariableList) || [];
        var dwkeyById = {};
        // 先从 virvarJson 填充（可能含过期设备SN前缀的旧key）
        var virvarJsonStr = this.app.GLOBAL_CONFIG && this.app.GLOBAL_CONFIG.device && this.app.GLOBAL_CONFIG.device.virvarJson;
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
        // 后用 rcVariableList 覆盖，确保当前设备的正确 dwkey 优先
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
    }

    const matchedVirvars = [];
    const matchedPointValueMap = {};

    // ============================================================
    // [修复] 预加载系统虚拟变量列表和 rcVariableList
    // 正则绑定找到点位后，优先复用已存在的系统虚拟变量（普通绑定格式），
    // 确保后端能正确识别并推送真实数据
    // ============================================================
    const rcVarList = (this.app.GLOBAL_CONFIG && this.app.GLOBAL_CONFIG.templete && this.app.GLOBAL_CONFIG.templete.rcVariableList) || [];
    const rcVarByPointId = {};
    rcVarList.forEach(function (v) {
        if (v && v.id != null && v.dwkey) {
            rcVarByPointId[String(v.id)] = v;
        }
    });
    console.log('[正则绑定-诊断] rcVarList 条目数:', rcVarList.length, 'rcVarByPointId 条目数:', Object.keys(rcVarByPointId).length);
    if (rcVarList.length > 0) {
        var sample = rcVarList[0];
        console.log('[正则绑定-诊断] rcVarList[0] 样本: id:', sample.id, 'name:', sample.name, 'dwkey:', sample.dwkey, 'deviceId:', sample.deviceId);
    }

    // 加载已存在的 virvarJson，用于查找已注册的系统虚拟变量
    const existingVirvarJsonStr = (this.app.GLOBAL_CONFIG && this.app.GLOBAL_CONFIG.device && this.app.GLOBAL_CONFIG.device.virvarJson) || '[]';
    let existingVirvarArr = [];
    try { existingVirvarArr = JSON.parse(existingVirvarJsonStr); } catch (e) { existingVirvarArr = []; }

    // 补充系统虚拟变量：从 rcVariableList 生成与 genDefaultVirvarList 一致的系统虚拟变量
    // 确保即使 virvarJson 中没有保存过，也能通过 pointId/pointKey 找到正确的系统虚拟变量
    var sysVirvarFromRc = rcVarList.map(function (item, i) {
        // Google 编程规范：优先采用 stable 且唯一的 dwkey 作为系统虚拟变量唯一标识符 id；若 dwkey 不存在则降级为数字索引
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
    // 合并：saved virvar 优先，系统 virvar 补充
    var allVirvarForIndex = existingVirvarArr.slice();
    var savedIdSet = {};
    existingVirvarArr.forEach(function (v) {
        if (v && v.id != null) savedIdSet[String(v.id)] = true;
    });
    sysVirvarFromRc.forEach(function (v) {
        if (v && v.id != null && !savedIdSet[String(v.id)]) {
            allVirvarForIndex.push(v);
        }
    });

    // 辅助判断：pointKey 是否为合法的 MQTT key（非 UUID 格式）
    var isGoodPointKey = function (pk) {
        if (!pk || typeof pk !== 'string') return false;
        // UUID 格式（20+位纯hex）视为非法 pointKey
        if (/^[0-9a-f]{20,}$/i.test(pk)) return false;
        return true;
    };
    // 辅助判断：virvar 是否具有合法的 points
    var hasGoodPoints = function (v) {
        return v && Array.isArray(v.points) && v.points.length > 0 && isGoodPointKey(v.points[0]);
    };

    // 按 pointId 建立索引，快速查找
    const virvarByPointId = {};
    // 按 pointKey（points 数组中的值）建立索引，用于兜底查找
    const virvarByPointKey = {};
    allVirvarForIndex.forEach(function (v) {
        if (v && v.pointId != null) {
            var existing = virvarByPointId[String(v.pointId)];
            // 覆盖条件：空位、或现有条目的 points 为 UUID 格式而新条目的 points 合法
            if (!existing || (!hasGoodPoints(existing) && hasGoodPoints(v))) {
                virvarByPointId[String(v.pointId)] = v;
            }
        }
        if (v && Array.isArray(v.points)) {
            v.points.forEach(function (pk) {
                if (pk != null && pk !== '') {
                    var existing = virvarByPointKey[String(pk)];
                    if (!existing || (!hasGoodPoints(existing) && hasGoodPoints(v))) {
                        virvarByPointKey[String(pk)] = v;
                    }
                }
            });
        }
    });

    // ============================================================
    // 辅助函数：根据监控点位信息获取或创建虚拟变量对象
    // [重构] 优先从 virvarJson 中查找已存在的系统虚拟变量（普通绑定），
    //        只有找不到时才创建新的虚拟变量，并使用与 genDefaultVirvarList 一致的格式
    // ============================================================
    const getOrCreateVirvarFromPoint = (point, targetRemark) => {
        // [兼容性修复] 提前计算 pointKey，以便修复旧的或损坏的 virvar
        // ── 第一步：从 rcVariableList 中查找对应的点位信息，获取正确的 dwkey ──
        const rcVar = rcVarByPointId[String(point.id)];
        let pointKey = '';
        if (rcVar && rcVar.dwkey) {
            pointKey = rcVar.dwkey;
            console.log('[正则绑定-普通绑定] 从 rcVariableList 获取 dwkey:', pointKey, 'pointId:', point.id);
        }

        // ── 第二步：fallback 从 point 本身提取 ──
        if (!pointKey) {
            pointKey = point.pointKey || point.dwkey || point.key || point.dataKey || '';
            if (typeof pointKey === 'string' && (pointKey.trim() === '' || pointKey === '-')) {
                pointKey = '';
            }
            // [修复] 如果从 point 属性取到的 pointKey 是 UUID 格式，清空以便后续合成
            if (pointKey && /^[0-9a-f]{20,}$/i.test(pointKey)) {
                console.log('[正则绑定-修复] point 属性中的 pointKey 为 UUID 格式，已忽略:', pointKey);
                pointKey = '';
            }
        }

        // ── 第二步半：使用编辑态预计算的 pointKey（来自 staticBinding）──
        // [修复] 如果预计算的 pointKey 是 UUID 格式，说明是旧版缓存的错误数据，不使用
        if (!pointKey && point._precomputedPointKey) {
            if (/^[0-9a-f]{20,}$/i.test(point._precomputedPointKey)) {
                console.log('[正则绑定-预计算] 预存的 pointKey 为 UUID 格式，已忽略:', point._precomputedPointKey);
            } else {
                pointKey = point._precomputedPointKey;
                console.log('[正则绑定-预计算] 使用编辑态预存的 pointKey:', pointKey, 'pointId:', point.id);
            }
        }

        // ── 第三步：合成 key（最后手段）──
        const hasDataType = point.dataType !== undefined && point.dataType !== null && point.dataType !== '';
        const hasAddress = point.address !== undefined && point.address !== null && point.address !== '';

        // [修复] 当后端返回的 deviceSn 为空时，多级 fallback 获取正确的 MQTT key
        // 后端 findMonitorByRegex 接口经常不返回 deviceSn 字段，但 dataType 和 address 都有
        let effectiveDeviceSn = point.deviceSn || '';
        if (!effectiveDeviceSn && this.app.GLOBAL_CONFIG && this.app.GLOBAL_CONFIG.device) {
            var dev = this.app.GLOBAL_CONFIG.device;
            // 策略1：从设备配置字段中获取 SN
            effectiveDeviceSn = dev.snSerial || dev.sn || '';

            // 策略2：从 slaveUrl 配置中解析 SN
            if (!effectiveDeviceSn && dev.slaveUrl) {
                try {
                    var slaveJson = JSON.parse(decodeURIComponent(dev.slaveUrl));
                    if (slaveJson && slaveJson.sn) {
                        effectiveDeviceSn = slaveJson.sn;
                    } else if (slaveJson && slaveJson.snSerial) {
                        effectiveDeviceSn = slaveJson.snSerial;
                    }
                } catch (e) { /* slaveUrl 解析失败，继续下一个策略 */ }
            }

            if (effectiveDeviceSn) {
                console.log('[正则绑定-修复] 从设备配置获取 SN:', effectiveDeviceSn);
            }
        }

        if (!pointKey && effectiveDeviceSn && hasDataType && hasAddress) {
            pointKey = `t_${effectiveDeviceSn}_${point.dataType}${point.address}`;
        } else if (!pointKey && effectiveDeviceSn && hasAddress) {
            pointKey = `t_${effectiveDeviceSn}_${point.address}`;
        }

        // 策略3（终极 fallback）：从 lastPointData 中已有的 MQTT key 反向匹配
        // 利用 dataType + address 作为后缀，在已知的 MQTT key 中搜索匹配项
        // [修复] 当多个 key 匹配同一后缀时（如 t_nz001_MX1 和 t_sy001_MX1），
        // 优先选择非零/非默认值的 key，因为零值通常是 SxDevice-WS 的初始占位数据
        if (!pointKey && hasDataType && hasAddress && this.app.lastPointData) {
            var suffix = '_' + point.dataType + point.address;
            var lpKeys = Object.keys(this.app.lastPointData);
            var bestMatch = '';
            var bestVal = null;
            for (var ki = 0; ki < lpKeys.length; ki++) {
                if (lpKeys[ki].startsWith('t_') && lpKeys[ki].endsWith(suffix)) {
                    var matchVal = this.app.lastPointData[lpKeys[ki]];
                    if (matchVal !== undefined && matchVal !== null && matchVal !== 0 && matchVal !== '0' && matchVal !== '') {
                        pointKey = lpKeys[ki];
                        console.log('[正则绑定-修复] 从 lastPointData 反向匹配到 MQTT key(非零):', pointKey, 'suffix:', suffix, '值:', matchVal);
                        break;
                    }
                    if (!bestMatch) { bestMatch = lpKeys[ki]; bestVal = matchVal; }
                }
            }
            if (!pointKey && bestMatch) {
                pointKey = bestMatch;
                console.log('[正则绑定-修复] 从 lastPointData 反向匹配到 MQTT key(仅匹配):', pointKey, 'suffix:', suffix, '值:', bestVal);
            }
        }

        // 策略3b：仅用 address 匹配（dataType 可能已包含在 address 中）
        if (!pointKey && hasAddress && this.app.lastPointData) {
            var suffixAddr = '_' + point.address;
            var lpKeys2 = Object.keys(this.app.lastPointData);
            var bestMatch2 = '';
            for (var ki2 = 0; ki2 < lpKeys2.length; ki2++) {
                if (lpKeys2[ki2].startsWith('t_') && lpKeys2[ki2].endsWith(suffixAddr)) {
                    var matchVal2 = this.app.lastPointData[lpKeys2[ki2]];
                    if (matchVal2 !== undefined && matchVal2 !== null && matchVal2 !== 0 && matchVal2 !== '0' && matchVal2 !== '') {
                        pointKey = lpKeys2[ki2];
                        console.log('[正则绑定-修复] 从 lastPointData 反向匹配(仅address,非零)到 MQTT key:', pointKey);
                        break;
                    }
                    if (!bestMatch2) bestMatch2 = lpKeys2[ki2];
                }
            }
            if (!pointKey && bestMatch2) {
                pointKey = bestMatch2;
                console.log('[正则绑定-修复] 从 lastPointData 反向匹配(仅address)到 MQTT key:', pointKey);
            }
        }

        if (!pointKey) {
            pointKey = String(point.id);
        }

        console.log('[正则绑定-诊断] getOrCreateVirvarFromPoint:', 
            'point.id:', point.id, 
            'point.name:', point.name,
            'point.dwkey:', point.dwkey,
            'point.deviceSn:', point.deviceSn,
            'point.dataType:', point.dataType,
            'point.address:', point.address,
            'rcVar命中:', !!rcVar, 
            '最终 pointKey:', pointKey,
            'isUUID:', /^[0-9a-f]{20,}$/i.test(pointKey));

        // ── 第四步：尝试从 virvarJson 中查找已存在的系统虚拟变量 ──
        // 优先根据唯一的 pointKey（dwkey / MQTT 主题）检索，避免由于多个虚拟变量拥有重复的 pointId 导致覆盖冲突
        let existingVirvar = null;
        if (pointKey && isGoodPointKey(pointKey)) {
            const byKey = virvarByPointKey[String(pointKey)];
            if (byKey && hasGoodPoints(byKey)) {
                console.log('[正则绑定] 通过 pointKey 找到已存在的虚拟变量, virvar.id:', byKey.id, 'points:', byKey.points);
                existingVirvar = byKey;
            }
        }

        // 如果通过 pointKey 未检索到已存在虚拟变量，则降级为使用 pointId (UUID) 检索
        if (!existingVirvar) {
            existingVirvar = virvarByPointId[String(point.id)];
            if (existingVirvar) {
                console.log('[正则绑定] 通过 pointId 找到已存在的虚拟变量, virvar.id:', existingVirvar.id, 'points:', existingVirvar.points);
            }
        }

        if (existingVirvar && existingVirvar.points && existingVirvar.points.length > 0) {
            // [数据愈合] 如果虚拟变量的 pointId 与物理点位 id 不一致，说明发生过点位冲突污染，在此进行修正对齐
            if (existingVirvar.pointId !== point.id) {
                console.warn('[正则绑定-修复] 虚拟变量 pointId 冲突，已进行自动愈合修正. virvar.id:', existingVirvar.id, '旧 pointId:', existingVirvar.pointId, '→ 新 pointId:', point.id);
                existingVirvar.pointId = point.id;
                if (point.name) {
                    existingVirvar.name = point.name;
                }
                if (point.deviceId) {
                    existingVirvar.sxDeviceId = point.deviceId;
                }
                const pRegexFunc = point.regexFunction || point.regex_function;
                if (pRegexFunc) {
                    existingVirvar.regexFunction = pRegexFunc;
                }
                const pRegexSn = point.regexSn || point.regex_sn;
                if (pRegexSn) {
                    existingVirvar.regexSn = pRegexSn;
                }
            }

            // [兼容性修复] 自动修复逻辑：如果旧版使用了错误的 point.id 作为 pointKey，或丢失了 sxDeviceId
            if (!isGoodPointKey(existingVirvar.points[0]) && isGoodPointKey(pointKey)) {
                console.warn('[正则绑定-兼容] 检测到旧虚拟变量的 pointKey 为 UUID，正在覆盖修复:', existingVirvar.id, '原:', existingVirvar.points[0], '新:', pointKey);
                existingVirvar.points = [pointKey];
                if (!existingVirvar.sxDeviceId && point.deviceId) {
                    existingVirvar.sxDeviceId = point.deviceId;
                }
            } else if (isGoodPointKey(pointKey) && rcVar && existingVirvar.points[0] !== pointKey) {
                // [修复] 已存在的 virvar 的 points 与当前设备 rcVariableList 的 dwkey 不一致
                // 说明 virvarJson 中保存了旧设备的 SN 前缀，用当前设备的正确 key 覆盖
                console.warn('[正则绑定-修正] 已存在虚拟变量的 points 与当前设备不一致:', existingVirvar.id, '旧:', existingVirvar.points[0], '→ 新:', pointKey);
                existingVirvar.points = [pointKey];
                existingVirvar.dwkey = pointKey;
            } else {
                console.log('[正则绑定-普通绑定] 找到已存在的系统虚拟变量, virvar.id:', existingVirvar.id, 'points:', existingVirvar.points);
            }
            return existingVirvar;
        }

        // ── 第五步：创建新虚拟变量（与 genDefaultVirvarList 格式一致）──
        // 使用 'regex_' 前缀的 ID 避免与已有的顺序 ID 冲突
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
            customFunc: `const params = arguments[0];
const defaultValue = arguments[1];
if(!params || params.length <= 0) return defaultValue;
return params[0];`
        };
        console.log('[正则绑定-新建虚拟变量] virvar.id:', virvar.id, 'points:', virvar.points, 'pointId:', point.id);
        return virvar;
    };

    const extractInitialPointValue = (point) => {
        if (!point || typeof point !== 'object') {
            return undefined;
        }
        const candidates = [
            'currentValue',
            'latestValue',
            'newValue',
            'value',
            'realValue',
            'pointValue',
            'monitorValue',
            'showValue',
            'lastValue',
            'curValue'
        ];
        for (let i = 0; i < candidates.length; i++) {
            const field = candidates[i];
            if (point[field] !== undefined && point[field] !== null && point[field] !== '') {
                return point[field];
            }
        }
        return undefined;
    };

    const extractApiPointValue = (response, pointKey) => {
        if (response === undefined || response === null) {
            return undefined;
        }
        if (typeof response !== 'object') {
            return response;
        }

        const directData = response.data;
        if (directData !== undefined && directData !== null) {
            if (typeof directData !== 'object') {
                return directData;
            }
            if (pointKey && directData[pointKey] !== undefined && directData[pointKey] !== null) {
                return directData[pointKey];
            }
            const nestedCandidates = ['currentValue', 'latestValue', 'newValue', 'value', 'realValue', 'pointValue', 'monitorValue', 'showValue', 'lastValue', 'curValue'];
            for (let i = 0; i < nestedCandidates.length; i++) {
                const field = nestedCandidates[i];
                if (directData[field] !== undefined && directData[field] !== null && directData[field] !== '') {
                    return directData[field];
                }
            }
        }

        const topLevelCandidates = ['currentValue', 'latestValue', 'newValue', 'value', 'realValue', 'pointValue', 'monitorValue', 'showValue', 'lastValue', 'curValue', 'result'];
        for (let i = 0; i < topLevelCandidates.length; i++) {
            const field = topLevelCandidates[i];
            if (response[field] !== undefined && response[field] !== null && response[field] !== '') {
                return response[field];
            }
        }

        return undefined;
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
        if (point.readAndWrite === '1' || point.readAndWrite === 1 || point.readAndWrite === '2' || point.readAndWrite === 2) return true; // 云平台权威：0=读, 1=写, 2=读&写（写/读&写 可下发）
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
            case 'htmlTextareaDefaultValues':
            case 'textOutputValues':
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = 4;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'attr:value';
                }
                propObj.outputType = propObj.outputType || 0;
                console.log('[正则绑定] 文本输出类控件已对齐, virvarId:', matchedVirvar.id, 'dpropKey:', dpropKey);
                break;

            // ── 公式计算器 ──
            case 'formulaCalculatorValues':
                // 公式计算器不走 enrichPropObj 的单变量绑定逻辑
                // 其多变量绑定在 applyRegexBindings 中独立处理
                console.log('[正则绑定] 公式计算器跳过 enrichPropObj, dpropKey:', dpropKey);
                break;

            // ── 参数设定行及文字状态（反向控制组件 或 条件匹配组件）──
            case 'singleDataBindValues':
            case 'stateTextValues':
                if (propObj.consType === undefined || propObj.consType === null) {
                    propObj.consType = dpropKey === 'stateTextValues' ? 5 : 4;
                }
                if (propObj.key === undefined) {
                    propObj.key = 'attr:value';
                }
                propObj.outputType = propObj.outputType || 0;
                console.log('[正则绑定] 状态文字/参数设定行已对齐, virvarId:', matchedVirvar.id, 'dpropKey:', dpropKey);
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

            // 组件级别的 regexFunction（来自"正则功能"tab 配置）
            const cellRegexField = getStyleProp(cell, graph, 'regexFunction', '') || getStyleProp(cell, graph, 'regexField', '');
            const rcDpropStr = getStyleProp(cell, graph, 'rcDprop', '');
            if (!rcDpropStr) {
                continue;
            }

            var propKeysArr = rcDpropStr ? rcDpropStr.split(',').filter(k => k) : [];
            // 对组件实际配过的通用属性也加入遍历（避免漏掉显示隐藏等不在 rcDprop 上的属性）
            if (typeof StaticPointPropMap !== 'undefined' && StaticPointPropMap) {
                Object.keys(StaticPointPropMap).forEach(k => {
                    if (!propKeysArr.includes(k) && getStyleProp(cell, graph, k, '')) {
                        propKeysArr.push(k);
                    }
                });
            }

            console.log('[正则绑定-调试] cellId:', cell.id, '组件级 regexFunction:', cellRegexField, 'propKeys:', propKeysArr);

            // [修复] 在 forEach 外部声明累积变量，用于追踪当前 cell 的最后匹配结果
            // 原代码将 forEach 回调内的 const 变量在外部引用，导致 ReferenceError
            var cellMatchedVirvar = null;
            var cellIsWritable = false;

            // ─── [重构] 处理每个 rcDprop 属性键，支持每属性独立 regexFunction ───
            propKeysArr.forEach(propKey => {
                const propStr = getStyleProp(cell, graph, propKey, '');
                let propObj;

                if (propStr) {
                    try {
                        propObj = JSON.parse(decodeURIComponent(propStr));
                    } catch (e) {
                        console.error('[正则控制面板] 解析已有 dprop 失败, propKey:', propKey, e);
                        return;
                    }
                }

                // [重构] 确定每个属性使用的 regexFunction：
                // 1. 优先使用 dprop 对象内独立配置的 regexFunction（数据面板中用户覆盖的值）
                // 2. 回退到组件级别的 regexFunction（"正则功能"tab 的值）
                const propRegexFunc = (propObj && propObj.regexFunction) ? propObj.regexFunction : '';
                const finalRegexField = propRegexFunc || cellRegexField;

                // 公式计算器：regexFunction 存在每个变量上，不走单字段匹配逻辑
                var isFormulaCalculator = (propKey === 'formulaCalculatorValues' && propObj && Array.isArray(propObj.variables) && propObj.variables.some(function(v) { return v && v.regexFunction; }));
                // 多变量状态组件：支持其在 logicMode 逻辑公式或条件列表下的 regexFunction 匹配
                var isMultiVarStatus = (propKey === 'multiVarStateImageValues' && propObj && (
                    (propObj.logicMode && Array.isArray(propObj.variables) && propObj.variables.some(function(v) { return v && v.regexFunction; })) ||
                    (!propObj.logicMode && Array.isArray(propObj.cons) && propObj.cons.some(function(c) { return c && c.regexFunction; }))
                ));

                if (!finalRegexField && !isFormulaCalculator && !isMultiVarStatus) {
                    // 如果该属性既没有独立的 regexFunction，组件也没有全局的 regexFunction，页不是公式计算器，则跳过该属性的正则绑定
                    return;
                }

                const targetRemark = activeRegexSn + ' / ' + finalRegexField;
                let matchedPoint = null;
                
                if (staticBindings && staticBindings.length > 0) {
                    const staticMatch = staticBindings.find(function(b) {
                        return String(b.cellId) === String(cell.id) && b.propKey === propKey;
                    });
                    if (staticMatch && staticMatch.matched && staticMatch.rawPoint) {
                        matchedPoint = staticMatch.rawPoint;
                        // 将编辑态预计算的 pointKey 附加到 rawPoint，确保 getOrCreateVirvarFromPoint 优先使用
                        if (staticMatch.pointKey && !matchedPoint.dwkey) {
                            matchedPoint._precomputedPointKey = staticMatch.pointKey;
                        }
                        console.log('[正则绑定-静态命中] 找到预存的精准点位映射:', matchedPoint);
                    }
                } else {
                    matchedPoint = allPoints.find(point => {
                        if (!point) return false;
                        const pRegexSn = point.regexSn || point.regex_sn;
                        const pRegexFunc = point.regexFunction || point.regex_function;
                        if (testRegexMatch(pRegexSn, activeRegexSn) && testRegexMatch(pRegexFunc, finalRegexField)) return true;
                        if (point.remark === (activeRegexSn + '_' + finalRegexField)) return true;
                        return false;
                    });
                }
                
                const matchedVirvar = matchedPoint ? getOrCreateVirvarFromPoint(matchedPoint, targetRemark) : null;
                const isWritable = isPointWritable(matchedPoint);

                console.log('[正则绑定-调试] propKey:', propKey, '属性级 regexFunction:', propRegexFunc || '(使用组件级)', '最终:', finalRegexField);
                console.log('[正则绑定-调试] matchedPoint:', matchedPoint ? { id: matchedPoint.id, remark: matchedPoint.remark, dwkey: matchedPoint.dwkey } : null);

                if (!propObj && matchedVirvar) {
                    // dprop 属性尚未创建，从 StaticPointPropMap 深拷贝完整模板
                    if (StaticPointPropMap[propKey]) {
                        propObj = JSON.parse(JSON.stringify(StaticPointPropMap[propKey]));
                    } else {
                        propObj = { dpropKey: propKey, virvarId: null, consType: null, key: null, outputType: 0 };
                    }
                    console.log('[正则绑定] 从模板创建 dprop 对象, propKey:', propKey);
                } else if (!propObj && !matchedVirvar) {
                    // 无匹配点位也无已有配置，跳过
                    return;
                }

                try {
                    // ── 公式计算器特殊处理：多变量逐一绑定 ──
                    if (propKey === 'formulaCalculatorValues' && propObj && Array.isArray(propObj.variables)) {
                        // 遍历每个变量，尝试用其 regexFunction 匹配点位
                        var formulaChanged = false;
                        for (var vi = 0; vi < propObj.variables.length; vi++) {
                            var fv = propObj.variables[vi];
                            if (!fv || !fv.regexFunction) continue;

                            var fvRegexField = fv.regexFunction;
                            var fvTargetRemark = activeRegexSn + ' / ' + fvRegexField;
                            var fvMatchedPoint = null;

                            if (staticBindings && staticBindings.length > 0) {
                                // 静态绑定查找：按 cellId + propKey + variableName 匹配
                                var fvStaticMatch = staticBindings.find(function (b) {
                                    return String(b.cellId) === String(cell.id) &&
                                        b.propKey === propKey &&
                                        b.variableName === fv.name;
                                });
                                if (fvStaticMatch && fvStaticMatch.matched && fvStaticMatch.rawPoint) {
                                    fvMatchedPoint = fvStaticMatch.rawPoint;
                                    // 将编辑态预计算的 pointKey 附加到 rawPoint
                                    if (fvStaticMatch.pointKey && !fvMatchedPoint.dwkey) {
                                        fvMatchedPoint._precomputedPointKey = fvStaticMatch.pointKey;
                                    }
                                }
                            } else {
                                fvMatchedPoint = allPoints.find(function (point) {
                                    if (!point) return false;
                                    var pSn = point.regexSn || point.regex_sn;
                                    var pFunc = point.regexFunction || point.regex_function;
                                    if (testRegexMatch(pSn, activeRegexSn) && testRegexMatch(pFunc, fvRegexField)) return true;
                                    if (point.remark === (activeRegexSn + '_' + fvRegexField)) return true;
                                    return false;
                                });
                            }

                            if (fvMatchedPoint) {
                                var fvVirvar = getOrCreateVirvarFromPoint(fvMatchedPoint, fvTargetRemark);
                                if (fvVirvar) {
                                    fv.virvarId = fvVirvar.id;
                                    matchedVirvars.push(fvVirvar);
                                    var fvPointKey = (fvVirvar.points && fvVirvar.points.length > 0) ? fvVirvar.points[0] : '';
                                    var fvInitVal = extractInitialPointValue(fvMatchedPoint);
                                    if (fvPointKey && fvInitVal !== undefined) {
                                        matchedPointValueMap[String(fvPointKey)] = fvInitVal;
                                    }
                                    formulaChanged = true;
                                    console.log('[正则绑定-公式变量] 变量', fv.name, '已绑定, virvarId:', fvVirvar.id, 'regexFunction:', fvRegexField);
                                }
                            } else {
                                console.log('[正则绑定-公式变量] 变量', fv.name, '未匹配到点位, regexFunction:', fvRegexField);
                            }
                        }
                        // 同步 virvarIds 数组
                        if (formulaChanged) {
                            propObj.virvarIds = propObj.variables
                                .map(function (v) { return v.virvarId; })
                                .filter(function (id) { return id && id !== '' && id !== 'null'; });
                        }
                    } else if (propKey === 'multiVarStateImageValues' && propObj) {
                        // ── 多变量状态组件特殊处理 ──
                        var multiVarChanged = false;
                        if (propObj.logicMode && Array.isArray(propObj.variables)) {
                            // A. 逻辑条件模式（多变量变量列表）
                            for (var vi = 0; vi < propObj.variables.length; vi++) {
                                var fv = propObj.variables[vi];
                                if (!fv || !fv.regexFunction) continue;

                                var fvRegexField = fv.regexFunction;
                                var fvTargetRemark = activeRegexSn + ' / ' + fvRegexField;
                                var fvMatchedPoint = null;

                                if (staticBindings && staticBindings.length > 0) {
                                    var fvStaticMatch = staticBindings.find(function (b) {
                                        return String(b.cellId) === String(cell.id) &&
                                            b.propKey === propKey &&
                                            b.variableName === fv.name;
                                    });
                                    if (fvStaticMatch && fvStaticMatch.matched && fvStaticMatch.rawPoint) {
                                        fvMatchedPoint = fvStaticMatch.rawPoint;
                                        if (fvStaticMatch.pointKey && !fvMatchedPoint.dwkey) {
                                            fvMatchedPoint._precomputedPointKey = fvStaticMatch.pointKey;
                                        }
                                    }
                                } else {
                                    fvMatchedPoint = allPoints.find(function (point) {
                                        if (!point) return false;
                                        var pSn = point.regexSn || point.regex_sn;
                                        var pFunc = point.regexFunction || point.regex_function;
                                        if (testRegexMatch(pSn, activeRegexSn) && testRegexMatch(pFunc, fvRegexField)) return true;
                                        if (point.remark === (activeRegexSn + '_' + fvRegexField)) return true;
                                        return false;
                                    });
                                }

                                if (fvMatchedPoint) {
                                    var fvVirvar = getOrCreateVirvarFromPoint(fvMatchedPoint, fvTargetRemark);
                                    if (fvVirvar) {
                                        fv.virvarId = fvVirvar.id;
                                        matchedVirvars.push(fvVirvar);
                                        var fvPointKey = (fvVirvar.points && fvVirvar.points.length > 0) ? fvVirvar.points[0] : '';
                                        var fvInitVal = extractInitialPointValue(fvMatchedPoint);
                                        if (fvPointKey && fvInitVal !== undefined) {
                                            matchedPointValueMap[String(fvPointKey)] = fvInitVal;
                                        }
                                        multiVarChanged = true;
                                        console.log('[正则绑定-多变量状态-逻辑变量] 变量', fv.name, '已绑定, virvarId:', fvVirvar.id, 'regexFunction:', fvRegexField);
                                    }
                                } else {
                                    console.log('[正则绑定-多变量状态-逻辑变量] 变量', fv.name, '未匹配到点位, regexFunction:', fvRegexField);
                                }
                            }
                            if (multiVarChanged) {
                                propObj.virvarIds = propObj.variables
                                    .map(function (v) { return v.virvarId; })
                                    .filter(function (id) { return id && id !== '' && id !== 'null'; });
                            }
                        } else if (!propObj.logicMode && Array.isArray(propObj.cons)) {
                            // B. 状态列表条件模式（每个条件行）
                            for (var ci = 0; ci < propObj.cons.length; ci++) {
                                var con = propObj.cons[ci];
                                if (!con || !con.regexFunction) continue;

                                var conRegexField = con.regexFunction;
                                var conTargetRemark = activeRegexSn + ' / ' + conRegexField;
                                var conMatchedPoint = null;

                                if (staticBindings && staticBindings.length > 0) {
                                    var conStaticMatch = staticBindings.find(function (b) {
                                        return String(b.cellId) === String(cell.id) &&
                                            b.propKey === propKey &&
                                            b.conIndex === ci;
                                    });
                                    if (conStaticMatch && conStaticMatch.matched && conStaticMatch.rawPoint) {
                                        conMatchedPoint = conStaticMatch.rawPoint;
                                        if (conStaticMatch.pointKey && !conMatchedPoint.dwkey) {
                                            conMatchedPoint._precomputedPointKey = conStaticMatch.pointKey;
                                        }
                                    }
                                } else {
                                    conMatchedPoint = allPoints.find(function (point) {
                                        if (!point) return false;
                                        var pSn = point.regexSn || point.regex_sn;
                                        var pFunc = point.regexFunction || point.regex_function;
                                        if (testRegexMatch(pSn, activeRegexSn) && testRegexMatch(pFunc, conRegexField)) return true;
                                        if (point.remark === (activeRegexSn + '_' + conRegexField)) return true;
                                        return false;
                                    });
                                }

                                if (conMatchedPoint) {
                                    var conVirvar = getOrCreateVirvarFromPoint(conMatchedPoint, conTargetRemark);
                                    if (conVirvar) {
                                        con.virvarId = conVirvar.id;
                                        matchedVirvars.push(conVirvar);
                                        var conPointKey = (conVirvar.points && conVirvar.points.length > 0) ? conVirvar.points[0] : '';
                                        var conInitVal = extractInitialPointValue(conMatchedPoint);
                                        if (conPointKey && conInitVal !== undefined) {
                                            matchedPointValueMap[String(conPointKey)] = conInitVal;
                                        }
                                        multiVarChanged = true;
                                        console.log('[正则绑定-多变量状态-条件变量] 第', ci, '项条件已绑定, virvarId:', conVirvar.id, 'regexFunction:', conRegexField);
                                    }
                                } else {
                                    console.log('[正则绑定-多变量状态-条件变量] 第', ci, '项条件未匹配到点位, regexFunction:', conRegexField);
                                }
                            }
                            if (multiVarChanged) {
                                propObj.virvarIds = propObj.cons
                                    .map(function (c) { return c.virvarId; })
                                    .filter(function (id) { return id && id !== '' && id !== 'null'; });
                            }
                        }
                    } else {
                    // 深度填充所有关联字段
                    enrichPropObj(propObj, propKey, matchedVirvar, matchedPoint, isWritable);
                    } // end of else (非公式计算器)
                    var encodedProp = encodeURIComponent(JSON.stringify(propObj));
                    graph.setCellStyles(propKey, encodedProp, [cell]);
                    console.log('[正则绑定-调试] 写入成功, propKey:', propKey, 'virvarId:', propObj.virvarId, 'regexFunction:', finalRegexField);

                    // 验证写入后能否读取回来
                    var verifyStr = getStyleProp(cell, graph, propKey, '');
                    console.log('[正则绑定-调试] 验证读取, propKey:', propKey, '读回长度:', verifyStr ? verifyStr.length : 0, '非空:', !!verifyStr);
                } catch (e) {
                    console.error('[正则控制面板] 绑定点位失败, propKey:', propKey, e);
                }

                // [修复] 在 forEach 内部收集匹配结果到外层累积变量
                if (matchedVirvar) {
                    cellMatchedVirvar = matchedVirvar;
                    cellIsWritable = isWritable;
                    matchedVirvars.push(matchedVirvar);
                    const pointKey = matchedVirvar.points && matchedVirvar.points.length > 0 ? matchedVirvar.points[0] : '';
                    const initialValue = extractInitialPointValue(matchedPoint);
                    if (pointKey && initialValue !== undefined) {
                        matchedPointValueMap[String(pointKey)] = initialValue;
                    }
                }
            });

            // ─── 额外处理：文本输入框的输入模式 (inputMode) ───
            // 如果组件具有 htmlTextInputDefaultValues 属性且匹配了可写点位，
            // [重构] 不再强行覆盖 inputMode 为 'control'
            // 尊重用户在面板中明确选择的 "回显模式" (display) 或 "下发模式" (control)
            if (cellMatchedVirvar && cellIsWritable) {
                var hasTextInput = propKeysArr.indexOf('htmlTextInputDefaultValues') > -1;
                if (hasTextInput) {
                    console.log('[正则绑定] 匹配到可写点位，保留原始 inputMode 设置');
                }
            }

            // ─── 额外处理：参数设定行的反向控制事件 (singleClickEvent) ───
            // 如果组件具有 singleDataBindValues 属性且匹配了可写点位，
            // 自动配置 singleClickEvent 以支持 Enter 键触发反向控制下发
            if (cellMatchedVirvar && cellIsWritable) {
                var hasSingleDataBind = propKeysArr.indexOf('singleDataBindValues') > -1;
                if (hasSingleDataBind) {
                    var pointKey = (cellMatchedVirvar.points && cellMatchedVirvar.points.length > 0) ? cellMatchedVirvar.points[0] : '';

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
            if (cellMatchedVirvar && cellIsWritable) {
                var hasHtmlTextInput = propKeysArr.indexOf('htmlTextInputDefaultValues') > -1;
                if (hasHtmlTextInput) {
                    var textPointKey = (cellMatchedVirvar.points && cellMatchedVirvar.points.length > 0) ? cellMatchedVirvar.points[0] : '';
                    if (textPointKey) {
                        // 文本输入框的反向控制通过 handleHtmlInputEnter 自动处理，
                        // 它从 htmlTextInputDefaultValues 中读取 virvarId，
                        // 只需确保 inputMode=control 即可（已在上面设置）
                        console.log('[正则绑定] 文本输入框反向控制已就绪, pointKey:', textPointKey);
                    }
                }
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

        const collectPointKeys = function (list) {
            const pointKeyMap = {};
            if (!Array.isArray(list)) {
                return pointKeyMap;
            }
            list.forEach(item => {
                if (item && Array.isArray(item.points)) {
                    item.points.forEach(pointKey => {
                        if (pointKey !== undefined && pointKey !== null && pointKey !== '') {
                            pointKeyMap[String(pointKey)] = true;
                        }
                    });
                }
            });
            return pointKeyMap;
        };

        const existingPointKeyMap = collectPointKeys(usedArr);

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
                var existing = usedMap[String(item.id)];
                // 如果 hasUsedPointJson 中已经存在该变量，且其点位是已经修复好的（非 UUID），则不要用未修复的版本覆盖它
                var isUUID = item.points && item.points.length > 0 && /^[0-9a-f]{20,}$/i.test(item.points[0]);
                if (existing && existing.points && existing.points.length > 0 && !/^[0-9a-f]{20,}$/i.test(existing.points[0]) && isUUID) {
                    // 保留已修复的 existing
                } else {
                    usedMap[String(item.id)] = item;
                }
            }
        });

        const mergedVirvars = Object.keys(virvarMap).map(key => virvarMap[key]);
        const mergedUsedVirvars = Object.keys(usedMap).map(key => usedMap[key]);

        // [修复] 修正 hasUsedPointJson 中 UUID 格式的 points
        // UUID 条目（id 为 UUID 格式）的 points 也是 UUID，后端无法解析为 MQTT 订阅主题。
        // 正则绑定刚创建了对应的系统虚拟变量（id 为数字，points 为真实 MQTT key），
        // 此处用系统变量的 MQTT key 覆盖同名的 UUID 条目 points，确保下次加载能正确订阅。
        var _fixUUID = function(s) { return typeof s === 'string' && /^[0-9a-f]{20,}$/i.test(s); };
        // 建立系统变量索引：name（去除括号后缀）→ { points, dwkey }
        var sysEntryByName = {};
        var sysEntryByDataType = {};
        mergedUsedVirvars.forEach(function(entry) {
            if (!entry || !entry.points || entry.points.length === 0) return;
            if (_fixUUID(entry.points[0])) return; // 跳过 UUID 条目
            var cleanName = (entry.name || '').replace(/\([^)]*\)$/, '').trim();
            if (cleanName) sysEntryByName[cleanName] = entry;
            if (entry.dataType) {
                if (!sysEntryByDataType[entry.dataType]) sysEntryByDataType[entry.dataType] = [];
                sysEntryByDataType[entry.dataType].push(entry);
            }
        });
        var uuidFixed = 0;
        mergedUsedVirvars.forEach(function(entry) {
            if (!entry || !entry.points || entry.points.length === 0) return;
            if (!_fixUUID(entry.points[0])) return;
            var matched = null;
            // 策略1：按 name 匹配（UUID 条目 name 与系统条目 name 去除括号后缀一致）
            var entryName = (entry.name || '').replace(/\([^)]*\)$/, '').trim();
            if (entryName) matched = sysEntryByName[entryName] || null;
            // 策略2：按 name 前缀匹配（UUID name 是系统 name 的前缀）
            if (!matched && entry.name) {
                var keys = Object.keys(sysEntryByName);
                for (var ki = 0; ki < keys.length; ki++) {
                    if (keys[ki].indexOf(entry.name) === 0 || entry.name.indexOf(keys[ki]) === 0) {
                        matched = sysEntryByName[keys[ki]]; break;
                    }
                }
            }
            if (matched && matched.points && matched.points.length > 0 && !_fixUUID(matched.points[0])) {
                console.log('[正则绑定-UUID修正]', entry.name, '旧points:', entry.points[0], '→ 新key:', matched.points[0]);
                entry.points = [matched.points[0]];
                entry.dwkey = matched.points[0];
                // [修复] UUID 格式的 pointId/sxDeviceId 后端无法识别，清空避免干扰 MQTT 订阅
                if (_fixUUID(entry.pointId)) entry.pointId = null;
                if (_fixUUID(entry.sxDeviceId)) entry.sxDeviceId = null;
                if (_fixUUID(entry.deviceId)) entry.deviceId = null;
                uuidFixed++;
            }
        });
        if (uuidFixed > 0) {
            console.log('[正则绑定-UUID修正] 共修正', uuidFixed, '个 UUID 条目的 points');
        }

        this.app.GLOBAL_CONFIG.device.virvarJson = JSON.stringify(mergedVirvars);
        if (this.app.GLOBAL_CONFIG.device) {
            this.app.GLOBAL_CONFIG.device.hasUsedPointJson = JSON.stringify(mergedUsedVirvars);
        }

        // ============================================================
        // [修复] 收集所有需要拉取运行时值的 pointKey
        // 原逻辑：仅在 lastPointData 和 matchedPointValueMap 都没有值时才拉取
        // 问题：如果 extractInitialPointValue 返回 undefined（点位对象上没有 currentValue 等字段），
        //       且 lastPointData 中也没有该 pointKey，则 matchedPointValueMap 为空，
        //       导致后续 changeVirvarValueMap 计算虚拟变量时 params 为 [undefined]
        // 修复：对所有没有内联初始值的 pointKey，统一通过 API 获取最新值
        //       同时将 lastPointData 中已有的值也同步到 matchedPointValueMap
        // ============================================================
        const pointKeysToFetch = [];
        matchedVirvars.forEach(item => {
            const pointKey = item && Array.isArray(item.points) && item.points.length > 0 ? String(item.points[0]) : '';
            if (!pointKey) {
                return;
            }
            const hasInlineValue = matchedPointValueMap[pointKey] !== undefined;
            if (hasInlineValue) {
                // extractInitialPointValue 已经从点位对象中提取到了初始值，无需 API 拉取
                return;
            }
            // 检查 lastPointData 是否已有缓存（预先普通绑定过的点位会在这里命中）
            const hasCachedRuntimeValue = this.app.lastPointData && this.app.lastPointData[pointKey] !== undefined;
            if (hasCachedRuntimeValue) {
                // [关键修复] 将已缓存的值同步到 matchedPointValueMap，
                // 确保后续 changeVirvarValueMap 能正确计算新增虚拟变量
                matchedPointValueMap[pointKey] = this.app.lastPointData[pointKey];
                console.log('[正则绑定-值同步] 从 lastPointData 同步已缓存值, pointKey:', pointKey, 'value:', this.app.lastPointData[pointKey]);
            } else {
                // 两者都没有值，需要通过 API 拉取
                pointKeysToFetch.push(pointKey);
            }
        });

        if (pointKeysToFetch.length > 0) {
            const uniquePointKeys = Array.from(new Set(pointKeysToFetch));
            console.log('[正则绑定-API拉取] 需要拉取初始值的 pointKey:', uniquePointKeys);
            try {
                const valueResponses = await Promise.all(uniquePointKeys.map(pointKey => {
                    return api.getDeviceDataByKey(pointKey).then(res => ({ pointKey, res })).catch(err => ({ pointKey, err }));
                }));
                valueResponses.forEach(item => {
                    if (item && !item.err) {
                        const runtimeValue = extractApiPointValue(item.res, item.pointKey);
                        if (runtimeValue !== undefined) {
                            matchedPointValueMap[item.pointKey] = runtimeValue;
                            console.log('[正则绑定-API拉取] 成功获取值, pointKey:', item.pointKey, 'value:', runtimeValue);
                        } else {
                            // 仅当 lastPointData 中没有该数据时，才设置占位符，避免覆盖真实的 MQTT 数据
                            if (!self.app.lastPointData || self.app.lastPointData[item.pointKey] === undefined) {
                                matchedPointValueMap[item.pointKey] = '';
                                console.log('[正则绑定-API拉取] API 返回空值, 设置占位空字符串, pointKey:', item.pointKey);
                            }
                        }
                    } else {
                        if (!self.app.lastPointData || self.app.lastPointData[item.pointKey] === undefined) {
                            matchedPointValueMap[item.pointKey] = '';
                            console.warn('[正则绑定-API拉取] 请求失败, 设置占位空字符串, pointKey:', item.pointKey, 'err:', item.err);
                        }
                    }
                });
            } catch (e) {
                console.error('[正则控制面板] 拉取点位当前值失败:', e);
                uniquePointKeys.forEach(pk => {
                    if (matchedPointValueMap[pk] === undefined && (!self.app.lastPointData || self.app.lastPointData[pk] === undefined)) {
                        matchedPointValueMap[pk] = '';
                    }
                });
            }
        }

        // ============================================================
        // [修复] 确保所有匹配的 pointKey 都有值后，再调用 changeVirvarValueMap
        // 原逻辑：先调用 changeVirvarValueMap(matchedPointValueMap) 注入增量数据，
        //         再调用 changeVirvarValueMap(lastPointData) 做全量重算。
        // 问题：第一次调用时，changeVirvarValueMap 内部会将增量的 matchedPointValueMap
        //       合并到 lastPointData。但虚拟变量的 id 和 points 关系可能还没被解析到，
        //       导致新增虚拟变量的 needCompute 判断失败。
        // 修复：合并为一次调用，先手动将 matchedPointValueMap 注入 lastPointData，
        //       再用合并后的 lastPointData 做单次全量重算
        // ============================================================
        if (Object.keys(matchedPointValueMap).length > 0) {
            // 先将匹配的点位值注入 lastPointData（确保 key 存在）
            if (!this.app.lastPointData) {
                this.app.lastPointData = {};
            }
            Object.keys(matchedPointValueMap).forEach(pk => {
                this.app.lastPointData[pk] = matchedPointValueMap[pk];
            });
            console.log('[正则绑定-值注入] 已将', Object.keys(matchedPointValueMap).length, '个点位值注入 lastPointData');
        }

        // 用合并后的 lastPointData 做单次全量重算虚拟变量值
        // [修复] 使用标志位代替引用相等判断，确保强制全量重算
        if (typeof this.app.changeVirvarValueMap === 'function') {
            this.app._forceVirvarFullRecompute = true;
            this.app.changeVirvarValueMap(this.app.lastPointData || {});
            console.log('[正则绑定-重算] changeVirvarValueMap 全量重算完成, virvarValueMap keys:', Object.keys(this.app.virvarValueMap || {}));
        }

        const mergedPointKeyMap = collectPointKeys(mergedUsedVirvars);
        const addedPointKeys = Object.keys(mergedPointKeyMap).filter(key => !existingPointKeyMap[key]);

        // 持久化 hasUsedPointJson 和 virvarJson 到后端
        // 【优化】仅当确实存在新增的（未曾注册过订阅的）点位时，才发起持久化保存。
        // 这极大地减少了首屏静默加载对后端数据库和带宽的高频无谓写请求。
        if (matchedVirvars.length > 0 && addedPointKeys.length > 0) {
            console.log('[正则控制面板] 检测到新匹配点位，持久化 hasUsedPointJson + virvarJson 到后端, 新增点位数:', addedPointKeys.length);

            try {
                // 统一持久化入口：保存前全画布重扫 + 防覆盖丢失守卫，
                // 确保写回的是所有面板引用点位的并集，避免单面板覆盖导致回显互斥。
                await this.app.persistUsedPoints();
                console.log('[正则控制面板] hasUsedPointJson + virvarJson 持久化成功');
            } catch (e) {
                console.error('[正则控制面板] 持久化失败:', e);
            }

            // 有新增点位时才需要通知后端更新订阅并重连数据源
            if (addedPointKeys.length > 0) {
                if (typeof this.app.notifySubscriptionUpdate === 'function') {
                    this.app.notifySubscriptionUpdate();
                }
                var dialogSelf = this;
                if (typeof this.app.checkDataCenter === 'function') {
                    setTimeout(function () {
                        dialogSelf.app.checkDataCenter();
                    }, 500);
                }
            }
        }

        console.log('[正则控制面板] 绑定完成, 匹配点位数:', matchedVirvars.length);
        console.log('[正则控制面板-调试] 合并后 virvarJson 条目数:', mergedVirvars.length);
        console.log('[正则控制面板-调试] 合并后 hasUsedPointJson 条目数:', mergedUsedVirvars.length);
        console.log('[正则控制面板-调试] virvarValueMap keys:', Object.keys(this.app.virvarValueMap || {}));

        // ============================================================
        // [诊断] 详细输出每个匹配虚拟变量的状态，方便排查回显问题
        // ============================================================
        matchedVirvars.forEach(function (vv) {
            var vvId = vv ? vv.id : '(null)';
            var vvPoints = vv && vv.points ? JSON.stringify(vv.points) : '[]';
            var vvName = vv ? vv.name : '';
            var inVirvarValueMap = vv && self.app.virvarValueMap ? (vv.id in self.app.virvarValueMap) : false;
            var virvarValue = inVirvarValueMap ? self.app.virvarValueMap[vv.id] : '(未计算)';
            var pointKeyInLastData = (vv && vv.points && vv.points.length > 0 && self.app.lastPointData) 
                ? self.app.lastPointData[vv.points[0]] : '(无)';
            console.log('[正则控制面板-诊断] virvar:', vvName, 
                'id:', vvId, 
                'points:', vvPoints,
                '在virvarValueMap中:', inVirvarValueMap, 
                '当前值:', virvarValue,
                'lastPointData[points[0]]:', pointKeyInLastData);
        });

        // [诊断] 检查 hasUsedPointJson 中的实际内容
        try {
            var diagUsedArr = JSON.parse(self.app.GLOBAL_CONFIG.device.hasUsedPointJson || '[]');
            console.log('[正则控制面板-诊断] hasUsedPointJson 实际条目数:', diagUsedArr.length);
            diagUsedArr.forEach(function (item, idx) {
                if (idx < 15) {
                    console.log('[正则控制面板-诊断] hasUsedPointJson[' + idx + ']:', 
                        'id:', item.id, 'name:', item.name, 'points:', JSON.stringify(item.points));
                }
            });
        } catch(e) {}
    }
};

// 获取触发组件的屏幕位置（保留向后兼容）
ControlPanelDisplayDialog.prototype.getTriggerPosition = function() {
    var geo = this.getTriggerGeometry();
    return { x: geo.centerX, y: geo.centerY };
};

/**
 * 关闭窗口动画 —— 反向收缩回触发组件位置
 * 使用保存在 wnd 上的 _rcTriggerGeo 和 _rcFinalPos 计算反向动画
 */
ControlPanelDisplayDialog.prototype.closeWindowWithAnimation = function(wnd) {
    if (!wnd || !wnd.div) return;

    var triggerGeo = wnd._rcTriggerGeo;
    var finalPos = wnd._rcFinalPos;

    if (triggerGeo && finalPos) {
        // 计算缩放比例：收缩回组件尺寸
        var scaleX = triggerGeo.width / finalPos.w;
        var scaleY = triggerGeo.height / finalPos.h;
        var closeScale = Math.max(0.05, Math.min(scaleX, scaleY));

        // 计算位移：回到组件中心
        var wndCenterX = finalPos.x + finalPos.w / 2;
        var wndCenterY = finalPos.y + finalPos.h / 2;
        var offsetX = triggerGeo.centerX - wndCenterX;
        var offsetY = triggerGeo.centerY - wndCenterY;

        wnd.div.style.transition = 'transform 0.32s cubic-bezier(0.55, 0, 1, 0.45), opacity 0.28s ease-in';
        wnd.div.style.transform = 'translate(' + offsetX + 'px, ' + offsetY + 'px) scale(' + closeScale + ')';
        wnd.div.style.opacity = '0';
    } else {
        // 降级：简单缩放消失
        wnd.div.style.transition = 'opacity 0.25s ease-in, transform 0.3s ease-in';
        wnd.div.style.opacity = '0';
        wnd.div.style.transform = 'scale(0)';
    }

    // 保存 onClose 回调引用，在销毁后调用，清除触发组件的持久高光
    var onCloseCb = this.onClose;
    setTimeout(function() {
        wnd.destroy();
        // 面板完全关闭后，触发 onClose 回调（例如清除触发组件的持久高光）
        if (typeof onCloseCb === 'function') {
            try { onCloseCb(); } catch (e) { /* 防御性处理，确保关闭逻辑不被错误打断 */ }
        }
    }, 350);
};

/**
 * 【重构】createDialog - 接收已创建的窗口壳体，填充真实面板内容
 * @param {Object} panel - 面板数据对象
 * @param {mxWindow} wnd - 已经显示的窗口壳体（来自 createLoadingShell）
 * @param {HTMLElement} shellContainer - 壳体的内容容器（已挂载在 wnd 上）
 * @param {HTMLElement} loadingEl - loading 元素（需要移除）
 * @param {Object} triggerGeo - 触发组件的几何信息
 */
ControlPanelDisplayDialog.prototype.createDialog = async function (panel, wnd, shellContainer, loadingEl, triggerGeo) {
    var self = this;
    var swimlaneCell = null; // 资深全栈架构师设计：显式声明为函数作用域变量，确保 setupTitleDrag 闭包捕获安全

    // 1. 创建全新的内容容器（不复用 shellContainer，避免离屏测量时从 wnd 中移走）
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
    graph.isChromeless = true; // 控制面板内的组件按预览模式运行（趋势图等需要加载真实数据）
    graph.isControlPanel = true; // 标记此图表为控制面板图表，便于调试和日志输出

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
            // 【资深全栈架构师设计】使用全局定制的 SVG 手型游标，若不可用则回退至 pointer
            return self.app.handCursor || 'pointer';
        }

        // 2. 默认/非交互元素 -> 标准箭头光标 (null)
        return null;
    };

    // 【资深全栈架构师设计】由于只读图表未启用 mxGraph 默认的拖拽处理器 (mxGraphHandler.mouseMove)，
    // mxGraph 默认不会主动调用 getCursorForCell 更新 DOM 的 cursor 样式。
    // 因此我们显式添加自定义鼠标监听器，实时监控悬浮元素是否为交互组件，并以 !important 优先级直接作用于图表根容器上。
    (function setupInteractiveCursor() {
        var currentCursorCell = null;
        var isCellInteractive = function (c) {
            if (!c) return false;
            var style = graph.getCellStyle(c);
            if (!style) return false;
            return (style['erchenchiType'] != null) ||
                (style['controlPanelConfig'] != null) ||
                (style['singleClickEvent'] != null) ||
                (style['doubleClickEvent'] != null) ||
                (style['rounded'] === '1' && (style['fillColor'] !== 'none' && style['fillColor'] != null)) ||
                (style['shape'] === 'hexagon') ||
                (style['cursor'] === 'pointer');
        };

        graph.addMouseListener({
            mouseDown: function () {},
            mouseMove: function (sender, me) {
                var cell = me.getCell();
                var targetCell = cell;
                
                // 解析悬浮组件：支持复合组件或嵌套子节点映射到交互父节点
                if (cell && !isCellInteractive(cell)) {
                    var parentCell = graph.model.getParent(cell);
                    if (parentCell && graph.model.isVertex(parentCell) && isCellInteractive(parentCell)) {
                        targetCell = parentCell;
                    } else {
                        targetCell = null;
                    }
                } else if (!cell) {
                    targetCell = null;
                }

                if (targetCell !== currentCursorCell) {
                    currentCursorCell = targetCell;
                    if (currentCursorCell) {
                        if (self.app.handCursor && graph.container) {
                            graph.container.style.setProperty('cursor', self.app.handCursor, 'important');
                        }
                    } else {
                        if (self.app.handCursor && graph.container) {
                            graph.container.style.setProperty('cursor', '', 'important');
                        }
                    }
                }
            },
            mouseUp: function () {}
        });

        // 鼠标移出容器时，重置容器光标
        if (graph.container) {
            graph.container.addEventListener('mouseleave', function () {
                currentCursorCell = null;
                if (self.app.handCursor) {
                    graph.container.style.setProperty('cursor', '', 'important');
                }
            });
        }
    })();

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
    // 【Bug修复·滑动与平移禁用】
    // 销毁 panningHandler 的事件监听器并禁用 graph 默认平移，防止拖拽/手势触发画布偏移导致内容滑动露白。
    // 注意：千万不要将 graph.panningHandler 设为 null，因为 mxGraph 内部（例如 scrollPointToVisible）会调用其 isActive()，设为 null 会引发空指针崩溃。
    graph.setPanning(false);
    if (graph.panningHandler) {
        graph.panningHandler.destroy();
    }
    graph.autoScroll = false;
    graph.allowAutoPanning = false;
    graph.setTooltips(true);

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
        swimlaneCell = null;
        for (var cid in allModelCells) {
            var c = allModelCells[cid];
            if (c && c.style) {
                var cStyle = graph.getCellStyle(c);
                var cShape = mxUtils.getValue(cStyle, 'shape', '');
                // swimlane 的 shape 默认为 'swimlane' 或 style 字符串以 'swimlane;' 开头
                if (cShape === 'swimlane' || (typeof c.style === 'string' && c.style.indexOf('swimlane') === 0)) {
                    swimlaneCell = c;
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

        // 资深全栈架构师设计：根据用户在下拉菜单中直接选取的“抬头页标题”动态替换弹出面板 Swimlane 的抬头标题
        var newTitle = this.triggerContext ? this.triggerContext.controlPanelTitle : null;
        if (swimlaneCell && newTitle && newTitle.trim()) {
            graph.getModel().setValue(swimlaneCell, newTitle.trim());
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

    if (this.isBound) {
        console.log('[控制面板] 面板数据在预加载时已完成绑定，跳过 applyRegexBindings 执行以加速秒开');
    } else {
        await this.applyRegexBindings(graph);
    }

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
                            // 如果有 ctrlType == 2，说明是输入框取值，不需要走默认 click 模拟，
                            // 它的逻辑由 firePreviewMouseEvent 内部处理，我们这里直接调用。
                        } catch(e) {
                            console.log('[Popup-Enter] singleClickEvent 解析失败:', e.message);
                        }
                    }
                    console.log('[Popup-Enter] 调用 firePreviewMouseEvent, triggerCell:', triggerCell.id);
                    self.app.firePreviewMouseEvent('click', triggerCell, graph, evt.target.value);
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

    // ============================================================
    // 【诊断日志：控制面板组件变量快照（MQTT 实时数据快照）】
    // 仅在点击打开控制面板时输出一次，展示组件、变量地址（dwkey/pointKey）及变量值，符合 Google 编程规范，自带详细中文注释
    // ============================================================
    var snapshotLogs = [];
    var virvarJsonStr = (self.app.GLOBAL_CONFIG && self.app.GLOBAL_CONFIG.device) ? self.app.GLOBAL_CONFIG.device.virvarJson : '[]';
    var virvarList = [];
    try {
        virvarList = JSON.parse(virvarJsonStr) || [];
    } catch(e) {
        virvarList = [];
    }
    
    // 建立 virvarId -> virvar 映射以快速查找点位 key
    var virvarMap = {};
    virvarList.forEach(function(v) {
        if (v && v.id != null) {
            virvarMap[String(v.id)] = v;
        }
    });

    for (var diagId in allCells) {
        var diagCell = allCells[diagId];
        if (graph.getModel().isRoot(diagCell) || graph.getModel().isLayer(diagCell)) {
            continue;
        }
        
        var diagCellStyle = graph.getCellStyle(diagCell);
        var diagRcDprop = mxUtils.getValue(diagCellStyle, 'rcDprop', '');
        var diagShape = mxUtils.getValue(diagCellStyle, 'shape', '');
        
        if (!diagRcDprop && !diagShape) {
            continue;
        }
        
        var diagDpropKeys = diagRcDprop ? diagRcDprop.split(',').filter(function(k){return k;}) : [];
        if (typeof StaticPointPropMap !== 'undefined' && StaticPointPropMap) {
            Object.keys(StaticPointPropMap).forEach(function(k) {
                if (!diagDpropKeys.includes(k) && mxUtils.getValue(diagCellStyle, k, '')) {
                    diagDpropKeys.push(k);
                }
            });
        }
        var label = graph.getModel().getValue(diagCell) || '';
        if (typeof label === 'string') {
            label = label.replace(/<[^>]*>/g, '').trim(); // 去除 HTML 标签，仅保留纯文本
        } else {
            label = '';
        }

        diagDpropKeys.forEach(function(dk) {
            var dkVal = mxUtils.getValue(diagCellStyle, dk, '');
            if (dkVal) {
                try {
                    var dkObj = JSON.parse(decodeURIComponent(dkVal));
                    var vids = [];
                    if (dkObj.virvarId) {
                        vids.push(dkObj.virvarId);
                    }
                    if (Array.isArray(dkObj.virvarIds)) {
                        vids = vids.concat(dkObj.virvarIds);
                    }
                    if (dkObj.variables && Array.isArray(dkObj.variables)) {
                        dkObj.variables.forEach(function(v) {
                            if (v && v.virvarId) {
                                vids.push(v.virvarId);
                            }
                        });
                    }
                    if (dkObj.cons && Array.isArray(dkObj.cons)) {
                        dkObj.cons.forEach(function(c) {
                            if (c && c.virvarId) {
                                vids.push(c.virvarId);
                            }
                        });
                    }
                    
                    // 去重且过滤无效值
                    vids = Array.from(new Set(vids)).filter(function(id) {
                        return id && id !== 'null';
                    });
                    
                    vids.forEach(function(vid) {
                        var vv = virvarMap[String(vid)];
                        var pointKey = (vv && vv.points && vv.points.length > 0) ? vv.points[0] : vid;
                        var mqttVal = self.app.lastPointData ? self.app.lastPointData[pointKey] : undefined;
                        var virvarVal = self.app.virvarValueMap ? self.app.virvarValueMap[vid] : undefined;
                        
                        snapshotLogs.push({
                            '组件ID': diagCell.id,
                            '组件形状': diagShape,
                            '组件名称/文本': label || '(无)',
                            '绑定类型': dk,
                            '变量地址(MQTT Key/dwkey)': pointKey,
                            'MQTT快照值': mqttVal !== undefined ? mqttVal : '(未上报/无数据)',
                            '虚拟变量计算值': virvarVal !== undefined ? virvarVal : '(未计算)'
                        });
                    });
                } catch (e) {
                    // 忽略 JSON 解析失败的错误配置
                }
            }
        });
    }

    if (snapshotLogs.length > 0) {
        window.console.log('%c===== [诊断] 控制面板组件变量快照 (MQTT 数据快照) =====', 'background:#2ecc71;color:#fff;font-weight:bold;padding:4px 8px;border-radius:4px;');
        window.console.table(snapshotLogs);
        window.console.log('%c===== [诊断] 快照数据展示结束 =====', 'background:#2ecc71;color:#fff;font-weight:bold;padding:2px 8px;border-radius:4px;');
    } else {
        window.console.log('%c[诊断] 该控制面板未绑定任何正则或普通变量。', 'color:#e67e22;font-weight:bold;');
    }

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

    // 更新容器尺寸
    w = Math.max(w, 100);
    h = Math.max(h, 100);
    container.style.width = w + 'px';
    container.style.height = h + 'px';
    graphContainer.style.width = '100%';
    graphContainer.style.height = '100%';

    // 8. 【修复】将新 container 放入 mxWindow 的 td 中，替换 loading 壳体
    //    不再复用 shellContainer（因为离屏测量时 container 被移到了 body 再移除）
    var fsCtx2 = this.getFullscreenContext();
    var finalX = (fsCtx2.viewportWidth - w) / 2;
    var finalY = (fsCtx2.viewportHeight - h) / 2;

    // 将新的 container 替换 shellContainer 放入 wnd.td
    if (wnd.td != null) {
        // 清空 wnd.td 中的旧内容（shellContainer + loading 元素）
        while (wnd.td.firstChild) {
            wnd.td.removeChild(wnd.td.firstChild);
        }
        wnd.td.appendChild(container);
    }

    // 添加关闭按钮到新容器
    var closeBtn = document.createElement('div');
    closeBtn.className = 'rc-close-btn';
    closeBtn.innerHTML = '✕';
    closeBtn.style.cssText = 'position:absolute;top:8px;right:10px;width:24px;height:24px;line-height:24px;text-align:center;font-size:16px;color:#ccc;cursor:pointer;z-index:10000;transition:color 0.2s;';
    closeBtn.title = '关闭';
    closeBtn.onmouseover = function () { this.style.color = '#ff4d4f'; };
    closeBtn.onmouseout = function () { this.style.color = '#ccc'; };
    mxEvent.addListener(closeBtn, 'click', function (evt) {
        evt.stopPropagation();
        self.closeWindowWithAnimation(wnd);
    });
    container.appendChild(closeBtn);

    // 更新窗口样式和尺寸
    var wndBorderColor = panelStroke || '#1e3a6e';
    // 【Bug修复·圆角】让外壳 border-radius 跟随 swimlane 圆角，避免外层直角背景在底部透出多余直角
    var wndArcRadius = computeSwimlaneArcRadius(swimlaneCell, graph, w, h);
    if (wnd.div != null) {
        wnd.div.style.border = '1px solid ' + wndBorderColor;
        wnd.div.style.background = container.style.background;
        wnd.div.style.borderRadius = wndArcRadius + 'px';

        (function setupTitleDrag() {
            if (!wnd.div) {
                window.console.warn('[控制面板拖拽-初始化] 异常: wnd.div 为空');
                return;
            }
            var titleSize = 38;
            try {
                if (swimlaneCell) {
                    var ss = graph.getCellStyle(swimlaneCell);
                    titleSize = parseFloat(mxUtils.getValue(ss, 'startSize', 38)) || 38;
                }
            } catch (e) { /* 用默认值 */ }

            var scale = (graph.view && graph.view.scale) || 1;
            // 严格对齐视觉白色标题栏的真实高度，去除 60 像素下限硬编码限制
            titleSize = titleSize * scale;
            safeLog('[控制面板拖拽-初始化] titleSize:', titleSize, 'scale:', scale);

            // 获取 App 实例中定义的自制手势光标，保持视觉一致性
            var hoverCursorStyle = self.app.handCursor || 'pointer';
            var dragCursorStyle = self.app.handCursor || 'move';

            // 注入控制面板特定的拖动光标样式规则，用 !important 强行覆盖 mxGraph 内部子元素的所有光标定义
            if (!document.getElementById('rc-panel-drag-cursor-style')) {
                var styleEl = document.createElement('style');
                styleEl.id = 'rc-panel-drag-cursor-style';
                styleEl.textContent = 
                    '.rc-drag-hovering, .rc-drag-hovering * { cursor: ' + hoverCursorStyle + ' !important; }' +
                    '.rc-dragging, .rc-dragging * { cursor: ' + dragCursorStyle + ' !important; }' +
                    'body.rc-global-dragging, body.rc-global-dragging * { cursor: ' + dragCursorStyle + ' !important; }';
                document.head.appendChild(styleEl);
            }

            // 鼠标悬浮在标题栏区域时添加特殊样式类
            var onTitleMouseMove = function (e) {
                if (!wnd.div || wnd._destroyed) return;
                var rect = wnd.div.getBoundingClientRect();
                var localY = e.clientY - rect.top;
                
                // 点中关闭按钮或可交互 HTML 控件时不显示手型，交回原逻辑
                var tgt = e.target;
                if (tgt && tgt.closest && (tgt.closest('button, input, a, [data-cell-id]') || tgt.closest('.rc-close-btn'))) {
                    wnd.div.classList.remove('rc-drag-hovering');
                    return;
                }
                
                if (localY >= 0 && localY <= titleSize) {
                    wnd.div.classList.add('rc-drag-hovering');
                } else {
                    wnd.div.classList.remove('rc-drag-hovering');
                }
            };
            wnd._rcOnTitleMouseMove = onTitleMouseMove;
            wnd.div.addEventListener('mousemove', onTitleMouseMove);

            // 当鼠标离开窗口时，清除悬浮样式类
            var onTitleMouseLeave = function () {
                if (wnd.div && !wnd._destroyed) {
                    wnd.div.classList.remove('rc-drag-hovering');
                }
            };
            wnd._rcOnTitleMouseLeave = onTitleMouseLeave;
            wnd.div.addEventListener('mouseleave', onTitleMouseLeave);

            // 阻止 HTML5 原生拖拽启动，在捕获阶段拦截，防止浏览器劫持并抑制 mousemove 事件的触发
            var onDragStart = function (e) {
                safeLog('[控制面板拖拽-DragStart] 阻止原生拖拽行为');
                e.preventDefault();
                e.stopPropagation();
            };
            wnd._rcOnDragStart = onDragStart;
            wnd.div.addEventListener('dragstart', onDragStart, true);

            // 阻止文本选择启动，在捕获阶段拦截
            var onSelectStart = function (e) {
                safeLog('[控制面板拖拽-SelectStart] 阻止文本选择行为');
                e.preventDefault();
                e.stopPropagation();
            };
            wnd._rcOnSelectStart = onSelectStart;
            wnd.div.addEventListener('selectstart', onSelectStart, true);

            var onTitleMouseDown = function (e) {
                safeLog('[控制面板拖拽-MouseDown] 按下鼠标, button:', e.button, 'target:', e.target);
                if (e.button !== 0 || !wnd.div || wnd._destroyed) {
                    return;
                }
                // 点中可交互控件和关闭按钮时不发起窗口拖动，交由正常点击逻辑
                var tgt = e.target;
                if (tgt && tgt.closest && (tgt.closest('button, input, a, [data-cell-id]') || tgt.closest('.rc-close-btn'))) {
                    safeLog('[控制面板拖拽-MouseDown] 忽略: 点击在交互控件或关闭按钮上');
                    return;
                }
                var rect = wnd.div.getBoundingClientRect();
                var localY = e.clientY - rect.top;
                safeLog('[控制面板拖拽-MouseDown] 坐标计算: clientY =', e.clientY, 'rect.top =', rect.top, 'localY =', localY, 'titleSize =', titleSize);
                if (localY > titleSize) {
                    safeLog('[控制面板拖拽-MouseDown] 忽略: 点击在标题栏范围之外');
                    return;
                }
                
                e.preventDefault();
                // 阻止 mousedown 事件向内向外传播，完全防止与 mxGraph 自身的手势处理产生冲突
                e.stopPropagation();
                if (e.stopImmediatePropagation) {
                    e.stopImmediatePropagation();
                }

                // 激活拖拽状态：添加全局拖拽和窗口拖拽类，清除悬浮类
                document.body.classList.add('rc-global-dragging');
                wnd.div.classList.add('rc-dragging');
                wnd.div.classList.remove('rc-drag-hovering');

                var sX = e.clientX, sY = e.clientY;
                var oL = wnd.div.offsetLeft;
                var oT = wnd.div.offsetTop;
                safeLog('[控制面板拖拽-MouseDown] 启动拖拽, 初始位置 left =', oL, 'top =', oT);
                var moved = false;
                
                var onMove = function (ev) {
                    ev.stopPropagation();
                    if (ev.stopImmediatePropagation) {
                        ev.stopImmediatePropagation();
                    }
                    
                    var dx = ev.clientX - sX, dy = ev.clientY - sY;
                    if (!moved && (Math.abs(dx) + Math.abs(dy) < 3)) return;
                    moved = true;
                    wnd.div.style.transition = 'none';
                    wnd.div.style.left = (oL + dx) + 'px';
                    wnd.div.style.top = (oT + dy) + 'px';
                    wnd._rcFinalPos = { x: oL + dx, y: oT + dy, w: wnd.div.offsetWidth, h: wnd.div.offsetHeight };
                    
                    safeLog('[控制面板拖拽-MouseMove] 窗口位置更新: left =', wnd.div.style.left, 'top =', wnd.div.style.top);
                    ev.preventDefault();
                };
                
                var onUp = function (ev) {
                    safeLog('[控制面板拖拽-MouseUp] 释放鼠标');
                    if (ev) {
                        ev.stopPropagation();
                        if (ev.stopImmediatePropagation) {
                            ev.stopImmediatePropagation();
                        }
                    }
                    
                    document.removeEventListener('mousemove', onMove, true);
                    document.removeEventListener('mouseup', onUp, true);
                    
                    // 拖拽释放后：恢复全局光标，并重置容器为自创悬浮手型
                    document.body.classList.remove('rc-global-dragging');
                    if (wnd.div && !wnd._destroyed) {
                        wnd.div.classList.remove('rc-dragging');
                        wnd.div.classList.add('rc-drag-hovering');
                    }
                };
                
                // 在捕获阶段 (true) 注册 mousemove 和 mouseup 到 document，比 mxGraph 的冒泡事件更早截获
                document.addEventListener('mousemove', onMove, true);
                document.addEventListener('mouseup', onUp, true);
            };
            wnd._rcOnTitleMouseDown = onTitleMouseDown;
            wnd.div.addEventListener('mousedown', onTitleMouseDown, true);

            // 支持 Pointer Events (解决 mxGraph 使用 pointerdown 阻止并抑制 mousedown 的问题)
            var onTitlePointerDown = function (e) {
                safeLog('[控制面板拖拽-PointerDown] 按下指针, type:', e.pointerType, 'button:', e.button, 'target:', e.target);
                // 仅允许左手键/左键 (button === 0) 或触摸
                if ((e.pointerType === 'mouse' && e.button !== 0) || !wnd.div || wnd._destroyed) {
                    return;
                }
                // 点中可交互控件和关闭按钮时不发起窗口拖动，交由正常点击逻辑
                var tgt = e.target;
                if (tgt && tgt.closest && (tgt.closest('button, input, a, [data-cell-id]') || tgt.closest('.rc-close-btn'))) {
                    safeLog('[控制面板拖拽-PointerDown] 忽略: 点击在交互控件或关闭按钮上');
                    return;
                }
                var rect = wnd.div.getBoundingClientRect();
                var localY = e.clientY - rect.top;
                safeLog('[控制面板拖拽-PointerDown] 坐标计算: clientY =', e.clientY, 'rect.top =', rect.top, 'localY =', localY, 'titleSize =', titleSize);
                if (localY > titleSize) {
                    safeLog('[控制面板拖拽-PointerDown] 忽略: 点击在标题栏范围之外');
                    return;
                }
                
                e.preventDefault();
                // 阻止事件传播，完全防止与 mxGraph 自身的手势处理产生冲突
                e.stopPropagation();
                if (e.stopImmediatePropagation) {
                    e.stopImmediatePropagation();
                }

                // 激活拖拽状态：添加全局拖拽和窗口拖拽类，清除悬浮类
                document.body.classList.add('rc-global-dragging');
                wnd.div.classList.add('rc-dragging');
                wnd.div.classList.remove('rc-drag-hovering');

                var sX = e.clientX, sY = e.clientY;
                var oL = wnd.div.offsetLeft;
                var oT = wnd.div.offsetTop;
                safeLog('[控制面板拖拽-PointerDown] 启动拖拽, 初始位置 left =', oL, 'top =', oT);
                var moved = false;
                
                var onPointerMove = function (ev) {
                    ev.stopPropagation();
                    if (ev.stopImmediatePropagation) {
                        ev.stopImmediatePropagation();
                    }
                    
                    var dx = ev.clientX - sX, dy = ev.clientY - sY;
                    if (!moved && (Math.abs(dx) + Math.abs(dy) < 3)) return;
                    moved = true;
                    wnd.div.style.transition = 'none';
                    wnd.div.style.left = (oL + dx) + 'px';
                    wnd.div.style.top = (oT + dy) + 'px';
                    wnd._rcFinalPos = { x: oL + dx, y: oT + dy, w: wnd.div.offsetWidth, h: wnd.div.offsetHeight };
                    
                    safeLog('[控制面板拖拽-PointerMove] 窗口位置更新: left =', wnd.div.style.left, 'top =', wnd.div.style.top);
                    ev.preventDefault();
                };
                
                var onPointerUp = function (ev) {
                    safeLog('[控制面板拖拽-PointerUp] 释放指针');
                    if (ev) {
                        ev.stopPropagation();
                        if (ev.stopImmediatePropagation) {
                            ev.stopImmediatePropagation();
                        }
                    }
                    
                    document.removeEventListener('pointermove', onPointerMove, true);
                    document.removeEventListener('pointerup', onPointerUp, true);
                    
                    // 拖拽释放后：恢复全局光标，并重置容器为自创悬浮手型
                    document.body.classList.remove('rc-global-dragging');
                    if (wnd.div && !wnd._destroyed) {
                        wnd.div.classList.remove('rc-dragging');
                        wnd.div.classList.add('rc-drag-hovering');
                    }
                };
                
                document.addEventListener('pointermove', onPointerMove, true);
                document.addEventListener('pointerup', onPointerUp, true);
            };
            wnd._rcOnTitlePointerDown = onTitlePointerDown;
            wnd.div.addEventListener('pointerdown', onTitlePointerDown, true);

            // 支持移动端及触摸屏拖拽操作
            var onTitleTouchStart = function (e) {
                safeLog('[控制面板拖拽-TouchStart] 触摸开始, touches:', e.touches.length);
                if (e.touches.length !== 1 || !wnd.div || wnd._destroyed) return;
                var touch = e.touches[0];
                var tgt = touch.target;
                if (tgt && tgt.closest && (tgt.closest('button, input, a, [data-cell-id]') || tgt.closest('.rc-close-btn'))) {
                    return;
                }
                var rect = wnd.div.getBoundingClientRect();
                var localY = touch.clientY - rect.top;
                if (localY > titleSize) return;

                e.preventDefault();
                e.stopPropagation();
                if (e.stopImmediatePropagation) {
                    e.stopImmediatePropagation();
                }

                document.body.classList.add('rc-global-dragging');
                wnd.div.classList.add('rc-dragging');
                wnd.div.classList.remove('rc-drag-hovering');

                var sX = touch.clientX, sY = touch.clientY;
                var oL = wnd.div.offsetLeft;
                var oT = wnd.div.offsetTop;
                var moved = false;

                var onTouchMove = function (ev) {
                    ev.stopPropagation();
                    if (ev.stopImmediatePropagation) {
                        ev.stopImmediatePropagation();
                    }
                    if (ev.touches.length !== 1) return;
                    var t = ev.touches[0];
                    var dx = t.clientX - sX, dy = t.clientY - sY;
                    if (!moved && (Math.abs(dx) + Math.abs(dy) < 3)) return;
                    moved = true;
                    wnd.div.style.transition = 'none';
                    wnd.div.style.left = (oL + dx) + 'px';
                    wnd.div.style.top = (oT + dy) + 'px';
                    wnd._rcFinalPos = { x: oL + dx, y: oT + dy, w: wnd.div.offsetWidth, h: wnd.div.offsetHeight };

                    safeLog('[控制面板拖拽-TouchMove] 窗口位置更新: left =', wnd.div.style.left, 'top =', wnd.div.style.top);
                    ev.preventDefault();
                };

                var onTouchEnd = function (ev) {
                    safeLog('[控制面板拖拽-TouchEnd] 触摸结束');
                    if (ev) {
                        ev.stopPropagation();
                        if (ev.stopImmediatePropagation) {
                            ev.stopImmediatePropagation();
                        }
                    }
                    document.removeEventListener('touchmove', onTouchMove, true);
                    document.removeEventListener('touchend', onTouchEnd, true);

                    document.body.classList.remove('rc-global-dragging');
                    if (wnd.div && !wnd._destroyed) {
                        wnd.div.classList.remove('rc-dragging');
                        wnd.div.classList.add('rc-drag-hovering');
                    }
                };

                document.addEventListener('touchmove', onTouchMove, true);
                document.addEventListener('touchend', onTouchEnd, true);
            };
            wnd._rcOnTitleTouchStart = onTitleTouchStart;
            wnd.div.addEventListener('touchstart', onTitleTouchStart, true);
        })();

        var shellW = wnd._rcFinalPos ? wnd._rcFinalPos.w : 0;
        var shellH = wnd._rcFinalPos ? wnd._rcFinalPos.h : 0;
        // 判断 shell 尺寸与面板真实尺寸是否一致（容差 2px）
        var sizeMatch = Math.abs(shellW - w) < 2 && Math.abs(shellH - h) < 2;

        var applySizeTransition = function () {
            if (!wnd.div) return;

            // 清除展开动画的 transform，回到自然定位
            wnd.div.style.transition = 'none';
            wnd.div.style.transform = '';
            wnd.div.style.opacity = '1';
            void wnd.div.offsetHeight;

            if (sizeMatch) {
                // shell 尺寸已与面板一致（缓存命中时），直接定位，无需尺寸过渡
                wnd.div.style.left = finalX + 'px';
                wnd.div.style.top = finalY + 'px';
                wnd._rcFinalPos = { x: finalX, y: finalY, w: w, h: h };
            } else {
                // 首次加载，shell 尺寸为默认值，需要平滑过渡到真实尺寸
                wnd.div.style.transition = 'left 0.35s cubic-bezier(0.22, 1, 0.36, 1), ' +
                                           'top 0.35s cubic-bezier(0.22, 1, 0.36, 1), ' +
                                           'width 0.35s cubic-bezier(0.22, 1, 0.36, 1), ' +
                                           'height 0.35s cubic-bezier(0.22, 1, 0.36, 1)';
                wnd.div.style.left = finalX + 'px';
                wnd.div.style.top = finalY + 'px';
                wnd.div.style.width = w + 'px';
                wnd.div.style.height = h + 'px';
                wnd._rcFinalPos = { x: finalX, y: finalY, w: w, h: h };
                setTimeout(function () {
                    if (wnd.div) wnd.div.style.transition = 'none';
                }, 400);
            }
        };

        // 等展开动画（420ms）播完再操作，避免打断
        setTimeout(applySizeTransition, 450);
    }

    // 9. 点击外部关闭
    var outsideClickHandler = function (evt) {
        if (wnd.div && !wnd.div.contains(evt.target)) {
            self.closeWindowWithAnimation(wnd);
            document.removeEventListener('click', outsideClickHandler);
        }
    };
    setTimeout(function () {
        document.addEventListener('click', outsideClickHandler);
    }, 500);

    // 窗口销毁时清理
    var originalDestroy = wnd.destroy;
    wnd.destroy = function () {
        document.removeEventListener('click', outsideClickHandler);
        self.app.removeListener(updateListener);
        if (wnd.div) {
            if (wnd._rcOnTitleMouseMove) {
                wnd.div.removeEventListener('mousemove', wnd._rcOnTitleMouseMove);
            }
            if (wnd._rcOnTitleMouseLeave) {
                wnd.div.removeEventListener('mouseleave', wnd._rcOnTitleMouseLeave);
            }
            if (wnd._rcOnDragStart) {
                wnd.div.removeEventListener('dragstart', wnd._rcOnDragStart, true);
            }
            if (wnd._rcOnSelectStart) {
                wnd.div.removeEventListener('selectstart', wnd._rcOnSelectStart, true);
            }
            if (wnd._rcOnTitleMouseDown) {
                wnd.div.removeEventListener('mousedown', wnd._rcOnTitleMouseDown, true);
            }
            if (wnd._rcOnTitlePointerDown) {
                wnd.div.removeEventListener('pointerdown', wnd._rcOnTitlePointerDown, true);
            }
            if (wnd._rcOnTitleTouchStart) {
                wnd.div.removeEventListener('touchstart', wnd._rcOnTitleTouchStart, true);
            }
        }
        // 清除可能残留的 body 级全局光标与拖拽类
        document.body.classList.remove('rc-global-dragging');
        document.body.style.cursor = '';
        originalDestroy.call(wnd);
    };

    // 10. 注册数据更新监听器
    var updateListener = mxUtils.bind(this, function (sender, evt) {
        var message = evt.getProperty('message');
        window.console.log('[控制面板诊断-MQTT] 收到 deviceDataUpdated 事件推送，message 键值对样本:', Object.keys(message || {}).slice(0, 10), '当前面板ID:', self.panelId);
        var allCells = graph.model.cells;
        var cellCount = 0;
        for (var id in allCells) {
            var cell = allCells[id];
            if (!graph.getModel().isRoot(cell)) {
                cellCount++;
                self.app.mappingCellDprop(graph, cell);

                // 向趋势图/卡片趋势图组件推送实时数据
                try {
                    var cellState = graph.getView().getState(cell);
                    if (cellState && cellState.shape && cellState.shape.cst &&
                        (cellState.shape.cst.SHAPE_NAME === 'mxgraph.rc.mxRc_trendChart' ||
                         cellState.shape.cst.SHAPE_NAME === 'mxgraph.rc.mxRc_cardTrendChart')) {
                        cellState.shape.appendRealtimePoint(message);
                    }
                } catch (trendErr) {
                    // 趋势图更新失败不影响其他组件
                }
            }
        }
        window.console.log('[控制面板诊断-MQTT] 已对', cellCount, '个组件重新执行 mappingCellDprop 映射更新');
        // 强制重绘面板画布以保证多变量组件及其他组件的最新状态能立即呈现
        graph.view.revalidate();
    });
    self.app.addListener('deviceDataUpdated', updateListener);

    // 立即用当前 virvarValueMap 中的值渲染面板组件，无需等待下一条 MQTT 消息
    // 解决关闭面板后再次打开时数据丢失的问题
    var panelCells = graph.model.cells;
    for (var pid in panelCells) {
        var pCell = panelCells[pid];
        if (!graph.getModel().isRoot(pCell)) {
            try {
                self.app.mappingCellDprop(graph, pCell);
            } catch (e) { /* ignore */ }
        }
    }

    graph.view.revalidate();

    // 11. 绑定按压感特效
    setTimeout(function () {
        self.applyButtonPressEffects(graph);
        self.applyValueControlInteractions(graph);
    }, 400);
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
            // 【资深全栈架构师设计】当悬停于交互节点上时，强行应用全局 SVG 游标
            if (self.app.handCursor) {
                node.style.setProperty('cursor', self.app.handCursor, 'important');
            }
        };
        if (state.shape && state.shape.node) applyToNode(state.shape.node);
        // 【资深全栈架构师设计】双保险：为图表根容器添加 SVG 游标样式，避免子节点未完全覆盖
        if (self.app.handCursor && graph.container) {
            graph.container.style.setProperty('cursor', self.app.handCursor, 'important');
        }
    };

    var releaseHover = function (state) {
        if (!state) return;
        var applyToNode = function(node) {
            if (!node) return;
            node.style.transition = 'filter 0.3s ease, transform 0.3s ease';
            node.style.filter = ''; // 还原
            // 【资深全栈架构师设计】离开交互节点时清空定制游标
            if (self.app.handCursor) {
                node.style.setProperty('cursor', '', 'important');
            }
        };
        if (state.shape && state.shape.node) applyToNode(state.shape.node);
        // 【资深全栈架构师设计】离开交互区域后恢复图表根容器的光标定义
        if (self.app.handCursor && graph.container) {
            graph.container.style.setProperty('cursor', '', 'important');
        }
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
