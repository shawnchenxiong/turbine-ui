/* eslint-disable */
/**
 * ============================================================================
 * 卡片切换趋势图组件 (Card Trend Chart Component)
 * ============================================================================
 * 支持通过卡片标签页切换不同监控指标分组的趋势图组件。
 * 该组件适用于污水处理、SCADA工业监控等大屏场景。
 * 
 * @author Antigravity AI Assistant (Google DeepMind Team)
 * @date 2026-07-09
 */

import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";
import echarts from './echarts-common.js';
import api from '../utils/api.js';
import {
    getPresetTimeRange,
    formatTimestamp,
    formatDuration,
    TIME_CONSTANTS
} from '../utils/timeUtils.js';

export default mxRc_cardTrendChart;

/**
 * 构造函数
 * @param {Object} bounds - 边界框范围
 * @param {string} fill - 填充背景色
 * @param {string} stroke - 边框颜色
 * @param {number} strokewidth - 边框宽度
 */
function mxRc_cardTrendChart(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 0;
    
    // 初始化局部状态
    this.chartInstance = null;
    this._activeTabIndex = 0; // 缓存当前激活的 Tab 索引
}

// 继承自 mxShape
mxUtils.extend(mxRc_cardTrendChart, mxShape);

// 定义 Shape 常量
mxRc_cardTrendChart.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_cardTrendChart',
};

/**
 * 绘制顶点形状入口
 */
mxRc_cardTrendChart.prototype.paintVertexShape = function (c, x, y, w, h) {
    this.foreground(c, x, y, w, h);
};

/**
 * 渲染前端 DOM 布局结构
 */
mxRc_cardTrendChart.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        const cell = this.state.cell;
        const divId = 'card_trend_chart_' + cell.id;
        cell.setAttribute('divId', divId);

        const graph = this.state.view.graph;
        const isPreview = graph.isChromeless;

        // 预览模式下若 DOM 树、尺寸均无改变，则跳过重绘，避免闪烁
        if (isPreview && this._chartReady && this._pendingDivId === divId
            && this._chartWidth === w && this._chartHeight === h
            && document.getElementById(divId)) {
            return;
        }

        // 从样式配置中读取图表整体外观属性
        const trendBgColor = mxUtils.getValue(this.style, 'trendBgColor', '#051428');
        const trendBorderColor = mxUtils.getValue(this.style, 'trendBorderColor', '#163460');
        const trendBorderRadius = mxUtils.getValue(this.style, 'trendBorderRadius', '4');
        const trendTitleColor = mxUtils.getValue(this.style, 'trendTitleColor', '#ffffff');
        const trendTextColor = mxUtils.getValue(this.style, 'trendTextColor', '#bfdfff');
        const trendTitle = mxUtils.getValue(this.style, 'trendTitle', '进出水趋势');

        // 构建内部包含专属样式的 HTML
        const htmlStr = `
            <style>
                #${divId}_outer {
                    pointer-events: auto !important;
                }
                #${divId}_outer .tab-btn {
                    pointer-events: auto !important;
                    padding: 0 16px;
                    height: 28px;
                    line-height: 28px;
                    text-align: center;
                    font-size: 13px;
                    cursor: pointer;
                    border-radius: 4px;
                    background: rgba(10, 35, 66, 0.7);
                    color: #a5c3e5;
                    border: none;
                    transition: all 0.2s ease;
                    user-select: none;
                    white-space: nowrap;
                    box-sizing: border-box;
                }
                #${divId}_outer .tab-btn:hover {
                    background: rgba(0, 160, 233, 0.3);
                    color: #ffffff;
                }
                #${divId}_outer .tab-btn.active {
                    background: #006097;
                    color: #ffffff;
                    font-weight: normal;
                    box-shadow: 0 0 8px rgba(0, 96, 151, 0.5);
                }
                #${divId}_tabs::-webkit-scrollbar {
                    display: none;
                }
            </style>
            <div id="${divId}_outer" class="rc_custom_view_outer_div" style="width: ${w}px;height: ${h}px;background: ${trendBgColor};border: 1px solid ${trendBorderColor};border-radius: ${trendBorderRadius}px;overflow: hidden;box-sizing: border-box;display:flex;flex-direction:column;padding:12px;font-family:sans-serif;pointer-events:auto !important;">
                <div class="trend-header" style="display:flex;align-items:center;margin-bottom:10px;flex-shrink:0;gap:12px;width:100%;box-sizing:border-box;">
                    <div class="trend-title" style="color:${trendTitleColor};font-size:18px;white-space:nowrap;">${trendTitle}</div>
                    <div class="trend-divider" style="width:1px;height:18px;background:${trendBorderColor};flex-shrink:0;"></div>
                    <div class="tab-buttons" id="${divId}_tabs" style="display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;">
                        <!-- 动态生成的选项卡按钮 -->
                    </div>
                </div>
                <div class="chart-area" style="flex:1;position:relative;width:100%;min-height:0;">
                    <div id="${divId}" style="width:100%;height:100%;"></div>
                </div>
            </div>
        `;

        c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);

        this._domReplaced = true;
        this._pendingDivId = divId;
        this._pendingW = w;
        this._pendingH = h;

        // 防抖触发图表和事件挂载，给浏览器渲染引擎留出排版时间
        if (this._initTimer) {
            clearTimeout(this._initTimer);
        }
        this._initTimer = setTimeout(() => {
            this._initTimer = null;
            this.initChart(divId, w, h);
        }, 120);
    }
};

