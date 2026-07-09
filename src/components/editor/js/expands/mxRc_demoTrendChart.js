/* eslint-disable */
/**
 * ============================================
 * 演示趋势图元件 (Demo Trend Chart Component)
 * ============================================
 * 用于显示时序数据的趋势曲线图
 * 通过MQTT topic订阅实时数据，不依赖设备SN和历史数据API
 *
 * @author Antigravity AI Assistant
 * @date 2026-05-08
 */

import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";
import echarts from './echarts-common.js';

export default mxRc_demoTrendChart;

/**
 * 演示趋势图构造函数
 * @param {Object} bounds - 边界框
 * @param {string} fill - 填充颜色
 * @param {string} stroke - 边框颜色
 * @param {number} strokewidth - 边框宽度
 */
function mxRc_demoTrendChart(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 0;
    this.chartInstance = null;
}

mxUtils.extend(mxRc_demoTrendChart, mxShape);

// ============================================
// 常量定义
// ============================================
mxRc_demoTrendChart.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_demoTrendChart',
};

// 调试开关：设置为false可关闭所有调试日志
mxRc_demoTrendChart.prototype.DEBUG = false;

// 调试日志方法
mxRc_demoTrendChart.prototype._log = function(message, data) {
    if (this.DEBUG) {
        if (data !== undefined) {
            console.log(message, data);
        } else {
            console.log(message);
        }
    }
};

mxRc_demoTrendChart.prototype._warn = function(message, data) {
    if (this.DEBUG) {
        if (data !== undefined) {
            console.warn(message, data);
        } else {
            console.warn(message);
        }
    }
};

mxRc_demoTrendChart.prototype._error = function(message, data) {
    // 错误信息始终输出
    if (data !== undefined) {
        console.error(message, data);
    } else {
        console.error(message);
    }
};

// ============================================
// 核心渲染方法
// ============================================

/**
 * 绘制顶点形状
 */
mxRc_demoTrendChart.prototype.paintVertexShape = function (c, x, y, w, h) {
    this.foreground(c, x, y, w, h);
};

/**
 * 前景渲染
 * 创建ECharts图表容器并初始化图表
 */
