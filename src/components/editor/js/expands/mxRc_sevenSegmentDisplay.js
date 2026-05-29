/* eslint-disable */
/**
 * 七段数码管组件 (Seven-Segment Display) — 写实工业风格
 * ===========================================================================
 * 功能说明：
 *   - 以工业数码管外形显示绑定变量的数值
 *   - 可自定义数码管位数（digitCount）和小数点精度（decimalPrecision）
 *   - 每一位数字由 7 段 LED + 1 个小数点组成
 *   - 空白位默认显示中间横杠（"-"），模拟真实通电待机效果
 *   - 支持正负数、前导零可选显示
 *   - 支持绑定虚拟变量（rcDprop=sevenSegmentValues）
 *   - 写实渲染：段发光效果、倾斜显示、立体深度、玻璃高光
 *
 * 样式属性 (style key)：
 *   digitCount        - 数码管位数（含小数位），默认 6
 *   decimalPrecision  - 小数位数，默认 2
 *   digitOnColor      - 点亮段颜色，默认 #ff2200（红色）
 *   digitOffColor     - 熄灭段颜色，默认 #330500（暗红）
 *   digitBgColor      - 每位数字背景色，默认 #1a1a1a（深灰）
 *   displayBgColor    - 整体面板背景色，默认 #0c0c0c（黑色）
 *   borderColor       - 外边框颜色，默认 #333333
 *   showLeadingZeros  - 是否显示前导零，默认 0（不显示，显示"-"）
 *   displayValue      - 当前显示数值，默认 0
 *   digitGap          - 数字间距（像素），默认 4
 *   segmentWidth      - 段线宽度比例（0.05-0.3），默认 0.15
 *
 * 变量绑定：
 *   rcDprop=sevenSegmentValues → 运行时更新 displayValue
 * ===========================================================================
 */

import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";

export default mxRc_sevenSegmentDisplay;

/**
 * 构造函数 - 继承 mxShape
 */
function mxRc_sevenSegmentDisplay(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 0;
}

// 继承 mxShape
mxUtils.extend(mxRc_sevenSegmentDisplay, mxShape);

/** 组件形状名称常量 */
mxRc_sevenSegmentDisplay.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_sevenSegmentDisplay',
};

/**
 * 七段数码管的段编码映射表
 * 段位排列：  aaaa
 *            f    b
 *             gggg
 *            e    c
 *             dddd
 * 数组顺序: [a, b, c, d, e, f, g]
 */
var SEGMENT_MAP = {
    '0': [1, 1, 1, 1, 1, 1, 0],
    '1': [0, 1, 1, 0, 0, 0, 0],
    '2': [1, 1, 0, 1, 1, 0, 1],
    '3': [1, 1, 1, 1, 0, 0, 1],
    '4': [0, 1, 1, 0, 0, 1, 1],
    '5': [1, 0, 1, 1, 0, 1, 1],
    '6': [1, 0, 1, 1, 1, 1, 1],
    '7': [1, 1, 1, 0, 0, 0, 0],
    '8': [1, 1, 1, 1, 1, 1, 1],
    '9': [1, 1, 1, 1, 0, 1, 1],
    '-': [0, 0, 0, 0, 0, 0, 1],  // 负号/空位待机符
    ' ': [0, 0, 0, 0, 0, 0, 0],  // 全灭
    'E': [1, 0, 0, 1, 1, 1, 1],
    'r': [0, 0, 0, 0, 1, 0, 1],
};

/**
 * 解析十六进制颜色为 RGB 数组
 * @param {string} hex - 如 "#ff2200"
 * @returns {number[]} [r, g, b]
 */
function hexToRgb(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
    return [
        parseInt(hex.substring(0, 2), 16),
        parseInt(hex.substring(2, 4), 16),
        parseInt(hex.substring(4, 6), 16)
    ];
}

/**
 * 将 RGB 转为 rgba 字符串
 */