/**
 * 解析卡片分组多行文本配置
 * @returns {Array} 分组数组，格式为: [{ label: string, unit: string, sns: [{ sn: string, name: string }] }]
 */
/**
 * 安全解析全局绑定的变量 ID
 * @returns {string} 变量ID
 */
mxRc_cardTrendChart.prototype.getGlobalVirvarId = function () {
    const chartValuesStr = this.style.chartValues;
    if (chartValuesStr) {
        try {
            const chartValues = JSON.parse(decodeURIComponent(chartValuesStr));
            return chartValues.virvarId || '';
        } catch (e) {
            try {
                const chartValues = JSON.parse(chartValuesStr);
                return chartValues.virvarId || '';
            } catch (e2) {
                return '';
            }
        }
    }
    return '';
};

mxRc_cardTrendChart.prototype.parseTabsConfig = function () {
    const tabs = [];
    const defaultColors = ['#00a0e9', '#53f8f5', '#fac858', '#91cc75', '#ee6666'];
    const defaultLabels = ['实时流量', 'NH3-N', 'TN', 'COD', 'TP', 'SS', '卡片7', '卡片8', '卡片9', '卡片10', '卡片11', '卡片12'];
    const defaultUnits = ['m³/h', 'mg/L', 'mg/L', 'mg/L', 'mg/L', 'mg/L', 'mg/L', 'mg/L', 'mg/L', 'mg/L', 'mg/L', 'mg/L'];

    // 获取当前设置的卡片数量
    let tabCountVal = mxUtils.getValue(this.style, 'cardTabCount', '3');
    let tabCount = parseInt(tabCountVal, 10);
    if (isNaN(tabCount) || tabCount < 1) tabCount = 3;
    if (tabCount > 12) tabCount = 12;

    // 检测当前是否为预览模式（运行模式）
    const graph = this.state.view.graph;
    const isPreview = graph.isChromeless;

    for (let i = 1; i <= tabCount; i++) {
        // 读取卡片标签和单位，如果为空，则在编辑模式下使用默认出厂模板名称，在预览模式下只显示用户设置了的卡片
        let label = mxUtils.getValue(this.style, `cardTab${i}Label`, '');
        let unit = mxUtils.getValue(this.style, `cardTab${i}Unit`, '');

        if (!label) {
            if (!isPreview) {
                label = defaultLabels[i - 1] || `卡片${i}`;
            } else {
                continue; // 预览模式下，若未配置标签头则不渲染该卡片
            }
        }
        if (!unit && !isPreview) {
            unit = defaultUnits[i - 1] || 'mg/L';
        }

        const sns = [];

        // 读取绑定的多变量列表 (逗号分隔)
        const snsVal = mxUtils.getValue(this.style, `cardTab${i}Sns`, '');
        // 读取对应的系列样式配置 JSON 对象
        let seriesConfig = {};
        const configRaw = mxUtils.getValue(this.style, `cardTab${i}SeriesConfig`, '');
        if (configRaw) {
            try {
                seriesConfig = JSON.parse(decodeURIComponent(configRaw));
            } catch (e) {
                try {
                    seriesConfig = JSON.parse(configRaw);
                } catch (e2) {}
            }
        }

        if (snsVal) {
            const keys = snsVal.split(',').map(s => s.trim()).filter(Boolean);
            keys.forEach((key, idx) => {
                const itemCfg = seriesConfig[key] || {};
                const name = itemCfg.displayName || key;
                const color = itemCfg.color || defaultColors[idx % defaultColors.length];
                let width = itemCfg.width ? parseInt(itemCfg.width, 10) : 2;
                let lineStyle = itemCfg.lineStyle || 'solid';
                if (isNaN(width)) width = 2;

                sns.push({ sn: key, name, color, width, lineStyle });
            });
        }

        // 无论编辑还是预览模式下，若没配任何监控变量，都填充默认 Demo 数据，保证卡片及折线能被渲染切换！
        if (sns.length === 0) {
            sns.push({ sn: `demo_inlet_${i}`, name: '进水', color: defaultColors[0], width: 2, lineStyle: 'solid' });
            sns.push({ sn: `demo_outlet_${i}`, name: '出水', color: defaultColors[1], width: 2, lineStyle: 'solid' });
        }

        if (sns.length > 0) {
            tabs.push({ label, unit, sns });
        }
    }

    // 若全部未配（通常发生在刚拖出组件时），至少渲染出厂默认卡片
    if (tabs.length === 0) {
        for (let i = 1; i <= tabCount; i++) {
            tabs.push({
                label: defaultLabels[i - 1] || `卡片${i}`,
                unit: defaultUnits[i - 1] || 'mg/L',
                sns: [
                    { sn: `demo_inlet_${i}`, name: '进水', color: '#00a0e9', width: 2, lineStyle: 'solid' },
                    { sn: `demo_outlet_${i}`, name: '出水', color: '#53f8f5', width: 2, lineStyle: 'solid' }
                ]
            });
        }
    }

    return tabs;
};

/**
 * 初始化并绑定 ECharts 实例及选项卡 DOM 事件
 */
