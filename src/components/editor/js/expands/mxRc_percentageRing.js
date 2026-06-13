/* eslint-disable */
/**
 * 百分比圆环 —— 中控大屏风格圆形进度条
 * 样式：深蓝色底环背景 (#163460)，青色进度条 (#53f8f5)，内部显示百分比数值，线端平头
 */

import { mxConstants, mxShape, mxUtils } from '../../core/mxgraph';

export default mxRc_percentageRing;

function mxRc_percentageRing(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 1;
}

mxUtils.extend(mxRc_percentageRing, mxShape);

mxRc_percentageRing.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_percentageRing',
};

mxRc_percentageRing.prototype.paintVertexShape = function (c, x, y, w, h) {
    var style = this.state ? this.state.style : {};

    var gaugeMin = parseFloat(mxUtils.getValue(style, 'gaugeMin', 0));
    var gaugeMax = parseFloat(mxUtils.getValue(style, 'gaugeMax', 100));
    var gaugeValue = parseFloat(mxUtils.getValue(style, 'gaugeValue', 0));
    var ringColor = mxUtils.getValue(style, 'ringColor', '#53f8f5');
    var bgColor = mxUtils.getValue(style, 'bgColor', '#163460');
    var innerColor = mxUtils.getValue(style, 'innerColor', 'none');
    var fontSize = parseFloat(mxUtils.getValue(style, 'fontSize', 14));
    var fontColor = mxUtils.getValue(style, 'fontColor', '#53f8f5');
    var unit = mxUtils.getValue(style, 'gaugeUnit', '%');
    var valueMode = mxUtils.getValue(style, 'gaugeValueMode', 'percent');
    var showValue = mxUtils.getValue(style, 'showValue', '1') == '1';

    if (isNaN(gaugeMin)) gaugeMin = 0;
    if (isNaN(gaugeMax)) gaugeMax = 100;
    if (isNaN(gaugeValue)) gaugeValue = 0;
    if (isNaN(fontSize)) fontSize = 14;

    var cx = x + w / 2;
    var cy = y + h / 2;
    var R = Math.min(w, h) / 2 * 0.88;
    // 动态计算圆环线宽，大概是半径的 10%，最少为 2px
    var strokeW = Math.max(2, Math.min(w, h) * 0.08);

    // 1. 绘制底色背景圆环
    c.begin();
    c.setStrokeColor(bgColor);
    c.setStrokeWidth(strokeW);
    c.setFillColor(innerColor);
    c.ellipse(cx - R, cy - R, R * 2, R * 2);
    if (innerColor !== 'none') {
        c.fillAndStroke();
    } else {
        c.stroke();
    }

    // 2. 绘制青色进度圆弧
    var range = gaugeMax - gaugeMin;
    var clamped = Math.max(gaugeMin, Math.min(gaugeMax, gaugeValue));
    var ratio = range > 0 ? (clamped - gaugeMin) / range : 0;

    if (ratio > 0) {
        if (ratio >= 0.9999) {
            // 如果接近 100%，直接绘制完整圆形，避免 arcTo 因起点终点重合退化
            c.begin();
            c.setStrokeColor(ringColor);
            c.setStrokeWidth(strokeW);
            c.setFillColor('none');
            c.ellipse(cx - R, cy - R, R * 2, R * 2);
            c.stroke();
        } else {
            // 计算圆弧起点和终点坐标 (从 12点 - Math.PI/2 开始顺时针绘制)
            var theta_start = -Math.PI / 2;
            var theta_end = -Math.PI / 2 + ratio * 2 * Math.PI;
            var x_end = cx + R * Math.cos(theta_end);
            var y_end = cy + R * Math.sin(theta_end);
            var largeArcFlag = ratio > 0.5 ? 1 : 0;

            c.begin();
            c.setStrokeColor(ringColor);
            c.setStrokeWidth(strokeW);
            c.setFillColor('none');
            c.moveTo(cx, cy - R);
            c.arcTo(R, R, 0, largeArcFlag, 1, x_end, y_end);
            c.stroke();
        }
    }

    // 3. 绘制中间百分比文字
    if (showValue) {
        var valText = '';
        if (valueMode === 'percent') {
            // 百分比模式：计算实际百分比
            var pct = ratio * 100;
            valText = pct.toFixed(2) + (unit || '%');
        } else {
            // 原值模式：显示原始变量数值，不带百分比
            if (!isNaN(Number(gaugeValue))) {
                valText = (gaugeValue % 1 === 0) ? String(gaugeValue) : gaugeValue.toFixed(2);
            } else {
                valText = String(gaugeValue);
            }
            if (unit && unit !== '%') {
                valText += ' ' + unit;
            }
        }
        c.setFontSize(fontSize);
        c.setFontColor(fontColor);
        c.setFontFamily('Arial, sans-serif');
        c.setFontStyle(mxConstants.FONT_BOLD);
        c.text(cx, cy, 0, 0, valText, mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);
    }
};
