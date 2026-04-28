/* eslint-disable */
import {mxConstants, mxShape, mxUtils} from "../../core/mxgraph";

export default mxRc_stateImage;

function solveLinearSystem8(A, b) {
	var n = 8;
	var aug = [];
	for (var i = 0; i < n; i++) aug.push(A[i].slice().concat([b[i]]));
	for (var col = 0; col < n; col++) {
		var maxRow = col;
		for (var row = col + 1; row < n; row++) { if (Math.abs(aug[row][col]) > Math.abs(aug[maxRow][col])) maxRow = row; }
		var tmp = aug[col]; aug[col] = aug[maxRow]; aug[maxRow] = tmp;
		var pivot = aug[col][col];
		if (Math.abs(pivot) < 1e-10) return null;
		for (var row = col + 1; row < n; row++) { var factor = aug[row][col] / pivot; for (var j = col; j <= n; j++) aug[row][j] -= factor * aug[col][j]; }
	}
	var x = new Array(n);
	for (var i = n - 1; i >= 0; i--) { x[i] = aug[i][n]; for (var j = i + 1; j < n; j++) x[i] -= aug[i][j] * x[j]; x[i] /= aug[i][i]; }
	return x;
}

function computePerspectiveMatrix3d(srcPts, dstPts) {
	var A = [], b = [];
	for (var i = 0; i < 4; i++) {
		var sx = srcPts[i][0], sy = srcPts[i][1], dx = dstPts[i][0], dy = dstPts[i][1];
		A.push([sx,sy,1,0,0,0,-dx*sx,-dx*sy]); b.push(dx);
		A.push([0,0,0,sx,sy,1,-dy*sx,-dy*sy]); b.push(dy);
	}
	var h = solveLinearSystem8(A, b);
	if (!h) return null;
	return [h[0],h[3],0,h[6], h[1],h[4],0,h[7], 0,0,1,0, h[2],h[5],0,1].join(',');
}

function parseWarpPoints(warpStr, w, h) {
	if (!warpStr) return null;
	var arr = warpStr.split(';');
	if (arr.length === 4) {
		var c = [];
		for (var j = 0; j < 4; j++) { var xy = arr[j].split(','); c.push([parseFloat(xy[0]), parseFloat(xy[1])]); }
		arr = [c[0][0]+','+c[0][1], ((c[0][0]+c[1][0])/2)+','+((c[0][1]+c[1][1])/2), c[1][0]+','+c[1][1],
			((c[0][0]+c[3][0])/2)+','+((c[0][1]+c[3][1])/2), ((c[1][0]+c[2][0])/2)+','+((c[1][1]+c[2][1])/2),
			c[3][0]+','+c[3][1], ((c[3][0]+c[2][0])/2)+','+((c[3][1]+c[2][1])/2), c[2][0]+','+c[2][1]];
	}
	if (arr.length !== 8) return null;
	var pts = [], defs = [[0,0],[.5,0],[1,0],[0,.5],[1,.5],[0,1],[.5,1],[1,1]];
	for (var i = 0; i < 8; i++) { var xy = arr[i].split(','); pts.push([parseFloat(xy[0]), parseFloat(xy[1])]); }
	var hasWarp = false;
	for (var i = 0; i < 8; i++) { if (Math.abs(pts[i][0]-defs[i][0])>.01||Math.abs(pts[i][1]-defs[i][1])>.01) { hasWarp = true; break; } }
	if (!hasWarp) return null;
	var P = [];
	for (var i = 0; i < 8; i++) P.push([pts[i][0]*w, pts[i][1]*h]);
	P.splice(4, 0, [(P[0][0]+P[2][0]+P[5][0]+P[7][0])/4, (P[0][1]+P[2][1]+P[5][1]+P[7][1])/4]);
	return P;
}