mxRc_cardTrendChart.prototype.initChart = function (divId, w, h) {
    const chartDom = document.getElementById(divId);
    if (!chartDom) {
        return;
    }

    // 销毁已存在的图表以防内存泄露
    if (this.chartInstance) {
        this.chartInstance.dispose();
        this.chartInstance = null;
    }

    // 挂载 ECharts
    // 挂载 ECharts (使用百分比大小，通过 resize 自适应，防止在大容器 flex 下溢出截断)
    this.chartInstance = echarts.init(chartDom);
    setTimeout(() => {
        if (this.chartInstance) {
            this.chartInstance.resize();
        }
    }, 0);

    this._chartWidth = w;
    this._chartHeight = h;

    // 解析配置生成标签页
    this._tabs = this.parseTabsConfig();
    
    // 越界重置
    if (this._activeTabIndex === undefined || this._activeTabIndex >= this._tabs.length) {
        this._activeTabIndex = 0;
    }

    // 动态生成并挂载卡片切换 DOM 结构（采用纯内联 style 完美兼容编辑器 SVG foreignObject 渲染）
    const tabsContainer = document.getElementById(divId + '_tabs');
    if (tabsContainer) {
        tabsContainer.innerHTML = '';
        this._tabs.forEach((tab, index) => {
            const btn = document.createElement('div');
            btn.className = 'tab-btn' + (index === this._activeTabIndex ? ' active' : '');
            
            // XSS 安全防御：使用 textContent，避免注入 HTML 代码
            btn.textContent = tab.label;
            
            const isActive = index === this._activeTabIndex;
            btn.style.cssText = `
                pointer-events: auto !important;
                padding: 0 16px;
                height: 28px;
                line-height: 28px;
                text-align: center;
                font-size: 13px;
                cursor: pointer;
                border-radius: 4px;
                background: ${isActive ? '#006097' : 'rgba(10, 35, 66, 0.7)'};
                color: ${isActive ? '#ffffff' : '#a5c3e5'};
                border: none;
                transition: all 0.2s ease;
                user-select: none;
                white-space: nowrap;
                box-sizing: border-box;
                font-weight: ${isActive ? 'bold' : 'normal'};
                box-shadow: ${isActive ? '0 0 8px rgba(0, 96, 151, 0.5)' : 'none'};
            `;

            btn.setAttribute('data-index', index);
            btn.onclick = (e) => {
                const idx = parseInt(e.target.getAttribute('data-index'), 10);
                this.switchTab(idx, divId);
            };
            tabsContainer.appendChild(btn);
        });
    }

    const graph = this.state.view.graph;
    const isPreview = graph.isChromeless;

    if (isPreview) {
        // 预览模式：调用 API 获取数据库时序历史数据
        this.loadAndRenderData();
        // 启动实时数据自动滚动定时器
        const timeMode = mxUtils.getValue(this.style, 'trendTimeMode', 'realtime');
        if (timeMode === 'realtime') {
            this.startAutoScroll(divId);
        }
    } else {
        // 编辑模式：渲染精美的 Demo 随机水流趋势曲线
        this.renderDemoData();
    }

    this._chartReady = true;
};

/**
 * 切换卡片点击处理器
 */
mxRc_cardTrendChart.prototype.switchTab = function (idx, divId) {
    if (this._activeTabIndex === idx) return;
    this._activeTabIndex = idx;

    // 切换卡片时，清除旧卡片的 API 缓存，确保新卡片立刻发起拉取渲染！
    this._cachedResponse = null;
    this._lastFetchTime = 0;

    // 切换卡片高亮样式及内联 style
    const tabsContainer = document.getElementById(divId + '_tabs');
    if (tabsContainer) {
        const btns = tabsContainer.getElementsByClassName('tab-btn');
        for (let i = 0; i < btns.length; i++) {
            const isActive = i === idx;
            btns[i].style.cssText = `
                pointer-events: auto !important;
                padding: 0 16px;
                height: 28px;
                line-height: 28px;
                text-align: center;
                font-size: 13px;
                cursor: pointer;
                border-radius: 4px;
                background: ${isActive ? '#006097' : 'rgba(10, 35, 66, 0.7)'};
                color: ${isActive ? '#ffffff' : '#a5c3e5'};
                border: none;
                transition: all 0.2s ease;
                user-select: none;
                white-space: nowrap;
                box-sizing: border-box;
                font-weight: ${isActive ? 'bold' : 'normal'};
                box-shadow: ${isActive ? '0 0 8px rgba(0, 96, 151, 0.5)' : 'none'};
            `;
            if (isActive) {
                btns[i].classList.add('active');
            } else {
                btns[i].classList.remove('active');
            }
        }
    }

    const graph = this.state.view.graph;
    const isPreview = graph.isChromeless;

    if (isPreview) {
        this.loadAndRenderData();
    } else {
        this.renderDemoData();
    }
};

/**
 * 渲染示例数据 (编辑模式)
 */