mxRc_demoTrendChart.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        let cell = this.state.cell;
        let divId = 'trend_chart_' + this.state.cell.id;
        cell.setAttribute('divId', divId);

        // 获取样式配置
        // 获取样式配置
        const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
        let bgColor = mxUtils.getValue(this.style, 'trendBgColor', '#1a1a2e');

        // 非深色模式强制背景透明
        if (chartStyle !== 'dark' && chartStyle !== 'scatter') {
            bgColor = 'transparent';
        }

        const borderColor = mxUtils.getValue(this.style, 'trendBorderColor', '#16213e');
        const borderRadius = mxUtils.getValue(this.style, 'trendBorderRadius', '8');

        let htmlStr = `
            <div id="${divId}" class="rc_custom_view_outer_div" style="width: ${w}px;height: ${h}px;background: ${bgColor};border: 1px solid ${borderColor};border-radius: ${borderRadius}px;overflow: visible;box-sizing: border-box;">
            </div>
        `;

        c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);

        // 防抖：清除上一次的初始化定时器，避免多次 repaint 导致重复初始化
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
mxRc_demoTrendChart.prototype.initChart = function (divId, w, h) {
    const chartDom = document.getElementById(divId);
    if (!chartDom) {
        this._warn('[TrendChart] 容器未找到:', divId);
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
    this._isPaused = false; // 暂停状态标记
    this._pauseButton = null; // 暂停按钮DOM引用

    // 缓存当前尺寸供后续渲染使用
    this._chartWidth = w;
    this._chartHeight = h;

    const graph = this.state.view.graph;
    const isPreview = graph.isChromeless;

    if (isPreview) {
        // 预览模式：不加载历史数据，只等待MQTT推送
        this.renderEmptyState('等待数据...');
        // 启动自动滚动（实时模式下即使没有新数据也要滚动）
        this.startAutoScroll();
        // 添加暂停按钮
        this.addPauseButton(divId);
    } else {
        // 编辑模式：显示示例数据
        this.renderDemoData();
    }
};

/**
 * 渲染示例数据（编辑模式）
 */
mxRc_demoTrendChart.prototype.renderDemoData = function () {
    const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
    const colors = this.getSeriesColors();
    const topicList = this.getTopicList();
    const seriesCfg = this.getSeriesConfig();

    let mockData = [];
    if (topicList && topicList.length > 0) {
        mockData = topicList.map((topic, index) => {
            const baseValue = 100 + index * 50;
            return {
                topic: topic,
                name: this.getTopicDisplayName(topic),
                data: [baseValue, baseValue+12, baseValue-19, baseValue+34, baseValue-10, baseValue+100, baseValue+80]
            };
        });
    } else {
        mockData = [
            { topic: null, name: '示例数据1', data: [120, 132, 101, 134, 90, 230, 210] },
            { topic: null, name: '示例数据2', data: [220, 182, 191, 234, 290, 330, 310] }
        ];
    }

    const series = mockData.map((item, index) => {
        const cfg = item.topic ? seriesCfg[item.topic] : null;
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
mxRc_demoTrendChart.prototype.loadAndRenderData = async function () {
    try {
        // 获取时间范围配置
        const timeRangeConfig = this.getTimeRangeConfig();
        const { startTime, endTime } = timeRangeConfig;

        // 获取设备SN列表
        const snList = this.getSnList();

        if (snList.length === 0) {
            this._warn('[TrendChart] 未配置设备SN');
            this.renderEmptyState('请配置设备SN');
            return;
        }

        this._log('[TrendChart] 开始加载数据:', {
            startTime: formatTimestamp(startTime),
            endTime: formatTimestamp(endTime),
            sn: snList
        });

        // 显示加载动画
        if (this.chartInstance) {
            const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
            const loadingColor = (chartStyle === 'dark' || chartStyle === 'scatter') ? '#ffffff' : '#333333';
            const maskColor = (chartStyle === 'dark' || chartStyle === 'scatter') ? 'rgba(0, 0, 0, 0.3)' : 'rgba(255, 255, 255, 0.3)';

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

        this._log('[TrendChart] API响应:', response);

        // 解析并渲染数据
        this.parseAndRenderData(response, snList);

    } catch (error) {
        if (this.chartInstance) {
            this.chartInstance.hideLoading();
        }
        this._error('[TrendChart] 加载数据失败:', error);
        this.renderErrorState('数据加载失败: ' + error.message);
    }
};

/**
 * 渲染空状态或错误状态文本
 */
mxRc_demoTrendChart.prototype.renderEmptyState = function (msg) {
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

mxRc_demoTrendChart.prototype.renderErrorState = function (msg) {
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
mxRc_demoTrendChart.prototype.parseAndRenderData = function (response, snList) {
    this._log('[TrendChart] 开始解析API响应:', JSON.stringify(response).substring(0, 500));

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
                this._log('[TrendChart] 检测到SN键格式: { "sn1*sn2": [...] }');
                // 遍历所有键，提取数据
                keys.forEach(key => {
                    const dataArray = response[key];
                    if (Array.isArray(dataArray)) {
                        // 从键中提取SN列表
                        const snListFromKey = key.split('*').map(s => s.trim());
                        this._log('[TrendChart] 从键提取的SN:', snListFromKey);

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
                this._log('[TrendChart] 数据来源: SN键格式，提取到', rawData.length, '条数据');
            }
        }

        // 如果上面没有提取到数据，尝试其他格式
        if (rawData.length === 0) {
            // 格式1: { data: [...] }
            if (response.data && Array.isArray(response.data)) {
                rawData = response.data;
                this._log('[TrendChart] 数据来源: response.data (数组)');
            }
            // 格式2: { data: { records: [...] } } 或 { data: { list: [...] } }
            else if (response.data && typeof response.data === 'object') {
                if (response.data.records && Array.isArray(response.data.records)) {
                    rawData = response.data.records;
                    this._log('[TrendChart] 数据来源: response.data.records');
                } else if (response.data.list && Array.isArray(response.data.list)) {
                    rawData = response.data.list;
                    this._log('[TrendChart] 数据来源: response.data.list');
                } else {
                    // 尝试将对象值展平为数组
                    rawData = Object.values(response.data).flat().filter(item => typeof item === 'object');
                    this._log('[TrendChart] 数据来源: response.data (对象展平)');
                }
            }
            // 格式3: { result: [...] }
            else if (response.result && Array.isArray(response.result)) {
                rawData = response.result;
                this._log('[TrendChart] 数据来源: response.result (数组)');
            }
            // 格式4: { result: { records: [...] } }
            else if (response.result && typeof response.result === 'object') {
                if (response.result.records && Array.isArray(response.result.records)) {
                    rawData = response.result.records;
                    this._log('[TrendChart] 数据来源: response.result.records');
                } else if (response.result.list && Array.isArray(response.result.list)) {
                    rawData = response.result.list;
                    this._log('[TrendChart] 数据来源: response.result.list');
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
                        this._log('[TrendChart] 数据来源: response.result (键值对SN映射)');
                    } else {
                        // 回退：尝试展平
                        rawData = Object.values(response.result).flat().filter(item => item !== null && typeof item === 'object' && !Array.isArray(item));
                        this._log('[TrendChart] 数据来源: response.result (对象展平)');
                    }
                }
            }
            // 格式5: 直接是数组
            else if (Array.isArray(response)) {
                rawData = response;
                this._log('[TrendChart] 数据来源: response 本身是数组');
            }
        }
    }

    this._log('[TrendChart] 解析后数据条数:', rawData.length);
    if (rawData.length > 0) {
        this._log('[TrendChart] 第一条数据示例:', JSON.stringify(rawData[0]));
    }

    if (rawData.length === 0) {
        this._warn('[TrendChart] 解析后数据为空，等待MQTT实时数据推送');
    }

    // 按SN分组数据
    const groupedData = this.groupDataBySn(rawData, snList);

    this._log('[TrendChart] 分组后数据:', {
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
mxRc_demoTrendChart.prototype.groupDataBySn = function (rawData, snList) {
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
            this._log('[TrendChart] 第一条数据字段解析:', {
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

    this._log('[TrendChart] 数据分组统计:', {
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
mxRc_demoTrendChart.prototype.buildChartOptionFromData = function (groupedData) {
    const { timestamps, series } = groupedData;

    // 获取配置的时间范围（用于实时模式的固定范围显示）
    const timeConfig = this.getTimeRangeConfig();
    const timeMode = mxUtils.getValue(this.style, 'trendTimeMode', 'realtime');

    // 实时模式：X轴范围固定为配置的时间范围，右端始终是当前时间
    // 历史模式：X轴范围根据数据自动调整
    let xAxisMin, xAxisMax;
    if (timeMode === 'realtime') {
        const now = Date.now();
        const windowMs = timeConfig.endTime - timeConfig.startTime;

        // 根据时间范围动态调整缓冲
        let bufferMs = 0;
        if (windowMs <= 30000) {
            // 30秒及以内：不添加缓冲
            bufferMs = 0;
        } else if (windowMs <= 300000) {
            // 30秒到5分钟：添加5秒缓冲
            bufferMs = 5000;
        } else {
            // 5分钟以上：添加10秒缓冲
            bufferMs = 10000;
        }

        xAxisMax = now + bufferMs;
        xAxisMin = now - windowMs - bufferMs;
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
mxRc_demoTrendChart.prototype.buildChartOption = function (config) {
    const { title, xAxisData, series, isDemo, useTimeAxis, xAxisMin, xAxisMax, duration } = config;

    // 获取样式配置
    const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
    const isPieChart = ['pie', 'doughnut', 'half_doughnut', 'nightingale'].includes(chartStyle);
    const isHorizontal = chartStyle === 'horizontal_bar';

    // 根据样式自适应颜色
    // scatter（离散点图）也使用深色主题
    let defaultText = '#aaaaaa';
    let defaultGrid = '#2a2a4a';
    let defaultTitle = '#ffffff';

    if (chartStyle !== 'dark' && chartStyle !== 'scatter') {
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

    this._log('[TrendChart] Tooltip配置:', {
        showTooltip: showTooltip,
        rawValue: mxUtils.getValue(this.style, 'trendShowTooltip', '1'),
        chartStyle: chartStyle,
        useTimeAxis: useTimeAxis
    });
    const showDataZoom = mxUtils.getValue(this.style, 'trendShowDataZoom', '0') === '1';
    const enablePlayback = mxUtils.getValue(this.style, 'trendEnablePlayback', '0') === '1';

    // ============================================
    // 动态计算布局：
    // 根据容器高度和显示选项，计算标题、图例、绘图区的位置
    // 使用像素值确保在不同尺寸下都能正确显示
    // ============================================
    const chartH = this._chartHeight || 250; // 获取缓存的容器高度，默认250

    // 计算各部分占用的空间（像素）
    let currentTop = 5; // 从顶部5px开始
    let titleTop = currentTop;
    let legendTop = currentTop;
    let gridTopPx = 15; // 默认绘图区顶部边距

    if (showTitle) {
        titleTop = currentTop;
        currentTop += 30; // 标题占用30px（字体14px + 上下间距）
    }

    if (showLegend) {
        legendTop = currentTop;
        // 图例高度：根据系列数量和容器宽度估算
        // 单行图例高度约25px，如果系列多可能换行
        const seriesCount = series ? series.length : 0;
        const estimatedLegendHeight = Math.ceil(seriesCount / 4) * 25; // 假设每行最多4个
        const legendHeight = Math.min(estimatedLegendHeight, 60); // 最多60px
        currentTop += legendHeight;
    }

    // 绘图区顶部位置：在标题和图例之后，至少留10px间距
    gridTopPx = currentTop + 10;

    // 确保绘图区有足够空间：至少占容器高度的50%
    const minGridHeight = chartH * 0.5;
    const maxGridTop = chartH - minGridHeight - (showDataZoom ? chartH * 0.15 : chartH * 0.1);
    if (gridTopPx > maxGridTop) {
        gridTopPx = maxGridTop;
    }

    // 调试信息：输出配置状态
    this._log('[TrendChart] 显示配置:', {
        rawShowTitle,
        rawShowLegend,
        showTitle,
        showLegend,
        title,
        seriesCount: series ? series.length : 0,
        chartHeight: chartH,
        titleTop: titleTop + 'px',
        legendTop: legendTop + 'px',
        gridTopPx: gridTopPx + 'px'
    });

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
            min: this.getYAxisMin(),
            max: this.getYAxisMax(),
            axisLine: { lineStyle: { color: gridColor } },
            axisLabel: { color: textColor, fontSize: 10 },
            splitLine: { show: true, lineStyle: { color: gridColor, type: 'dashed' } }
        };
    }

    return {
        // 动画配置 - 使数据更新更平滑，减少抖动
        animation: true,
        animationDuration: 800,
        animationDurationUpdate: 800,
        animationEasing: 'cubicOut',
        animationEasingUpdate: 'cubicOut',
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
            backgroundColor: (chartStyle === 'dark' || chartStyle === 'scatter') ? 'rgba(40, 42, 54, 0.95)' : 'rgba(255, 255, 255, 0.95)',
            borderColor: (chartStyle === 'dark' || chartStyle === 'scatter') ? '#6272a4' : '#ccc',
            borderWidth: 1,
            padding: 10,
            textStyle: {
                color: (chartStyle === 'dark' || chartStyle === 'scatter') ? '#f8f8f2' : '#333',
                fontSize: 12
            },
            axisPointer: {
                type: 'cross',
                label: {
                    backgroundColor: '#6272a4',
                    formatter: function (params) {
                        if (params.axisDimension === 'x') {
                            var d = new Date(params.value);
                            return d.getHours().toString().padStart(2, '0') + ':' +
                                   d.getMinutes().toString().padStart(2, '0') + ':' +
                                   d.getSeconds().toString().padStart(2, '0');
                        } else {
                            return typeof params.value === 'number' ? params.value.toFixed(2) : params.value;
                        }
                    }
                },
                lineStyle: {
                    color: '#6272a4',
                    type: 'dashed',
                    width: 1
                },
                crossStyle: {
                    color: '#6272a4',
                    type: 'dashed',
                    width: 1
                }
            },
            formatter: function (params) {
                try {
                    if (!params) return '';
                    var pList = Array.isArray(params) ? params : [params];
                    if (pList.length === 0) return '';

                    // 饼图Tooltip
                    if (isPieChart) {
                        var p = pList[0];
                        if (chartStyle === 'half_doughnut' && p.dataIndex === finalSeries[0].data.length - 1) {
                            return '';
                        }
                        var val = p.value;
                        var displayValue = (val === null || val === undefined) ? '-' : (typeof val === 'number' ? val.toFixed(4) : val);
                        var color = p.color || '#5470c6';
                        var name = p.name || '';
                        var percent = p.percent !== undefined ? p.percent.toFixed(1) + '%' : '';

                        var html = '<div style="padding:5px;">';
                        html += '<div style="font-size:12px;color:#bd93f9;border-bottom:1px solid #555;padding-bottom:5px;margin-bottom:5px;font-weight:bold;">' + (p.seriesName || '数据占比') + '</div>';
                        html += '<div style="display:flex;justify-content:space-between;align-items:center;min-width:150px;margin-top:4px;">';
                        html += '<div style="display:flex;align-items:center;">';
                        html += '<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + color + ';margin-right:8px;box-shadow:0 0 4px ' + color + ';"></span>';
                        html += '<span style="color:#fff;">' + name + '</span>';
                        html += '</div>';
                        html += '<span style="font-weight:bold;color:#ff79c6;margin-left:16px;font-family:monospace;">' + displayValue + (percent ? ' (' + percent + ')' : '') + '</span>';
                        html += '</div>';
                        html += '</div>';
                        return html;
                    }

                    // 从数据中获取时间戳
                    var timestamp;
                    if (useTimeAxis && pList[0].value && Array.isArray(pList[0].value)) {
                        timestamp = isHorizontal ? pList[0].value[1] : pList[0].value[0];
                    } else if (pList[0].axisValue !== undefined) {
                        timestamp = pList[0].axisValue;
                    }

                    // 格式化时间显示（包含毫秒）
                    var headerTime = '';
                    if (typeof timestamp === 'number') {
                        var d = new Date(timestamp);
                        var ms = timestamp % 1000;
                        headerTime = d.getFullYear() + '-' +
                            String(d.getMonth() + 1).padStart(2, '0') + '-' +
                            String(d.getDate()).padStart(2, '0') + ' ' +
                            String(d.getHours()).padStart(2, '0') + ':' +
                            String(d.getMinutes()).padStart(2, '0') + ':' +
                            String(d.getSeconds()).padStart(2, '0') + '.' +
                            String(ms).padStart(3, '0');
                    } else {
                        headerTime = pList[0].axisValueLabel || timestamp || '';
                    }

                    // 构建HTML
                    var html = '<div style="padding:5px;">';
                    html += '<div style="font-size:12px;color:#bd93f9;border-bottom:1px solid #555;padding-bottom:5px;margin-bottom:5px;font-weight:bold;">' + headerTime + '</div>';

                    for (var i = 0; i < pList.length; i++) {
                        var item = pList[i];
                        var val = item.value;
                        if (Array.isArray(item.value)) {
                            val = isHorizontal ? item.value[0] : item.value[1];
                        }
                        var displayValue = (val === null || val === undefined) ? '-' : (typeof val === 'number' ? val.toFixed(4) : val);
                        var color = item.color || '#5470c6';
                        var seriesName = item.seriesName || '';

                        html += '<div style="display:flex;justify-content:space-between;align-items:center;min-width:150px;margin-top:4px;">';
                        html += '<div style="display:flex;align-items:center;">';
                        html += '<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + color + ';margin-right:8px;box-shadow:0 0 4px ' + color + ';"></span>';
                        html += '<span style="color:' + ((chartStyle === 'dark' || chartStyle === 'scatter') ? '#fff' : '#333') + ';">' + seriesName + '</span>';
                        html += '</div>';
                        html += '<span style="font-weight:bold;color:#ff79c6;margin-left:16px;font-family:monospace;">' + displayValue + '</span>';
                        html += '</div>';
                    }

                    html += '</div>';
                    return html;
                } catch (e) {
                    this._error('[TrendChart] Tooltip formatter error:', e);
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
            backgroundColor: (chartStyle === 'dark' || chartStyle === 'scatter') ? 'rgba(26,26,46,0.7)' : 'rgba(255,255,255,0.7)',
            borderRadius: 4,
            padding: [4, 8]
        },
        grid: isPieChart ? {
            left: '10%',
            right: '10%',
            bottom: '10%',
            top: gridTopPx,
            containLabel: true
        } : {
            left: '3%',
            right: '4%',
            bottom: showDataZoom ? '15%' : '10%',
            top: gridTopPx,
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
                backgroundColor: (chartStyle === 'dark' || chartStyle === 'scatter') ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
                fillerColor: (chartStyle === 'dark' || chartStyle === 'scatter') ? 'rgba(64,158,255,0.2)' : 'rgba(64,158,255,0.2)',
                handleStyle: { color: '#409eff' },
                textStyle: { color: textColor }
            },
            {
                type: 'inside',
                xAxisIndex: 0,
                filterMode: 'none',
                disabled: true // 初始禁用，暂停时启用
            },
            {
                type: 'inside', // 支持 Y 轴缩放
                yAxisIndex: 0,
                filterMode: 'empty',
                disabled: true // 初始禁用，暂停时启用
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
mxRc_demoTrendChart.prototype.getTimeRangeConfig = function () {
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
 * 获取MQTT Topic列表
 * @returns {Array} Topic数组
 */
mxRc_demoTrendChart.prototype.getTopicList = function () {
    const topicConfig = mxUtils.getValue(this.style, 'demoTopicList', '');

    if (!topicConfig) {
        return [];
    }

    // 支持逗号分隔的多个Topic
    return topicConfig.split(',').map(topic => topic.trim()).filter(topic => topic);
};

/**
 * 获取图表标题
 * @returns {string} 标题
 */
mxRc_demoTrendChart.prototype.getChartTitle = function () {
    return mxUtils.getValue(this.style, 'demoTitle', '演示趋势图');
};

/**
 * 获取Topic显示名称
 * @param {string} topic - MQTT Topic
 * @returns {string} 显示名称
 */
mxRc_demoTrendChart.prototype.getTopicDisplayName = function (topic) {
    // 优先从系列配置中获取
    const cfg = this.getSeriesConfig();
    if (cfg[topic] && cfg[topic].displayName) {
        return cfg[topic].displayName;
    }
    // 默认返回Topic的最后部分作为显示名称
    const parts = topic.split('/');
    return parts[parts.length - 1] || topic;
};

/**
 * 获取每个Topic的系列配置（名称、颜色、粗细、线型）
 * @returns {Object} { topic: { displayName, color, width, lineStyle }, ... }
 */
mxRc_demoTrendChart.prototype.getSeriesConfig = function () {
    const raw = mxUtils.getValue(this.style, 'demoSeriesConfig', '');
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
mxRc_demoTrendChart.prototype.getSeriesColors = function () {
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
mxRc_demoTrendChart.prototype.getAreaStyleConfig = function () {
    return mxUtils.getValue(this.style, 'trendShowArea', '1') === '1';
};

/**
 * 获取Y轴最小值
 * @returns {number|undefined} Y轴最小值，自动模式返回undefined
 */
mxRc_demoTrendChart.prototype.getYAxisMin = function () {
    const yAxisMode = mxUtils.getValue(this.style, 'demoYAxisMode', 'auto');
    if (yAxisMode === 'fixed') {
        const minVal = mxUtils.getValue(this.style, 'demoYAxisMin', '0');
        return parseFloat(minVal);
    }
    return undefined; // 自动模式
};

/**
 * 获取Y轴最大值
 * @returns {number|undefined} Y轴最大值，自动模式返回undefined
 */
mxRc_demoTrendChart.prototype.getYAxisMax = function () {
    const yAxisMode = mxUtils.getValue(this.style, 'demoYAxisMode', 'auto');
    if (yAxisMode === 'fixed') {
        const maxVal = mxUtils.getValue(this.style, 'demoYAxisMax', '100');
        return parseFloat(maxVal);
    }
    return undefined; // 自动模式
};

// ============================================
// 状态渲染方法
// ============================================

/**
 * 渲染空状态
 * @param {string} message - 提示信息
 */
mxRc_demoTrendChart.prototype.renderEmptyState = function (message) {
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
mxRc_demoTrendChart.prototype.renderErrorState = function (message) {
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
 * 由App.js的MQTT订阅回调调用
 * @param {string} topic - MQTT topic（可能包含子路径，如 demo/scada/out/AO0）
 * @param {Object|Array} message - MQTT消息对象或数组
 *   单点格式: {"timestamp":1776299309618,"value":26.29}
 *   多点格式: [{"value":26.29}, {"value":26.30}, ...] 或 {"values":[26.29, 26.30, ...]}
 */
mxRc_demoTrendChart.prototype.appendRealtimePoint = function (topic, message) {
    if (!this.chartInstance || !message || !topic) {
        this._warn(`[演示趋势图-组件] 参数检查失败: chartInstance=${!!this.chartInstance}, message=${!!message}, topic=${!!topic}`);
        return;
    }

    // 如果处于暂停状态，不接收新数据
    if (this._isPaused) {
        this._log(`[演示趋势图-组件] 暂停中，忽略新数据`);
        return;
    }

    const topicList = this.getTopicList();

    if (topicList.length === 0) {
        this._warn(`[演示趋势图-组件] topicList为空，跳过处理`);
        return;
    }

    // 检查topic是否匹配（支持子路径，如 demo/scada/out/AO0 匹配 demo/scada/out）
    var matchedBaseTopic = null;
    for (var i = 0; i < topicList.length; i++) {
        if (topic === topicList[i] || topic.startsWith(topicList[i] + '/')) {
            matchedBaseTopic = topicList[i];
            break;
        }
    }

    if (!matchedBaseTopic) {
        return;
    }

    // 提取时间戳（App.js已经分配好了时间戳，直接使用）
    let timestamp = message.timestamp || message.ts || message.time || Date.now();

    // 如果时间戳是字符串，尝试转换
    if (timestamp && typeof timestamp === 'string') {
        const parsed = Date.parse(timestamp);
        if (!isNaN(parsed)) {
            timestamp = parsed;
        }
    }

    // 提取值
    let value = message.value !== undefined ? message.value :
                (message.val !== undefined ? message.val :
                (message.data !== undefined ? message.data : null));

    if (value === null || value === undefined) {
        this._warn(`[演示趋势图-组件] 无法提取value值，message:`, message);
        return;
    }

    value = parseFloat(value);
    if (isNaN(value)) {
        this._warn(`[演示趋势图-组件] value不是有效数字: ${value}`);
        return;
    }

    // 初始化缓冲区
    if (!this._realtimeBuffer) this._realtimeBuffer = {};

    // 使用完整的topic作为系列键（这样AO0和AO1会是不同的系列）
    if (!this._realtimeBuffer[topic]) this._realtimeBuffer[topic] = [];

    // 存入缓冲区（直接使用App.js分配的时间戳）
    this._realtimeBuffer[topic].push([timestamp, value]);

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
mxRc_demoTrendChart.prototype._updateChartFromBuffer = function () {
    this._log(`[演示趋势图-组件] _updateChartFromBuffer 被调用`);

    if (!this.chartInstance || !this._realtimeBuffer) {
        this._warn(`[演示趋势图-组件] 更新失败: chartInstance=${!!this.chartInstance}, _realtimeBuffer=${!!this._realtimeBuffer}`);
        return;
    }

    const topicList = this.getTopicList();
    const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
    const colors = this.getSeriesColors();
    const timeConfig = this.getTimeRangeConfig();
    const timeMode = mxUtils.getValue(this.style, 'trendTimeMode', 'realtime');

    const now = Date.now();
    const windowMs = timeConfig.endTime - timeConfig.startTime;

    // 根据时间范围动态调整缓冲：短时间范围用小缓冲，长时间范围用大缓冲
    let bufferMs = 0;
    if (windowMs <= 30000) {
        // 30秒及以内：不添加缓冲
        bufferMs = 0;
    } else if (windowMs <= 300000) {
        // 30秒到5分钟：添加5秒缓冲
        bufferMs = 5000;
    } else {
        // 5分钟以上：添加10秒缓冲
        bufferMs = 10000;
    }

    const windowStart = timeMode === 'realtime' ? now - windowMs - bufferMs : timeConfig.startTime;
    const windowEnd = timeMode === 'realtime' ? now + bufferMs : timeConfig.endTime;

    const seriesData = [];
    const seriesCfg = this.getSeriesConfig();

    // 获取缓冲区中所有的topic（包括子topic如 demo/scada/out/AO0）
    var allTopics = Object.keys(this._realtimeBuffer);

    allTopics.forEach((topic, index) => {
        let data = this._realtimeBuffer[topic] || [];

        // 裁剪超出时间窗口的旧数据
        const beforeFilter = data.length;
        data = data.filter(p => p[0] >= windowStart);
        const removedCount = beforeFilter - data.length;

        if (removedCount > 0) {
            this._log(`[演示趋势图-组件] ✂️ 裁剪掉 ${removedCount} 个旧数据点（早于窗口起始时间）`);
        }

        // 按时间戳排序，确保数据点按时间顺序显示
        data.sort((a, b) => a[0] - b[0]);

        // 安全机制：如果数据点数量超过10000，强制裁剪最旧的数据
        const MAX_BUFFER_SIZE = 10000;
        if (data.length > MAX_BUFFER_SIZE) {
            const excessCount = data.length - MAX_BUFFER_SIZE;
            data = data.slice(excessCount);
            this._warn(`⚠️ [演示趋势图-组件] 缓冲区超限，强制裁剪 ${excessCount} 个最旧数据点（保留最新 ${MAX_BUFFER_SIZE} 个）`);
        }

        this._realtimeBuffer[topic] = data;

        // 如果有数据，添加到系列中
        if (data.length > 0) {
            const cfg = seriesCfg[topic];
            const color = (cfg && cfg.color) || colors[index % colors.length];

            // 生成系列名称：从topic中提取最后一部分（如 AO0, AO1）
            var seriesName = this.getTopicDisplayName(topic);

            seriesData.push(this.buildSeriesItem(
                seriesName, data, color, chartStyle, cfg
            ));
        }
    });

    // 判断是否是首次渲染（没有完整配置）
    const isFirstRender = !this._hasInitialOption;

    if (isFirstRender) {
        // 首次渲染：使用完整配置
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
        this._log(`✅ [演示趋势图-组件] 首次渲染完成`);
    } else {
        this._log(`[演示趋势图-组件] 🔄 增量更新模式（不应该从头刷新）`);

        // 重新计算图例位置（基于当前容器高度）
        const chartH = this._chartHeight || 250;
        const showTitle = (mxUtils.getValue(this.style, 'trendShowTitle', '1') === '1');
        const showLegend = (mxUtils.getValue(this.style, 'trendShowLegend', '1') === '1');
        const showTooltip = (mxUtils.getValue(this.style, 'trendShowTooltip', '1') === '1');

        let currentTop = 5;
        if (showTitle) {
            currentTop += 30;
        }
        let legendTop = currentTop;

        // 后续更新：使用增量更新，只更新 series、xAxis、legend 和 tooltip
        // 禁用动画以避免散点图闪烁
        this.chartInstance.setOption({
            animation: false, // 禁用动画，避免散点图闪烁
            tooltip: {
                show: showTooltip
            },
            xAxis: {
                min: windowStart,
                max: windowEnd
            },
            legend: {
                show: showLegend,
                top: legendTop,
                data: seriesData.map(s => s.name)
            },
            series: seriesData
        }, {
            replaceMerge: ['series'], // 只替换 series，避免全图重绘
            lazyUpdate: true,
            silent: true
        });
        this._log(`✅ [演示趋势图-组件] 增量更新完成（禁用动画，replaceMerge模式，包含图例位置: ${legendTop}px）`);
    }

    // 确保图表使用缓存尺寸正确渲染
    if (this._chartWidth && this._chartHeight) {
        this.chartInstance.resize({ width: this._chartWidth, height: this._chartHeight });
        this._log(`[演示趋势图-组件] 图表已调整尺寸: ${this._chartWidth}x${this._chartHeight}`);
    }
};

/**
 * 启动自动滚动（实时模式下横轴持续向左平移）
 */
mxRc_demoTrendChart.prototype.startAutoScroll = function () {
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
        // 暂停时不更新图表
        if (!this._isPaused) {
            this._updateChartFromBuffer();
        }
    }, 1000);
};

/**
 * 停止自动滚动
 */
mxRc_demoTrendChart.prototype.stopAutoScroll = function () {
    if (this._autoScrollTimer) {
        clearInterval(this._autoScrollTimer);
        this._autoScrollTimer = null;
    }
};

/**
 * 添加暂停按钮
 * @param {string} divId - 图表容器ID
 */
mxRc_demoTrendChart.prototype.addPauseButton = function (divId) {
    const chartDom = document.getElementById(divId);
    if (!chartDom) return;

    // 检查是否已存在暂停按钮
    if (this._pauseButton) {
        this._pauseButton.remove();
    }

    // 创建暂停按钮
    const button = document.createElement('button');
    button.id = divId + '_pause_btn';
    button.innerHTML = '⏸ 暂停';
    button.style.cssText = `
        position: absolute;
        top: 10px;
        right: 10px;
        z-index: 1000;
        padding: 6px 12px;
        background: rgba(64, 158, 255, 0.9);
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        font-weight: bold;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
        transition: all 0.3s ease;
    `;

    // 悬停效果
    button.onmouseenter = function() {
        this.style.background = 'rgba(64, 158, 255, 1)';
        this.style.transform = 'scale(1.05)';
    };
    button.onmouseleave = function() {
        this.style.background = 'rgba(64, 158, 255, 0.9)';
        this.style.transform = 'scale(1)';
    };

    // 点击事件
    const self = this;
    button.onclick = function() {
        self.togglePause();
    };

    chartDom.appendChild(button);
    this._pauseButton = button;
};

/**
 * 切换暂停/继续状态
 */
mxRc_demoTrendChart.prototype.togglePause = function () {
    this._isPaused = !this._isPaused;

    if (this._pauseButton) {
        if (this._isPaused) {
            this._pauseButton.innerHTML = '▶ 继续';
            this._pauseButton.style.background = 'rgba(82, 196, 26, 0.9)';
            this._log('[演示趋势图-组件] 已暂停，启用缩放拖动功能');
        } else {
            this._pauseButton.innerHTML = '⏸ 暂停';
            this._pauseButton.style.background = 'rgba(64, 158, 255, 0.9)';
            this._log('[演示趋势图-组件] 已继续，恢复实时更新');
        }
    }

    // 更新dataZoom配置：暂停时启用，继续时根据配置决定
    this.updateDataZoomState();
};

/**
 * 更新dataZoom状态
 */
mxRc_demoTrendChart.prototype.updateDataZoomState = function () {
    if (!this.chartInstance) return;

    const showDataZoom = mxUtils.getValue(this.style, 'trendShowDataZoom', '0') === '1';
    const enablePlayback = mxUtils.getValue(this.style, 'trendEnablePlayback', '0') === '1';
    const chartStyle = mxUtils.getValue(this.style, 'trendChartStyle', 'dark');
    const textColor = mxUtils.getValue(this.style, 'trendTextColor',
        (chartStyle === 'dark' || chartStyle === 'scatter') ? '#aaaaaa' : '#333333');

    // 暂停时强制启用dataZoom，继续时根据配置决定
    const shouldShowDataZoom = this._isPaused || showDataZoom || enablePlayback;

    if (shouldShowDataZoom) {
        this.chartInstance.setOption({
            dataZoom: [
                {
                    type: 'slider',
                    xAxisIndex: 0,
                    filterMode: 'none',
                    height: 20,
                    bottom: 10,
                    borderColor: 'transparent',
                    backgroundColor: (chartStyle === 'dark' || chartStyle === 'scatter') ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
                    fillerColor: (chartStyle === 'dark' || chartStyle === 'scatter') ? 'rgba(64,158,255,0.2)' : 'rgba(64,158,255,0.2)',
                    handleStyle: { color: '#409eff' },
                    textStyle: { color: textColor }
                },
                {
                    type: 'inside',
                    xAxisIndex: 0,
                    filterMode: 'none',
                    disabled: !this._isPaused // 暂停时启用鼠标拖动缩放
                },
                {
                    type: 'inside',
                    yAxisIndex: 0,
                    filterMode: 'empty',
                    disabled: !this._isPaused // 暂停时启用Y轴缩放
                }
            ]
        });
    } else {
        this.chartInstance.setOption({
            dataZoom: []
        });
    }
};

/**
 * 销毁组件时清理资源
 */
mxRc_demoTrendChart.prototype.destroy = function () {
    // 清理渲染节流定时器
    if (this._renderThrottleTimer) {
        clearTimeout(this._renderThrottleTimer);
        this._renderThrottleTimer = null;
    }

    // 清理自动滚动定时器
    this.stopAutoScroll();

    // 清理暂停按钮
    if (this._pauseButton) {
        this._pauseButton.remove();
        this._pauseButton = null;
    }

    if (this.chartInstance) {
        this.chartInstance.dispose();
        this.chartInstance = null;
    }

    mxShape.prototype.destroy.apply(this, arguments);
};

/**
 * 辅助方法：Hex转RGBA
 */
mxRc_demoTrendChart.prototype.hexToRgba = function (hex, alpha) {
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
mxRc_demoTrendChart.prototype.buildSeriesItem = function (seriesName, data, color, chartStyle, seriesCfg) {
    const lineWidth = (seriesCfg && seriesCfg.width) || 2;
    const lineStyleType = (seriesCfg && seriesCfg.lineStyle) || 'solid';

    let seriesItem = {
        name: seriesName,
        data: data,
        itemStyle: { color: color }
    };

    this._log(`[buildSeriesItem] 系列: ${seriesName}, 图表样式: ${chartStyle}`);

    // 获取点的大小配置
    const symbolSize = parseInt(mxUtils.getValue(this.style, 'demoScatterSize', '1')) || 1;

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
        // 离散点状图：使用散点图显示离散点
        this._log(`[buildSeriesItem] ✅ 使用散点图模式（离散点状图），数据点数: ${data.length}`);
        if (data.length > 0) {
            this._log(`[buildSeriesItem] 前5个数据点的时间戳:`);
            for (let i = 0; i < Math.min(5, data.length); i++) {
                const point = data[i];
                this._log(`  点${i}: timestamp=${point[0]} (${new Date(point[0]).toLocaleTimeString()}.${(point[0] % 1000).toFixed(3)}), value=${point[1].toFixed(6)}`);
            }
            // 检查时间跨度
            const firstTime = data[0][0];
            const lastTime = data[data.length - 1][0];
            const timeSpan = lastTime - firstTime;
            this._log(`[buildSeriesItem] 时间跨度: ${timeSpan.toFixed(2)}ms (从 ${new Date(firstTime).toLocaleTimeString()}.${(firstTime % 1000).toFixed(3)} 到 ${new Date(lastTime).toLocaleTimeString()}.${(lastTime % 1000).toFixed(3)})`);
        }
        seriesItem.type = 'scatter';
        seriesItem.symbolSize = symbolSize * 2; // 散点图增大一点，便于悬停
        seriesItem.itemStyle = {
            color: color,
            borderColor: color,
            borderWidth: 1,
            opacity: 0.8
        };
        seriesItem.emphasis = {
            scale: true,
            scaleSize: 1.5,
            itemStyle: {
                borderWidth: 3,
                shadowBlur: 15,
                shadowColor: this.hexToRgba(color, 0.8),
                opacity: 1
            }
        };
        // 性能优化：根据数据量决定是否启用large模式
        if (data.length > 5000) {
            seriesItem.large = true;
            seriesItem.largeThreshold = 5000;
            seriesItem.progressive = 400;
            seriesItem.progressiveThreshold = 3000;
        }
        seriesItem.animation = false; // 禁用动画
        seriesItem.animationDuration = 0;
        seriesItem.animationDurationUpdate = 0;
    } else {
        // 折线图模式
        const interpolationMode = mxUtils.getValue(this.style, 'demoInterpolationMode', 'linear');
        this._log(`[buildSeriesItem] 插值模式: ${interpolationMode}`);

        seriesItem.type = 'line';

        // 根据chartStyle和interpolationMode设置平滑和连线
        if (chartStyle === 'smooth_line' || chartStyle === 'gradient_stacked_area' || chartStyle === 'bump_line') {
            seriesItem.smooth = true;
        } else if (interpolationMode === 'step') {
            seriesItem.step = 'end';
            seriesItem.smooth = false;
        } else if (interpolationMode === 'smooth') {
            seriesItem.smooth = true;
        } else if (interpolationMode === 'none') {
            // 如果插值模式是none，使用散点图
            this._log(`[buildSeriesItem] ✅ 插值模式为none，使用散点图`);
            seriesItem.type = 'scatter';
            seriesItem.symbolSize = symbolSize * 2;
            seriesItem.itemStyle = {
                color: color,
                borderColor: color,
                borderWidth: 1,
                opacity: 0.8
            };
            seriesItem.emphasis = {
                scale: true,
                scaleSize: 1.5,
                itemStyle: {
                    borderWidth: 3,
                    shadowBlur: 15,
                    shadowColor: this.hexToRgba(color, 0.8),
                    opacity: 1
                }
            };
            if (data.length > 5000) {
                seriesItem.large = true;
                seriesItem.largeThreshold = 5000;
            }
        } else { // linear
            seriesItem.smooth = false;
        }

        seriesItem.connectNulls = interpolationMode !== 'none';

        this._log(`[buildSeriesItem] 最终系列类型: ${seriesItem.type}`);

        // 根据chartStyle设置具体的视觉风格
        if (seriesItem.type === 'line') {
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
            } else if (chartStyle === 'dark' || chartStyle === 'scatter') {
                // 深色模式保留原有逻辑（仅折线图）
                seriesItem.lineStyle = { width: lineWidth, color: color, type: lineStyleType };
                seriesItem.areaStyle = this.getAreaStyleConfig() ? {
                    opacity: 0.3,
                    color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                        { offset: 0, color: color },
                        { offset: 1, color: 'rgba(0,0,0,0)' }
                    ])
                } : null;
            } else {
                // 透明折线图等其他模式：无 areaStyle
                seriesItem.lineStyle = { width: lineWidth, color: color, type: lineStyleType };
                seriesItem.areaStyle = null;
            }

            if (chartStyle !== 'gradient_stacked_area') {
                // 折线图：根据数据量决定是否显示数据点标记
                seriesItem.showSymbol = data.length < 100;
                seriesItem.symbolSize = symbolSize * 1.5;
                // 悬停时高亮数据点（bump_line已自行设置emphasis）
                if (chartStyle !== 'bump_line') {
                    seriesItem.emphasis = {
                        focus: 'series',
                        itemStyle: {
                            borderWidth: 2,
                            borderColor: '#fff',
                            shadowBlur: 10,
                            shadowColor: this.hexToRgba(color, 0.6)
                        },
                        lineStyle: {
                            width: lineWidth + 1
                        }
                    };
                }
            }
        }
    }
    return seriesItem;
};
