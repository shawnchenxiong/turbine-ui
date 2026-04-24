/* eslint-disable */

import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";

export default mxRc_buttonControl;

function mxRc_buttonControl(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 0;
}

mxUtils.extend(mxRc_buttonControl, mxShape);

mxRc_buttonControl.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_buttonControl',
};

mxRc_buttonControl.prototype.paintVertexShape = function (c, x, y, w, h) {
    c.setFillColor('#ffffff');
    c.setAlpha(0);
    c.rect(x, y, w, h);
    c.fill();
    c.setAlpha(1);
    this.foreground(c, x, y, w, h);
};

mxRc_buttonControl.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        const cell = this.state.cell;
        const divId = 'div_btn_' + this.state.cell.id;
        const graph = this.state.view.graph;
        const style = graph.getCellStyle(cell);
        cell.setAttribute('divId', divId);

        let buttonText = style.btnText;
        if (buttonText === undefined || buttonText === null) {
            buttonText = '操作按钮';
        }

        const buttonBgColor = style.btnBgColor || '#007bff';
        const buttonTextColor = style.btnTextColor || '#ffffff';
        const buttonFontSize = style.btnFontSize || '12';
        const buttonRadius = style.btnRadius || '10';
        let btnTargetKey = style.btnTargetKey || '';
        const btnConfigStr = style.buttonControlValues;
        if (btnConfigStr) {
            try {
                const btnConfig = JSON.parse(decodeURIComponent(btnConfigStr));
                if (btnConfig && btnConfig.virvarId) {
                    btnTargetKey = btnConfig.virvarId;
                }
            } catch (e) { }
        }
        const btnBgImage = style.btnBgImage ? mxUtils.fixImg(style.btnBgImage) : '';

        if (btnBgImage && buttonText === '操作按钮') {
            buttonText = '';
        }

        const isEditor = graph.isEnabled() && !graph.isViewer();
        const pointerEvents = isEditor ? 'none' : 'auto';
        const cursor = isEditor ? 'default' : 'pointer';

        const displayText = buttonText;
        let backgroundStyle = `background: ${buttonBgColor};`;

        if (btnBgImage) {
            backgroundStyle = `background: url('${btnBgImage}') center/100% 100% no-repeat;`;
        }

        let borderStyle = 'border: none;';
        if (!btnTargetKey) {
            borderStyle = 'border: 2px dashed #e6a23c;';
        }

        const htmlStr = `<div id="${divId}" class="rc_custom_view_outer_div button-control-container"
            style="width: ${w}px; height: ${h}px; padding: 0px; box-sizing: border-box; overflow: hidden; pointer-events: ${pointerEvents} !important;">
            <button class="button-control-btn"
                data-cell-id="${cell.id}"
                data-target-key="${btnTargetKey}"
                style="
                    width: 100%;
                    height: 100%;
                    ${backgroundStyle}
                    color: ${buttonTextColor};
                    font-size: ${buttonFontSize}px;
                    ${borderStyle}
                    border-radius: ${buttonRadius}px;
                    cursor: ${cursor};
                    pointer-events: ${pointerEvents} !important;
                    transition: all 0.2s ease;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    user-select: none;
                    font-weight: 500;
                    box-shadow: 0 2px 4px rgba(0,0,0,0.15);
                "
                onmouseenter="this.style.opacity='0.85'; this.style.transform='scale(0.98)'"
                onmouseleave="this.style.opacity='1'; this.style.transform='scale(1)'"
                title="${!btnTargetKey ? '⚠️ 未配置目标点位' : ''}"
            >${displayText}</button>
        </div>`;

        c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);
    }
};