mxRc_cardTrendChart.prototype.renderDemoData = function () {
    if (!this.chartInstance) return;

    const currentTab = this._tabs[this._activeTabIndex];
    const unit = currentTab.unit || '';
    const sns = currentTab.sns;

    const colors = ['#00a0e9', '#53f8f5', '#fac858', '#91cc75', '#ee6666'];

    // 动态获取时间轴范围
    const timeConfig = this.getTimeRangeConfig();
    const { startTime, endTime } = timeConfig;

    // 在 startTime 到 endTime 之间均匀生成 10 个时间采样点
    const count = 10;
    const timeInterval = (endTime - startTime) / (count - 1);
    const timestamps = [];
    for (let i = 0; i < count; i++) {
        timestamps.push(startTime + i * timeInterval);
    }

    // 构造模拟指标历史数据
    const series = sns.map((s, index) => {
        const color = s.color || colors[index % colors.length];
        const lineWidth = s.width || 2;
        const lineStyleType = s.lineStyle || 'solid';
        
        // 模拟平滑趋势波形数据
        let baseVal = 2500;
        if (unit.toLowerCase().includes('mg/l')) {
            baseVal = index === 0 ? 12.5 : 2.8; // 进水通常浓度大，出水浓度低
        } else {
            baseVal = index === 0 ? 2500 : 1800; // 实时流量等其他单位，也拉开进出水基值距离
        }
        
        const data = timestamps.map((ts, idx) => {
            // index * 1.5 是相位差，防止多条线完全重叠！
            const ratio = 1 + Math.sin(idx * 0.8 + index * 1.5) * 0.15 + (Math.random() - 0.5) * 0.05;
            return [ts, parseFloat((baseVal * ratio).toFixed(2))];
        });

        return {
            name: s.name || s.sn,
            type: 'line',
            smooth: true,
            symbol: 'none',
            lineStyle: {
                color: color,
                width: lineWidth,
                type: lineStyleType
            },
            areaStyle: {
                // 实现半透明渐变样式
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: this.hexToRgba(color, 0.3) },
                    { offset: 1, color: this.hexToRgba(color, 0.01) }
                ])
            },
            data: data
        };
    });

    const option = this.buildChartOption({
        unit: unit,
        series: series,
        useTimeAxis: true,
        xAxisMin: startTime,
        xAxisMax: endTime
    });

    this.chartInstance.setOption(option, true);
    setTimeout(() => {
        if (this.chartInstance) {
            this.chartInstance.resize();
        }
    }, 150);
};

/**
 * 归一化解析 API 响应，兼容历史数据数组和实时推送单点 JSON 对象两种数据结构
 */
mxRc_cardTrendChart.prototype.parseRawResponse = function (response, snsConfig) {
    const rawData = [];
    if (!response) return rawData;

    // 情况 A: 包含 data 数组、result 数组或本身是数组
    if (response.data && Array.isArray(response.data)) {
        return response.data;
    }
    if (response.result && Array.isArray(response.result)) {
        return response.result;
    }
    if (Array.isArray(response)) {
        return response;
    }

    // 情况 B: 对特殊键值的字典遍历
    const keys = Object.keys(response);
    keys.forEach(key => {
        const val = response[key];
        
        // 情况 B1: 值为数组 (如 { "sn1*sn2": [ [ts, value], ... ] })
        if (Array.isArray(val)) {
            const keySns = key.split('*').map(s => s.trim());
            val.forEach(item => {
                let ts = null;
                let value = null;
                if (Array.isArray(item) && item.length >= 2) {
                    ts = item[0];
                    value = item[1];
                } else if (item && typeof item === 'object') {
                    ts = item.timestamp || item.ts || item.time;
                    value = item.value !== undefined ? item.value : item.val;
                }
                
                if (typeof ts === 'string') {
                    const parsed = Date.parse(ts.replace(/-/g, '/'));
                    if (!isNaN(parsed)) ts = parsed;
                }

                if (ts && value !== undefined && value !== null) {
                    rawData.push({
                        timestamp: parseInt(ts, 10),
                        value: parseFloat(value),
                        sn: item.sn || item.deviceSn || keySns[0]
                    });
                }
            });
        }
        // 情况 B2: 值为普通对象且不是数组 (如实时行情推送格式)
        else if (val && typeof val === 'object') {
            // 提取其中的时间戳，支持各种写法
            let ts = val.t_TIMESTAMP || val.TIMESTAMP || val.timestamp || val.ts || val.time;
            if (ts) {
                if (typeof ts === 'string') {
                    const parsed = Date.parse(ts.replace(/-/g, '/'));
                    if (!isNaN(parsed)) ts = parsed;
                }
                ts = parseInt(ts, 10);
                
                // 遍历其它属性作为 SN 测点值
                Object.keys(val).forEach(prop => {
                    const isTimeProp = ['t_timestamp', 'timestamp', 'ts', 'time'].some(p => prop.toLowerCase().includes(p));
                    if (!isTimeProp) {
                        const numVal = parseFloat(val[prop]);
                        if (!isNaN(numVal)) {
                            rawData.push({
                                timestamp: ts,
                                value: numVal,
                                sn: prop
                            });
                        }
                    }
                });
            }
        }
    });

    return rawData;
};

/**
 * 将最新抓取的数据点合并去重到当前卡片的历史数据缓冲区中，并清除超出当前时间窗的过期旧点
 */
