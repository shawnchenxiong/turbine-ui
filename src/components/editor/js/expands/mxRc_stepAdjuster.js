/* eslint-disable */

import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";

export default mxRc_stepAdjuster;

function mxRc_stepAdjuster(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = strokewidth != null ? strokewidth : 1;
}

mxUtils.extend(mxRc_stepAdjuster, mxShape);

mxRc_stepAdjuster.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_stepAdjuster',
};

mxRc_stepAdjuster.prototype.paintVertexShape = function (c, x, y, w, h) {
    c.translate(x, y);

    let value = parseFloat(mxUtils.getValue(this.style, 'stepperValue', 10));
    let min = parseFloat(mxUtils.getValue(this.style, 'stepperMin', 0));
    let max = parseFloat(mxUtils.getValue(this.style, 'stepperMax', 100));
    let step = parseFloat(mxUtils.getValue(this.style, 'stepperStep', 1));
    if (isNaN(min)) min = 0;
    if (isNaN(max) || max <= min) max = min + 100;
    if (isNaN(value)) value = min;
    if (isNaN(step) || step <= 0) step = 1;
    value = Math.max(min, Math.min(max, value));

    const label = mxUtils.getValue(this.style, 'stepperLabel', '');
    const unit = mxUtils.getValue(this.style, 'stepperUnit', '');
    const bgColor = mxUtils.getValue(this.style, 'stepperBgColor', '#0f2b5b');
    const borderColor = mxUtils.getValue(this.style, 'stepperBorderColor', '#409eff');
    const buttonBgColor = mxUtils.getValue(this.style, 'stepperButtonBgColor', '#1890ff');
    const buttonTextColor = mxUtils.getValue(this.style, 'stepperButtonTextColor', '#ffffff');
    const valueBgColor = mxUtils.getValue(this.style, 'stepperValueBgColor', '#102c61');
    const valueTextColor = mxUtils.getValue(this.style, 'stepperValueTextColor', '#ffffff');

    c.setStrokeColor(borderColor);
    c.setStrokeWidth(2);
    c.setFillColor(bgColor);
    c.roundrect(0, 0, w, h, 8, 8);
    c.fillAndStroke();

    const labelHeight = label ? 18 : 0;
    const contentY = labelHeight + 4;
    const contentH = h - contentY - 4;
    const btnW = Math.max(28, Math.min(44, w * 0.22));
    const gap = 4;
    const valueX = btnW + gap;
    const valueW = w - btnW * 2 - gap * 2;

    if (label) {
        c.setFontColor(valueTextColor);
        c.setFontSize(12);
        c.text(w / 2, 6, 0, 0, label, mxConstants.ALIGN_CENTER, mxConstants.ALIGN_TOP, 0, null, 0, 0, 0);
    }

    c.setStrokeColor('none');
    c.setFillColor(buttonBgColor);
    c.roundrect(4, contentY, btnW, contentH, 6, 6);
    c.fill();
    c.roundrect(w - btnW - 4, contentY, btnW, contentH, 6, 6);
    c.fill();

    c.setFillColor(valueBgColor);
    c.setStrokeColor(borderColor);
    c.setStrokeWidth(1.5);
    c.roundrect(valueX, contentY, valueW, contentH, 6, 6);
    c.fillAndStroke();

    c.setFontColor(buttonTextColor);
    c.setFontSize(22);
    c.text(4 + btnW / 2, contentY + contentH / 2, 0, 0, '−', mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);
    c.text(w - btnW / 2 - 4, contentY + contentH / 2, 0, 0, '+', mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);

    c.setFontColor(valueTextColor);
    c.setFontSize(16);
    const valueText = unit ? `${value}${unit}` : `${value}`;
    c.text(valueX + valueW / 2, contentY + contentH / 2, 0, 0, valueText, mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);
};