function rgbaStr(r, g, b, a) {
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

/**
 * 主绘制函数 - 写实风格七段数码管
 */
mxRc_sevenSegmentDisplay.prototype.paintVertexShape = function (c, x, y, w, h) {
    var style = this.state ? this.state.style : {};

    // ========== 读取样式参数 ==========
    var digitCount = parseInt(mxUtils.getValue(style, 'digitCount', 6));
    var decimalPrecision = parseInt(mxUtils.getValue(style, 'decimalPrecision', 2));
    var showLeadingZeros = mxUtils.getValue(style, 'showLeadingZeros', '0') == '1';
    var digitOnColor = mxUtils.getValue(style, 'digitOnColor', '#ff2200');
    var digitOffColor = mxUtils.getValue(style, 'digitOffColor', '#330500');
    var digitBgColor = mxUtils.getValue(style, 'digitBgColor', '#1a1a1a');
    var displayBgColor = mxUtils.getValue(style, 'displayBgColor', '#0c0c0c');
    var borderColor = mxUtils.getValue(style, 'borderColor', '#333333');
    var dotOnColor = mxUtils.getValue(style, 'dotOnColor', '#ff2200');
    var digitGap = parseFloat(mxUtils.getValue(style, 'digitGap', 4));
    var segmentWidth = parseFloat(mxUtils.getValue(style, 'segmentWidth', 0.15));
    var displayValue = parseFloat(mxUtils.getValue(style, 'displayValue', 0));

    // ========== 安全性校验 ==========
    digitCount = Math.max(1, Math.min(20, digitCount));
    decimalPrecision = Math.max(0, Math.min(digitCount - 1, decimalPrecision));
    segmentWidth = Math.max(0.05, Math.min(0.3, segmentWidth));

    // ========== 格式化数值 ==========
    var chars = this._formatValue(displayValue, digitCount, decimalPrecision, showLeadingZeros);

    // ========== 计算布局 ==========
    var padding = Math.max(4, Math.min(w * 0.04, h * 0.08, 10));
    var innerW = w - padding * 2;
    var innerH = h - padding * 2;
    var totalGap = (digitCount - 1) * digitGap;
    var digitW = (innerW - totalGap) / digitCount;
    var digitH = innerH;

    // 保持合理宽高比
    if (digitW / digitH > 0.7) {
        digitH = digitW / 0.55;
        if (digitH > innerH) digitH = innerH;
    }
    var offsetY = (innerH - digitH) / 2;

    // ========== 1. 绘制外壳 - 多层立体效果 ==========
    // 1a. 外框阴影（深色底层）
    c.begin();
    c.setFillColor('#050505');
    c.setStrokeColor('none');
    c.roundrect(x + 1, y + 1, w - 1, h - 1, 6, 6);
    c.fill();

    // 1b. 主外壳 - 深色金属质感
    c.begin();
    c.setFillColor(displayBgColor);
    c.setStrokeColor(borderColor);
    c.setStrokeWidth(1.5);
    c.roundrect(x, y, w, h, 5, 5);
    c.fillAndStroke();

    // 1c. 内凹显示区域 - 比外壳稍暗，模拟嵌入效果
    var insetX = x + padding * 0.6;
    var insetY = y + padding * 0.6;
    var insetW = w - padding * 1.2;
    var insetH = h - padding * 1.2;
    c.begin();
    c.setFillColor('#080808');
    c.setStrokeColor('#1a1a1a');
    c.setStrokeWidth(1);
    c.roundrect(insetX, insetY, insetW, insetH, 3, 3);
    c.fillAndStroke();

    // 1d. 内凹顶部阴影线（模拟光照）
    c.begin();
    c.setStrokeColor('#000000');
    c.setStrokeWidth(1);
    c.setAlpha(0.5);
    c.moveTo(insetX + 3, insetY + 0.5);
    c.lineTo(insetX + insetW - 3, insetY + 0.5);
    c.stroke();
    c.setAlpha(1);

    // ========== 2. 逐位绘制数码管 ==========
    var onRgb = hexToRgb(digitOnColor);

    for (var i = 0; i < digitCount; i++) {
        var dx = x + padding + i * (digitW + digitGap);
        var dy = y + padding + offsetY;

        // 2a. 每位数字的底板（微微凹陷的深色区域）
        c.begin();
        c.setFillColor(digitBgColor);
        c.setStrokeColor('none');
        c.roundrect(dx, dy, digitW, digitH, 2, 2);
        c.fill();

        // 2b. 获取当前位字符和段编码
        var ch = chars.digits[i] || '-';
        var segments = SEGMENT_MAP[ch] || SEGMENT_MAP['-'];
        var hasDot = chars.dotPositions.indexOf(i) >= 0;

        // 2c. 计算段尺寸
        var segSz = Math.min(digitW, digitH) * segmentWidth;
        var sPad = segSz * 0.35;
        var sSkew = segSz * 0.3;

        // 2d. 绘制发光层（仅点亮的段 — 在主段之前绘制扩散光晕）
        for (var si = 0; si < 7; si++) {
            if (segments[si]) {
                this._drawSegGlow(c, si, dx, dy, digitW, digitH, segSz, sPad, sSkew, onRgb);
            }
        }

        // 2e. 绘制 7 段（主体 + 熄灭段）
        this._drawAllSegments(c, dx, dy, digitW, digitH, segments,
            digitOnColor, digitOffColor, segSz, sPad, sSkew);

        // 2f. 点亮段的高光中心（模拟LED高亮点）
        for (var si = 0; si < 7; si++) {
            if (segments[si]) {
                this._drawSegHighlight(c, si, dx, dy, digitW, digitH, segSz, sPad, sSkew);
            }
        }

        // 2g. 小数点
        if (hasDot) {
            this._drawDecimalDot(c, dx, dy, digitW, digitH, dotOnColor, segmentWidth, onRgb);
        }
    }

    // ========== 3. 玻璃高光层 ==========
    c.begin();
    c.setFillColor('#ffffff');
    c.setAlpha(0.03);
    c.roundrect(insetX + 2, insetY + 1, insetW - 4, insetH * 0.4, 3, 3);
    c.fill();
    c.setAlpha(1);
};

/**
 * 格式化数值为字符数组
 * 空白前导位用 '-' 代替（工业数码管通电待机效果）
 */
mxRc_sevenSegmentDisplay.prototype._formatValue = function (value, digitCount, precision, showLeadZeros) {
    var result = { digits: [], dotPositions: [] };

    // 非数字 → 显示全 "-" (断线待机效果)
    if (isNaN(value) || !isFinite(value)) {
        for (var i = 0; i < digitCount; i++) {
            result.digits.push('-');
        }
        return result;
    }

    var isNegative = value < 0;
    var absValue = Math.abs(value);
    var formatted = absValue.toFixed(precision);
    var parts = formatted.split('.');
    var intPart = parts[0];
    var decPart = parts[1] || '';

    var intDigits = digitCount - precision;
    var signOffset = 0;
    if (isNegative) { signOffset = 1; intDigits -= 1; }

    var allDigits = [];

    // 负号
    if (isNegative) allDigits.push('-');

    // 整数部分
    if (intPart.length > intDigits) {
        // 溢出 → 全9
        for (var i = 0; i < intDigits; i++) allDigits.push('9');
    } else {
        var padCount = intDigits - intPart.length;
        for (var i = 0; i < padCount; i++) {
            // 前导位空白用 ' '
            allDigits.push(showLeadZeros ? '0' : ' ');
        }
        for (var i = 0; i < intPart.length; i++) allDigits.push(intPart[i]);
    }

    // 小数部分
    for (var i = 0; i < precision; i++) {
        allDigits.push(i < decPart.length ? decPart[i] : '0');
    }

    // 小数点位置
    if (precision > 0) {
        result.dotPositions.push(signOffset + intDigits - 1);
    }

    result.digits = allDigits;
    return result;
};

/**
 * 计算第 si 段(0-6) 的中心坐标和方向，用于发光和高光
 * 返回 { cx, cy, isHoriz, len }
 */
mxRc_sevenSegmentDisplay.prototype._segCenter = function (si, dx, dy, dw, dh, segSz, pad, skew) {
    var halfH = dh / 2;
    switch (si) {
        case 0: return { cx: dx + dw / 2, cy: dy + pad + segSz / 2, isH: true, len: dw - pad * 2 - skew * 2 };
        case 3: return { cx: dx + dw / 2, cy: dy + dh - pad - segSz / 2, isH: true, len: dw - pad * 2 - skew * 2 };
        case 6: return { cx: dx + dw / 2, cy: dy + halfH, isH: true, len: dw - pad * 2 - skew * 2 };
        case 5: return { cx: dx + pad + segSz / 2, cy: dy + pad + skew + (halfH - pad - skew - segSz / 2) / 2, isH: false, len: halfH - pad - skew - segSz / 2 };
        case 4: return { cx: dx + pad + segSz / 2, cy: dy + halfH + segSz / 2 + skew * 0.5 + (halfH - pad - skew - segSz / 2) / 2, isH: false, len: halfH - pad - skew - segSz / 2 };
        case 1: return { cx: dx + dw - pad - segSz / 2, cy: dy + pad + skew + (halfH - pad - skew - segSz / 2) / 2, isH: false, len: halfH - pad - skew - segSz / 2 };
        case 2: return { cx: dx + dw - pad - segSz / 2, cy: dy + halfH + segSz / 2 + skew * 0.5 + (halfH - pad - skew - segSz / 2) / 2, isH: false, len: halfH - pad - skew - segSz / 2 };
    }
    return { cx: dx, cy: dy, isH: true, len: 0 };
};

/**
 * 绘制段的外发光（光晕扩散效果）
 */
mxRc_sevenSegmentDisplay.prototype._drawSegGlow = function (c, si, dx, dy, dw, dh, segSz, pad, skew, rgb) {
    var info = this._segCenter(si, dx, dy, dw, dh, segSz, pad, skew);
    var glowSize = segSz * 2.2;
    // 绘制大面积低透明度椭圆模拟光晕
    c.begin();
    c.setFillColor(rgbaStr(rgb[0], rgb[1], rgb[2], 1));
    c.setAlpha(0.08);
    c.setStrokeColor('none');
    if (info.isH) {
        c.ellipse(info.cx - info.len * 0.4, info.cy - glowSize / 2, info.len * 0.8, glowSize);
    } else {
        c.ellipse(info.cx - glowSize / 2, info.cy - info.len * 0.4, glowSize, info.len * 0.8);
    }
    c.fill();
    c.setAlpha(1);
};

/**
 * 绘制段的高光中心
 */
mxRc_sevenSegmentDisplay.prototype._drawSegHighlight = function (c, si, dx, dy, dw, dh, segSz, pad, skew) {
    var info = this._segCenter(si, dx, dy, dw, dh, segSz, pad, skew);
    c.begin();
    c.setFillColor('#ffffff');
    c.setAlpha(0.15);
    c.setStrokeColor('none');
    if (info.isH) {
        var hlW = info.len * 0.5;
        var hlH = segSz * 0.3;
        c.ellipse(info.cx - hlW / 2, info.cy - hlH / 2, hlW, hlH);
    } else {
        var hlW2 = segSz * 0.3;
        var hlH2 = info.len * 0.4;
        c.ellipse(info.cx - hlW2 / 2, info.cy - hlH2 / 2, hlW2, hlH2);
    }
    c.fill();
    c.setAlpha(1);
};

/**
 * 绘制一个数码管的全部7段
 */
mxRc_sevenSegmentDisplay.prototype._drawAllSegments = function (c, x, y, w, h, segs, onColor, offColor, segSz, pad, skew) {
    var halfH = h / 2;
    // a段: 顶部水平
    this._drawHSeg(c, x + pad + skew, y + pad, w - pad * 2 - skew * 2, segSz, segs[0] ? onColor : offColor);
    // d段: 底部水平
    this._drawHSeg(c, x + pad + skew, y + h - pad - segSz, w - pad * 2 - skew * 2, segSz, segs[3] ? onColor : offColor);
    // g段: 中间水平
    this._drawHSeg(c, x + pad + skew, y + halfH - segSz / 2, w - pad * 2 - skew * 2, segSz, segs[6] ? onColor : offColor);
    // f段: 左上垂直
    this._drawVSeg(c, x + pad, y + pad + skew, segSz, halfH - pad - skew - segSz / 2, segs[5] ? onColor : offColor);
    // e段: 左下垂直
    this._drawVSeg(c, x + pad, y + halfH + segSz / 2 + skew * 0.5, segSz, halfH - pad - skew - segSz / 2, segs[4] ? onColor : offColor);
    // b段: 右上垂直
    this._drawVSeg(c, x + w - pad - segSz, y + pad + skew, segSz, halfH - pad - skew - segSz / 2, segs[1] ? onColor : offColor);
    // c段: 右下垂直
    this._drawVSeg(c, x + w - pad - segSz, y + halfH + segSz / 2 + skew * 0.5, segSz, halfH - pad - skew - segSz / 2, segs[2] ? onColor : offColor);
};

/**
 * 绘制水平段 - 六边形尖角梯形
 */
mxRc_sevenSegmentDisplay.prototype._drawHSeg = function (c, x, y, w, h, color) {
    var tip = h * 0.45;
    c.begin();
    c.setFillColor(color);
    c.setStrokeColor('none');
    c.moveTo(x + tip, y);
    c.lineTo(x + w - tip, y);
    c.lineTo(x + w, y + h / 2);
    c.lineTo(x + w - tip, y + h);
    c.lineTo(x + tip, y + h);
    c.lineTo(x, y + h / 2);
    c.close();
    c.fill();
};

/**
 * 绘制垂直段 - 六边形尖角梯形
 */
mxRc_sevenSegmentDisplay.prototype._drawVSeg = function (c, x, y, w, h, color) {
    var tip = w * 0.45;
    c.begin();
    c.setFillColor(color);
    c.setStrokeColor('none');
    c.moveTo(x + w / 2, y);
    c.lineTo(x + w, y + tip);
    c.lineTo(x + w, y + h - tip);
    c.lineTo(x + w / 2, y + h);
    c.lineTo(x, y + h - tip);
    c.lineTo(x, y + tip);
    c.close();
    c.fill();
};

/**
 * 绘制小数点（带发光效果）
 */
mxRc_sevenSegmentDisplay.prototype._drawDecimalDot = function (c, x, y, w, h, color, sw, rgb) {
    var dotSz = Math.min(w, h) * sw * 0.75;
    var dotX = x + w - dotSz * 0.2;
    var dotY = y + h - Math.min(w, h) * sw * 0.4 - dotSz - dotSz * 0.3;

    // 小数点外发光
    c.begin();
    c.setFillColor(rgbaStr(rgb[0], rgb[1], rgb[2], 1));
    c.setAlpha(0.1);
    c.setStrokeColor('none');
    c.ellipse(dotX - dotSz * 0.5, dotY - dotSz * 0.5, dotSz * 2, dotSz * 2);
    c.fill();
    c.setAlpha(1);

    // 小数点主体
    c.begin();
    c.setFillColor(color);
    c.setStrokeColor('none');
    c.ellipse(dotX, dotY, dotSz, dotSz);
    c.fill();

    // 小数点高光
    c.begin();
    c.setFillColor('#ffffff');
    c.setAlpha(0.2);
    c.ellipse(dotX + dotSz * 0.15, dotY + dotSz * 0.1, dotSz * 0.5, dotSz * 0.4);
    c.fill();
    c.setAlpha(1);
};