mxRc_cardTrendChart.prototype.updateTabBuffer = function (tabIndex, newPoints, startTime) {
    if (!this._tabDataBuffers) {
        this._tabDataBuffers = {};
    }
    if (!this._tabDataBuffers[tabIndex]) {
        this._tabDataBuffers[tabIndex] = [];
    }

    const buffer = this._tabDataBuffers[tabIndex];
    const uniqueMap = new Map();
    
    // 把已有缓存点存入 Map
    buffer.forEach(pt => {
        uniqueMap.set(`${pt.sn}_${pt.timestamp}`, pt);
    });
    
    // 把最新数据覆盖更新入 Map
    newPoints.forEach(pt => {
        uniqueMap.set(`${pt.sn}_${pt.timestamp}`, pt);
    });

    // 过滤出未超期的有效点
    const filteredPoints = Array.from(uniqueMap.values()).filter(pt => {
        return pt.timestamp >= startTime;
    });

    // 时间升序排序以防画图线序交叉
    filteredPoints.sort((a, b) => a.timestamp - b.timestamp);

    this._tabDataBuffers[tabIndex] = filteredPoints;
    return filteredPoints;
};

/**
 * 定时增量刷新或完整重绘图表，分离 X 轴滚动渲染与 API 拉取，避免请求打垮后端
 */
mxRc_cardTrendChart.prototype.refreshChart = async function (forceFetch) {
    if (!this.chartInstance) return;

    const currentTab = this._tabs[this._activeTabIndex];
    if (!currentTab) return;

    const unit = currentTab.unit || '';
    const sns = currentTab.sns;
    const snList = sns.map(item => item.sn);

    // 获取当前最新时间段（如果实时模式，此时间段会不断前移）
    const timeConfig = this.getTimeRangeConfig();
    const { startTime, endTime } = timeConfig;

    const timeMode = mxUtils.getValue(this.style, 'trendTimeMode', 'realtime');

    // 只对配置了 SN 且不是 Demo 数据时执行 API 请求
    const hasRealSns = snList.length > 0 && !snList.every(sn => sn.startsWith('demo_'));
    if (hasRealSns) {
        const now = Date.now();
        
        // 核心优化：只在初次加载 (!this._lastFetchTime) 或切换卡片时 (forceFetch) 去拉取一次历史底噪点
        // 此后在实时模式下完全依赖全局 App.js -> appendRealtimePoint (MQTT 推送) 进行折线绘制与追加，关闭高频 HTTP 轮询！
        const needFetch = forceFetch || !this._lastFetchTime;

        if (needFetch) {
            try {
                // 实时模式下向前拉取 5 分钟 (300,000ms) 的底噪点，防止刚进页面前部折线缺失
                const apiStartTime = timeMode === 'realtime' ? (now - 300000) : startTime;
                const response = await api.getHistoryDataBySn({
                    startTime: apiStartTime,
                    endTime: endTime,
                    sn: snList
                });
                this._lastFetchTime = now;

                const parsedPoints = this.parseRawResponse(response, sns);
                this.updateTabBuffer(this._activeTabIndex, parsedPoints, startTime);
                // 标记脏数据，让平滑滚动循环在下一帧全量重建当前卡片系列
                this._bufferDirty = true;
            } catch (err) {
                console.error('[CardTrendChart] 实时刷新拉取 API 历史底噪失败:', err);
            }
        }
    }

    if (!this._tabDataBuffers) {
        this._tabDataBuffers = {};
    }
    // 从当前 Tab 的滑动历史缓冲区中获取本次时间窗口需要画的所有点
    const currentBuffer = this._tabDataBuffers[this._activeTabIndex] || [];
    const rawData = currentBuffer.filter(pt => {
        return pt.timestamp >= startTime && pt.timestamp <= endTime;
    });

    // 绘制曲线 (即使 rawData 数据为空，也会前移 X 轴，展示兜底最值刻度)
    this.parseAndRenderApiData(rawData, sns, unit, startTime, endTime);
};

/**
 * 接收全局 MQTT 实时推送数据并追加到当前或后台的卡片历史数据缓冲区中
 * 由运行大屏底层框架 (App.js) 接收到消息后自动分发调用
 */
mxRc_cardTrendChart.prototype.appendRealtimePoint = function (message) {
    if (!message) return;

    // 提取时间戳：查找以 _TIMESTAMP 结尾的键
    let timestamp = null;
    for (let key in message) {
        if (key.endsWith('_TIMESTAMP')) {
            timestamp = message[key];
            break;
        }
    }
    if (!timestamp) {
        timestamp = Date.now();
    }
    timestamp = parseInt(timestamp, 10);

    let hasUpdate = false;

    // 遍历所有卡片的变量，匹配上消息中推送的 SN 则塞进对应的缓冲区中
    this._tabs.forEach((tab, tabIdx) => {
        const sns = tab.sns || [];
        sns.forEach(s => {
            if (message[s.sn] !== undefined) {
                const value = parseFloat(message[s.sn]);
                if (!isNaN(value)) {
                    const timeConfig = this.getTimeRangeConfig();
                    this.updateTabBuffer(tabIdx, [{
                        timestamp: timestamp,
                        value: value,
                        sn: s.sn
                    }], timeConfig.startTime);

                    // 只有当前激活的 Tab 收到更新时才触发前端重绘
                    if (tabIdx === this._activeTabIndex) {
                        hasUpdate = true;
                    }
                }
            }
        });
    });

    if (!hasUpdate) return;
    if (!this.chartInstance) return;

    // 仅置脏：真正的绘制交由平滑滚动动画循环 (startAutoScroll) 每帧推进时间轴时统一处理，
    // 避免按 MQTT 数据包离散跳动，实现折线平滑左移
    this._bufferDirty = true;
};