function buildWarpGridHtml(divId, imgUrl, w, h, P) {
	imgUrl = svgStretch(imgUrl);
	var sw = w/2, sh = h/2;
	var quads = [[P[0],P[1],P[4],P[3]], [P[1],P[2],P[5],P[4]], [P[3],P[4],P[7],P[6]], [P[4],P[5],P[8],P[7]]];
	var bgOff = [[0,0],[-sw,0],[0,-sh],[-sw,-sh]];
	var srcPts = [[0,0],[sw,0],[sw,sh],[0,sh]];
	var html = '<div id="'+divId+'" class="rc_custom_view_outer_div singleImage" style="width:'+w+'px;height:'+h+'px;overflow:visible;position:relative;box-sizing:border-box;">';
	for (var q = 0; q < 4; q++) {
		var m3d = computePerspectiveMatrix3d(srcPts, quads[q]);
		if (m3d) {
			html += '<div style="position:absolute;left:0;top:0;transform:matrix3d('+m3d+');transform-origin:0 0;'
				+'width:'+sw+'px;height:'+sh+'px;overflow:hidden;">'
				+'<img src="'+imgUrl+'" style="position:absolute;left:'+bgOff[q][0]+'px;top:'+bgOff[q][1]+'px;width:'+w+'px;height:'+h+'px;pointer-events:none;"/>'
				+'</div>';
		}
	}
	return html + '</div>';
}

function buildNineSliceHtml(divId, imgUrl, w, h, sliceH, sliceV, showGuides, baseW, baseH) {
	imgUrl = svgStretch(imgUrl);
	var html = '<div id="'+divId+'" class="rc_custom_view_outer_div singleImage" style="'
		+ 'width:'+w+'px;height:'+h+'px;overflow:hidden;position:relative;box-sizing:border-box;">';
	var srcCW = Math.max(1, baseW - 2 * sliceH);
	var srcCH = Math.max(1, baseH - 2 * sliceV);
	var tgtCW = Math.max(0, w - 2 * sliceH);
	var tgtCH = Math.max(0, h - 2 * sliceV);
	var regions = [
		[0, 0, sliceH, sliceV, 0, 0, sliceH, sliceV],
		[sliceH, 0, srcCW, sliceV, sliceH, 0, tgtCW, sliceV],
		[baseW - sliceH, 0, sliceH, sliceV, w - sliceH, 0, sliceH, sliceV],
		[0, sliceV, sliceH, srcCH, 0, sliceV, sliceH, tgtCH],
		[sliceH, sliceV, srcCW, srcCH, sliceH, sliceV, tgtCW, tgtCH],
		[baseW - sliceH, sliceV, sliceH, srcCH, w - sliceH, sliceV, sliceH, tgtCH],
		[0, baseH - sliceV, sliceH, sliceV, 0, h - sliceV, sliceH, sliceV],
		[sliceH, baseH - sliceV, srcCW, sliceV, sliceH, h - sliceV, tgtCW, sliceV],
		[baseW - sliceH, baseH - sliceV, sliceH, sliceV, w - sliceH, h - sliceV, sliceH, sliceV]
	];
	for (var i = 0; i < regions.length; i++) {
		var r = regions[i];
		var sW = r[2], sHt = r[3], tX = r[4], tY = r[5], tW = r[6], tHt = r[7];
		if (tW <= 0 || tHt <= 0 || sW <= 0 || sHt <= 0) continue;
		var scX = tW / sW, scY = tHt / sHt;
		var imgW = baseW * scX, imgH = baseH * scY;
		var imgX = -r[0] * scX, imgY = -r[1] * scY;
		html += '<div style="position:absolute;'
			+ 'left:'+tX+'px;top:'+tY+'px;width:'+tW+'px;height:'+tHt+'px;overflow:hidden;">'
			+'<img src="'+imgUrl+'" style="position:absolute;left:'+imgX+'px;top:'+imgY+'px;width:'+imgW+'px;height:'+imgH+'px;object-fit:fill;pointer-events:none;"/>'
			+'</div>';
	}
	if (showGuides) {
		var lc = '#ff3333', lb = '2px solid rgba(255,255,255,0.9)';
		html += '<div style="position:absolute;top:0;left:0;width:'+w+'px;height:'+h+'px;pointer-events:none;">'
			+'<div style="position:absolute;top:'+sliceV+'px;left:0;right:0;border-top:'+lb+';"></div>'
			+'<div style="position:absolute;top:'+(sliceV+1)+'px;left:0;right:0;border-top:2px dashed '+lc+';"></div>'
			+'<div style="position:absolute;bottom:'+sliceV+'px;left:0;right:0;border-top:'+lb+';"></div>'
			+'<div style="position:absolute;bottom:'+(sliceV+1)+'px;left:0;right:0;border-top:2px dashed '+lc+';"></div>'
			+'<div style="position:absolute;top:0;left:'+sliceH+'px;bottom:0;border-left:'+lb+';"></div>'
			+'<div style="position:absolute;top:0;left:'+(sliceH+1)+'px;bottom:0;border-left:2px dashed '+lc+';"></div>'
			+'<div style="position:absolute;top:0;right:'+sliceH+'px;bottom:0;border-left:'+lb+';"></div>'
			+'<div style="position:absolute;top:0;right:'+(sliceH+1)+'px;bottom:0;border-left:2px dashed '+lc+';"></div>'
			+'</div>';
	}
	return html + '</div>';
}

