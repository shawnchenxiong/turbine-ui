/* eslint-disable */

import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";

export default mxRc_formulaCalculator;

/**
 * 公式计算器组件
 *
 * 功能特性：
 * - 外观与文本框一致，始终为只读显示模式
 * - 支持绑定多个变量（X1, X2, X3...）
 * - 支持用户自定义公式，实时计算并显示结果
 * - 支持算术运算：(X1 + X2) * 0.8
 * - 支持布尔运算：X1 && X2, X1 || !X2
 * - 支持 Math 函数：Math.max(X1, X2), Math.sqrt(X1) 等
 *
 * 配置属性：
 * - formula: 公式表达式字符串
 * - variables: 变量绑定列表 [{name: 'X1', virvarId: '...'}]
 * - precision: 小数位数（默认 2）
 * - placeholderText: 占位符文本
 * - 其他样式属性（fontSize, fontColor, fillColor 等）
 */
function mxRc_formulaCalculator(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 0;
}

mxUtils.extend(mxRc_formulaCalculator, mxShape);

mxRc_formulaCalculator.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_formulaCalculator',
};

mxRc_formulaCalculator.prototype.paintVertexShape = function (c, x, y, w, h) {
    // 绘制透明背景以捕获事件
    c.setFillColor('#ffffff');
    c.setAlpha(0);
    c.rect(x, y, w, h);
    c.fill();
    c.setAlpha(1);

    this.foreground(c, x, y, w, h);
};

mxRc_formulaCalculator.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        const cell = this.state.cell;
        const divId = 'div_' + this.state.cell.id;
        const graph = this.state.view.graph;
        const style = graph.getCellStyle(cell);
        cell.setAttribute('divId', divId);

        // 获取样式配置
        const fontSize = style.fontSize || 14;
        const fontColor = style.fontColor || '#333333';
        const placeholderText = style.placeholderText || '公式计算结果';
        // 从样式属性 formulaResult 读取计算结果（框体内显示）
        let text = (style.formulaResult !== undefined && style.formulaResult !== null && style.formulaResult !== '')
            ? String(style.formulaResult)
            : '';
        let fontStyle = style.fontStyle || '';
        fontStyle = mxUtils.cssForFontStyle(fontStyle);

        // 背景设置
        let background = style.fillColor || 'none';
        if (background != 'none') {
            if (style.gradientColor) {
                let d = style.gradientDirection || 'south';
                background = `linear-gradient(to ${d == 'south' ? 'top' : d == 'north' ? 'bottom' : d == 'east' ? 'right' : 'left'},${background},${style.gradientColor})`;
            }
        }

        // 边框设置
        let hasBorder = style.strokeColor && style.strokeWidth;
        let borderStyle = 'solid';
        let borderSpace = '';
        if (style.dashed == 1) {
            let dashPattern = style.dashPattern || '10 10';
            if (dashPattern) {
                dashPattern = dashPattern.split(' ');
                if (dashPattern[0] == '1') {
                    borderStyle = 'dotted';
                    borderSpace = `${dashPattern[1]}px`;
                } else {
                    borderStyle = 'dashed';
                    borderSpace = `${dashPattern[0]}px ${dashPattern[1]}px`;
                }
            }
        }

        // 圆角设置
        let hasRadius = style.rounded == '1' && style.arcSize;
        let borderRadius = hasRadius ? (style.arcSize || 1) : 0;
        let border = hasBorder ? `${style.strokeWidth}px ${borderStyle} ${style.strokeColor}` : '';

        // 判断是否在编辑器模式
        const isEditor = graph.isEnabled() && !graph.isViewer();
        const pointerEvents = isEditor ? 'none' : 'auto';

        // 编辑器模式下的公式标签指示
        let modeIndicator = '';
        if (isEditor) {
            modeIndicator = `<span style="position:absolute;top:0;right:0;padding:1px 4px;font-size:10px;background:#722ed1;color:#fff;border-radius:0 0 0 4px;opacity:0.8;">公式</span>`;
        }

        // 构建HTML - 始终只读
        const htmlStr = `<div id="${divId}" class="rc_custom_view_outer_div singleImage" style="width: ${w}px;height: ${h}px;padding:0px;box-sizing:border-box;overflow: hidden;pointer-events: ${pointerEvents} !important;position:relative;">
            ${modeIndicator}
            <input
                class="inputEle rcui-input"
                value="${text}"
                placeholder="${placeholderText}"
                readonly
                data-cell-id="${cell.id}"
                style="
                    ${hasBorder ? `border: ${border}; ${borderSpace ? `border-spacing:${borderSpace};` : ''}` : ''}
                    ${hasRadius ? `border-radius:${borderRadius}px;` : ''}
                    width: 100%;
                    height: 100%;
                    background: ${background};
                    padding: ${style.perimeterSpacing || 0}px;
                    box-sizing: border-box;
                    font-size: ${fontSize}px;
                    color: ${fontColor};
                    ${fontStyle};
                    pointer-events: ${pointerEvents} !important;
                    cursor: default;
                    outline: none;
                "
            />
        </div>`;

        c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);
    }
};