/**
 * 启动平滑滚动动画循环 (requestAnimationFrame)
 * 每帧按真实时间增量推进 X 轴时间窗右端，折线随窗口平滑左移，
 * 而非按 MQTT 数据包离散跳动。数据绘制与时间轴推进解耦：
 *  - 新数据到达仅置脏 (_bufferDirty)，由本循环在下一帧全量重建系列；
 *  - 无新数据的帧只做轻量的 xAxis min/max 平移，性能开销极低。
 */
mxRc_cardTrendChart.prototype.startAutoScroll = function (divId) {
    this.stopAutoScroll();

    // 计算当前时间窗跨度（实时模式由预设档位决定）
    const timeConfig = this.getTimeRangeConfig();
    this._windowDuration = Math.max(1000, timeConfig.endTime - timeConfig.startTime);

    // 平滑滚动游标，初始化为当前壁钟时间
    this._scrollEndTime = Date.now();
    this._scrollStartTime = this._scrollEndTime - this._windowDuration;
    this._lastFrameTime = this._scrollEndTime;
    this._bufferDirty = true; // 首帧全量绘制一次

    // 目标帧间隔 (~33ms ≈ 30fps)：兼顾平滑度与多图表大屏的 CPU 开销
    const MIN_FRAME_INTERVAL = 33;

    const frame = () => {
        if (!this.chartInstance) {
            this.stopAutoScroll();
            return;
        }
        const now = Date.now();
        if (now - this._lastFrameTime >= MIN_FRAME_INTERVAL) {
            this._lastFrameTime = now;
            // 按真实时间增量推进窗口右端，保证与壁钟同步、平滑左移
            this._scrollEndTime = now;
            this._scrollStartTime = this._scrollEndTime - this._windowDuration;
            this._renderSmoothFrame();
        }
        this._rafId = requestAnimationFrame(frame);
    };
    this._rafId = requestAnimationFrame(frame);
};

/**
 * 单帧平滑渲染：有新数据时全量重建系列+轴；否则仅平移时间轴
 */
mxRc_cardTrendChart.prototype._renderSmoothFrame = function () {
    if (!this.chartInstance) return;
    const startTime = this._scrollStartTime;
    const endTime = this._scrollEndTime;

    if (this._bufferDirty) {
        // 数据有变化：全量重建系列并重置时间轴
        this._bufferDirty = false;
        const currentTab = this._tabs[this._activeTabIndex];
        if (!currentTab) return;
        const unit = currentTab.unit || '';
        const sns = currentTab.sns;
        if (!this._tabDataBuffers) this._tabDataBuffers = {};
        const currentBuffer = this._tabDataBuffers[this._activeTabIndex] || [];
        const rawData = currentBuffer.filter(pt => pt.timestamp >= startTime && pt.timestamp <= endTime);
        this.parseAndRenderApiData(rawData, sns, unit, startTime, endTime);
    } else {
        // 无新数据：仅平移时间轴 (轻量)，已有系列按绝对时间戳随窗口平滑左移
        this.chartInstance.setOption({ xAxis: { min: startTime, max: endTime } });
    }
};

/**
 * 停止自动滚动 (取消动画帧与历史定时器)
 */
mxRc_cardTrendChart.prototype.stopAutoScroll = function () {
    if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
    }
    if (this._autoScrollTimer) {
        clearInterval(this._autoScrollTimer);
        this._autoScrollTimer = null;
    }
};

/**
 * 加载并渲染真实数据 (预览模式)
 */
mxRc_cardTrendChart.prototype.loadAndRenderData = async function () {
    if (!this.chartInstance) return;

    try {
        const trendTextColor = mxUtils.getValue(this.style, 'trendTextColor', '#bfdfff');
        this.chartInstance.showLoading({
            text: '数据加载中...',
            color: '#08ffc9',
            textColor: trendTextColor,
            maskColor: 'rgba(5, 20, 40, 0.4)',
            zlevel: 0
        });

        // 首次加载，强制网络获取
        await this.refreshChart(true);
        
        if (this.chartInstance) {
            this.chartInstance.hideLoading();
        }
    } catch (err) {
        console.error('[CardTrendChart] 首次加载数据失败:', err);
        if (this.chartInstance) {
            this.chartInstance.hideLoading();
        }
    }
};

/**
 * 统一解析后端多层级 API 响应，并适配 ECharts 数据规范
 */
