/* eslint-disable */
/**
 * ============================================
 * 趋势图元件 (Trend Chart Component)
 * ============================================
 * 用于显示时序数据的趋势曲线图
 * 支持配置开始时间、结束时间、设备SN来获取历史数据
 * 
 * @author Antigravity AI Assistant
 * @date 2026-02-04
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

export default mxRc_trendChart;

/**
 * 趋势图构造函数
 * @param {Object} bounds - 边界框
 * @param {string} fill - 填充颜色
 * @param {string} stroke - 边框颜色
 * @param {number} strokewidth - 边框宽度
 */
function mxRc_trendChart(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 0;
    this.chartInstance = null;
}

mxUtils.extend(mxRc_trendChart, mxShape);

// ============================================
// 常量定义
// ============================================
mxRc_trendChart.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_trendChart',
};

// ============================================
// 核心渲染方法
// ============================================

/**
 * 绘制顶点形状
 */
mxRc_trendChart.prototype.paintVertexShape = function (c, x, y, w, h) {
    this.foreground(c, x, y, w, h);
};

/**
 * 前景渲染
 * 创建ECharts图表容器并初始化图表
 */
mxRc_trendChart.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        let cell = this.state.cell;
        let divId = 'trend_chart_' + this.state.cell.id;
        cell.setAttribute('divId', divId);

        const graph = this.state.view.graph;
        const isPreview = graph.isChromeless;

        // 图表已初始化且尺寸未变时，跳过 DOM 替换，避免销毁重建 ECharts
        // 在编辑模式下，由于可能更新样式属性，我们不能跳过，以保证属性修改即时刷新
        if (isPreview && this._chartReady && this._pendingDivId === divId
            && this._chartWidth === w && this._chartHeight === h
            && document.getElementById(divId)) {
            return;
        }

        // 获取样式配置
        const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
        let bgColor = mxUtils.getValue(this.style, 'trendBgColor', '#1a1a2e');

        // 非深色模式强制背景透明
        if (chartStyle !== 'dark') {
            bgColor = 'transparent';
        }

        const borderColor = mxUtils.getValue(this.style, 'trendBorderColor', '#16213e');
        const borderRadius = mxUtils.getValue(this.style, 'trendBorderRadius', '8');

        let htmlStr = `
            <div id="${divId}" class="rc_custom_view_outer_div" style="width: ${w}px;height: ${h}px;background: ${bgColor};border: 1px solid ${borderColor};border-radius: ${borderRadius}px;overflow: visible;box-sizing: border-box;">
            </div>
        `;

        c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);

        // mxGraph repaint 会替换DOM元素，标记需要重新绑定图表
        this._domReplaced = true;
        this._pendingDivId = divId;
        this._pendingW = w;
        this._pendingH = h;

        // 重新初始化：通过防抖定时器（在DOM替换或样式更新时都需要重新挂载ECharts）
        if (this._initTimer) {
            clearTimeout(this._initTimer);
        }
        this._initTimer = setTimeout(() => {
            this._initTimer = null;
            this.initChart(divId, w, h);
        }, 100);
    }
};

/**
 * 初始化图表
 * @param {string} divId - 容器ID
 * @param {number} w - 宽度
 * @param {number} h - 高度
 */
mxRc_trendChart.prototype.initChart = function (divId, w, h) {
    const chartDom = document.getElementById(divId);
    if (!chartDom) {
        console.warn('[TrendChart] 容器未找到:', divId);
        return;
    }

    // 销毁已存在的实例
    if (this.chartInstance) {
        this.chartInstance.dispose();
        this.chartInstance = null;
    }

    // 初始化ECharts实例
    this.chartInstance = echarts.init(chartDom);

    // 确保图表容器尺寸正确后 resize
    this.chartInstance.resize({ width: w, height: h });

    // 初始化实时数据缓冲区
    this._realtimeBuffer = {};
    this._renderThrottleTimer = null;
    this._hasInitialOption = false; // 标记是否已设置完整配置
    this._autoScrollTimer = null; // 自动滚动定时器

    // 缓存当前尺寸供后续渲染使用
    this._chartWidth = w;
    this._chartHeight = h;

    const graph = this.state.view.graph;
    const isPreview = graph.isChromeless;

    if (isPreview) {
        // 预览模式：获取真实数据，后续由MQTT实时推送
        this.loadAndRenderData();
        // 启动自动滚动（实时模式下即使没有新数据也要滚动）
        this.startAutoScroll();
    } else {
        // 编辑模式：显示示例数据
        this.renderDemoData();
    }

    // 标记图表已完成首次初始化
    this._chartReady = true;
};

/**
 * 渲染示例数据（编辑模式）
 */
mxRc_trendChart.prototype.renderDemoData = function () {
    const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
    const colors = this.getSeriesColors();
    const snList = this.getSnList();
    const seriesCfg = this.getSeriesConfig();

    let mockData = [];
    if (snList && snList.length > 0) {
        mockData = snList.map((sn, index) => {
            const baseValue = 100 + index * 50;
            return {
                sn: sn,
                name: this.getSnDisplayName(sn),
                data: [baseValue, baseValue+12, baseValue-19, baseValue+34, baseValue-10, baseValue+100, baseValue+80]
            };
        });
    } else {
        mockData = [
            { sn: null, name: '示例数据1', data: [120, 132, 101, 134, 90, 230, 210] },
            { sn: null, name: '示例数据2', data: [220, 182, 191, 234, 290, 330, 310] }
        ];
    }

    const series = mockData.map((item, index) => {
        const cfg = item.sn ? seriesCfg[item.sn] : null;
        const color = (cfg && cfg.color) || colors[index % colors.length];
        return this.buildSeriesItem(item.name, item.data, color, chartStyle, cfg);
    });

    const option = this.buildChartOption({
        title: this.getChartTitle(),
        xAxisData: ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00', '24:00'],
        series: series,
        isDemo: true
    });

    if (this.chartInstance) {
        this.chartInstance.setOption(option);
        if (this._chartWidth && this._chartHeight) {
            this.chartInstance.resize({ width: this._chartWidth, height: this._chartHeight });
        }
    }
};

/**
 * 加载并渲染真实数据（预览模式）
 */
