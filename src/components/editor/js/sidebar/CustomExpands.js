/* eslint-disable*/
// 自定义拓展
import { mxConstants, mxUtils, mxCell, mxGeometry, mxPoint, mxRectangle, mxEvent } from "../../core/mxgraph";
import { Sidebar } from "../Sidebar";
import api from '../utils/api';
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";

(function () {

    Sidebar.prototype.addAlarmTablePalette = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/alarmTableView.jpg`;
        let s = `shape=mxgraph.rc.mxRcAlarmTableView;rcSprop=alarmFontColor,tableHeaderBgColor,tableHeaderFontColor,tableHeaderFontSize,tableHeaderFontStyle,tableHeaderFontWeight;tableHeaderFontSize=15;tableHeaderFontStyle=normal;tableHeaderFontWeight=normal;tableHeaderFontColor=#000000;tableBoderColor=#eeeeee;tableHeaderBgColor=#DCDCDC;readonly=1;igStroke=1;igRound=1;fontColor=#333;fontSize=12;title=告警表格;fillColor=#FFFFFF;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;

        fns.push(this.createVertexTemplateEntry(s, 400, 220, '', '告警表格', true, '', '', mxUtils.staticImg(defaultImg), ''));



        this.addPaletteFunctions('mxRc_SpecialEffects', '告警', false, fns);
    };

    Sidebar.prototype.addCustomStatistic1Palette = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_basicBarChart.png`;
        let s = `shape=mxgraph.rc.mxRc_baseBarChar;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=直方图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '直方图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_horizontalBarChart.png`;
        s = `shape=mxgraph.rc.mxRc_horizontalBarChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=横向直方图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '横向直方图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_multiBarChart.png`;
        s = `shape=mxgraph.rc.mxRc_multiBarChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=多列直方图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '多列直方图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_stackedBarChart.png`;
        s = `shape=mxgraph.rc.mxRc_stackedBarChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=堆叠直方图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '堆叠直方图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_stateSwitch', '直方图', false, fns);
    };

    Sidebar.prototype.addCustomStatisticPaletteByron = function (expand) {
        const fns = [];
        // syzz 测试添加图表
        let defaultImg;
        let s;
        api.getModuleInfo().then(res => {
            let groupedData = {};
            res.data.data.forEach(item => {
                let folderTitle = item.folderTitle;
                if (!groupedData[folderTitle]) {
                    groupedData[folderTitle] = [];
                }
                groupedData[folderTitle].push(item);
            });
            console.log('groupedDatagroupedDatagroupedData', groupedData)
            const folderTitles = Object.keys(groupedData);
            // 使用 forEach 遍历，同时获取索引和文件夹标题
            folderTitles.forEach((folderTitle, index) => {
                let fns = [];
                groupedData[folderTitle].forEach(item => {
                    // 保持原有逻辑不变
                    let newContent = 'let option;' + item.code;
                    let option = eval(newContent);
                    console.log('option:', option);
                    console.log('option JSON:', JSON.stringify(option));

                    let defaultImg = item.img;
                    let s = `shape=mxgraph.rc.mxDynamicChart;chartOption=${JSON.stringify(option)};igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=${item.legendTitle};opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
                    fns.push(this.createVertexTemplateEntry(s, 600, 600, '', item.legendTitle, true, '', '', defaultImg, ''));
                });
                if (index === 0) {
                    this.addPaletteFunctions('byron', folderTitle, null == expand || expand, fns);
                } else {
                    this.addPaletteFunctions('byron', folderTitle, false, fns);
                }
            });
        })
    }


    Sidebar.prototype.addCustomStatistic2Palette = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_basicLineChart.png`;
        let s = `shape=mxgraph.rc.mxRc_basicLineChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=折线图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '折线图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_basicLineAreaChart.png`;
        s = `shape=mxgraph.rc.mxRc_basicLineAreaChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=折线图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '基础面积图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_stackAreaChart.png`;
        s = `shape=mxgraph.rc.mxRc_stackedAreaChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=堆叠面积图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '堆叠面积图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_smoothLineChart.png`;
        s = `shape=mxgraph.rc.mxRc_smoothLineChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=曲线图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '曲线图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_smoothLineChart.png`;
        s = `shape=mxgraph.rc.mxRc_parallelLineChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=平行坐标系折线图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '平行坐标系折线图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_areaStackGradientLineChart.png`;
        s = `shape=mxgraph.rc.mxRc_areaStackGradientLineChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=渐变堆叠面积图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '渐变堆叠面积图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_bumpLineChart.png`;
        s = `shape=mxgraph.rc.mxRc_bumpLineChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=凹凸图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '凹凸图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_stateSwitch', '折线图', false, fns);
    };
    Sidebar.prototype.addCustomStatistic3Palette = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_basicPieChart.png`;
        let s = `shape=mxgraph.rc.mxRc_basicPieChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '饼图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_doughnutChart.png`;
        s = `shape=mxgraph.rc.mxRc_doughnutChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=环状饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '环状饼图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_doughnutHalfChart.png`;
        s = `shape=mxgraph.rc.mxRc_doughnutHalfChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=半环形图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '半环形图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_nightingale.png`;
        s = `shape=mxgraph.rc.mxRc_nightingale;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '南丁格尔图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_stateSwitch', '饼图', false, fns);
    };
    Sidebar.prototype.addCustomStatisticRadarPalette = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_radar1.png`;
        let s = `shape=mxgraph.rc.mxRc_basicRadarChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '基础雷达图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_radar2.png`;
        s = `shape=mxgraph.rc.mxRc_aqiRadarChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=环状饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', 'AQI - 雷达图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_radar3.png`;
        s = `shape=mxgraph.rc.mxRc_customizedRadarChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=半环形图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '自定义雷达图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_radar4.png`;
        s = `shape=mxgraph.rc.mxRc_browsersRadarChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '浏览器占比变化', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_radar5.png`;
        s = `shape=mxgraph.rc.mxRc_multipleRadarChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '多雷达图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_radar', '雷达图', false, fns);
    };
    Sidebar.prototype.addCustomStatisticBoxplotPalette = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_boxplot1.png`;
        let s = `shape=mxgraph.rc.mxRc_basicBoxplotChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '基础盒须图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_boxplot2.png`;
        s = `shape=mxgraph.rc.mxRc_simpleBoxplotChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=环状饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '简单的数据聚合', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_boxplot3.png`;
        s = `shape=mxgraph.rc.mxRc_velocityBoxplotChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=半环形图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '垂直方向盒须图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_boxplot4.png`;
        s = `shape=mxgraph.rc.mxRc_multipleBoxplotChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '多系列盒须图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_radar', '盒须图', false, fns);
    };
    Sidebar.prototype.addCustomStatisticFunnelPalette = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_funnel1.png`;
        let s = `shape=mxgraph.rc.mxRc_basicFunnelChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '基础漏斗图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_funnel2.png`;
        s = `shape=mxgraph.rc.mxRc_compareFunnelChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=环状饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '漏斗图(对比)', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_funnel3.png`;
        s = `shape=mxgraph.rc.mxRc_customizedFunnelChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=半环形图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '垂直方向盒须图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_funnel4.png`;
        s = `shape=mxgraph.rc.mxRc_multipleFunnelChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '多系列盒须图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_radar', '漏斗图', false, fns);
    };
    Sidebar.prototype.addCustomStatisticGaugePalette = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_gauge1.png`;
        let s = `shape=mxgraph.rc.mxRc_gaugeBasicChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '基础仪表盘', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge2.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeSimpleChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=环状饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '带标签数字动画', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge3.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeSpeedChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=半环形图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '速度仪表盘', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge4.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeProgressChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '进度仪表盘', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge5.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeStageChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=环状饼图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '阶段速度仪表盘', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge6.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeGradeChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=半环形图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '等级仪表盘', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge7.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeMultiTitleChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '多标题仪表盘', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge8.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeTemperatureChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '气温仪表盘', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge9.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeRingChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '得分环', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge10.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeBarometerChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '气压表', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge11.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeClockChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '时钟仪表盘', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_gauge12.png`;
        s = `shape=mxgraph.rc.mxRc_gaugeCarChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', 'Gauge Car', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_radar', '仪表盘', false, fns);
    };
    Sidebar.prototype.addCustomStatistic4PaletteOther = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_basicScatterChart.png`;
        let s = `shape=mxgraph.rc.mxRc_basicScatterChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=盒须图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '散点图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_multiSymbolChart.png`;
        s = `shape=mxgraph.rc.mxRc_multiSymbolChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=盒须图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '单轴散点图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_bubbleChart.png`;
        s = `shape=mxgraph.rc.mxRc_bubbleChart;igBackground=1;igStroke=1;igRound=1;readonly=1;rcDprop=chartValues;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=盒须图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '气泡图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_stateSwitch', '散点图', false, fns);
    };
    /* Sidebar.prototype.addCustomStatisticPaletteOther = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_basicBoxplot.png`;
        let s = `shape=mxgraph.rc.mxRc_basicBoxplot;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=盒须图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '盒须图', true, '', '', mxUtils.staticImg(defaultImg), ''));
        defaultImg = `/rcscada/menu/ic_menu_basicFunnel.png`;
        s = `shape=mxgraph.rc.mxRc_basicFunnel;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=漏斗图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '漏斗图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_basicGauge.png`;
        s = `shape=mxgraph.rc.mxRc_basicGauge;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=仪表盘;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '仪表盘', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_graphChord.png`;
        s = `shape=mxgraph.rc.mxRc_graphChord;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '弦图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_basicRadarChart.png`;
        s = `shape=mxgraph.rc.mxRc_basicRadarChart;igBackground=1;igStroke=1;igRound=1;rcDprop=chartValues;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=弦图;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 600, 600, '', '雷达图', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_stateSwitch', '其他效果', false, fns);
    }; */

    /**
     * addCustomSpecialEffectsPalette:
     * 原「特效图元」已合并到「变量控制」中，此函数保留为空以避免调用报错。
     */
    Sidebar.prototype.addCustomSpecialEffectsPalette = function () {
        // 内容已合并到 addCustomStateImagePalette 的「变量控制」palette 中
    };

    Sidebar.prototype.addCustomStateImagePalette = function (expand) {
        const fns = [];
        let closeImg = `/rcscada/images/usr/switch/1.svg`;
        let openImg = `/rcscada/images/usr/switch/2.svg`;
        let s = `shape=mxgraph.rc.mxRc_stateSwitch;readonly=1;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;rcDprop=openCloseValues;igDprop=commonStrokeColor;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=切换开关;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 150, 150, '', '切换开关', true, '', '', mxUtils.staticImg(closeImg), ''));
        let defaultImg = `/rcscada/images/usr/light/1.png`;
        s = `shape=mxgraph.rc.mxRc_stateImage;readonly=1;igDprop=commonStrokeColor;rcSprop=imageScaleMode,imageSliceH,imageSliceV,defaultImg,commonOpacity;rcDprop=stateImageValues;defaultImg=${defaultImg};stateImage=;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=状态图片1;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 150, 150, '', '状态图片', true, '', '', mxUtils.staticImg(defaultImg), ''));

        // 多变量组件 - 每个状态条件可绑定不同点位变量
        let multiVarDefaultImg = `/rcscada/menu/ic_menu_multi_var.png`;
        s = `shape=mxgraph.rc.singleImage;igDprop=commonStrokeColor;rcSprop=imageScaleMode,imageSliceH,imageSliceV,commonOpacity;rcDprop=multiVarStateImageValues;imgUrl=${multiVarDefaultImg};stateImage=;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 60, 60, '', '多变量组件', true, '', '', mxUtils.staticImg(multiVarDefaultImg), ''));

        // 多变量下发组件 - 按多变量条件显示状态，点击向当前状态下发多个变量
        let multiVarWriteImg = `/rcscada/menu/ic_menu_multi_var_write.svg`;
        s = `shape=mxgraph.rc.mxRc_multiVarWriteControl;igDprop=commonStrokeColor;rcSprop=imageScaleMode,imageSliceH,imageSliceV,commonOpacity;rcDprop=multiVarWriteValues;imgUrl=${multiVarWriteImg};stateImage=;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;opacity=100;fillColor=none;readonly=1;ctrlPanel=1;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 60, 60, '', '多变量下发', true, '', '', mxUtils.staticImg(multiVarWriteImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_state_text.svg`;
        s = 'text;rcDprop=stateTextValues;rcSprop=fillOpacity;html=1;strokeColor=none;fillColor=none;align=center;verticalAlign=middle;whiteSpace=wrap;rounded=0;';
        fns.push(this.createVertexTemplateEntry(s, 200, 100, '文字', '状态文字', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_var_text.svg`;
        s = 'text;rcDprop=textOutputValues;rcSprop=fillOpacity;html=1;strokeColor=#000000;fillColor=#FFFFFF;align=center;verticalAlign=middle;whiteSpace=wrap;rounded=2;';
        fns.push(this.createVertexTemplateEntry(s, 200, 100, '文字', '变量文本', true, '', '', mxUtils.staticImg(defaultImg), ''));

        // 统一保留为一个流动条组件，发光属性可在右侧样式面板中通过下拉菜单动态切换
        defaultImg = `/rcscada/menu/ic_menu_pip_flow.gif`;
        fns.push(this.createEdgeTemplateEntry(
            'html=1;endArrow=none;endFill=0;enableFlow=1;strokeWidth=10;strokeColor=#409eff;pipWidth=18;pipDash=20;strokeBgColor=#d3d3d3;flowDirection=1;pipRound=0;flowRound=0;',
            200, 200, '', '流动条', null, null, null, true, mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_pip_flow.gif`;
        s = `html=1;endArrow=none;endFill=0;enableFlow=1;strokeWidth=10;strokeColor=#409eff;pipWidth=10;pipDash=20;strokeBgColor=#d3d3d3;flowDirection=1;pipRound=0;flowRound=0;flowType=normal;rcSprop=flowLineEditBtn;`;
        fns.push(this.createEdgeTemplateEntry(s, 200, 200, '', '手绘流动条', null, null, null, true, mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_trough.svg`;//troughMinScale=0;troughMaxScale=100;
        s = `shape=mxgraph.rc.mxRc_squareTrough;igBackground=1;igStroke=1;igRound=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;rcDprop=troughLiquidProgressValues;rcSprop=troughMinScale,troughMaxScale,troughBubbles,troughBorderWidth,troughBorderRadius,troughBorderColor,troughBackgroundColor,troughLiquidColor;troughMinScale=0;troughMaxScale=100;troughBorderWidth=5;troughBorderRadius=5;troughBorderColor=#000000;troughBackgroundColor=#FFFFFF38;troughLiquidColor=#00AAFF;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=水槽;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 200, 200, '', '液体容器', true, '', '', mxUtils.staticImg(defaultImg), ''));
        s = `shape=mxgraph.rc.mxRc_squareTrough;igBackground=1;igStroke=1;igRound=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;rcDprop=troughLiquidProgressValues;rcSprop=troughMinScale,troughMaxScale,troughBubbles,troughBorderWidth,troughBorderRadius,troughBorderColor,troughBackgroundColor,troughLiquidColor;troughMinScale=0;troughMaxScale=100;troughBorderWidth=4;troughBorderRadius=24;troughBorderColor=#409EFF;troughBackgroundColor=#0b234200;troughLiquidColor=#1ec8ff;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=动态液位池;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 220, 220, '', '动态液位池', true, '', '', mxUtils.staticImg(defaultImg), ''));

        //readonly == 1 时 showFontStyle 是否显示字体设置面板 1 显示 默认不显示 rcDprop=shuziTimeValues;
        defaultImg = `/rcscada/menu/ic_menu_shuzi_time.svg`;
        s = `shape=mxgraph.rc.mxRc_shu_zi_time;showFontStyle=1;readonly=1;timeFormat=0;igDprop=commonStrokeColor;rcSprop=timeFormat;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=数字日期;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=middle;`;
        fns.push(this.createVertexTemplateEntry(s, 180, 50, '', '数字日期', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_video_play.svg`;//rcDprop=videoPlayerValues;
        s = `shape=mxgraph.rc.mxRc_video_play;rcSprop=playUrl,poster,hideUI;igBackground=1;igStroke=1;igRound=1;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=0;strokeColor=none;title=点播直播;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 200, 120, '', '点播/直播', true, '', '', mxUtils.staticImg(defaultImg), ''));
        defaultImg = `/rcscada/menu/ic_menu_iframe.svg`; // rcDprop=iframeValues;
        s = `shape=mxgraph.rc.mxRc_iframe;rcSprop=iframeUrl,iframeHtml,ctrlPanel;iframeUrl=;iframeHtml=;ctrlPanel=0;igBackground=1;igStroke=1;igRound=1;readonly=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=#409eff;fillColor=none;title=iframe窗口;opacity=100;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 300, 200, '', 'iframe窗口', true, '', '', mxUtils.staticImg(defaultImg), ''));
        defaultImg = `/rcscada/menu/ic_menu_thermometer.png`;
        s = `shape=mxgraph.rc.mxRc_thermometer;readonly=1;igBackground=1;igStroke=1;igRound=1;rcDprop=scaleValValues;rcSprop=scaleStrokeColor,showScale,bgFillColor1,bgFillColor2,minScale,maxScale,smallUnitScale,bigUnitScale,scaleValDuration,scaleTransX,scaleFontSize,scaleColor,scaleFontColor;scaleTransX=0.0;scaleColor=#528CFF;bgFillColor1=#F8D7D1;bgFillColor2=#FF5D3C;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;showScale=1;scaleValDuration=1.0;minScale=0;maxScale=100;smallUnitScale=2;bigUnitScale=20;strokeWidth=1;strokeColor=#528CFF;fillColor=#00000000;fontColor=#528CFF;fontSize=12;title=温度计;opacity=100;aspect=fixed;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 120, 200, '', '温度计', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_rcgauge1.png`;
        s = `shape=mxgraph.rc.mxRc_gauge1;readonly=1;igBackground=1;igStroke=1;igRound=1;rcDprop=scaleValValues;rcSprop=showScale,bgFillColor1,bgFillColor2,minScale,maxScale,smallUnitScale,bigUnitScale,scaleValDuration,scaleTransX,scaleFontSize,scaleColor,scaleFontColor;perimeterSpacing=40;scaleTransX=0.0;scaleColor=#528CFF;bgFillColor1=#F8D7D1;bgFillColor2=#FF5D3C;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;showScale=1;scaleValDuration=1.0;minScale=0;maxScale=100;smallUnitScale=2;bigUnitScale=20;strokeWidth=1;strokeColor=#528CFF;fillColor=#00000000;fontColor=#528CFF;fontSize=12;title=计量器;opacity=100;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 150, 200, '', '计量器', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_text_input.svg`;
        s = `shape=mxgraph.rc.mxRc_htmlInput;perimeterSpacing=5;showFontStyle=1;placeholderText=请输入;inputMode=display;readonly=1;rcDprop=htmlTextInputDefaultValues;rcSprop=placeholderText,fillOpacity;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=#528CFF;fontColor=#333;fontSize=12;title=文本框;fillColor=#FFFFFF;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 200, 60, '', '文本框', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_formula_calc.svg`;
        s = `shape=mxgraph.rc.mxRc_formulaCalculator;perimeterSpacing=5;showFontStyle=1;placeholderText=公式计算结果;readonly=1;rcDprop=formulaCalculatorValues;rcSprop=placeholderText,fillOpacity;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=#722ed1;fontColor=#333;fontSize=12;title=公式计算器;fillColor=#FFFFFF;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 200, 60, '', '公式计算器', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_text_area.svg`;
        s = `shape=mxgraph.rc.mxRc_htmlTextarea;perimeterSpacing=5;showFontStyle=1;placeholderText=请输入;textareaRows=4;readonly=1;rcDprop=htmlTextareaDefaultValues;rcSprop=placeholderText,textareaRows;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=#528CFF;fontColor=#333;fontSize=12;title=文本域;fillColor=#FFFFFF;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 300, 120, '', '文本域', true, '', '', mxUtils.staticImg(defaultImg), ''));

        defaultImg = `/rcscada/menu/ic_menu_htmlTable.png`;
        s = `shape=mxgraph.rc.mxRcTableView;rcDprop=tableViewListValues;rcSprop=tableBoderColor,tableHeaderBgColor,tableHeaderFontColor,tableHeaderFontSize,tableHeaderFontStyle,tableHeaderFontWeight;tableHeaderFontSize=15;tableHeaderFontStyle=normal;tableHeaderFontWeight=normal;tableHeaderFontColor=#000000;tableBoderColor=#eeeeee;tableHeaderBgColor=#DCDCDC;readonly=1;igStroke=1;igRound=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=0;strokeColor=none;fontColor=#333;fontSize=12;title=表格;fillColor=#FFFFFF;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 400, 220, '', '表格', true, '', '', mxUtils.staticImg(defaultImg), ''));

        // 脉冲控制组件 - 用于点击触发脉冲信号控制目标点位
        defaultImg = `/rcscada/menu/ic_menu_pulse_ctrl.svg`;
        s = `shape=mxgraph.rc.mxRc_pulseControl;rcDprop=pulseControlValues;rcSprop=pulseButtonText,pulseButtonBgColor,pulseBgImage,pulseButtonTextColor,pulseButtonFontSize,pulseButtonRadius;pulseHighValue=1;pulseLowValue=0;pulseDelay=2000;pulseOutputType=numeric;pulseButtonText=脉冲触发;pulseButtonBgColor=#409eff;pulseButtonTextColor=#ffffff;pulseButtonFontSize=14;pulseButtonRadius=4;readonly=1;igStroke=1;igRound=1;igBackground=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor;html=1;shadow=0;dashed=0;strokeWidth=0;strokeColor=none;fontColor=#333;fontSize=14;title=脉冲控制;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 120, 40, '', '脉冲控制', true, '', '', mxUtils.staticImg(defaultImg), ''));

        // ======================================================
        // 以下条目原属于独立子栏，现合并到「变量控制」以减少子栏数量
        // ======================================================

        // 【原「特效图元」】沸腾特效
        defaultImg = `/rcscada/menu/ic_menu_blaze.png`;
        s = `shape=mxgraph.rc.mxRc_blazeSpecialEffects;readonly=1;rcSprop=blazeColor,blazeSize,blazeLevel;blazeColor=#d7cece;blazeSize=20;blazeLevel=1;igBackground=1;igStroke=1;igRound=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;html=1;shadow=0;dashed=0;title=沸腾特效;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 150, 150, '', '沸腾特效', true, '', '', mxUtils.staticImg(defaultImg), ''));

        // 【原「文本组件」】多变量文本
        // 将默认的 align 改为 center 且 overflow 改为 fill，以便 mxGraph 在渲染 HTML 标签时，
        // 将底层 box 与 text DOM 的宽度强行撑开为单元格实际几何宽度，从而使行内的 Flex 两端对齐布局生效，数据可贴右边框对齐。
        var textMonitorS = 'shape=label;rounded=1;fillColor=rgba(0,0,255,0.3);strokeColor=none;fontColor=#FFFFFF;align=center;verticalAlign=top;spacing=10;html=1;whiteSpace=wrap;overflow=fill;rcDprop=textMonitorValues;rcSprop=fillOpacity;';
        var textMonitorContent = '回流污泥流量: 0.00 m³/h\n剩余污泥流量: 0.00 m³/h\n剩余污泥流量累计: 0.00 m³/h\n污泥泵池液位: 0.00 m';
        fns.push(this.addEntry('多变量文本', mxUtils.bind(this, function () {
            var cell = new mxCell(textMonitorContent, new mxGeometry(0, 0, 240, 150), textMonitorS);
            cell.vertex = true;
            return this.createVertexTemplateFromCells([cell], 240, 150, '多变量文本');
        }), mxUtils.staticImg('/rcscada/menu/ic_menu_multi_var_text.svg')));

        // 【原「图表组件」】趋势图 - 支持配置时间范围和设备SN从时序数据库获取历史趋势曲线
        var sTrendChart = 'shape=mxgraph.rc.mxRc_trendChart;html=1;whiteSpace=wrap;opacity=100;connectable=0;' +
            'trendTitle=趋势图;' +
            'trendTimeMode=realtime;trendTimePreset=hour_1;' +
            'trendStartTime=0;trendEndTime=0;' +
            'trendSnList=;' +
            'trendBgColor=#1a1a2e;trendBorderColor=#16213e;trendBorderRadius=8;' +
            'trendTitleColor=#ffffff;trendTextColor=#aaaaaa;trendGridColor=#2a2a4a;' +
            'trendShowLegend=1;trendShowTitle=1;trendShowTooltip=1;trendShowArea=1;' +
            'rcDprop=trendChartValues;';
        // 趋势图缩略图：自定义 HTML 函数渲染，完全控制 DOM，避免 aspect-ratio:1 强制正方形拉伸
        // 使用与「分割线」相同的自定义函数模式，用内联 SVG 绘制迷你折线图预览
        var trendChartCell = new mxCell('', new mxGeometry(0, 0, 400, 250), sTrendChart);
        trendChartCell.vertex = true;
        var trendChartBounds = new mxRectangle(0, 0, 400, 250);
        fns.push(mxUtils.bind(this, function (content) {
            // 侧边栏缩略图容器（与其他图元保持一致的尺寸和样式）
            var div = document.createElement('div');
            div.style.cssText = 'cursor:pointer;display:inline-block;background:#1a1a2e;width:calc(calc(100% - 10px) / 4);aspect-ratio:1;overflow:hidden;margin:0px 0px 2px 2px;vertical-align:top;border-radius:4px;';
            div.title = '趋势图';

            // 用内联 SVG 绘制迷你趋势折线图（深色背景，双折线）
            var svgNS = 'http://www.w3.org/2000/svg';
            var svg = document.createElementNS(svgNS, 'svg');
            svg.setAttribute('viewBox', '0 0 80 80');
            svg.style.cssText = 'width:100%;height:100%;';

            // 背景
            var bg = document.createElementNS(svgNS, 'rect');
            bg.setAttribute('width', '80'); bg.setAttribute('height', '80'); bg.setAttribute('fill', '#1a1a2e');
            svg.appendChild(bg);

            // 横向网格线
            [20, 40, 60].forEach(function(y) {
                var line = document.createElementNS(svgNS, 'line');
                line.setAttribute('x1', '8'); line.setAttribute('y1', y); line.setAttribute('x2', '76'); line.setAttribute('y2', y);
                line.setAttribute('stroke', '#2a2a4a'); line.setAttribute('stroke-width', '0.8');
                svg.appendChild(line);
            });

            // 绿色折线（高值系列）
            var greenLine = document.createElementNS(svgNS, 'polyline');
            greenLine.setAttribute('points', '8,45 22,38 36,42 50,28 64,22 76,26');
            greenLine.setAttribute('fill', 'none'); greenLine.setAttribute('stroke', '#52c41a'); greenLine.setAttribute('stroke-width', '2'); greenLine.setAttribute('stroke-linejoin', 'round');
            svg.appendChild(greenLine);

            // 蓝色折线（低值系列）
            var blueLine = document.createElementNS(svgNS, 'polyline');
            blueLine.setAttribute('points', '8,60 22,56 36,58 50,48 64,52 76,44');
            blueLine.setAttribute('fill', 'none'); blueLine.setAttribute('stroke', '#1890ff'); blueLine.setAttribute('stroke-width', '2'); blueLine.setAttribute('stroke-linejoin', 'round');
            svg.appendChild(blueLine);

            // 图例色块
            var g1 = document.createElementNS(svgNS, 'rect');
            g1.setAttribute('x', '10'); g1.setAttribute('y', '8'); g1.setAttribute('width', '8'); g1.setAttribute('height', '3'); g1.setAttribute('rx', '1.5'); g1.setAttribute('fill', '#52c41a');
            svg.appendChild(g1);
            var b1 = document.createElementNS(svgNS, 'rect');
            b1.setAttribute('x', '24'); b1.setAttribute('y', '8'); b1.setAttribute('width', '8'); b1.setAttribute('height', '3'); b1.setAttribute('rx', '1.5'); b1.setAttribute('fill', '#1890ff');
            svg.appendChild(b1);

            div.appendChild(svg);

            // 拖放处理
            var cells = [trendChartCell];
            var ds = sb.createDragSource(div,
                sb.createDropHandler(cells, true, true, trendChartBounds),
                sb.createDragPreview(400, 250), cells, trendChartBounds);
            sb.addClickHandler(div, ds, cells);

            // Tooltip（复用框架自带的 mxGraph SVG 渲染）
            if (!mxClient.IS_IOS) {
                mxEvent.addGestureListeners(div, null, mxUtils.bind(sb, function (evt) {
                    if (mxEvent.isMouseEvent(evt)) {
                        this.showTooltip(div, cells, 400, 250, '趋势图', true);
                    }
                }));
            }
            return div;
        }));

        // 【原「图表组件」】演示趋势图 - 通过MQTT topic订阅实时数据
        var sDemoTrendChart = 'shape=mxgraph.rc.mxRc_demoTrendChart;html=1;whiteSpace=wrap;opacity=100;connectable=0;' +
            'demoTitle=演示趋势图;' +
            'trendTimeMode=realtime;trendTimePreset=minute_5;' +
            'trendStartTime=0;trendEndTime=0;' +
            'demoTopicList=;' +
            'trendBgColor=#1a1a2e;trendBorderColor=#16213e;trendBorderRadius=8;' +
            'trendTitleColor=#ffffff;trendTextColor=#aaaaaa;trendGridColor=#2a2a4a;' +
            'trendShowLegend=1;trendShowTitle=1;trendShowTooltip=1;trendShowArea=1;' +
            'trendChartStyle=dark;' +
            'rcDprop=demoTrendChartValues;';
        var demoTrendChartCell = new mxCell('', new mxGeometry(0, 0, 400, 250), sDemoTrendChart);
        demoTrendChartCell.vertex = true;
        var demoTrendChartBounds = new mxRectangle(0, 0, 400, 250);
        fns.push(mxUtils.bind(this, function (content) {
            var div = document.createElement('div');
            div.style.cssText = 'cursor:pointer;display:inline-block;background:#1a1a2e;width:calc(calc(100% - 10px) / 4);aspect-ratio:1;overflow:hidden;margin:0px 0px 2px 2px;vertical-align:top;border-radius:4px;';
            div.title = '演示趋势图';

            // 用内联 SVG 绘制迷你趋势折线图（橙色和紫色折线以区分）
            var svgNS = 'http://www.w3.org/2000/svg';
            var svg = document.createElementNS(svgNS, 'svg');
            svg.setAttribute('viewBox', '0 0 80 80');
            svg.style.cssText = 'width:100%;height:100%;';

            // 背景
            var bg = document.createElementNS(svgNS, 'rect');
            bg.setAttribute('width', '80'); bg.setAttribute('height', '80'); bg.setAttribute('fill', '#1a1a2e');
            svg.appendChild(bg);

            // 横向网格线
            [20, 40, 60].forEach(function(y) {
                var line = document.createElementNS(svgNS, 'line');
                line.setAttribute('x1', '8'); line.setAttribute('y1', y); line.setAttribute('x2', '76'); line.setAttribute('y2', y);
                line.setAttribute('stroke', '#2a2a4a'); line.setAttribute('stroke-width', '0.8');
                svg.appendChild(line);
            });

            // 橙色折线
            var orangeLine = document.createElementNS(svgNS, 'polyline');
            orangeLine.setAttribute('points', '8,50 22,42 36,48 50,32 64,28 76,35');
            orangeLine.setAttribute('fill', 'none'); orangeLine.setAttribute('stroke', '#fa8c16'); orangeLine.setAttribute('stroke-width', '2'); orangeLine.setAttribute('stroke-linejoin', 'round');
            svg.appendChild(orangeLine);

            // 紫色折线
            var purpleLine = document.createElementNS(svgNS, 'polyline');
            purpleLine.setAttribute('points', '8,58 22,54 36,60 50,46 64,50 76,42');
            purpleLine.setAttribute('fill', 'none'); purpleLine.setAttribute('stroke', '#9a60b4'); purpleLine.setAttribute('stroke-width', '2'); purpleLine.setAttribute('stroke-linejoin', 'round');
            svg.appendChild(purpleLine);

            // 图例色块
            var o1 = document.createElementNS(svgNS, 'rect');
            o1.setAttribute('x', '10'); o1.setAttribute('y', '8'); o1.setAttribute('width', '8'); o1.setAttribute('height', '3'); o1.setAttribute('rx', '1.5'); o1.setAttribute('fill', '#fa8c16');
            svg.appendChild(o1);
            var p1 = document.createElementNS(svgNS, 'rect');
            p1.setAttribute('x', '24'); p1.setAttribute('y', '8'); p1.setAttribute('width', '8'); p1.setAttribute('height', '3'); p1.setAttribute('rx', '1.5'); p1.setAttribute('fill', '#9a60b4');
            svg.appendChild(p1);

            div.appendChild(svg);

            // 拖放处理
            var cells = [demoTrendChartCell];
            var ds = sb.createDragSource(div,
                sb.createDropHandler(cells, true, true, demoTrendChartBounds),
                sb.createDragPreview(400, 250), cells, demoTrendChartBounds);
            sb.addClickHandler(div, ds, cells);

            // Tooltip
            if (!mxClient.IS_IOS) {
                mxEvent.addGestureListeners(div, null, mxUtils.bind(sb, function (evt) {
                    if (mxEvent.isMouseEvent(evt)) {
                        this.showTooltip(div, cells, 400, 250, '演示趋势图', true);
                    }
                }));
            }
            return div;
        }));

        // 卡片切换趋势图 - 支持卡片标签页切换与半透明渐变面积图
        var sCardTrendChart = 'shape=mxgraph.rc.mxRc_cardTrendChart;html=1;whiteSpace=wrap;opacity=100;connectable=0;' +
            'trendTitle=进出水趋势;' +
            'trendTimeMode=realtime;trendTimePreset=hour_24;' +
            'trendBgColor=#051428;trendBorderColor=#163460;trendBorderRadius=4;' +
            'trendTitleColor=#ffffff;trendTextColor=#bfdfff;' +
            'trendShowLegend=1;trendShowTitle=1;trendShowTooltip=1;' +
            'cardTabCount=3;' +
            'cardTab1Label=实时流量;cardTab1Unit=m³/h;cardTab1Sns=;cardTab1SeriesConfig=;' +
            'cardTab2Label=NH3-N;cardTab2Unit=mg/L;cardTab2Sns=;cardTab2SeriesConfig=;' +
            'cardTab3Label=TN;cardTab3Unit=mg/L;cardTab3Sns=;cardTab3SeriesConfig=;' +
            'cardTab4Label=COD;cardTab4Unit=mg/L;cardTab4Sns=;cardTab4SeriesConfig=;' +
            'cardTab5Label=TP;cardTab5Unit=mg/L;cardTab5Sns=;cardTab5SeriesConfig=;' +
            'cardTab6Label=SS;cardTab6Unit=mg/L;cardTab6Sns=;cardTab6SeriesConfig=;' +
            'cardTab7Label=卡片7;cardTab7Unit=mg/L;cardTab7Sns=;cardTab7SeriesConfig=;' +
            'cardTab8Label=卡片8;cardTab8Unit=mg/L;cardTab8Sns=;cardTab8SeriesConfig=;' +
            'cardTab9Label=卡片9;cardTab9Unit=mg/L;cardTab9Sns=;cardTab9SeriesConfig=;' +
            'cardTab10Label=卡片10;cardTab10Unit=mg/L;cardTab10Sns=;cardTab10SeriesConfig=;' +
            'cardTab11Label=卡片11;cardTab11Unit=mg/L;cardTab11Sns=;cardTab11SeriesConfig=;' +
            'cardTab12Label=卡片12;cardTab12Unit=mg/L;cardTab12Sns=;cardTab12SeriesConfig=;' +
            'rcDprop=cardTrendChartValues;';
        var cardTrendChartCell = new mxCell('', new mxGeometry(0, 0, 600, 320), sCardTrendChart);
        cardTrendChartCell.vertex = true;
        var cardTrendChartBounds = new mxRectangle(0, 0, 600, 320);
        fns.push(mxUtils.bind(this, function (content) {
            var div = document.createElement('div');
            div.style.cssText = 'cursor:pointer;display:inline-block;background:#051428;width:calc(calc(100% - 10px) / 4);aspect-ratio:1;overflow:hidden;margin:0px 0px 2px 2px;vertical-align:top;border-radius:4px;';
            div.title = '卡片切换趋势图';

            // 用内联 SVG 绘制迷你卡片趋势折线图
            var svgNS = 'http://www.w3.org/2000/svg';
            var svg = document.createElementNS(svgNS, 'svg');
            svg.setAttribute('viewBox', '0 0 80 80');
            svg.style.cssText = 'width:100%;height:100%;';

            // 背景
            var bg = document.createElementNS(svgNS, 'rect');
            bg.setAttribute('width', '80'); bg.setAttribute('height', '80'); bg.setAttribute('fill', '#051428');
            svg.appendChild(bg);

            // 顶部的卡片 Tab 按钮
            var tab1 = document.createElementNS(svgNS, 'rect');
            tab1.setAttribute('x', '6'); tab1.setAttribute('y', '8'); tab1.setAttribute('width', '16'); tab1.setAttribute('height', '8'); tab1.setAttribute('rx', '1.5'); tab1.setAttribute('fill', 'rgba(0, 160, 233, 0.4)'); tab1.setAttribute('stroke', '#00a0e9'); tab1.setAttribute('stroke-width', '0.5');
            svg.appendChild(tab1);

            var tab2 = document.createElementNS(svgNS, 'rect');
            tab2.setAttribute('x', '24'); tab2.setAttribute('y', '8'); tab2.setAttribute('width', '16'); tab2.setAttribute('height', '8'); tab2.setAttribute('rx', '1.5'); tab2.setAttribute('fill', 'rgba(22, 52, 96, 0.6)');
            svg.appendChild(tab2);

            var tab3 = document.createElementNS(svgNS, 'rect');
            tab3.setAttribute('x', '42'); tab3.setAttribute('y', '8'); tab3.setAttribute('width', '16'); tab3.setAttribute('height', '8'); tab3.setAttribute('rx', '1.5'); tab3.setAttribute('fill', 'rgba(22, 52, 96, 0.6)');
            svg.appendChild(tab3);

            // 横向网格线
            [28, 46, 64].forEach(function(y) {
                var line = document.createElementNS(svgNS, 'line');
                line.setAttribute('x1', '6'); line.setAttribute('y1', y); line.setAttribute('x2', '74'); line.setAttribute('y2', y);
                line.setAttribute('stroke', 'rgba(22, 52, 96, 0.4)'); line.setAttribute('stroke-width', '0.8'); line.setAttribute('stroke-dasharray', '2,2');
                svg.appendChild(line);
            });

            // 蓝色折线（代表进水）
            var blueLine = document.createElementNS(svgNS, 'polyline');
            blueLine.setAttribute('points', '6,52 20,44 34,48 48,32 62,38 74,34');
            blueLine.setAttribute('fill', 'none'); blueLine.setAttribute('stroke', '#00a0e9'); blueLine.setAttribute('stroke-width', '2'); blueLine.setAttribute('stroke-linejoin', 'round');
            svg.appendChild(blueLine);

            // 青色折线（代表出水）
            var cyanLine = document.createElementNS(svgNS, 'polyline');
            cyanLine.setAttribute('points', '6,62 20,58 34,60 48,50 62,54 74,48');
            cyanLine.setAttribute('fill', 'none'); cyanLine.setAttribute('stroke', '#53f8f5'); cyanLine.setAttribute('stroke-width', '2'); cyanLine.setAttribute('stroke-linejoin', 'round');
            svg.appendChild(cyanLine);

            div.appendChild(svg);

            // 拖放处理，默认长宽设为与原污水处理项目一致的 600 x 320
            var cells = [cardTrendChartCell];
            var ds = sb.createDragSource(div,
                sb.createDropHandler(cells, true, true, cardTrendChartBounds),
                sb.createDragPreview(600, 320), cells, cardTrendChartBounds);
            sb.addClickHandler(div, ds, cells);

            // Tooltip
            if (!mxClient.IS_IOS) {
                mxEvent.addGestureListeners(div, null, mxUtils.bind(sb, function (evt) {
                    if (mxEvent.isMouseEvent(evt)) {
                        this.showTooltip(div, cells, 600, 320, '卡片切换趋势图', true);
                    }
                }));
            }
            return div;
        }));

        // ======================================================
        // 【原「控制面板-组件」】以下条目已从独立子栏合并到「变量控制」
        // ======================================================
        var sb = this;

        // 标题栏
        var sHeader = 'text;html=1;strokeColor=none;fillColor=#ffffff;align=center;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#000000;fontSize=14;fontStyle=1;opacity=100;ctrlPanel=1;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(sHeader, 280, 30, '设备名称/标题', '标题栏', null, null, '标题栏', mxUtils.staticImg('/rcscada/menu/ic_menu_title_bar.svg'), ''));

        // 状态指示灯
        var sStatus = 'shape=hexagon;perimeter=hexagonPerimeter2;whiteSpace=wrap;html=1;fixedSize=1;erchenchiType=statusIndicator;rcDprop=erchenchiStatusValues;fillColor=none;strokeColor=#ff4d4f;fontColor=#ff4d4f;strokeWidth=2;fontSize=12;fontStyle=1;opacity=100;ctrlPanel=1;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(sStatus, 60, 50, 'STOP', '状态指示灯', null, null, '状态指示灯'));

        // 操作按钮 - 自定义shape，支持右侧面板配置和正则绑定
        defaultImg = `/rcscada/menu/ic_menu_action_btn.svg`;
        s = `shape=mxgraph.rc.mxRc_buttonControl;rcDprop=buttonControlValues;rcSprop=btnText,btnBgColor,btnBgImage,btnTextColor,btnFontSize,btnRadius;btnCommandValue=1;btnOutputType=numeric;btnText=操作按钮;btnBgColor=#007bff;btnTextColor=#ffffff;btnFontSize=12;btnRadius=10;readonly=1;igStroke=1;igRound=1;igBackground=1;igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor;html=1;shadow=0;dashed=0;strokeWidth=0;strokeColor=none;fontColor=#333;fontSize=12;title=操作按钮;fillColor=none;ctrlPanel=1;connectable=0;regexField=;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 32, '', '操作按钮', true, '', '', mxUtils.staticImg(defaultImg), ''));

        // 文本标签：用于控制面板中显示参数名称的纯文字标签，无边框无背景
        var sCtrlLabel = 'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#ffffff;fontSize=12;opacity=100;ctrlPanel=1;connectable=0;';
        // 文本标签缩略图：自定义 HTML 函数，在深色背景中绘制左对齐白色文字，直观还原控制面板内的实际效果
        var textLabelCell = new mxCell('参数名称', new mxGeometry(0, 0, 100, 20), sCtrlLabel);
        textLabelCell.vertex = true;
        var textLabelBounds = new mxRectangle(0, 0, 100, 20);
        fns.push(mxUtils.bind(this, function (content) {
            var div = document.createElement('div');
            div.style.cssText = 'cursor:pointer;display:inline-block;background:#0a1a3c;width:calc(calc(100% - 10px) / 4);aspect-ratio:1;overflow:hidden;margin:0px 0px 2px 2px;vertical-align:top;border-radius:2px;box-sizing:border-box;';
            div.title = '文本标签';

            // 简洁的文字预览：白色文字左对齐，还原控制面板内的真实效果
            var label = document.createElement('span');
            label.innerText = '参数名称';
            label.style.cssText = 'color:#ffffff;font-size:10px;font-family:Arial,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;display:block;text-align:left;padding:40% 0 0 6px;';
            div.appendChild(label);

            // 拖放处理
            var cells = [textLabelCell];
            var ds = sb.createDragSource(div,
                sb.createDropHandler(cells, true, true, textLabelBounds),
                sb.createDragPreview(100, 20), cells, textLabelBounds);
            sb.addClickHandler(div, ds, cells);

            // Tooltip
            if (!mxClient.IS_IOS) {
                mxEvent.addGestureListeners(div, null, mxUtils.bind(sb, function (evt) {
                    if (mxEvent.isMouseEvent(evt)) {
                        this.showTooltip(div, cells, 100, 20, '文本标签', true);
                    }
                }));
            }
            return div;
        }));

        // 数据显示
        var sData = 'shape=rectangle;html=1;whiteSpace=wrap;rounded=1;strokeColor=#409EFF;fillColor=#1e4b9e;fontColor=#FFFF00;fontSize=14;fontStyle=1;align=center;verticalAlign=middle;opacity=100;ctrlPanel=1;connectable=0;erchenchiType=dataDisplay;dataTitle=数据显示;dataTitleFontColor=#ffffff;dataValueFontColor=#FFFF00;rcDprop=erchenchiDataValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sData, 160, 28, '0.00', '数据显示', null, null, '数据显示', mxUtils.staticImg('/rcscada/menu/ic_menu_data_display.svg'), ''));

        // 数据详情（点击展开）
        var sDetail = 'shape=rectangle;html=1;whiteSpace=wrap;rounded=1;strokeColor=#409EFF;fillColor=#1e4b9e;fontColor=#FFFF00;fontSize=14;fontStyle=1;align=center;verticalAlign=middle;opacity=100;ctrlPanel=1;connectable=0;erchenchiType=dataDetailDisplay;dataTitle=数据详情;dataTitleFontColor=#ffffff;dataValueFontColor=#FFFF00;rcDprop=erchenchiDataValues;cursor=pointer;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sDetail, 160, 28, '0.00', '数据详情', null, null, '数据详情（点击展开）', mxUtils.staticImg('/rcscada/menu/ic_menu_data_detail.svg'), ''));

        // 正则数据详情（点击展开搜索匹配点位）
        var sRegexDetail = 'shape=rectangle;html=1;whiteSpace=wrap;rounded=1;strokeColor=#409EFF;fillColor=#1e4b9e;fontColor=#FFFF00;fontSize=14;fontStyle=1;align=center;verticalAlign=middle;opacity=100;ctrlPanel=1;connectable=0;erchenchiType=regexDataDetailDisplay;dataTitle=正则数据详情;dataTitleFontColor=#ffffff;dataValueFontColor=#FFFF00;rcDprop=regexDataDetailPanelValues;cursor=pointer;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sRegexDetail, 160, 28, '0.00', '正则数据详情', null, null, '正则数据详情（正则搜索点位）', mxUtils.staticImg('/rcscada/menu/ic_menu_data_detail.svg'), ''));

        // 信息栏
        var sInfo = 'text;html=1;strokeColor=none;fillColor=#1e4b9e;align=left;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#ffffff;fontSize=12;spacingLeft=10;opacity=100;ctrlPanel=1;connectable=0;erchenchiType=infoBar;';
        fns.push(sb.createVertexTemplateEntry(sInfo, 280, 24, '${snSerial} ${deviceName}', '信息栏', null, null, '信息栏', mxUtils.staticImg('/rcscada/menu/ic_menu_info_bar.svg'), ''));

        // 进度滑块
        var sSlider = 'shape=mxgraph.rc.mxRc_progressSlider;whiteSpace=wrap;html=1;fillColor=#FF8800;strokeColor=none;trackColor=#505050;thumbColor=#FF9900;fontColor=#CCCCCC;sliderMin=0;sliderMax=100;sliderValue=37;showThumb=1;opacity=100;ctrlPanel=1;connectable=0;rcDprop=progressSliderValues;sliderTextMode=value;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sSlider, 220, 40, '', '进度滑块', null, null, '进度滑块', mxUtils.staticImg('/rcscada/menu/ic_menu_slider.svg'), ''));

        // 圆形指示灯
        var sIndicatorCircle = 'ellipse;whiteSpace=wrap;html=1;aspect=fixed;fillColor=#52c41a;strokeColor=#ffffff;strokeWidth=1;align=center;verticalAlign=middle;fontColor=#ffffff;fontSize=12;opacity=100;ctrlPanel=1;connectable=0;erchenchiType=statusIndicator;rcDprop=erchenchiStatusValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sIndicatorCircle, 50, 50, 'RUN', '圆形指示灯', null, null, '圆形指示灯'));

        // 开关切换器（UI 模拟型）
        var sSwitchStyle = 'rounded=1;whiteSpace=wrap;html=1;arcSize=50;fillColor=#2d8cf0;strokeColor=#2d8cf0;strokeWidth=1;opacity=100;ctrlPanel=1;connectable=0;fontColor=#ffffff;fontSize=10;align=left;spacingLeft=5;rcDprop=openCloseValues;regexField=;';
        var switchCellInner = new mxCell('ON', new mxGeometry(0, 0, 50, 24), sSwitchStyle);
        switchCellInner.vertex = true;
        var switchKnobInner = new mxCell('', new mxGeometry(1, 0, 20, 20), 'ellipse;whiteSpace=wrap;html=1;aspect=fixed;fillColor=#ffffff;strokeColor=none;connectable=0;shadow=1;part=1;selectable=0;movable=0;resizable=0;');
        switchKnobInner.vertex = true;
        switchKnobInner.geometry.relative = true;
        switchKnobInner.geometry.offset = new mxPoint(-22, 2);
        switchCellInner.insert(switchKnobInner);
        fns.push(sb.addEntry('开关切换', function () {
            return sb.createVertexTemplateFromCells([switchCellInner], 50, 24, '开关切换');
        }));

        // 参数设定行（Label + Input + Unit 组合）
        var sSettingRow = 'html=1;ctrlPanel=1;connectable=0;rcDprop=singleDataBindValues;fillColor=none;strokeColor=#000000;pointerEvents=1;container=1;movable=1;rounded=0;opacity=100;regexField=;';
        var settingCellInner = new mxCell('', new mxGeometry(0, 0, 260, 30), sSettingRow);
        settingCellInner.vertex = true;
        var labelPartInner = new mxCell('设定压力', new mxGeometry(0, 0, 100, 30), 'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#FFFF00;fontSize=12;connectable=0;part=1;selectable=1;');
        labelPartInner.vertex = true;
        var inputPartInner = new mxCell('0.50', new mxGeometry(100, 2, 120, 26), 'shape=mxgraph.rc.mxRc_htmlInput;rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#d9d9d9;fontColor=#333333;fontSize=12;align=center;connectable=0;part=1;selectable=1;childType=inputPart;editable=0;');
        inputPartInner.vertex = true;
        var unitPartInner = new mxCell('MPa', new mxGeometry(225, 0, 35, 30), 'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#FFFF00;fontSize=12;connectable=0;part=1;selectable=1;');
        unitPartInner.vertex = true;
        settingCellInner.insert(labelPartInner);
        settingCellInner.insert(inputPartInner);
        settingCellInner.insert(unitPartInner);
        fns.push(sb.addEntry('参数设定行', function () {
            return sb.createVertexTemplateFromCells([settingCellInner], 260, 30, '参数设定行');
        }, mxUtils.staticImg('/rcscada/menu/ic_menu_param_row.svg')));

        // 半圆仪表盘
        var sGauge = 'shape=mxgraph.rc.mxRc_gauge;html=1;whiteSpace=wrap;opacity=100;ctrlPanel=1;connectable=0;' +
            'gaugeMin=0;gaugeMax=100;gaugeValue=50;gaugeValueMode=raw;dialColor=#2d3436;scaleColor=#636e72;pointerColor=#e74c3c;' +
            'normalColor=#27ae60;warningColor=#f39c12;dangerColor=#e74c3c;warningThreshold=70;dangerThreshold=90;gaugeAlarmMode=high;' +
            'lowDangerThreshold=10;lowWarningThreshold=30;highWarningThreshold=70;highDangerThreshold=90;' +
            'showValue=1;gaugeUnit=m/s;gaugeTitle=;fontSize=14;fontColor=#ffffff;rcDprop=gaugeValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sGauge, 200, 120, '', '半圆仪表盘', null, null, '半圆仪表盘 Gauge'));

        // 圆形迷你仪表盘
        var sMiniGauge = 'shape=mxgraph.rc.mxRc_miniGauge;html=1;whiteSpace=wrap;opacity=100;ctrlPanel=1;connectable=0;' +
            'gaugeMin=0;gaugeMax=100;gaugeValue=50;gaugeUnit=;' +
            'ringColor=#1e90ff;innerColor=#0d1b3e;tickColor=#7ab5ff;pointerColor=#ff6b00;dotColor=#1e90ff;' +
            'showMinMax=1;showValue=1;fontSize=10;fontColor=#00eeff;' +
            'rcDprop=gaugeValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sMiniGauge, 100, 100, '', '圆形迷你仪表盘', null, null, '圆形迷你仪表盘 MiniGauge'));

        // 百分比圆环
        var sPercentageRing = 'shape=mxgraph.rc.mxRc_percentageRing;html=1;whiteSpace=wrap;opacity=100;ctrlPanel=1;connectable=0;' +
            'gaugeMin=0;gaugeMax=100;gaugeValue=58.34;gaugeUnit=%;gaugeValueMode=percent;' +
            'ringColor=#53f8f5;bgColor=#163460;innerColor=none;' +
            'showValue=1;fontSize=14;fontColor=#53f8f5;' +
            'rcDprop=gaugeValues;rcSprop=gaugeMin,gaugeMax,gaugeValueMode;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sPercentageRing, 100, 100, '', '百分比圆环', null, null, '百分比圆环'));

        // 旋钮组件
        var sKnob = 'shape=mxgraph.rc.mxRc_panelKnob;html=1;whiteSpace=wrap;opacity=100;ctrlPanel=1;connectable=0;' +
            'knobMin=0;knobMax=100;knobValue=65;knobUnit=%;knobLabel=旋钮;' +
            'knobBgColor=#17345c;knobTrackColor=#35567a;knobActiveColor=#409eff;knobPointerColor=#ffffff;knobTextColor=#ffffff;knobBorderColor=#6c93bf;' +
            'rcDprop=knobValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sKnob, 140, 140, '', '旋钮组件', null, null, '旋钮组件'));

        // 步进微调器
        var sStepper = 'shape=mxgraph.rc.mxRc_stepAdjuster;html=1;whiteSpace=wrap;opacity=100;ctrlPanel=1;connectable=0;' +
            'stepperMin=0;stepperMax=100;stepperStep=1;stepperValue=10;stepperUnit=;stepperLabel=步进微调;' +
            'stepperBgColor=#0f2b5b;stepperBorderColor=#409eff;stepperButtonBgColor=#1890ff;stepperButtonTextColor=#ffffff;stepperValueBgColor=#102c61;stepperValueTextColor=#ffffff;' +
            'rcDprop=stepperValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sStepper, 220, 60, '', '步进微调器', null, null, '步进微调器'));

        // ======================================================
        // 七段数码管 - 工业风格数字显示器组件
        // 支持绑定虚拟变量，以数码管外形显示数值读数
        // 可自定义：数码管位数(digitCount)、小数精度(decimalPrecision)
        //         点亮颜色(digitOnColor)、熄灭颜色(digitOffColor)
        //         背景色(displayBgColor)、段宽比例(segmentWidth) 等
        // ======================================================
        var sSevenSeg = 'shape=mxgraph.rc.mxRc_sevenSegmentDisplay;html=1;whiteSpace=wrap;opacity=100;ctrlPanel=1;connectable=0;' +
            'readonly=1;igBackground=1;igStroke=1;igRound=1;' +
            'rcSprop=digitCount,decimalPrecision,showLeadingZeros,digitOnColor,digitOffColor,dotOnColor,digitBgColor,displayBgColor,borderColor,digitGap,segmentWidth;' +
            'igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;' +
            'digitCount=6;decimalPrecision=2;showLeadingZeros=0;' +
            'digitOnColor=#ff2200;digitOffColor=#330500;dotOnColor=#ff2200;' +
            'digitBgColor=#1a1a1a;displayBgColor=#0c0c0c;borderColor=#333333;' +
            'digitGap=4;segmentWidth=0.15;' +
            'displayValue=8888.88;title=七段数码管;' +
            'rcDprop=sevenSegmentValues;regexField=;';
        // 七段数码管缩略图：自定义 HTML 函数渲染，用内联 SVG 绘制迷你数码管预览
        var sevenSegCell = new mxCell('', new mxGeometry(0, 0, 280, 90), sSevenSeg);
        sevenSegCell.vertex = true;
        var sevenSegBounds = new mxRectangle(0, 0, 280, 90);
        fns.push(mxUtils.bind(this, function (content) {
            var div = document.createElement('div');
            div.style.cssText = 'cursor:pointer;display:inline-block;background:#0c0c0c;width:calc(calc(100% - 10px) / 4);aspect-ratio:1;overflow:hidden;margin:0px 0px 2px 2px;vertical-align:top;border-radius:4px;border:1px solid #333;box-sizing:border-box;';
            div.title = '七段数码管';

            // 概念化图标：简化数码管 "8" 字形 + 暗淡的关闭段
            var svgNS = 'http://www.w3.org/2000/svg';
            var svg = document.createElementNS(svgNS, 'svg');
            svg.setAttribute('viewBox', '0 0 80 80');
            svg.style.cssText = 'width:100%;height:100%;';

            var bg = document.createElementNS(svgNS, 'rect');
            bg.setAttribute('width', '80'); bg.setAttribute('height', '80'); bg.setAttribute('fill', '#0c0c0c');
            svg.appendChild(bg);

            // 外框
            var frame = document.createElementNS(svgNS, 'rect');
            frame.setAttribute('x', '6'); frame.setAttribute('y', '10');
            frame.setAttribute('width', '68'); frame.setAttribute('height', '60');
            frame.setAttribute('rx', '4'); frame.setAttribute('fill', '#111');
            frame.setAttribute('stroke', '#333'); frame.setAttribute('stroke-width', '1.5');
            svg.appendChild(frame);

            // 绘制两个 "8" 数码管
            var onColor = '#ff2200';
            var offColor = '#330500';
            var sw = 3.5;

            // 辅助：绘制水平段（六边形）
            var hSeg = function(x, y, w) {
                var el = document.createElementNS(svgNS, 'polygon');
                el.setAttribute('points',
                    (x+sw)+','+y+' '+(x+w-sw)+','+y+' '+(x+w)+','+(y+sw/2)+' '+(x+w-sw)+','+(y+sw)+' '+(x+sw)+','+(y+sw)+' '+x+','+(y+sw/2));
                return el;
            };
            // 辅助：绘制垂直段（六边形）
            var vSeg = function(x, y, h) {
                var el = document.createElementNS(svgNS, 'polygon');
                el.setAttribute('points',
                    (x+sw/2)+','+y+' '+(x+sw)+','+(y+sw)+' '+(x+sw)+','+(y+h-sw)+' '+(x+sw/2)+','+(y+h)+' '+x+','+(y+h-sw)+' '+x+','+(y+sw));
                return el;
            };

            // 绘制单个 "8" 的七段
            var drawEight = function(cx, cy, dw, dh) {
                var halfH = dh / 2;
                // a - 顶部
                var a = hSeg(cx, cy, dw); a.setAttribute('fill', onColor); svg.appendChild(a);
                // b - 右上
                var b = vSeg(cx + dw - sw, cy, halfH); b.setAttribute('fill', onColor); svg.appendChild(b);
                // c - 右下
                var c = vSeg(cx + dw - sw, cy + halfH, halfH); c.setAttribute('fill', onColor); svg.appendChild(c);
                // d - 底部
                var d = hSeg(cx, cy + dh - sw, dw); d.setAttribute('fill', onColor); svg.appendChild(d);
                // e - 左下
                var e = vSeg(cx, cy + halfH, halfH); e.setAttribute('fill', onColor); svg.appendChild(e);
                // f - 左上
                var f = vSeg(cx, cy, halfH); f.setAttribute('fill', onColor); svg.appendChild(f);
                // g - 中间
                var g = hSeg(cx, cy + halfH - sw/2, dw); g.setAttribute('fill', onColor); svg.appendChild(g);
            };

            drawEight(14, 18, 20, 42);
            drawEight(42, 18, 20, 42);

            // 小数点
            var dot = document.createElementNS(svgNS, 'circle');
            dot.setAttribute('cx', '66'); dot.setAttribute('cy', '56');
            dot.setAttribute('r', '2.5'); dot.setAttribute('fill', onColor);
            svg.appendChild(dot);

            div.appendChild(svg);

            // 拖放处理
            var cells = [sevenSegCell];
            var ds = sb.createDragSource(div,
                sb.createDropHandler(cells, true, true, sevenSegBounds),
                sb.createDragPreview(280, 60), cells, sevenSegBounds);
            sb.addClickHandler(div, ds, cells);

            if (!mxClient.IS_IOS) {
                mxEvent.addGestureListeners(div, null, mxUtils.bind(sb, function (evt) {
                    if (mxEvent.isMouseEvent(evt)) {
                        this.showTooltip(div, cells, 280, 60, '七段数码管', true);
                    }
                }));
            }
            return div;
        }));

        var s3dSeg = 'shape=mxgraph.rc.mxRc_3dSevenSegmentDisplay;html=1;whiteSpace=wrap;opacity=100;ctrlPanel=1;connectable=0;' +
            'readonly=1;igBackground=1;igStroke=1;igRound=1;' +
            'rcSprop=digitCount,decimalPrecision,dotOnColor,digitGap;' +
            'igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;' +
            'digitCount=3;decimalPrecision=1;' +
            'dotOnColor=#ff2200;' +
            'digitGap=0.2;' +
            'displayValue=88.8;title=三维数码管;' +
            'rcDprop=sevenSegmentValues;regexField=;';
        
        var threeSegCell = new mxCell('', new mxGeometry(0, 0, 300, 150), s3dSeg);
        threeSegCell.vertex = true;
        var threeSegBounds = new mxRectangle(0, 0, 300, 150);

        fns.push(mxUtils.bind(this, function (content) {
            var div = document.createElement('div');
            // 修改为 display:inline-flex 使其与二维数码管排在同一行
            div.style.cssText = 'cursor:pointer;display:inline-flex;background:#0c0c0c;width:calc(calc(100% - 10px) / 4);aspect-ratio:1;overflow:hidden;margin:0px 0px 2px 2px;vertical-align:top;border-radius:4px;border:1px solid #333;box-sizing:border-box;align-items:center;justify-content:center;';
            div.title = '三维七段数码管';

            // 重新渲染缩略图：使用 SVG 绘制带有伪 3D 透视效果的数码管，替换原先发黑无法看清的 Three.js 渲染
            var svgNS = 'http://www.w3.org/2000/svg';
            var svg = document.createElementNS(svgNS, 'svg');
            svg.setAttribute('viewBox', '0 0 80 80');
            svg.style.cssText = 'width:100%;height:100%;';

            var bg = document.createElementNS(svgNS, 'rect');
            bg.setAttribute('width', '80'); bg.setAttribute('height', '80'); bg.setAttribute('fill', '#0c0c0c');
            svg.appendChild(bg);

            // 3D 透视组
            var group = document.createElementNS(svgNS, 'g');
            // 倾斜和缩放产生简单的轴测/伪 3D 效果
            group.setAttribute('transform', 'translate(8, 20) scale(1, 0.85) skewX(-20)');

            // 底座厚度
            var plateShadow = document.createElementNS(svgNS, 'rect');
            plateShadow.setAttribute('x', '-2'); plateShadow.setAttribute('y', '-2');
            plateShadow.setAttribute('width', '82'); plateShadow.setAttribute('height', '52');
            plateShadow.setAttribute('rx', '4'); plateShadow.setAttribute('fill', '#050505');
            group.appendChild(plateShadow);

            var plate = document.createElementNS(svgNS, 'rect');
            plate.setAttribute('x', '0'); plate.setAttribute('y', '0');
            plate.setAttribute('width', '80'); plate.setAttribute('height', '50');
            plate.setAttribute('rx', '4'); plate.setAttribute('fill', '#1a1a1a');
            plate.setAttribute('stroke', '#333'); plate.setAttribute('stroke-width', '1.5');
            group.appendChild(plate);

            var onColor = '#ff2200';
            var sw = 3;

            var hSeg = function(x, y, w) {
                var el = document.createElementNS(svgNS, 'polygon');
                el.setAttribute('points', (x+sw)+','+y+' '+(x+w-sw)+','+y+' '+(x+w)+','+(y+sw/2)+' '+(x+w-sw)+','+(y+sw)+' '+(x+sw)+','+(y+sw)+' '+x+','+(y+sw/2));
                return el;
            };
            var vSeg = function(x, y, h) {
                var el = document.createElementNS(svgNS, 'polygon');
                el.setAttribute('points', (x+sw/2)+','+y+' '+(x+sw)+','+(y+sw)+' '+(x+sw)+','+(y+h-sw)+' '+(x+sw/2)+','+(y+h)+' '+x+','+(y+h-sw)+' '+x+','+(y+sw));
                return el;
            };

            var drawEight = function(cx, cy, dw, dh) {
                var halfH = dh / 2;
                var a = hSeg(cx, cy, dw); a.setAttribute('fill', onColor); group.appendChild(a);
                var b = vSeg(cx + dw - sw, cy, halfH); b.setAttribute('fill', onColor); group.appendChild(b);
                var c = vSeg(cx + dw - sw, cy + halfH, halfH); c.setAttribute('fill', onColor); group.appendChild(c);
                var d = hSeg(cx, cy + dh - sw, dw); d.setAttribute('fill', onColor); group.appendChild(d);
                var e = vSeg(cx, cy + halfH, halfH); e.setAttribute('fill', onColor); group.appendChild(e);
                var f = vSeg(cx, cy, halfH); f.setAttribute('fill', onColor); group.appendChild(f);
                var g = hSeg(cx, cy + halfH - sw/2, dw); g.setAttribute('fill', onColor); group.appendChild(g);
            };

            // 画三个 "8" (由于 digitCount=3)
            drawEight(6, 6, 18, 38);
            drawEight(30, 6, 18, 38);
            drawEight(54, 6, 18, 38);

            // 小数点 (88.8)
            var dot = document.createElementNS(svgNS, 'circle');
            dot.setAttribute('cx', '51'); dot.setAttribute('cy', '42');
            dot.setAttribute('r', '2.5'); dot.setAttribute('fill', onColor);
            group.appendChild(dot);

            svg.appendChild(group);
            div.appendChild(svg);

            // 生成预览用的 SVG Data URL（用于 hover tooltip，因为 Three.js 组件无法被 mxGraph SVG 引擎渲染）
            var tooltipSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 150">'
                + '<rect width="300" height="150" fill="#0c0c0c" rx="8"/>'
                + '<rect x="10" y="10" width="280" height="130" fill="#1a1a1a" rx="6" stroke="#333" stroke-width="2"/>';
            // 3 个大号 "8" + 小数点
            var tOnColor = '#ff2200';
            var tSw = 6;
            var tDigits = [
                { x: 25, y: 20 },   // digit 1
                { x: 115, y: 20 },  // digit 2
                { x: 205, y: 20 },  // digit 3
            ];
            for (var di = 0; di < tDigits.length; di++) {
                var dx = tDigits[di].x, dy = tDigits[di].y, dw = 65, dh = 110;
                var halfH = dh / 2;
                // a - top
                tooltipSvg += '<polygon points="' + (dx+tSw)+','+dy+' '+(dx+dw-tSw)+','+dy+' '+(dx+dw)+','+(dy+tSw/2)+' '+(dx+dw-tSw)+','+(dy+tSw)+' '+(dx+tSw)+','+(dy+tSw)+' '+dx+','+(dy+tSw/2)+'" fill="'+tOnColor+'"/>';
                // b - top right
                tooltipSvg += '<polygon points="'+(dx+dw-tSw/2)+','+dy+' '+(dx+dw)+','+(dy+tSw)+' '+(dx+dw)+','+(dy+halfH-tSw)+' '+(dx+dw-tSw/2)+','+(dy+halfH)+' '+(dx+dw-tSw)+','+(dy+halfH-tSw)+' '+(dx+dw-tSw)+','+(dy+tSw)+'" fill="'+tOnColor+'"/>';
                // c - bottom right
                tooltipSvg += '<polygon points="'+(dx+dw-tSw/2)+','+(dy+halfH)+' '+(dx+dw)+','+(dy+halfH+tSw)+' '+(dx+dw)+','+(dy+dh-tSw)+' '+(dx+dw-tSw/2)+','+(dy+dh)+' '+(dx+dw-tSw)+','+(dy+dh-tSw)+' '+(dx+dw-tSw)+','+(dy+halfH+tSw)+'" fill="'+tOnColor+'"/>';
                // d - bottom
                tooltipSvg += '<polygon points="'+(dx+tSw)+','+(dy+dh-tSw)+' '+(dx+dw-tSw)+','+(dy+dh-tSw)+' '+(dx+dw)+','+(dy+dh-tSw/2)+' '+(dx+dw-tSw)+','+(dy+dh)+' '+(dx+tSw)+','+(dy+dh)+' '+dx+','+(dy+dh-tSw/2)+'" fill="'+tOnColor+'"/>';
                // e - bottom left
                tooltipSvg += '<polygon points="'+(dx+tSw/2)+','+(dy+halfH)+' '+(dx+tSw)+','+(dy+halfH+tSw)+' '+(dx+tSw)+','+(dy+dh-tSw)+' '+(dx+tSw/2)+','+(dy+dh)+' '+dx+','+(dy+dh-tSw)+' '+dx+','+(dy+halfH+tSw)+'" fill="'+tOnColor+'"/>';
                // f - top left
                tooltipSvg += '<polygon points="'+(dx+tSw/2)+','+dy+' '+(dx+tSw)+','+(dy+tSw)+' '+(dx+tSw)+','+(dy+halfH-tSw)+' '+(dx+tSw/2)+','+(dy+halfH)+' '+dx+','+(dy+halfH-tSw)+' '+dx+','+(dy+tSw)+'" fill="'+tOnColor+'"/>';
                // g - middle
                tooltipSvg += '<polygon points="'+(dx+tSw)+','+(dy+halfH-tSw/2)+' '+(dx+dw-tSw)+','+(dy+halfH-tSw/2)+' '+(dx+dw)+','+(dy+halfH)+' '+(dx+dw-tSw)+','+(dy+halfH+tSw/2)+' '+(dx+tSw)+','+(dy+halfH+tSw/2)+' '+dx+','+(dy+halfH)+'" fill="'+tOnColor+'"/>';
            }
            // 小数点
            tooltipSvg += '<circle cx="195" cy="125" r="5" fill="'+tOnColor+'"/>';
            tooltipSvg += '</svg>';
            var thumbDataUrl = 'data:image/svg+xml;base64,' + btoa(tooltipSvg);

            var cells = [threeSegCell];
            var ds = sb.createDragSource(div,
                sb.createDropHandler(cells, true, true, threeSegBounds),
                sb.createDragPreview(300, 150), cells, threeSegBounds);
            sb.addClickHandler(div, ds, cells);

            if (!mxClient.IS_IOS) {
                mxEvent.addGestureListeners(div, null, mxUtils.bind(sb, function (evt) {
                    if (mxEvent.isMouseEvent(evt)) {
                        // 传入 thumbDataUrl 作为第7个参数，替代 mxGraph 无法渲染的 Three.js 组件预览
                        this.showTooltip(div, cells, 300, 150, '三维七段数码管', true, thumbDataUrl);
                    }
                }));
            }
            return div;
        }));

        // 轮播窗口组件 - 支持图片和组态页面轮播
        defaultImg = `/rcscada/menu/ic_menu_carousel.svg`;
        s = `shape=mxgraph.rc.mxRc_carouselWindow;readonly=1;igBackground=1;igStroke=1;igRound=1;`
            + `rcSprop=carouselPages,carouselInterval,carouselAutoPlay,carouselShowArrows,carouselShowDots;`
            + `carouselPages=[];carouselInterval=5000;carouselAutoPlay=1;carouselShowArrows=1;carouselShowDots=1;`
            + `html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=#409eff;fillColor=#f0f0f0;`
            + `title=轮播窗口;opacity=100;verticalLabelPosition=bottom;verticalAlign=top;`;
        fns.push(this.createVertexTemplateEntry(s, 400, 300, '', '轮播窗口', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_stateSwitch', '变量控制', null == expand || expand, fns);
    };


    Sidebar.prototype.add3D = function (expand) {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_htmlTable.png`;

        // 3D 模型组件 — 完整属性
        var s3d = 'shape=mxgraph.rc.mxRc_threeModel;'
            + 'modelUrl=/assets/models/hospital-building-cutaway-with-characters.glb;'
            + 'modelScale=0.3;'
            + 'autoRotate=0;'
            + 'autoRotateSpeed=2;'
            + 'threeBgColor=#f0f0f0;'
            + 'cameraPosition=5,5,5;'
            + 'showGrid=0;'
            + 'wireframe=0;'
            + 'interactive=1;'
            + 'rcDprop=threeDataValues;'
            + 'rcSprop=modelUrl,modelScale,autoRotate,autoRotateSpeed,threeBgColor,cameraPosition,showGrid,wireframe,interactive;'
            + 'igDprop=commonRotateAnim,commonTwinkleAnim,commonStrokeColor,commonFontColor,singleClickEvent,doubleClickEvent;'
            + 'html=1;shadow=0;dashed=0;strokeWidth=0;strokeColor=none;'
            + 'fontColor=#333;fontSize=12;title=3D模型;'
            + 'fillColor=#FFFFFF;'
            + 'igStroke=1;igRound=1;'
            + mxConstants.STYLE_VERTICAL_LABEL_POSITION + '=bottom;'
            + mxConstants.STYLE_VERTICAL_ALIGN + '=top;';
        fns.push(this.createVertexTemplateEntry(s3d, 500, 400, '', '3D模型', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_3d', '3D', null == expand || expand, fns);
    }


    Sidebar.prototype.addCustomControlSwitchPalette = function () {
        const fns = [];
        let closeImg = `/rcscada/images/usr/switch/1.svg`;
        let openImg = `/rcscada/images/usr/switch/2.svg`;
        let s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关1;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关1', true, '', '', mxUtils.staticImg(closeImg), ''));

        closeImg = `/rcscada/images/usr/switch/3.svg`;
        openImg = `/rcscada/images/usr/switch/4.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关2;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关2', true, '', '', mxUtils.staticImg(closeImg), ''));
        closeImg = `/rcscada/images/usr/switch/6.svg`;
        openImg = `/rcscada/images/usr/switch/5.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关3;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关3', true, '', '', mxUtils.staticImg(closeImg), ''));
        closeImg = `/rcscada/images/usr/switch/8.svg`;
        openImg = `/rcscada/images/usr/switch/7.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关4;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关4', true, '', '', mxUtils.staticImg(closeImg), ''));
        closeImg = `/rcscada/images/usr/switch/20.svg`;
        openImg = `/rcscada/images/usr/switch/9.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关5;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关5', true, '', '', mxUtils.staticImg(closeImg), ''));
        closeImg = `/rcscada/images/usr/switch/19.svg`;
        openImg = `/rcscada/images/usr/switch/10.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关6;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关6', true, '', '', mxUtils.staticImg(closeImg), ''));
        closeImg = `/rcscada/images/usr/switch/11.svg`;
        openImg = `/rcscada/images/usr/switch/12.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关7;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关7', true, '', '', mxUtils.staticImg(closeImg), ''));
        closeImg = `/rcscada/images/usr/switch/13.svg`;
        openImg = `/rcscada/images/usr/switch/14.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关8;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关8', true, '', '', mxUtils.staticImg(closeImg), ''));
        closeImg = `/rcscada/images/usr/switch/16.svg`;
        openImg = `/rcscada/images/usr/switch/15.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关9;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关9', true, '', '', mxUtils.staticImg(closeImg), ''));
        closeImg = `/rcscada/images/usr/switch/18.svg`;
        openImg = `/rcscada/images/usr/switch/17.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关10;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关10', true, '', '', mxUtils.staticImg(closeImg), ''));
        closeImg = `/rcscada/images/usr/switch/21.svg`;
        openImg = `/rcscada/images/usr/switch/22.svg`;
        s = `shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;openStateImg=${openImg};closeStateImg=${closeImg};html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;stateValue=0;title=控制开关11;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 80, 80, '', '控制开关11', true, '', '', mxUtils.staticImg(closeImg), ''));
        this.addPaletteFunctions('mxRc_stateSwitch', '控制开关', false, fns);
    };


    Sidebar.prototype.addDatavBorderboxPalette = function (expand, type) {
        const fns = [];
        // style, width, height, value, title, showLabel, showTitle, tags, thumbImg, className
        for (let i = 1; i < 14; i++) {
            let imgUrl = mxUtils.staticImg(`/rcscada/menu/ic_menu_dv_border${i}.svg`);
            let s2 = `shape=mxgraph.rc.datavdvBorderBox;varvalue=${i};readonly=1;html=1;shadow=0;dashed=0;strokeWidth=0;title=dv-border-Box-1;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
            fns.push(this.createVertexTemplateEntry(s2, 300, 165, this.createCustomerNode('dv-border-box' + i, {}), '边框' + i, null, true, '', imgUrl, 'usr-thumb-small usr-dvBorderBox'));
            /*if (i == 4 || i == 5 || i == 8) {
                s2 += 'reverse=1';
                fns.push(this.createVertexTemplateEntry(s2, 150, 80, this.createCustomerNode('dv-border-box-reverse' + i, {}), '边框' + i + '(反)', null, true, '', imgUrl, 'usr-thumb-small usr-dvBorderBox'));
            }*/
        }
        this.addPaletteFunctions('datavBorderBox', '边框', null == expand || expand, fns, 1);
    };
    Sidebar.prototype.addDatavDecorationPalette = function (expand, type) {
        const fns = [];
        // style, width, height, value, title, showLabel, showTitle, tags, thumbImg, className
        // let imgUrl = mxUtils.staticImg(`/rcscada/datav/borderbox_default.svg`);
        for (let i = 1; i < 13; i++) {
            let imgUrl = mxUtils.staticImg(`/rcscada/menu/ic_menu_dv_decoration${i}.gif`);
            let s2 = `shape=mxgraph.rc.datavdvDecoration;varvalue=${i};readonly=1;html=1;shadow=0;dashed=0;strokeWidth=0;title=dv-border-Box-1;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
            fns.push(this.createVertexTemplateEntry(s2, i == 4 ? 60 : 200, i == 12 || i == 9 || i == 4 ? 200 : 79, this.createCustomerNode('dv-border-box-reverse' + i, {}), '装饰' + i, null, true, '', imgUrl, 'usr-thumb-small usr-dvBorderBox'));
        }
        this.addPaletteFunctions('datavDecoration', '装饰', null == expand || expand, fns, 1);
    };
    Sidebar.prototype.addDatavProgressPalette = function (expand, type) {
        const fns = [];
        let imgUrl = mxUtils.staticImg(`/rcscada/datav/borderbox_default.svg`);
        for (let i = 1; i < 13; i++) {
            let s2 = `shape=mxgraph.rc.datavdvDecoration;varvalue=${i};readonly=1;html=1;shadow=0;dashed=0;strokeWidth=0;title=dv-border-Box-1;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
            fns.push(this.createVertexTemplateEntry(s2, 100, 100, this.createCustomerNode('dv-border-box-reverse' + i, {}), '装饰' + i, null, true, '', imgUrl, 'usr-thumb-small usr-dvBorderBox'));
        }
        this.addPaletteFunctions('datavProgress', '进度', null == expand || expand, fns, 1)
            ;
    };


    Sidebar.prototype.addSvgHotzonePalette = function () {
        const fns = [];
        let defaultImg = `/rcscada/menu/ic_menu_hotzone.svg`;
        let s = `shape=mxgraph.rc.mxRcSvgHotzone;igStroke=1;igRound=1;igSprop=opacity;rcSprop=hotzoneFillColor,hotzoneHoverFillColor,hotzoneStrokeColor,hotzoneStrokeWidth,hotzoneOpacity,hotzoneHoverOpacity,hotzoneEditBtn,hotzonePolyEditBtn;igDprop=doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=2;strokeColor=#0078FF;hotzoneFillColor=#0078FF;hotzoneHoverFillColor=#0078FF;hotzoneStrokeColor=#0078FF;hotzoneStrokeWidth=2;hotzoneOpacity=30;hotzoneHoverOpacity=70;title=热区层;opacity=100;fillColor=none;${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;${mxConstants.STYLE_VERTICAL_ALIGN}=top;`;
        fns.push(this.createVertexTemplateEntry(s, 200, 200, '', '热区层', true, '', '', mxUtils.staticImg(defaultImg), ''));

        this.addPaletteFunctions('mxRc_hotzone', '热区层', false, fns);
    };

})();
