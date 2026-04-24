/* eslint-disable */
/**
 * 圆形迷你仪表盘 —— 与数据详情面板左上角仪表风格一致
 * 全圆形表盘，蓝色外环，深色内区，橙色指针，蓝色中心点
 */

import { mxConstants, mxShape, mxUtils } from '../../core/mxgraph';

export default mxRc_miniGauge;

function mxRc_miniGauge(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 1;
}

mxUtils.extend(mxRc_miniGauge, mxShape);

mxRc_miniGauge.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_miniGauge',
};

mxRc_miniGauge.prototype.paintVertexShape = function (c, x, y, w, h) {
    var style = this.state ? this.state.style : {};

    var gaugeMin = parseFloat(mxUtils.getValue(style, 'gaugeMin', 0));
    var gaugeMax = parseFloat(mxUtils.getValue(style, 'gaugeMax', 100));
    var gaugeValue = parseFloat(mxUtils.getValue(style, 'gaugeValue', 50));
    var ringColor = mxUtils.getValue(style, 'ringColor', '#1e90ff');
    var innerColor = mxUtils.getValue(style, 'innerColor', '#0d1b3e');
    var tickColor = mxUtils.getValue(style, 'tickColor', '#7ab5ff');
    var pointerColor = mxUtils.getValue(style, 'pointerColor', '#ff6b00');
    var dotColor = mxUtils.getValue(style, 'dotColor', '#1e90ff');
    var showMinMax = mxUtils.getValue(style, 'showMinMax', '1') === '1';
    var showValue = mxUtils.getValue(style, 'showValue', '1') === '1';
    var fontSize = parseFloat(mxUtils.getValue(style, 'fontSize', 10));
    var fontColor = mxUtils.getValue(style, 'fontColor', '#00eeff');
    var unit = mxUtils.getValue(style, 'gaugeUnit', '');

    if (isNaN(gaugeMin)) gaugeMin = 0;
    if (isNaN(gaugeMax)) gaugeMax = 100;

    var cx = x + w / 2;
    var cy = y + h / 2;
    var outerR = Math.min(w, h) / 2 * 0.92;
    var innerR = outerR * 0.82;

    // 指针角度：从 -120° 到 +120° (共 240° 范围)
    var clamped = Math.max(gaugeMin, Math.min(gaugeMax, gaugeValue));
    var range = gaugeMax - gaugeMin;
    var ratio = range > 0 ? (clamped - gaugeMin) / range : 0;
    // 转为数学角度：12 点方向 = -90°，仪表起始 = -120° - 90° = -210° → 即 150°
    var degAngle = -120 + ratio * 240; // SVG 角度
    var radAngle = (degAngle - 90) * Math.PI / 180; // 转数学角度（12点为0）

    // 1. 外圈填充（带透明度的蓝色光晕）
    c.begin();
    c.setFillColor(ringColor);
    c.setAlpha(0.15);
    c.ellipse(cx - outerR, cy - outerR, outerR * 2, outerR * 2);
    c.fill();
    c.setAlpha(1);

    // 2. 外环描边
    c.begin();
    c.setStrokeColor(ringColor);
    c.setStrokeWidth(1.5);
    c.setFillColor('none');
    c.ellipse(cx - outerR, cy - outerR, outerR * 2, outerR * 2);
    c.stroke();

    // 3. 内部深色圆
    c.begin();
    c.setFillColor(innerColor);
    c.setStrokeColor(ringColor);
    c.setStrokeWidth(1);
    c.ellipse(cx - innerR, cy - innerR, innerR * 2, innerR * 2);
    c.fillAndStroke();

    // 4. 刻度线 (9 条，每 30°，从 -120° 到 +120°)
    var tickOuterR = outerR * 0.97;
    var tickInnerMajor = outerR * 0.82;
    var tickInnerMinor = outerR * 0.87;
    var numTicks = 9;
    c.setStrokeColor(tickColor);
    for (var ti = 0; ti < numTicks; ti++) {
        var tDeg = -120 + ti * 30;
        var tRad = (tDeg - 90) * Math.PI / 180;
        var isMajor = (ti === 0 || ti === 4 || ti === 8);
        var tInner = isMajor ? tickInnerMajor : tickInnerMinor;
        var x1 = cx + tickOuterR * Math.cos(tRad);
        var y1 = cy + tickOuterR * Math.sin(tRad);
        var x2 = cx + tInner * Math.cos(tRad);
        var y2 = cy + tInner * Math.sin(tRad);
        c.setStrokeWidth(isMajor ? 1.5 : 1);
        c.begin();
        c.moveTo(x1, y1);
        c.lineTo(x2, y2);
        c.stroke();
    }

    // 5. 最小 / 最大刻度标签
    if (showMinMax) {
        c.setFontSize(Math.max(7, fontSize * 0.7));
        c.setFontColor(tickColor);
        // 最小值标签 (左下角)
        var minRad = (-120 - 90) * Math.PI / 180;
        var labelR = outerR * 0.65;
        c.text(
            cx + labelR * Math.cos(minRad),
            cy + labelR * Math.sin(minRad),
            0, 0, gaugeMin.toString(),
            mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0
        );
        // 最大值标签 (右下角)
        var maxRad = (120 - 90) * Math.PI / 180;
        c.text(
            cx + labelR * Math.cos(maxRad),
            cy + labelR * Math.sin(maxRad),
            0, 0, gaugeMax.toString(),
            mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0
        );
    }

    // 6. 指针
    var pointerLen = innerR * 0.78;
    var px = cx + pointerLen * Math.cos(radAngle);
    var py = cy + pointerLen * Math.sin(radAngle);
    c.begin();
    c.setStrokeColor(pointerColor);
    c.setStrokeWidth(2);
    c.setLineCap('round');
    c.moveTo(cx, cy);
    c.lineTo(px, py);
    c.stroke();
    c.setLineCap('butt');

    // 7. 中心蓝色圆点
    var dotR = Math.max(3, outerR * 0.12);
    c.begin();
    c.setFillColor(dotColor);
    c.setStrokeColor('none');
    c.ellipse(cx - dotR, cy - dotR, dotR * 2, dotR * 2);
    c.fill();

    // 8. 底部数值显示条 (半透明蓝色矩形)
    if (showValue) {
        var barW = outerR * 0.8;
        var barH = Math.max(5, outerR * 0.16);
        var barX = cx - barW / 2;
        var barY = cy + innerR * 0.45;
        c.begin();
        c.setFillColor(dotColor);
        c.setAlpha(0.6);
        c.roundrect(barX, barY, barW, barH, 1, 1);
        c.fill();
        c.setAlpha(1);

        // 数值文字
        var valText = clamped.toFixed(2);
        if (unit) valText += ' ' + unit;
        c.setFontSize(Math.max(8, fontSize * 0.8));
        c.setFontColor(fontColor);
        c.setFontStyle(mxConstants.FONT_BOLD);
        c.text(cx, barY + barH / 2, 0, 0, valText,
            mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);
    }
};
