/* eslint-disable */
import {mxConstants, mxShape, mxUtils} from "../../core/mxgraph";

export default mxRc_switchImage;

function mxRc_switchImage(bounds, fill, stroke, strokewidth) {
    mxShape.call(this), (this.bounds = bounds), (this.fill = fill), (this.stroke = stroke), (this.strokewidth = null != strokewidth ? strokewidth : 1);
}

mxUtils.extend(mxRc_switchImage, mxShape);

mxRc_switchImage.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_switchImage',
};

mxRc_switchImage.prototype.paintVertexShape = function (c, x, y, w, h) {
    this.foreground(c, x, y, w, h);
};

mxRc_switchImage.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        var cell = this.state.cell;
        var graph = this.state.view.graph;
        var style = graph.getCellStyle(cell);

        var imgId = 'img_mxRc_switchImage_' + this.state.cell.id;
        var divId = 'div_' + this.state.cell.id;
        cell.setAttribute('divId', divId);
        cell.setAttribute('imgId', imgId);

        // 获取当前状态值
        var stateValue = mxUtils.getValue(style, 'stateValue', '0');

        // 根据状态选择图片
        var currentImg = stateValue == '1' ?
            mxUtils.getValue(style, 'openStateImg', '') :
            mxUtils.getValue(style, 'closeStateImg', '');

        // 如果没有设置图片，显示提示文本
        if (!currentImg) {
            var htmlStr = '<div id="' + divId + '" style="width:' + w + 'px;height:' + h + 'px;display:flex;align-items:center;justify-content:center;border:2px dashed #ccc;color:#999;font-size:12px;box-sizing:border-box;">请设置' + (stateValue == '1' ? '开' : '关') + '状态图片</div>';
            c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);
            return;
        }

        currentImg = mxUtils.fixImg(currentImg);

        var background = style.fillColor || 'none';
        if (background != 'none' && style.gradientColor) {
            var d = style.gradientDirection || 'south';
            background = 'linear-gradient(to ' + (d=='south'?'top':d=='north'?'bottom':d=='east'?'right':'left') + ',' + background + ',' + style.gradientColor + ')';
        }

        var hasBorder = style.strokeColor && style.strokeWidth;
        var borderStyle = 'solid', borderSpace = '';
        if (style.dashed == 1) {
            var dp = (style.dashPattern || '10 10').split(' ');
            if (dp[0] == '1') {
                borderStyle = 'dotted';
                borderSpace = dp[1] + 'px';
            } else {
                borderStyle = 'dashed';
                borderSpace = dp[0] + 'px ' + dp[1] + 'px';
            }
        }

        var hasRadius = style.rounded == '1' && style.arcSize;
        var borderRadius = hasRadius ? (style.arcSize || 1) : 0;
        var border = hasBorder ? style.strokeWidth + 'px ' + borderStyle + ' ' + style.strokeColor : '';
        var padding = style.perimeterSpacing || 0;

        var commonStyle = 'position:relative;pointer-events:none!important;' +
            (hasBorder ? 'border:' + border + ';' + (borderSpace ? 'border-spacing:' + borderSpace + ';' : '') : '') +
            (hasRadius ? 'border-radius:' + borderRadius + 'px;' : '') +
            'width:' + w + 'px;height:' + h + 'px;background:' + background + ';padding:' + padding + 'px;box-sizing:border-box;overflow:hidden;';

        var openLabel = mxUtils.getValue(style, 'switchOpenLabel', '');
        var closeLabel = mxUtils.getValue(style, 'switchCloseLabel', '');
        var activeLabel = stateValue == '1' ? openLabel : closeLabel;

        var htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div singleImage" style="' + commonStyle + '">' +
            '<img id="' + imgId + '" src="' + currentImg + '" style="width:100%;height:100%;object-fit:contain;"/>';

        if (openLabel || closeLabel) {
            var labelFontColor = mxUtils.getValue(style, 'fontColor', '#ffffff');
            var labelFontSize = mxUtils.getValue(style, 'fontSize', '12');
            htmlStr += '<div style="position:absolute;top:0;left:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;pointer-events:none;">' +
                '<span style="color:' + labelFontColor + ';font-size:' + labelFontSize + 'px;font-weight:bold;text-shadow:0 0 3px rgba(0,0,0,0.8);">' + activeLabel + '</span>' +
                '</div>';
        }

        htmlStr += '</div>';

        c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);
    }
};