mxRc_trendChart.prototype.loadAndRenderData = async function () {
    try {
        // 获取时间范围配置
        const timeRangeConfig = this.getTimeRangeConfig();
        const { startTime, endTime } = timeRangeConfig;

        // 获取设备SN列表
        const snList = this.getSnList();

        if (snList.length === 0) {
            console.warn('[TrendChart] 未配置设备SN');
            this.renderEmptyState('请配置设备SN');
            return;
        }

        console.log('[TrendChart] 开始加载数据:', {
            startTime: formatTimestamp(startTime),
            endTime: formatTimestamp(endTime),
            sn: snList
        });

        // 显示加载动画
        if (this.chartInstance) {
            const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
            const loadingColor = chartStyle === 'dark' ? '#ffffff' : '#333333';
            const maskColor = chartStyle === 'dark' ? 'rgba(0, 0, 0, 0.3)' : 'rgba(255, 255, 255, 0.3)';

            this.chartInstance.showLoading({
                text: '加载中...',
                color: '#409eff',
                textColor: loadingColor,
                maskColor: maskColor,
                zlevel: 0
            });
        }

        // 调用API获取数据
        const response = await api.getHistoryDataBySn({
            startTime: startTime,
            endTime: endTime,
            sn: snList
        });

        if (this.chartInstance) {
            this.chartInstance.hideLoading();
        }

        console.log('[TrendChart] API响应:', response);

        // 解析并渲染数据
        this.parseAndRenderData(response, snList);

    } catch (error) {
        if (this.chartInstance) {
            this.chartInstance.hideLoading();
        }
        console.error('[TrendChart] 加载数据失败:', error);
        this.renderErrorState('数据加载失败: ' + error.message);
    }
};

/**
 * 渲染空状态或错误状态文本
 */