mxRc_cardTrendChart.prototype.parseAndRenderApiData = function (rawData, snsConfig, unit, startTime, endTime) {

    // 分组整理历史数据，对每个 SN 构造成 [时间戳, 数值] 数组，适配 ECharts X轴为 'time' 的表现
    const snDataMap = {};
    snsConfig.forEach(item => {
        snDataMap[item.sn] = [];
    });

    rawData.forEach(item => {
        let sn = item.sn || item.deviceSn || item.snSerial || item.pointKey || '';
        let timestamp = item.timestamp || item.ts || item.time || null;
        let value = item.value !== undefined ? item.value : item.val;

        if (timestamp && typeof timestamp === 'string') {
            const parsed = Date.parse(timestamp.replace(/-/g, '/'));
            if (!isNaN(parsed)) timestamp = parsed;
        }

        if (sn && timestamp && value !== undefined && value !== null) {
            // 对非精确匹配进行前缀部分兼容匹配
            if (snDataMap[sn]) {
                snDataMap[sn].push([timestamp, parseFloat(value)]);
            } else {
                for (const key in snDataMap) {
                    if (sn.includes(key) || key.includes(sn)) {
                        snDataMap[key].push([timestamp, parseFloat(value)]);
                        break;
                    }
                }
            }
        }
    });

    // 针对每个序列降序/升序按时间排队以防绘线乱序交叉
    for (const key in snDataMap) {
        snDataMap[key].sort((a, b) => a[0] - b[0]);
    }

    // 转换为 ECharts 数据系列
    const colors = ['#00a0e9', '#53f8f5', '#fac858', '#91cc75', '#ee6666'];
    const series = snsConfig.map((s, index) => {
        const color = s.color || colors[index % colors.length];
        const lineWidth = s.width || 2;
        const lineStyleType = s.lineStyle || 'solid';
        const pts = snDataMap[s.sn] || [];
        
        return {
            name: s.name,
            type: 'line',
            smooth: true,
            symbol: 'none',
            lineStyle: {
                color: color,
                width: lineWidth,
                type: lineStyleType
            },
            areaStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: this.hexToRgba(color, 0.3) },
                    { offset: 1, color: this.hexToRgba(color, 0.01) }
                ])
            },
            data: pts
        };
    });

    const option = this.buildChartOption({
        unit: unit,
        series: series,
        useTimeAxis: true,
        xAxisMin: startTime,
        xAxisMax: endTime
    });

    this.chartInstance.setOption(option, true);
    setTimeout(() => {
        if (this.chartInstance) {
            this.chartInstance.resize();
        }
    }, 150);
};

/**
 * 组装 ECharts 最终 of Option 参数配置
 */
mxRc_cardTrendChart.prototype.buildChartOption = function (config) {
    const { unit, xAxisData, series, useTimeAxis, xAxisMin, xAxisMax } = config;

    const trendTextColor = mxUtils.getValue(this.style, 'trendTextColor', '#bfdfff');
    const trendBorderColor = mxUtils.getValue(this.style, 'trendBorderColor', '#163460');
    
    // 检查 series 中是否包含有效的数据点
    let hasDataPoints = false;
    if (series && series.length > 0) {
        for (let i = 0; i < series.length; i++) {
            if (series[i].data && series[i].data.length > 0) {
                hasDataPoints = true;
                break;
            }
        }
    }

    // 读取手动配置的 Y 轴纵坐标最值
    const yMinRaw = mxUtils.getValue(this.style, 'trendYMin', '');
    const yMaxRaw = mxUtils.getValue(this.style, 'trendYMax', '');
    let yMin = yMinRaw !== '' ? parseFloat(yMinRaw) : undefined;
    let yMax = yMaxRaw !== '' ? parseFloat(yMaxRaw) : undefined;

    // 关键修复：当图表无任何历史数据点时，强行提供默认坐标轴区间，确保纵轴数值刻度与背景网格线能被画出和正常滚动！
    if (!hasDataPoints) {
        if (yMin === undefined) yMin = 0;
        if (yMax === undefined) {
            if (unit.toLowerCase().includes('m³/h') || unit.toLowerCase().includes('m3/h')) {
                yMax = 3000;
            } else {
                yMax = 15;
            }
        }
    }

    // 读取外观配置开关 (兼容字符、数值与布尔值，防止配置面板修改后失效)
    const rawShowLegend = mxUtils.getValue(this.style, 'trendShowLegend', '1');
    const showLegend = rawShowLegend === '1' || rawShowLegend === 1 || rawShowLegend === true;
    const rawShowTooltip = mxUtils.getValue(this.style, 'trendShowTooltip', '1');
    const showTooltip = rawShowTooltip === '1' || rawShowTooltip === 1 || rawShowTooltip === true;

    // 格式化时间轴标签，根据当前时间差动态呈现 分:秒、时:分 或 月-日
    const axisLabelFormatter = (value) => {
        const d = new Date(value);
        const diff = (xAxisMax && xAxisMin) ? (xAxisMax - xAxisMin) : (24 * 3600 * 1000);
        const pad = (n) => n.toString().padStart(2, '0');

        if (diff <= 5 * 60 * 1000) {
            // 时间跨度 <= 5分钟：以 "分:秒" 展示（解决 30 秒等超短跨度下分钟显示重叠的问题）
            return pad(d.getMinutes()) + ':' + pad(d.getSeconds());
        } else if (diff <= 24 * 60 * 60 * 1000) {
            // 时间跨度 <= 24小时：以 "时:分" 展示
            return pad(d.getHours()) + ':' + pad(d.getMinutes());
        } else {
            // 大于 24 小时：以 "月-日 时:分" 展示
            return pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
        }
    };

    return {
        animation: false, // 关闭动画防闪烁
        tooltip: {
            show: showTooltip,
            trigger: 'axis',
            confine: true,
            backgroundColor: 'rgba(5,20,40,0.85)',
            borderColor: '#163460',
            borderWidth: 1,
            textStyle: { color: '#ffffff', fontSize: 13 },
            axisPointer: {
                type: 'line',
                lineStyle: { color: 'rgba(0, 160, 233, 0.5)', type: 'dashed' }
            }
        },
        legend: {
            show: showLegend,
            top: 12, // 稍微向下偏移一点，防止和顶部标题选项卡区域贴太近产生遮挡
            right: 15,
            textStyle: { color: '#ffffff', fontSize: 12 },
            itemWidth: 16,
            itemHeight: 8,
            data: (series || []).map(s => s.name)
        },
        grid: {
            top: 40,
            right: 20,
            bottom: 25,
            left: 55
        },
        xAxis: useTimeAxis ? {
            type: 'time',
            min: xAxisMin,
            max: xAxisMax,
            axisLine: { lineStyle: { color: trendBorderColor } },
            axisLabel: { color: trendTextColor, fontSize: 11, formatter: axisLabelFormatter },
            splitLine: { show: false }
        } : {
            type: 'category',
            data: xAxisData,
            boundaryGap: false,
            axisLine: { lineStyle: { color: trendBorderColor } },
            axisLabel: { color: trendTextColor, fontSize: 11 },
            splitLine: { show: false }
        },
        yAxis: {
            type: 'value',
            name: unit,
            min: isNaN(yMin) ? undefined : yMin,
            max: isNaN(yMax) ? undefined : yMax,
            nameTextStyle: { color: trendTextColor, fontSize: 11, padding: [0, 0, 0, -20] },
            axisLine: { show: false },
            axisTick: { show: false },
            splitLine: { show: true, lineStyle: { color: 'rgba(22, 52, 96, 0.4)', type: 'dashed' } },
            axisLabel: { color: trendTextColor, fontSize: 11 }
        },
        series: series
    };
};

