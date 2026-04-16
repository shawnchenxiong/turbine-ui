/* eslint-disable */

import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";

export default mxRc_panelKnob;

function mxRc_panelKnob(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = strokewidth != null ? strokewidth : 1;
}

mxUtils.extend(mxRc_panelKnob, mxShape);

mxRc_panelKnob.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_panelKnob',
};

mxRc_panelKnob.prototype.paintVertexShape = function (c, x, y, w, h) {
    c.translate(x, y);

    let min = parseFloat(mxUtils.getValue(this.style, 'knobMin', 0));
    let max = parseFloat(mxUtils.getValue(this.style, 'knobMax', 100));
    let value = parseFloat(mxUtils.getValue(this.style, 'knobValue', 50));

    if (isNaN(min)) min = 0;
    if (isNaN(max) || max <= min) max = min + 100;
    if (isNaN(value)) value = min;
    value = Math.max(min, Math.min(max, value));

    const label = mxUtils.getValue(this.style, 'knobLabel', '');
    const unit = mxUtils.getValue(this.style, 'knobUnit', '');
    const bgColor = mxUtils.getValue(this.style, 'knobBgColor', '#172b4d');
    const trackColor = mxUtils.getValue(this.style, 'knobTrackColor', '#2f4f6f');
    const activeColor = mxUtils.getValue(this.style, 'knobActiveColor', '#409eff');
    const pointerColor = mxUtils.getValue(this.style, 'knobPointerColor', '#ffffff');
    const textColor = mxUtils.getValue(this.style, 'knobTextColor', '#ffffff');
    const borderColor = mxUtils.getValue(this.style, 'knobBorderColor', '#5b7aa3');

    const cx = w / 2;
    const cy = h / 2 + 4;
    const radius = Math.max(18, Math.min(w, h) / 2 - 16);
    const startDeg = -135;
    const endDeg = 135;
    const percent = (value - min) / (max - min);
    const angleDeg = startDeg + (endDeg - startDeg) * percent;
    const toRad = function (deg) {
        return deg * Math.PI / 180;
    };

    c.setStrokeColor(borderColor);
    c.setStrokeWidth(2);
    c.setFillColor(bgColor);
    c.ellipse(cx - radius, cy - radius, radius * 2, radius * 2);
    c.fillAndStroke();

    c.setStrokeColor(trackColor);
    c.setStrokeWidth(8);
    c.begin();
    c.moveTo(cx + (radius - 6) * Math.cos(toRad(startDeg)), cy + (radius - 6) * Math.sin(toRad(startDeg)));
    c.arcTo(radius - 6, radius - 6, 0, 0, 1, cx + (radius - 6) * Math.cos(toRad(endDeg)), cy + (radius - 6) * Math.sin(toRad(endDeg)));
    c.stroke();

    c.setStrokeColor(activeColor);
    c.setStrokeWidth(8);
    c.begin();
    c.moveTo(cx + (radius - 6) * Math.cos(toRad(startDeg)), cy + (radius - 6) * Math.sin(toRad(startDeg)));
    c.arcTo(radius - 6, radius - 6, 0, 0, 1, cx + (radius - 6) * Math.cos(toRad(angleDeg)), cy + (radius - 6) * Math.sin(toRad(angleDeg)));
    c.stroke();

    const pointerLen = radius - 18;
    const pointerX = cx + pointerLen * Math.cos(toRad(angleDeg));
    const pointerY = cy + pointerLen * Math.sin(toRad(angleDeg));
    c.setStrokeColor(pointerColor);
    c.setStrokeWidth(4);
    c.begin();
    c.moveTo(cx, cy);
    c.lineTo(pointerX, pointerY);
    c.stroke();

    c.setStrokeColor(pointerColor);
    c.setFillColor(pointerColor);
    c.ellipse(cx - 6, cy - 6, 12, 12);
    c.fillAndStroke();

    c.setFontColor(textColor);
    c.setFontSize(13);
    if (label) {
        c.text(cx, 10, 0, 0, label, mxConstants.ALIGN_CENTER, mxConstants.ALIGN_TOP, 0, null, 0, 0, 0);
    }

    c.setFontSize(18);
    const valueText = unit ? `${value}${unit}` : `${value}`;
    c.text(cx, cy + radius * 0.35, 0, 0, valueText, mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);

    c.setFontSize(11);
    c.text(8, h - 10, 0, 0, `${min}`, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_BOTTOM, 0, null, 0, 0, 0);
    c.text(w - 8, h - 10, 0, 0, `${max}`, mxConstants.ALIGN_RIGHT, mxConstants.ALIGN_BOTTOM, 0, null, 0, 0, 0);
};