mxRc_trendChart.prototype.renderEmptyState = function (msg) {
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

mxRc_trendChart.prototype.renderErrorState = function (msg) {
    if (this.chartInstance) {
        this.chartInstance.clear();
        this.chartInstance.setOption({
            title: {
                text: msg,
                left: 'center',
                top: 'middle',
                textStyle: { color: '#ff4d4f', fontSize: 14 }
            }
        });
    }
};

/**
 * 解析API响应并渲染图表
 * @param {Object} response - API响应数据
 * @param {Array} snList - 设备SN列表
 */
mxRc_trendChart.prototype.parseAndRenderData = function (response, snList) {
    console.log('[TrendChart] 开始解析API响应:', JSON.stringify(response).substring(0, 500));

    // 解析响应数据 - 支持多种API响应格式
    let rawData = [];

    // 尝试多种数据提取方式
    if (response) {
        // 特殊格式: { "sn1*sn2": [...] } - 键是SN组合，值是数据数组
        // 这是 getHistoryDataBySn API 的实际返回格式
        const keys = Object.keys(response);
        if (keys.length > 0 && !response.data && !response.result && !response.code) {
            // 检查第一个键是否看起来像SN组合
            const firstKey = keys[0];
            if (firstKey.includes('*') || firstKey.includes('_device') || firstKey.includes('t_')) {
                console.log('[TrendChart] 检测到SN键格式: { "sn1*sn2": [...] }');
                // 遍历所有键，提取数据
                keys.forEach(key => {
                    const dataArray = response[key];
                    if (Array.isArray(dataArray)) {
                        // 从键中提取SN列表
                        const snListFromKey = key.split('*').map(s => s.trim());
                        console.log('[TrendChart] 从键提取的SN:', snListFromKey);

                        // 将数据添加到rawData，并标记SN
                        // 将数据添加到rawData，并标记SN
                        dataArray.forEach(item => {
                            let normalizedItem = {};

                            // 情况A: item 是数组 ["2026-01-05 12:00:00", 23.5]
                            if (Array.isArray(item) && item.length >= 2) {
                                let ts = item[0];
                                const val = item[1];

                                // 解析时间字符串
                                if (typeof ts === 'string') {
                                    // 尝试解决iOS/Safari兼容性 (yyyy-MM-dd -> yyyy/MM/dd)
                                    ts = ts.replace(/-/g, '/');
                                    const parsed = Date.parse(ts);
                                    if (!isNaN(parsed)) {
                                        ts = parsed;
                                    }
                                }

                                normalizedItem = {
                                    timestamp: ts,
                                    value: val
                                };
                            }
                            // 情况B: item 是对象 { timestamp:..., value:... }
                            else if (typeof item === 'object') {
                                normalizedItem = item;
                            }

                            // 注入SN
                            if (!normalizedItem.sn && !normalizedItem.deviceSn) {
                                if (snListFromKey.length === 1) {
                                    normalizedItem.sn = snListFromKey[0];
                                } else {
                                    // 如果是组合键返回这种格式，很难区分，默认给第一个
                                    normalizedItem.sn = snListFromKey[0];
                                }
                            }

                            // 确保有有效的时间戳和值才添加
                            if (normalizedItem.timestamp && normalizedItem.value !== undefined) {
                                rawData.push(normalizedItem);
                            }
                        });
                    }
                });
                console.log('[TrendChart] 数据来源: SN键格式，提取到', rawData.length, '条数据');
            }
        }

        // 如果上面没有提取到数据，尝试其他格式
        if (rawData.length === 0) {
            // 格式1: { data: [...] }
            if (response.data && Array.isArray(response.data)) {
                rawData = response.data;
                console.log('[TrendChart] 数据来源: response.data (数组)');
            }
            // 格式2: { data: { records: [...] } } 或 { data: { list: [...] } }
            else if (response.data && typeof response.data === 'object') {
                if (response.data.records && Array.isArray(response.data.records)) {
                    rawData = response.data.records;
                    console.log('[TrendChart] 数据来源: response.data.records');
                } else if (response.data.list && Array.isArray(response.data.list)) {
                    rawData = response.data.list;
                    console.log('[TrendChart] 数据来源: response.data.list');
                } else {
                    // 尝试将对象值展平为数组
                    rawData = Object.values(response.data).flat().filter(item => typeof item === 'object');
                    console.log('[TrendChart] 数据来源: response.data (对象展平)');
                }
            }
            // 格式3: { result: [...] }
            else if (response.result && Array.isArray(response.result)) {
                rawData = response.result;
                console.log('[TrendChart] 数据来源: response.result (数组)');
            }
            // 格式4: { result: { records: [...] } }
            else if (response.result && typeof response.result === 'object') {
                if (response.result.records && Array.isArray(response.result.records)) {
                    rawData = response.result.records;
                    console.log('[TrendChart] 数据来源: response.result.records');
                } else if (response.result.list && Array.isArray(response.result.list)) {
                    rawData = response.result.list;
                    console.log('[TrendChart] 数据来源: response.result.list');
                } else {
                    // 如果 result 下直接是按 sn 分类的对象 { "sn1": [...], "sn2": [...] }
                    let extracted = [];
                    Object.keys(response.result).forEach(key => {
                        const vals = response.result[key];
                        if (Array.isArray(vals)) {
                            vals.forEach(v => {
                                if (v === null || v === undefined) return;
                                // 先检查数组格式 [timestamp, value]，再检查对象格式
                                if (Array.isArray(v) && v.length >= 2) {
                                    extracted.push({ sn: key, timestamp: v[0], value: v[1] });
                                } else if (typeof v === 'object') {
                                    if (!v.sn && !v.deviceSn) v.sn = key;
                                    extracted.push(v);
                                }
                            });
                        }
                    });
                    if (extracted.length > 0) {
                        rawData = extracted;
                        console.log('[TrendChart] 数据来源: response.result (键值对SN映射)');
                    } else {
                        // 回退：尝试展平
                        rawData = Object.values(response.result).flat().filter(item => item !== null && typeof item === 'object' && !Array.isArray(item));
                        console.log('[TrendChart] 数据来源: response.result (对象展平)');
                    }
                }
            }
            // 格式5: 直接是数组
            else if (Array.isArray(response)) {
                rawData = response;
                console.log('[TrendChart] 数据来源: response 本身是数组');
            }
        }
    }

    console.log('[TrendChart] 解析后数据条数:', rawData.length);
    if (rawData.length > 0) {
        console.log('[TrendChart] 第一条数据示例:', JSON.stringify(rawData[0]));
    }

    if (rawData.length === 0) {
        console.warn('[TrendChart] 解析后数据为空，等待MQTT实时数据推送');
    }

    // 按SN分组数据
    const groupedData = this.groupDataBySn(rawData, snList);

    console.log('[TrendChart] 分组后数据:', {
        timestampCount: groupedData.timestamps.length,
        seriesKeys: Object.keys(groupedData.series)
    });

    // 将API返回的历史数据存入实时缓冲区
    if (!this._realtimeBuffer) this._realtimeBuffer = {};
    if (rawData.length > 0) {
        for (const sn in groupedData.series) {
            const dataMap = groupedData.series[sn];
            const data = groupedData.timestamps.map(ts => {
                const val = dataMap[ts];
                return val !== undefined ? [ts, val] : null;
            }).filter(item => item !== null);
            this._realtimeBuffer[sn] = data;
        }
    }

    // 从缓冲区渲染图表
    this._updateChartFromBuffer();
    return; // 明确结束
};

/**
 * 按设备SN分组数据
 * @param {Array} rawData - 原始数据
 * @param {Array} snList - 设备SN列表
 * @returns {Object} 分组后的数据
 */
mxRc_trendChart.prototype.groupDataBySn = function (rawData, snList) {
    const grouped = {};
    const timestamps = new Set();
    let matchedCount = 0;
    let unmatchedCount = 0;

    // 初始化分组 - 同时添加可能的变体
    snList.forEach(sn => {
        grouped[sn] = {};
    });

    // 分组数据
    rawData.forEach((item, index) => {
        // 尝试多种字段名获取SN
        let sn = item.sn || item.deviceSn || item.snSerial || item.device_sn ||
            item.pointKey || item.pointName || item.key || item.name || '';

        // 如果后端返回列表每一行无明确绑定的编号，默认赋值到首个请求变量名上
        if (!sn && snList.length === 1) {
            sn = snList[0];
        }

        // 尝试多种字段名获取时间戳
        let timestamp = item.timestamp || item.ts || item.time || item.createTime ||
            item.create_time || item.updateTime || item.update_time ||
            item.collectTime || item.collect_time || item.t || null;

        // 如果时间戳是字符串，尝试转换
        if (timestamp && typeof timestamp === 'string') {
            const parsed = Date.parse(timestamp);
            if (!isNaN(parsed)) {
                timestamp = parsed;
            }
        }

        // 尝试多种字段名获取值
        let value = item.value !== undefined ? item.value :
            (item.val !== undefined ? item.val :
                (item.data !== undefined ? item.data :
                    (item.v !== undefined ? item.v : null)));

        // 调试：打印第一条数据的解析结果
        if (index === 0) {
            console.log('[TrendChart] 第一条数据字段解析:', {
                sn: sn,
                timestamp: timestamp,
                value: value,
                originalKeys: Object.keys(item)
            });
        }

        // 检查是否匹配配置的SN列表
        if (sn && timestamp !== null && value !== null) {
            // 精确匹配
            if (grouped[sn] !== undefined) {
                grouped[sn][timestamp] = parseFloat(value) || 0;
                timestamps.add(timestamp);
                matchedCount++;
            }
            // 部分匹配 - SN可能包含前缀或后缀
            else {
                for (const configSn of snList) {
                    if (sn.includes(configSn) || configSn.includes(sn)) {
                        grouped[configSn][timestamp] = parseFloat(value) || 0;
                        timestamps.add(timestamp);
                        matchedCount++;
                        break;
                    }
                }
                unmatchedCount++;
            }
        } else {
            unmatchedCount++;
        }
    });

    console.log('[TrendChart] 数据分组统计:', {
        总数据条数: rawData.length,
        匹配条数: matchedCount,
        未匹配条数: unmatchedCount,
        时间点数量: timestamps.size
    });

    // 排序时间戳
    const sortedTimestamps = Array.from(timestamps).sort((a, b) => a - b);


    return {
        timestamps: sortedTimestamps,
        series: grouped
    };
};

/**
 * 从分组数据构建图表配置
 * @param {Object} groupedData - 分组后的数据
 * @returns {Object} ECharts配置
 */
mxRc_trendChart.prototype.buildChartOptionFromData = function (groupedData) {
    const { timestamps, series } = groupedData;

    // 获取配置的时间范围（用于实时模式的固定范围显示）
    const timeConfig = this.getTimeRangeConfig();
    const timeMode = mxUtils.getValue(this.style, 'trendTimeMode', 'realtime');

    // 实时模式：X轴范围固定为配置的时间范围，右端始终是当前时间
    // 历史模式：X轴范围根据数据自动调整
    let xAxisMin, xAxisMax;
    if (timeMode === 'realtime') {
        // 实时模式：右端是当前时间，左端是配置的起始时间
        xAxisMax = Date.now();
        xAxisMin = timeConfig.startTime;
    } else {
        // 历史模式：使用配置的固定时间范围
        xAxisMin = timeConfig.startTime;
        xAxisMax = timeConfig.endTime;
    }

    // 计算时间跨度，用于格式化标签
    const duration = xAxisMax - xAxisMin;
    const ONE_DAY = 24 * 60 * 60 * 1000;

    // 构建系列数据 - 使用 [timestamp, value] 格式
    const seriesData = [];
    const colors = this.getSeriesColors();
    const seriesCfg = this.getSeriesConfig();
    let colorIndex = 0;

    const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');

    for (const sn in series) {
        const dataMap = series[sn];
        // 转换为 [timestamp, value] 格式，用于 time 类型 X 轴
        const data = timestamps.map(ts => {
            const val = dataMap[ts];
            return val !== undefined ? [ts, val] : null;
        }).filter(item => item !== null);

        const cfg = seriesCfg[sn];
        const color = (cfg && cfg.color) || colors[colorIndex % colors.length];
        let seriesItem = this.buildSeriesItem(this.getSnDisplayName(sn), data, color, chartStyle, cfg);

        seriesData.push(seriesItem);

        colorIndex++;
    }

    return this.buildChartOption({
        title: this.getChartTitle(),
        series: seriesData,
        isDemo: false,
        // 时间轴配置
        useTimeAxis: true,
        xAxisMin: xAxisMin,
        xAxisMax: xAxisMax,
        duration: duration
    });
};

/**
 * 构建完整的图表配置
 * @param {Object} config - 配置参数
 * @returns {Object} ECharts配置
 */
mxRc_trendChart.prototype.buildChartOption = function (config) {
    const { title, xAxisData, series, isDemo, useTimeAxis, xAxisMin, xAxisMax, duration } = config;

    // 获取样式配置
    const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
    const isPieChart = ['pie', 'doughnut', 'half_doughnut', 'nightingale'].includes(chartStyle);
    const isHorizontal = chartStyle === 'horizontal_bar';

    // 根据样式自适应颜色
    let defaultText = '#aaaaaa';
    let defaultGrid = '#2a2a4a';
    let defaultTitle = '#ffffff';

    if (chartStyle !== 'dark') {
        defaultText = '#333333';
        defaultGrid = '#eeeeee';
        defaultTitle = '#333333';
    }

    const titleColor = mxUtils.getValue(this.style, 'trendTitleColor', defaultTitle);
    const textColor = mxUtils.getValue(this.style, 'trendTextColor', defaultText);
    const gridColor = mxUtils.getValue(this.style, 'trendGridColor', defaultGrid);

    // 读取原始配置值用于调试
    const rawShowLegend = mxUtils.getValue(this.style, 'trendShowLegend', '1');
    const rawShowTitle = mxUtils.getValue(this.style, 'trendShowTitle', '1');

    const showLegend = rawShowLegend === '1' || rawShowLegend === 1 || rawShowLegend === true;
    const showTitle = rawShowTitle === '1' || rawShowTitle === 1 || rawShowTitle === true;
    const showTooltip = mxUtils.getValue(this.style, 'trendShowTooltip', '1') === '1';
    const showDataZoom = mxUtils.getValue(this.style, 'trendShowDataZoom', '0') === '1';
    const enablePlayback = mxUtils.getValue(this.style, 'trendEnablePlayback', '0') === '1';

    // ============================================
    // 动态计算 grid.top：
    // 根据容器高度按百分比预留标题+图例的显示空间，
    // 确保坐标轴 y 轴不会占据满高度，上方留出足够区域
    // ============================================
    const chartH = this._chartHeight || 250; // 获取缓存的容器高度，默认250
    let gridTopPx = 15; // 基础上边距（无标题无图例时）
    if (showTitle) {
        gridTopPx = 35; // 标题占用 ~25px + 上下间距
    }
    if (showLegend) {
        // 图例额外预留：根据容器高度动态计算，至少 35px，确保换行时也有空间
        const legendSpace = Math.max(35, Math.round(chartH * 0.08));
        gridTopPx += legendSpace;
    }
    // 保底：grid.top 不超过容器高度的 35%，避免极端情况下绘图区太小
    gridTopPx = Math.min(gridTopPx, Math.round(chartH * 0.35));

    // 转换为百分比，确保在不同容器尺寸下都能正确显示
    const gridTopPercent = Math.round((gridTopPx / chartH) * 100) + '%';

    // ============================================
    // 转换系列数据：处理饼图与横向直方图
    // ============================================
    let finalSeries = series;
    let legendData = [];

    if (isPieChart) {
        const pieData = [];
        (series || []).forEach(item => {
            let val = 0;
            if (item.data && item.data.length > 0) {
                const lastPoint = item.data[item.data.length - 1];
                if (Array.isArray(lastPoint)) {
                    val = lastPoint[1] !== null && lastPoint[1] !== undefined ? parseFloat(lastPoint[1]) : 0;
                } else if (typeof lastPoint === 'object' && lastPoint !== null) {
                    val = lastPoint.value !== undefined ? parseFloat(lastPoint.value) : 0;
                } else {
                    val = parseFloat(lastPoint) || 0;
                }
            }
            const color = item.itemStyle && item.itemStyle.color ? item.itemStyle.color : undefined;
            const dataItem = {
                name: item.name,
                value: isNaN(val) ? 0 : val
            };
            if (color) {
                dataItem.itemStyle = { color: color };
            }
            pieData.push(dataItem);
        });

        let pieSeriesItem = {
            name: title || '数据分布',
            type: 'pie',
            data: pieData,
            emphasis: {
                itemStyle: {
                    shadowBlur: 10,
                    shadowOffsetX: 0,
                    shadowColor: 'rgba(0, 0, 0, 0.5)'
                }
            }
        };

        if (chartStyle === 'pie') {
            pieSeriesItem.radius = '60%';
            pieSeriesItem.center = ['50%', '55%'];
        } else if (chartStyle === 'doughnut') {
            pieSeriesItem.radius = ['40%', '70%'];
            pieSeriesItem.center = ['50%', '55%'];
            pieSeriesItem.avoidLabelOverlap = true;
            pieSeriesItem.label = { show: true, position: 'outside', color: textColor };
        } else if (chartStyle === 'half_doughnut') {
            pieSeriesItem.radius = ['40%', '70%'];
            pieSeriesItem.center = ['50%', '80%'];
            pieSeriesItem.startAngle = 180;
            const sum = pieData.reduce((acc, d) => acc + d.value, 0);
            pieData.push({
                value: sum || 1,
                name: '',
                itemStyle: {
                    color: 'transparent',
                    decal: { symbol: 'none' }
                },
                label: { show: false },
                labelLine: { show: false }
            });
        } else if (chartStyle === 'nightingale') {
            pieSeriesItem.radius = ['20%', '70%'];
            pieSeriesItem.center = ['50%', '55%'];
            pieSeriesItem.roseType = 'area';
            pieSeriesItem.itemStyle = {
                borderRadius: 5
            };
        }

        finalSeries = [pieSeriesItem];

        const activeSlices = chartStyle === 'half_doughnut' ? pieData.slice(0, -1) : pieData;
        legendData = activeSlices.map(function (d) { return d.name; });
    } else {
        if (isHorizontal && useTimeAxis) {
            finalSeries = (series || []).map(s => {
                const newS = Object.assign({}, s);
                if (s.data && s.data.length > 0) {
                    newS.data = s.data.map(p => {
                        if (Array.isArray(p) && p.length >= 2) {
                            return [p[1], p[0]]; // Swap [ts, val] -> [val, ts]
                        }
                        return p;
                    });
                }
                return newS;
            });
        }
        legendData = (series || []).map(function (s) { return s.name; });
    }

    // 根据时间跨度计算合适的时间格式
    const ONE_DAY = 24 * 60 * 60 * 1000;
    const ONE_HOUR = 60 * 60 * 1000;
    const FIVE_MINUTES = 5 * 60 * 1000;
    var axisLabelFormatter = function (value) {
        const d = new Date(value);
        if (duration && duration > ONE_DAY) {
            // 超过1天，显示 月-日 时:分
            return (d.getMonth() + 1).toString().padStart(2, '0') + '-' +
                d.getDate().toString().padStart(2, '0') + ' ' +
                d.getHours().toString().padStart(2, '0') + ':' +
                d.getMinutes().toString().padStart(2, '0');
        } else if (duration && duration <= FIVE_MINUTES) {
            // 5分钟及以内，显示 时:分:秒
            return d.getHours().toString().padStart(2, '0') + ':' +
                d.getMinutes().toString().padStart(2, '0') + ':' +
                d.getSeconds().toString().padStart(2, '0');
        } else {
            // 5分钟到1天之间，显示 时:分
            return d.getHours().toString().padStart(2, '0') + ':' +
                d.getMinutes().toString().padStart(2, '0');
        }
    };

    // 图例的 top 位置：根据是否显示标题动态调整，确保在预留空间内显示
    const legendTop = showTitle ? '8%' : '3%';
    const titleTop = '2%';

    // 坐标轴配置
    const hasCategoryBoundaryGap = ['bar', 'multi_bar', 'stacked_bar', 'horizontal_bar'].includes(chartStyle);
    let xAxisCfg, yAxisCfg;

    if (isPieChart) {
        xAxisCfg = { show: false };
        yAxisCfg = { show: false };
    } else if (isHorizontal) {
        xAxisCfg = {
            type: 'value',
            axisLine: { lineStyle: { color: gridColor } },
            axisLabel: { color: textColor, fontSize: 10 },
            splitLine: { show: true, lineStyle: { color: gridColor, type: 'dashed' } }
        };
        yAxisCfg = useTimeAxis ? {
            type: 'time',
            min: xAxisMin,
            max: xAxisMax,
            boundaryGap: hasCategoryBoundaryGap,
            axisLine: { lineStyle: { color: gridColor } },
            axisLabel: {
                color: textColor,
                fontSize: 10,
                formatter: axisLabelFormatter
            },
            splitLine: { show: true, lineStyle: { color: gridColor, type: 'dashed' } }
        } : {
            type: 'category',
            boundaryGap: hasCategoryBoundaryGap,
            data: xAxisData,
            axisLine: { lineStyle: { color: gridColor } },
            axisLabel: { color: textColor, fontSize: 10 },
            splitLine: { show: true, lineStyle: { color: gridColor, type: 'dashed' } }
        };
    } else {
        xAxisCfg = useTimeAxis ? {
            type: 'time',
            min: xAxisMin,
            max: xAxisMax,
            boundaryGap: hasCategoryBoundaryGap,
            axisLine: { lineStyle: { color: gridColor } },
            axisLabel: {
                color: textColor,
                fontSize: 10,
                formatter: axisLabelFormatter
            },
            splitLine: { show: true, lineStyle: { color: gridColor, type: 'dashed' } }
        } : {
            type: 'category',
            boundaryGap: hasCategoryBoundaryGap,
            data: xAxisData,
            axisLine: { lineStyle: { color: gridColor } },
            axisLabel: { color: textColor, fontSize: 10 },
            splitLine: { show: true, lineStyle: { color: gridColor, type: 'dashed' } }
        };
        yAxisCfg = {
            type: 'value',
            axisLine: { lineStyle: { color: gridColor } },
            axisLabel: { color: textColor, fontSize: 10 },
            splitLine: { show: true, lineStyle: { color: gridColor, type: 'dashed' } }
        };
    }

    return {
        // 关闭动画，避免实时数据更新时的闪烁/重绘
        animation: false,
        animationDuration: 0,
        animationDurationUpdate: 0,
        title: {
            show: showTitle,
            text: title,
            left: 'center',
            top: titleTop,
            textStyle: {
                color: titleColor,
                fontSize: 14,
                fontWeight: 'bold'
            }
        },
        tooltip: {
            show: showTooltip,
            trigger: isPieChart ? 'item' : 'axis',
            confine: true,
            enterable: false,
            backgroundColor: chartStyle === 'dark' ? 'rgba(40, 42, 54, 0.95)' : 'rgba(255, 255, 255, 0.95)',
            borderColor: chartStyle === 'dark' ? '#6272a4' : '#ccc',
            borderWidth: 1,
            padding: 10,
            textStyle: {
                color: chartStyle === 'dark' ? '#f8f8f2' : '#333',
                fontSize: 12
            },
            axisPointer: {
                type: 'cross',
                label: {
                    backgroundColor: '#6272a4'
                },
                lineStyle: {
                    color: '#6272a4',
                    type: 'dashed'
                }
            },
            formatter: function (params) {
                try {
                    if (!params) return '';
                    var pList = Array.isArray(params) ? params : [params];
                    if (pList.length === 0) return '';

                    if (isPieChart) {
                        var p = pList[0];
                        if (chartStyle === 'half_doughnut' && p.dataIndex === finalSeries[0].data.length - 1) {
                            return '';
                        }
                        var val = p.value;
                        var displayValue = (val === null || val === undefined) ? '-' : (typeof val === 'number' ? val.toFixed(2) : val);
                        var color = p.color || '#5470c6';
                        var name = p.name || '';
                        var percent = p.percent !== undefined ? p.percent.toFixed(1) + '%' : '';

                        var html = '<div style="padding:5px;">';
                        html += '<div style="font-size:12px;color:#bd93f9;border-bottom:1px solid #555;padding-bottom:5px;margin-bottom:5px;font-weight:bold;">' + (p.seriesName || '数据占比') + '</div>';
                        html += '<div style="display:flex;justify-content:space-between;align-items:center;min-width:120px;margin-top:4px;">';
                        html += '<div style="display:flex;align-items:center;">';
                        html += '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + color + ';margin-right:6px;"></span>';
                        html += '<span style="color:#fff;">' + name + '</span>';
                        html += '</div>';
                        html += '<span style="font-weight:bold;color:#ff79c6;margin-left:12px;">' + displayValue + (percent ? ' (' + percent + ')' : '') + '</span>';
                        html += '</div>';
                        html += '</div>';
                        return html;
                    }

                    // 从数据中获取时间戳（time轴模式下params[0].value是[timestamp, value]数组）
                    var timestamp;
                    if (useTimeAxis && pList[0].value && Array.isArray(pList[0].value)) {
                        timestamp = isHorizontal ? pList[0].value[1] : pList[0].value[0];
                    } else if (pList[0].axisValue !== undefined) {
                        timestamp = pList[0].axisValue;
                    }

                    // 格式化时间显示
                    var headerTime = '';
                    if (typeof timestamp === 'number') {
                        var d = new Date(timestamp);
                        headerTime = d.getFullYear() + '-' +
                            String(d.getMonth() + 1).padStart(2, '0') + '-' +
                            String(d.getDate()).padStart(2, '0') + ' ' +
                            String(d.getHours()).padStart(2, '0') + ':' +
                            String(d.getMinutes()).padStart(2, '0') + ':' +
                            String(d.getSeconds()).padStart(2, '0');
                    } else {
                        headerTime = pList[0].axisValueLabel || timestamp || '';
                    }

                    // 构建HTML
                    var html = '<div style="padding:5px;">';
                    html += '<div style="font-size:12px;color:#bd93f9;border-bottom:1px solid #555;padding-bottom:5px;margin-bottom:5px;font-weight:bold;">' + headerTime + '</div>';

                    for (var i = 0; i < pList.length; i++) {
                        var item = pList[i];
                        // time轴模式下，value是[timestamp, value]数组
                        var val = item.value;
                        if (Array.isArray(item.value)) {
                            val = isHorizontal ? item.value[0] : item.value[1];
                        }
                        var displayValue = (val === null || val === undefined) ? '-' : (typeof val === 'number' ? val.toFixed(2) : val);
                        var color = item.color || '#5470c6';
                        var seriesName = item.seriesName || '';

                        html += '<div style="display:flex;justify-content:space-between;align-items:center;min-width:120px;margin-top:4px;">';
                        html += '<div style="display:flex;align-items:center;">';
                        html += '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + color + ';margin-right:6px;"></span>';
                        html += '<span style="color:#fff;">' + seriesName + '</span>';
                        html += '</div>';
                        html += '<span style="font-weight:bold;color:#ff79c6;margin-left:12px;">' + displayValue + '</span>';
                        html += '</div>';
                    }

                    html += '</div>';
                    return html;
                } catch (e) {
                    console.error('[TrendChart] Tooltip formatter error:', e);
                    return '';
                }
            }
        },
        legend: {
            show: showLegend,
            left: 'center',
            top: legendTop,
            orient: 'horizontal',
            type: 'scroll',
            itemWidth: 14,
            itemHeight: 8,
            itemGap: 8,
            data: legendData,
            textStyle: {
                color: textColor,
                fontSize: 11
            },
            backgroundColor: chartStyle === 'dark' ? 'rgba(26,26,46,0.7)' : 'rgba(255,255,255,0.7)',
            borderRadius: 4,
            padding: [4, 8]
        },
        grid: isPieChart ? {
            left: '10%',
            right: '10%',
            bottom: '10%',
            top: gridTopPercent,
            containLabel: true
        } : {
            left: '3%',
            right: '4%',
            bottom: showDataZoom ? '15%' : '10%',
            // 使用动态计算的百分比值，确保标题+图例区域有足够空间
            top: gridTopPercent,
            containLabel: true
        },
        xAxis: xAxisCfg,
        yAxis: yAxisCfg,
        series: finalSeries,
        dataZoom: isPieChart ? [] : (showDataZoom || enablePlayback ? [
            {
                type: 'slider',
                xAxisIndex: 0,
                filterMode: 'none',
                height: 20,
                bottom: 10,
                borderColor: 'transparent',
                backgroundColor: chartStyle === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
                fillerColor: chartStyle === 'dark' ? 'rgba(64,158,255,0.2)' : 'rgba(64,158,255,0.2)',
                handleStyle: { color: '#409eff' },
                textStyle: { color: textColor }
            },
            {
                type: 'inside',
                xAxisIndex: 0,
                filterMode: 'none'
            },
            {
                type: 'inside', // 支持 Y 轴缩放
                yAxisIndex: 0,
                filterMode: 'empty'
            }
        ] : []),
        toolbox: isPieChart ? { show: false } : (enablePlayback ? {
            show: true,
            feature: {
                dataZoom: { yAxisIndex: 'none' },
                restore: {},
                saveAsImage: {}
            },
            iconStyle: { borderColor: textColor }
        } : {
            show: showDataZoom,
            feature: {
                dataZoom: { yAxisIndex: 'none' },
                restore: {}
            },
            iconStyle: { borderColor: textColor }
        })
    };
};

// ============================================
// 配置获取方法
// ============================================

/**
 * 获取时间范围配置
 * @returns {Object} { startTime, endTime }
 */
mxRc_trendChart.prototype.getTimeRangeConfig = function () {
    const timeMode = mxUtils.getValue(this.style, 'trendTimeMode', 'realtime');

    let startTime, endTime;

    if (timeMode === 'history') {
        // 历史数据模式 (自定义时间)
        startTime = parseInt(mxUtils.getValue(this.style, 'trendStartTime', Date.now() - 3600000));
        endTime = parseInt(mxUtils.getValue(this.style, 'trendEndTime', Date.now()));
    } else {
        // 实时数据模式
        const presetKey = mxUtils.getValue(this.style, 'trendTimePreset', 'hour_1');

        if (presetKey === 'custom') {
            const customSec = parseInt(mxUtils.getValue(this.style, 'trendCustomDuration', '3600'));
            endTime = Date.now();
            startTime = endTime - customSec * 1000;
        } else {
            endTime = Date.now();
            let offsetMs = 3600000; // 默认1小时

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
 * 获取设备SN列表
 * @returns {Array} SN数组
 */
mxRc_trendChart.prototype.getSnList = function () {
    const snConfig = mxUtils.getValue(this.style, 'trendSnList', '');

    if (!snConfig) {
        return [];
    }

    // 支持逗号分隔的多个SN
    return snConfig.split(',').map(sn => sn.trim()).filter(sn => sn);
};

/**
 * 获取图表标题
 * @returns {string} 标题
 */
mxRc_trendChart.prototype.getChartTitle = function () {
    return mxUtils.getValue(this.style, 'trendTitle', '趋势图');
};

/**
 * 获取SN显示名称
 * @param {string} sn - 设备SN
 * @returns {string} 显示名称
 */
mxRc_trendChart.prototype.getSnDisplayName = function (sn) {
    // 优先从趋势系列配置中获取
    const cfg = this.getSeriesConfig();
    if (cfg[sn] && cfg[sn].displayName) {
        return cfg[sn].displayName;
    }
    // 默认返回SN的最后部分作为显示名称
    const parts = sn.split('_');
    return parts[parts.length - 1] || sn;
};

/**
 * 获取每个SN的系列配置（名称、颜色、粗细、线型）
 * @returns {Object} { sn: { displayName, color, width, lineStyle }, ... }
 */
mxRc_trendChart.prototype.getSeriesConfig = function () {
    const raw = mxUtils.getValue(this.style, 'trendSeriesConfig', '');
    if (!raw) return {};
    try {
        return JSON.parse(decodeURIComponent(raw));
    } catch (e) {
        try { return JSON.parse(raw); } catch (e2) { return {}; }
    }
};

/**
 * 获取系列颜色列表
 * @returns {Array} 颜色数组
 */
mxRc_trendChart.prototype.getSeriesColors = function () {
    const defaultColors = [
        '#5470c6', '#91cc75', '#fac858', '#ee6666',
        '#73c0de', '#3ba272', '#fc8452', '#9a60b4', '#ea7ccc'
    ];

    const customColors = mxUtils.getValue(this.style, 'trendColors', '');

    if (customColors) {
        try {
            return JSON.parse(decodeURIComponent(customColors));
        } catch (e) {
            return defaultColors;
        }
    }

    return defaultColors;
};

/**
 * 获取区域填充配置
 * @returns {boolean} 是否显示区域填充
 */
mxRc_trendChart.prototype.getAreaStyleConfig = function () {
    return mxUtils.getValue(this.style, 'trendShowArea', '1') === '1';
};

// ============================================
// 状态渲染方法
// ============================================

/**
 * 渲染空状态
 * @param {string} message - 提示信息
 */
mxRc_trendChart.prototype.renderEmptyState = function (message) {
    const option = {
        title: {
            text: this.getChartTitle(),
            left: 'center',
            top: 10,
            textStyle: {
                color: '#ffffff',
                fontSize: 14
            }
        },
        graphic: {
            type: 'text',
            left: 'center',
            top: 'middle',
            style: {
                text: message || '暂无数据',
                fontSize: 14,
                fill: '#888'
            }
        }
    };

    if (this.chartInstance) {
        this.chartInstance.setOption(option, true);
    }
};

/**
 * 渲染错误状态
 * @param {string} message - 错误信息
 */
mxRc_trendChart.prototype.renderErrorState = function (message) {
    const option = {
        title: {
            text: this.getChartTitle(),
            left: 'center',
            top: 10,
            textStyle: {
                color: '#ffffff',
                fontSize: 14
            }
        },
        graphic: {
            type: 'text',
            left: 'center',
            top: 'middle',
            style: {
                text: '⚠ ' + (message || '加载失败'),
                fontSize: 12,
                fill: '#ff6b6b'
            }
        }
    };

    if (this.chartInstance) {
        this.chartInstance.setOption(option, true);
    }
};

// ============================================
// MQTT实时数据接收
// ============================================

/**
 * 接收MQTT实时数据并追加到图表
 * 由App.js的doDeviceDatas调用
 * @param {Object} message - MQTT消息对象，如 {"t_sy001_TIMESTAMP":1776299309618,"t_sy001_MX1":26.29}
 */
mxRc_trendChart.prototype.appendRealtimePoint = function (message) {
    if (!message) return;

    const snList = this.getSnList();
    if (snList.length === 0) return;

    // 提取时间戳：查找 *_TIMESTAMP 键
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

    // 初始化缓冲区（即使 chartInstance 为 null 也先缓冲）
    if (!this._realtimeBuffer) this._realtimeBuffer = {};

    // 提取各SN的值并存入缓冲区
    let hasUpdate = false;
    snList.forEach(sn => {
        if (message[sn] === undefined) return;
        const value = parseFloat(message[sn]);
        if (isNaN(value)) return;

        if (!this._realtimeBuffer[sn]) this._realtimeBuffer[sn] = [];
        this._realtimeBuffer[sn].push([timestamp, value]);
        hasUpdate = true;
    });

    if (!hasUpdate) return;

    // chartInstance 不存在时只缓冲，等 initChart 完成后 loadAndRenderData 会从缓冲区读取
    if (!this.chartInstance) return;

    // 节流渲染：最多每1000ms更新一次图表，减少抖动
    if (!this._renderThrottleTimer) {
        this._renderThrottleTimer = setTimeout(() => {
            this._renderThrottleTimer = null;
            this._updateChartFromBuffer();
        }, 1000);
    }
};

/**
 * 从实时数据缓冲区重新渲染图表
 */
mxRc_trendChart.prototype._updateChartFromBuffer = function (scrollOnly) {
    if (!this._realtimeBuffer) return;

    // 检查图表实例是否需要重新绑定到新DOM（mxGraph repaint会替换DOM元素）
    if (this._domReplaced && this._pendingDivId) {
        var chartDom = document.getElementById(this._pendingDivId);
        if (chartDom) {
            if (this.chartInstance) {
                this.chartInstance.dispose();
            }
            this.chartInstance = echarts.init(chartDom);
            this._chartWidth = this._pendingW;
            this._chartHeight = this._pendingH;
            this.chartInstance.resize({ width: this._chartWidth, height: this._chartHeight });
            this._hasInitialOption = false;
        }
        this._domReplaced = false;
    }

    if (!this.chartInstance) return;

    const snList = this.getSnList();
    const timeConfig = this.getTimeRangeConfig();
    const timeMode = mxUtils.getValue(this.style, 'trendTimeMode', 'realtime');

    const now = Date.now();
    const windowMs = timeConfig.endTime - timeConfig.startTime;
    const windowStart = timeMode === 'realtime' ? now - windowMs : timeConfig.startTime;
    const windowEnd = timeMode === 'realtime' ? now : timeConfig.endTime;

    // 首次渲染：完整配置
    if (!this._hasInitialOption) {
        const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
        const colors = this.getSeriesColors();
        const seriesCfg = this.getSeriesConfig();
        const seriesData = [];
        snList.forEach((sn, index) => {
            let data = (this._realtimeBuffer[sn] || []).filter(p => p[0] >= windowStart);
            this._realtimeBuffer[sn] = data;
            const cfg = seriesCfg[sn];
            const color = (cfg && cfg.color) || colors[index % colors.length];
            seriesData.push(this.buildSeriesItem(
                this.getSnDisplayName(sn), data, color, chartStyle, cfg
            ));
        });
        const option = this.buildChartOption({
            title: this.getChartTitle(),
            series: seriesData,
            isDemo: false,
            useTimeAxis: true,
            xAxisMin: windowStart,
            xAxisMax: windowEnd,
            duration: windowMs
        });
        this.chartInstance.setOption(option, true);
        this._hasInitialOption = true;
        return;
    }

    // 增量更新：只传 data 数组和 xAxis 范围
    const seriesData = [];
    let hasNewData = false;
    snList.forEach((sn) => {
        let data = (this._realtimeBuffer[sn] || []).filter(p => p[0] >= windowStart);
        this._realtimeBuffer[sn] = data;
        seriesData.push({ data: data });
        if (data.length > (this._lastRenderedCount && this._lastRenderedCount[sn] || 0)) {
            hasNewData = true;
        }
    });

    // 记录本次渲染的数据量
    if (!this._lastRenderedCount) this._lastRenderedCount = {};
    snList.forEach((sn, i) => {
        this._lastRenderedCount[sn] = (seriesData[i].data || []).length;
    });

    // 如果只是 autoScroll 触发且没有新数据，只更新 xAxis 范围
    if (scrollOnly && !hasNewData) {
        this.chartInstance.setOption({
            xAxis: { min: windowStart, max: windowEnd }
        }, { notMerge: false, silent: true, replaceMerge: [] });
        return;
    }

    // 有新数据：更新 series + xAxis
    this.chartInstance.setOption({
        xAxis: { min: windowStart, max: windowEnd },
        series: seriesData
    }, { notMerge: false, silent: true, replaceMerge: [] });
};

/**
 * 启动自动滚动（实时模式下横轴持续向左平移）
 */
mxRc_trendChart.prototype.startAutoScroll = function () {
    const timeMode = mxUtils.getValue(this.style, 'trendTimeMode', 'realtime');

    // 只在实时模式下启动自动滚动
    if (timeMode !== 'realtime') return;

    // 清除已存在的定时器
    this.stopAutoScroll();

    // 每秒更新一次横轴，让图表平滑向左滚动
    this._autoScrollTimer = setInterval(() => {
        if (!this.chartInstance) {
            this.stopAutoScroll();
            return;
        }
        this._updateChartFromBuffer(true);
    }, 1000);
};

/**
 * 停止自动滚动
 */
mxRc_trendChart.prototype.stopAutoScroll = function () {
    if (this._autoScrollTimer) {
        clearInterval(this._autoScrollTimer);
        this._autoScrollTimer = null;
    }
};

/**
 * 销毁组件时清理资源
 */
mxRc_trendChart.prototype.destroy = function () {
    // 清理渲染节流定时器
    if (this._renderThrottleTimer) {
        clearTimeout(this._renderThrottleTimer);
        this._renderThrottleTimer = null;
    }

    // 清理初始化防抖定时器
    if (this._initTimer) {
        clearTimeout(this._initTimer);
        this._initTimer = null;
    }

    // 清理自动滚动定时器
    this.stopAutoScroll();

    if (this.chartInstance) {
        this.chartInstance.dispose();
        this.chartInstance = null;
    }

    this._chartReady = false;
    this._hasInitialOption = false;
    this._lastRenderedCount = null;

    mxShape.prototype.destroy.apply(this, arguments);
};

/**
 * 辅助方法：Hex转RGBA
 */
mxRc_trendChart.prototype.hexToRgba = function (hex, alpha) {
    let c;
    if (/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) {
        c = hex.substring(1).split('');
        if (c.length == 3) {
            c = [c[0], c[0], c[1], c[1], c[2], c[2]];
        }
        c = '0x' + c.join('');
        return 'rgba(' + [(c >> 16) & 255, (c >> 8) & 255, c & 255].join(',') + ',' + alpha + ')';
    }
    return hex;
};

/**
 * 构建单个系列配置
 * 根据chartStyle生成不同的series配置项
 */
mxRc_trendChart.prototype.buildSeriesItem = function (seriesName, data, color, chartStyle, seriesCfg) {
    const lineWidth = (seriesCfg && seriesCfg.width) || 2;
    const lineStyleType = (seriesCfg && seriesCfg.lineStyle) || 'solid';

    let seriesItem = {
        name: seriesName,
        data: data,
        itemStyle: { color: color }
    };

    if (chartStyle === 'bar' || chartStyle === 'multi_bar') {
        seriesItem.type = 'bar';
        seriesItem.barMaxWidth = 20;
    } else if (chartStyle === 'stacked_bar') {
        seriesItem.type = 'bar';
        seriesItem.stack = 'Total';
        seriesItem.barMaxWidth = 20;
    } else if (chartStyle === 'horizontal_bar') {
        seriesItem.type = 'bar';
        seriesItem.barMaxWidth = 20;
    } else if (chartStyle === 'scatter') {
        seriesItem.type = 'scatter';
        seriesItem.symbolSize = 10;
        seriesItem.itemStyle = {
            color: color,
            shadowBlur: 10,
            shadowColor: this.hexToRgba(color, 0.5)
        };
    } else {
        seriesItem.type = 'line';
        const interpolationMode = mxUtils.getValue(this.style, 'trendInterpolationMode', 'linear');
        
        if (chartStyle === 'smooth_line' || chartStyle === 'gradient_stacked_area' || chartStyle === 'bump_line') {
            seriesItem.smooth = true;
        } else if (interpolationMode === 'step') {
            seriesItem.step = 'end';
            seriesItem.smooth = false;
        } else if (interpolationMode === 'smooth') {
            seriesItem.smooth = true;
        } else {
            seriesItem.smooth = false;
        }

        seriesItem.connectNulls = interpolationMode !== 'none';

        if (chartStyle === 'bump_line') {
            seriesItem.symbolSize = 12;
            seriesItem.lineStyle = { width: 4, color: color, type: lineStyleType };
            seriesItem.emphasis = { focus: 'series' };
        } else if (chartStyle === 'gradient_stacked_area') {
            seriesItem.stack = 'Total';
            seriesItem.lineStyle = { width: 0 };
            seriesItem.showSymbol = false;
            seriesItem.areaStyle = {
                opacity: 0.8,
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: color },
                    { offset: 1, color: this.hexToRgba(color, 0.1) }
                ])
            };
            seriesItem.emphasis = { focus: 'series' };
        } else if (chartStyle === 'stacked_area') {
            seriesItem.stack = 'Total';
            seriesItem.lineStyle = { width: lineWidth, color: color, type: lineStyleType };
            seriesItem.areaStyle = {
                opacity: 0.5,
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: color },
                    { offset: 1, color: this.hexToRgba(color, 0.1) }
                ])
            };
            seriesItem.emphasis = { focus: 'series' };
        } else if (chartStyle === 'parallel_line') {
            seriesItem.stack = 'Total';
            seriesItem.lineStyle = { width: lineWidth, color: color, type: lineStyleType };
            seriesItem.areaStyle = null;
        } else if (chartStyle === 'area') {
            seriesItem.lineStyle = { width: lineWidth, color: color, type: lineStyleType };
            seriesItem.areaStyle = {
                opacity: 0.3,
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: color },
                    { offset: 1, color: this.hexToRgba(color, 0.05) }
                ])
            };
        } else if (chartStyle === 'dark') {
            seriesItem.lineStyle = { width: lineWidth, color: color, type: lineStyleType };
            seriesItem.areaStyle = this.getAreaStyleConfig() ? {
                opacity: 0.3,
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: color },
                    { offset: 1, color: 'rgba(0,0,0,0)' }
                ])
            } : null;
        } else {
            seriesItem.lineStyle = { width: lineWidth, color: color, type: lineStyleType };
            seriesItem.areaStyle = null;
        }

        if (chartStyle !== 'gradient_stacked_area') {
            seriesItem.showSymbol = data.length < 100;
            seriesItem.symbolSize = 5;
        }
    }
    return seriesItem;
};