function svgStretch(url) {
	if (!url) return url;
	var path = url.split('#')[0].split('?')[0];
	if (path.toLowerCase().slice(-4) === '.svg') return url.split('#')[0] + '#svgView(preserveAspectRatio(none))';
	return url;
}

function mxRc_stateImage(bounds, fill, stroke, strokewidth) {
    mxShape.call(this), (this.bounds = bounds), (this.fill = fill), (this.stroke = stroke), (this.strokewidth = null != strokewidth ? strokewidth : 1);
};

mxUtils.extend(mxRc_stateImage, mxShape);

mxRc_stateImage.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_stateImage',
};
mxRc_stateImage.prototype.paintVertexShape = function (c, x, y, w, h) {
    this.foreground(c, x, y, w, h);
};
mxRc_stateImage.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        try {
            var cell = this.state.cell;
            var graph = this.state.view.graph;
            var style = graph.getCellStyle(cell);
            var imgId = 'img_mxRc_stateImage_' + this.state.cell.id;
            var divId = 'div_' + this.state.cell.id;
            cell.setAttribute('divId', divId);
            cell.setAttribute('imgId', imgId);
            var stateImg = style['stateImage'];
            if (mxUtils.isNullOrUndefined(stateImg) || stateImg.trim().length <= 0) {
                stateImg = style['defaultImg'];
            }
            stateImg = mxUtils.fixImg(stateImg);
            var htmlStr = '';
            var background = style.fillColor || 'none';
            if (background != 'none' && style.gradientColor) {
                var d = style.gradientDirection || 'south';
                background = 'linear-gradient(to ' + (d=='south'?'top':d=='north'?'bottom':d=='east'?'right':'left') + ',' + background + ',' + style.gradientColor + ')';
            }
            var hasBorder = style.strokeColor && style.strokeWidth;
            var borderStyle = 'solid', borderSpace = '';
            if (style.dashed == 1) {
                var dp = (style.dashPattern || '10 10').split(' ');
                if (dp[0] == '1') { borderStyle = 'dotted'; borderSpace = dp[1] + 'px'; }
                else { borderStyle = 'dashed'; borderSpace = dp[0] + 'px ' + dp[1] + 'px'; }
            }
            var hasRadius = style.rounded == '1' && style.arcSize;
            var borderRadius = hasRadius ? (style.arcSize || 1) : 0;
            var border = hasBorder ? style.strokeWidth + 'px ' + borderStyle + ' ' + style.strokeColor : '';
            var padding = style.perimeterSpacing || 0;
            var scaleMode = mxUtils.getValue(style, 'imageScaleMode', 'fill');

            if (scaleMode === 'fill') {
                htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div singleImage" style="'
                    + (hasBorder ? 'border:' + border + ';' + (borderSpace ? 'border-spacing:' + borderSpace + ';' : '') : '') + ' '
                    + (hasRadius ? 'border-radius:' + borderRadius + 'px;' : '') + ' '
                    + 'width:' + w + 'px;height:' + h + 'px;background:' + background + ';padding:' + padding + 'px;box-sizing:border-box;overflow:hidden;">'
                    + '<img id="' + imgId + '"  src="' + svgStretch(stateImg) + '" style="width:100%;height:100%;object-fit:fill;"/>'
                    + '</div>';
            } else if (scaleMode === 'nineSlice') {
                var sliceH = Math.max(1, Math.min(parseInt(mxUtils.getValue(style, 'imageSliceH', '10')) || 1, Math.floor(w / 2)));
                var sliceV = Math.max(1, Math.min(parseInt(mxUtils.getValue(style, 'imageSliceV', '10')) || 1, Math.floor(h / 2)));
                var baseW = parseFloat(mxUtils.getValue(style, 'imageSliceBaseW', '')) || 0;
                var baseH = parseFloat(mxUtils.getValue(style, 'imageSliceBaseH', '')) || 0;
                if (!baseW || !baseH) {
                    baseW = w; baseH = h;
                    graph.setCellStyles('imageSliceBaseW', String(Math.round(w)), [cell]);
                    graph.setCellStyles('imageSliceBaseH', String(Math.round(h)), [cell]);
                }
                htmlStr = buildNineSliceHtml(divId, stateImg, w, h, sliceH, sliceV, graph.isEnabled(), baseW, baseH);
            } else if (scaleMode === 'stretch') {
                var P = parseWarpPoints(mxUtils.getValue(style, 'imageWarpPoints', ''), w, h);
                if (P) {
                    htmlStr = buildWarpGridHtml(divId, stateImg, w, h, P);
                } else {
                    htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div singleImage" style="'
                        + (hasBorder ? 'border:' + border + ';' + (borderSpace ? 'border-spacing:' + borderSpace + ';' : '') : '') + ' '
                        + (hasRadius ? 'border-radius:' + borderRadius + 'px;' : '') + ' '
                        + 'width:' + w + 'px;height:' + h + 'px;background:' + background + ';padding:' + padding + 'px;box-sizing:border-box;overflow:hidden;">'
                        + '<img id="' + imgId + '"  src="' + svgStretch(stateImg) + '" style="width:100%;height:100%;object-fit:fill"/>'
                        + '</div>';
                }
            } else if (scaleMode === 'crop') {
                var cropBase = mxUtils.getValue(style, 'imageCropBase', '');
                var cropW = w, cropH = h;
                if (cropBase) {
                    var cbParts = cropBase.split(',');
                    cropW = parseFloat(cbParts[0]) || w;
                    cropH = parseFloat(cbParts[1]) || h;
                } else {
                    graph.setCellStyles('imageCropBase', Math.round(w) + ',' + Math.round(h), [cell]);
                }
                var baseX = parseFloat(mxUtils.getValue(style, 'imageCropBaseX', ''));
                var baseY = parseFloat(mxUtils.getValue(style, 'imageCropBaseY', ''));
                var geo = graph.getModel().getGeometry(cell);
                if (isNaN(baseX) && geo) {
                    graph.setCellStyles('imageCropBaseX', String(Math.round(geo.x)), [cell]);
                    baseX = geo.x;
                }
                if (isNaN(baseY) && geo) {
                    graph.setCellStyles('imageCropBaseY', String(Math.round(geo.y)), [cell]);
                    baseY = geo.y;
                }
                var view = this.state.view;
                var offsetX = Math.round((baseX + view.translate.x) * view.scale - x);
                var offsetY = Math.round((baseY + view.translate.y) * view.scale - y);
                htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div singleImage" style="position:relative;'
                    + (hasBorder ? 'border:' + border + ';' + (borderSpace ? 'border-spacing:' + borderSpace + ';' : '') : '') + ' '
                    + (hasRadius ? 'border-radius:' + borderRadius + 'px;' : '') + ' '
                    + 'width:' + w + 'px;height:' + h + 'px;background:' + background + ';padding:' + padding + 'px;box-sizing:border-box;overflow:hidden;">'
                    + '<div style="position:absolute;left:' + offsetX + 'px;top:' + offsetY + 'px;width:' + cropW + 'px;height:' + cropH + 'px;overflow:hidden;"><img id="' + imgId + '"  src="' + stateImg + '" style="width:100%;height:100%;object-fit:contain;"/></div>'
                    + '</div>';
            } else {
                htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div singleImage" style="'
                    + (hasBorder ? 'border:' + border + ';' + (borderSpace ? 'border-spacing:' + borderSpace + ';' : '') : '') + ' '
                    + (hasRadius ? 'border-radius:' + borderRadius + 'px;' : '') + ' '
                    + 'width:' + w + 'px;height:' + h + 'px;background:' + background + ';padding:' + padding + 'px;box-sizing:border-box;overflow:hidden;">'
                    + '<img id="' + imgId + '"  src="' + stateImg + '" style="width:100%;height:100%;object-fit:contain;"/>'
                    + '</div>';
            }

            c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);
        } catch (e) {
            console.log('mxRc_stateImage.prototype.foreground--error', e);
        }
    }
};