/**
 * 获取选中的历史时间跨度参数
 */
mxRc_cardTrendChart.prototype.getTimeRangeConfig = function () {
    const timeMode = mxUtils.getValue(this.style, 'trendTimeMode', 'realtime');

    let startTime, endTime;

    if (timeMode === 'history') {
        // 历史数据模式 (支持手动选择日期时间轴)
        startTime = parseInt(mxUtils.getValue(this.style, 'trendStartTime', Date.now() - 3600000), 10);
        endTime = parseInt(mxUtils.getValue(this.style, 'trendEndTime', Date.now()), 10);
        if (isNaN(startTime)) startTime = Date.now() - 3600000;
        if (isNaN(endTime)) endTime = Date.now();
    } else {
        // 实时数据模式
        const presetKey = mxUtils.getValue(this.style, 'trendTimePreset', 'hour_24');

        if (presetKey === 'custom') {
            const customSec = parseInt(mxUtils.getValue(this.style, 'trendCustomDuration', '3600'), 10);
            endTime = Date.now();
            startTime = endTime - (isNaN(customSec) ? 3600 : customSec) * 1000;
        } else {
            endTime = Date.now();
            let offsetMs = 24 * 3600 * 1000; // 默认24小时

            if (presetKey === 'second_10') offsetMs = 10 * 1000;
            else if (presetKey === 'second_30') offsetMs = 30 * 1000;
            else if (presetKey === 'minute_1') offsetMs = 60 * 1000;
            else if (presetKey === 'minute_5') offsetMs = 5 * 60 * 1000;
            else if (presetKey === 'minute_30') offsetMs = 30 * 60 * 1000;
            else if (presetKey === 'hour_1') offsetMs = 3600000;
            else if (presetKey === 'hour_3') offsetMs = 3 * 3600000;
            else if (presetKey === 'day_1') offsetMs = 24 * 3600000;
            else if (presetKey === 'day_7') offsetMs = 7 * 24 * 3600000;
            else if (presetKey === 'day_30') offsetMs = 30 * 24 * 3600000;

            startTime = endTime - offsetMs;
        }
    }

    return { startTime, endTime };
};

/**
 * 局部错误显示渲染
 */
mxRc_cardTrendChart.prototype.renderErrorState = function (msg) {
    if (this.chartInstance) {
        this.chartInstance.clear();
        this.chartInstance.setOption({
            title: {
                text: '⚠ ' + msg,
                left: 'center',
                top: 'middle',
                textStyle: { color: '#ff4d4f', fontSize: 14 }
            }
        });
    }
};

/**
 * 局部空数据提示渲染
 */
mxRc_cardTrendChart.prototype.renderEmptyState = function (msg) {
    if (this.chartInstance) {
        this.chartInstance.clear();
        this.chartInstance.setOption({
            title: {
                text: msg,
                left: 'center',
                top: 'middle',
                textStyle: { color: '#999', fontSize: 14 }
            }
        });
    }
};

/**
 * 颜色解析辅助：HEX -> RGBA 字符串
 */
mxRc_cardTrendChart.prototype.hexToRgba = function (hex, alpha) {
    let c;
    if (/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) {
        c = hex.substring(1).split('');
        if (c.length === 3) {
            c = [c[0], c[0], c[1], c[1], c[2], c[2]];
        }
        c = '0x' + c.join('');
        return 'rgba(' + [(c >> 16) & 255, (c >> 8) & 255, c & 255].join(',') + ',' + alpha + ')';
    }
    return hex;
};

/**
 * 组件析构函数：防范定时器与 ECharts 重建内存泄露
 */
mxRc_cardTrendChart.prototype.destroy = function () {
    if (this._initTimer) {
        clearTimeout(this._initTimer);
        this._initTimer = null;
    }

    // 清除实时滚动定时器，防止内存泄漏
    this.stopAutoScroll();

    if (this.chartInstance) {
        this.chartInstance.dispose();
        this.chartInstance = null;
    }

    this._chartReady = false;
    mxShape.prototype.destroy.apply(this, arguments);
};
