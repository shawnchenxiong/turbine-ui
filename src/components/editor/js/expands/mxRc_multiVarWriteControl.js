/* eslint-disable */

import {mxUtils} from "../../core/mxgraph";
import mxRc_singleImage from "./mxRc_singleImage";

export default mxRc_multiVarWriteControl;

/**
 * 多变量下发组件
 * 显示：继承 mxRc_singleImage 的图片/文字状态渲染（由运行时写入 stateImage/stateText 驱动）。
 * 下发：运行态点击 -> firePreviewMouseEvent -> handleMultiVarWriteClick。
 *
 * 关键：mxRc_singleImage 的覆盖层默认不拦截点击，导致运行态 graph.click 不触发。
 * 这里仿 mxRc_buttonControl：
 *   1) paintVertexShape 先画透明矩形占位；
 *   2) afterPaint 在运行态把覆盖层 div 的 pointer-events 置 auto、光标 pointer，
 *      使 mxGraph 能命中单元格并触发 graph.click。
 *      编辑态保持 pointer-events=none，便于选中/拖动。
 */
function mxRc_multiVarWriteControl(bounds, fill, stroke, strokewidth) {
    mxRc_singleImage.call(this, bounds, fill, stroke, strokewidth);
}

mxUtils.extend(mxRc_multiVarWriteControl, mxRc_singleImage);

mxRc_multiVarWriteControl.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_multiVarWriteControl'
};

mxRc_multiVarWriteControl.prototype.paintVertexShape = function (c, x, y, w, h) {
    // 透明矩形底（与 mxRc_buttonControl 一致）
    c.setAlpha(0);
    c.rect(x, y, w, h);
    c.fill();
    c.setAlpha(1);
    // 复用 singleImage 的图片/文字状态渲染
    this.foreground(c, x, y, w, h);
};

mxRc_multiVarWriteControl.prototype.afterPaint = function (c) {
    if (typeof mxRc_singleImage.prototype.afterPaint === 'function') {
        mxRc_singleImage.prototype.afterPaint.call(this, c);
    }
    try {
        var state = this.state;
        var cell = state && state.cell;
        var graph = state && state.view && state.view.graph;
        if (!cell || !graph) return;
        var isEditor = graph.isEnabled() && !graph.isViewer();
        var pe = isEditor ? 'none' : 'auto';
        var cursor = isEditor ? 'default' : (window.__handCursor || 'pointer');
        var divId = 'div_' + cell.id;
        var apply = function () {
            var el = document.getElementById(divId);
            if (el) {
                el.style.pointerEvents = pe;
                el.style.cursor = cursor;
                if (!isEditor) {
                    el.classList.add('geClickable');
                } else {
                    el.classList.remove('geClickable');
                }
                return true;
            }
            return false;
        };
        // 首次渲染时覆盖层 DOM 可能尚未就绪，延一帧再试
        if (!apply()) {
            setTimeout(apply, 0);
        }
    } catch (e) { }
};
