import {
    mxCellRenderer,
    mxConstants,
    mxShape,
    mxUtils,
    mxRectangle
} from '../../core/mxgraph';

export default function mxRc_progressSlider(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = (strokewidth != null) ? strokewidth : 1;
};

mxUtils.extend(mxRc_progressSlider, mxShape);

mxRc_progressSlider.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_progressSlider'
};

mxRc_progressSlider.prototype.paintVertexShape = function (c, x, y, w, h) {
    var style = this.state ? this.state.style : (this.style || {});
    var showRightValue = mxUtils.getValue(style, 'showRightValue', '0') == '1';
    var drawText = (h > 20) && !showRightValue;

    c.translate(x, y);

    // 获取样式属性
    var min = parseFloat(mxUtils.getValue(style, 'sliderMin', 0));
    var max = parseFloat(mxUtils.getValue(style, 'sliderMax', 100));
    var val = parseFloat(mxUtils.getValue(style, 'sliderValue', 0));

    // 确保值在范围内
    if (isNaN(val)) val = min;
    val = Math.max(min, Math.min(max, val));

    // 计算百分比
    var percent = 0;
    if (max > min) {
        percent = (val - min) / (max - min);
    }

    // 颜色配置
    var trackColor = mxUtils.getValue(style, 'trackColor', '#EEEEEE');
    var activeColor = mxUtils.getValue(style, 'fillColor', '#FF8800'); // 使用标准 fillColor 作为激活色
    var thumbColor = mxUtils.getValue(style, 'thumbColor', '#FF8800');
    var fontColor = mxUtils.getValue(style, 'fontColor', '#FFFFFF');
    var showThumb = mxUtils.getValue(style, 'showThumb', '1') == '1';

    // 获取字体大小和间距配置
    var fontSize = parseFloat(mxUtils.getValue(style, 'sliderFontSize', 12));
    var spacing = parseFloat(mxUtils.getValue(style, 'sliderSpacing', 5));

    // 计算右侧数值区域宽度与进度条总宽度
    var rightValueWidth = parseFloat(mxUtils.getValue(style, 'rightValueWidth', 114)); // 341 - 227 = 114
    var sliderW = w;
    if (showRightValue) {
        sliderW = w - rightValueWidth;
    }

    // 布局参数
    var barHeight = 8;
    var thumbSize = 16;
    // 动态调整文本区域高度 (至少20，或者根据字体大小)
    var textHeight = drawText ? Math.max(20, fontSize * 1.5) : 0;

    // 计算轨道垂直位置 (居中，或者留出底部文字空间)
    var trackY = (h - textHeight) / 2 - barHeight / 2;
    if (trackY < 0) {
        trackY = 0;
    }

    // 绘制轨道背景 (Outline)
    c.setStrokeColor('none');
    c.setFillColor(trackColor);
    c.roundrect(0, trackY, sliderW, barHeight, barHeight / 2, barHeight / 2);
    c.fill();

    // 绘制激活进度条
    if (percent > 0) {
        c.setFillColor(activeColor);
        c.roundrect(0, trackY, sliderW * percent, barHeight, barHeight / 2, barHeight / 2);
        c.fill();
    }

    // 绘制滑块 (Thumb)
    if (showThumb) {
        var thumbX = sliderW * percent;
        var thumbY = trackY + barHeight / 2;

        // 外发光/阴影效果 (通过绘制半透明大圆模拟)
        c.setAlpha(0.3);
        c.setFillColor('#FFFFFF');
        c.ellipse(thumbX - thumbSize / 2 - 2, thumbY - thumbSize / 2 - 2, thumbSize + 4, thumbSize + 4);
        c.fill();
        c.setAlpha(1);

        // 滑块主体
        c.setFillColor(thumbColor);
        c.setStrokeColor('#FFFFFF');
        c.setStrokeWidth(2);
        c.ellipse(thumbX - thumbSize / 2, thumbY - thumbSize / 2, thumbSize, thumbSize);
        c.fillAndStroke();
    }

    // 只有在高度足够且未启用右侧数值显示时才绘制底部数值文本
    if (drawText) {
        c.setFontColor(fontColor);
        c.setFontSize(fontSize);

        var textMode = mxUtils.getValue(style, 'sliderTextMode', 'value');
        var curText = '';

        if (textMode === 'percent') {
            curText = Math.round(percent * 100) + '%';
        } else {
            curText = val + '';
        }

        // 文本垂直位置：底部居中
        var textY = h - textHeight / 2;

        // 1. 绘制左侧最小值
        c.text(0, textY, 0, 0, min + '', mxConstants.ALIGN_LEFT, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);

        // 2. 绘制右侧最大值
        c.text(sliderW, textY, 0, 0, max + '', mxConstants.ALIGN_RIGHT, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);

        // 3. 绘制中间跟随数值
        var curX = sliderW * percent;
        c.text(curX, textY, 0, 0, curText, mxConstants.ALIGN_CENTER, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);
    }

    // 绘制右侧数值与单位显示
    if (showRightValue) {
        var rightValueColor = mxUtils.getValue(style, 'rightValueColor', '#53f8f5');
        var rightValueFontSize = parseFloat(mxUtils.getValue(style, 'rightValueFontSize', 16));
        c.setFontColor(rightValueColor);
        c.setFontSize(rightValueFontSize);
        c.setFontStyle(mxConstants.FONT_BOLD);

        var rightValueUnit = mxUtils.getValue(style, 'rightValueUnit', '');
        var valStr = val.toFixed(2);
        if (rightValueUnit) {
            valStr += ' ' + rightValueUnit;
        }

        // 文本靠右对齐，垂直居中
        c.text(w, h / 2, 0, 0, valStr, mxConstants.ALIGN_RIGHT, mxConstants.ALIGN_MIDDLE, 0, null, 0, 0, 0);
        c.setFontStyle(0); // 重置字体样式
    }
};
