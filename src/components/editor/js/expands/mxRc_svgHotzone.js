/* eslint-disable */
import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";

export default mxRc_svgHotzone;

function mxRc_svgHotzone(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 0;
}

mxUtils.extend(mxRc_svgHotzone, mxShape);

mxRc_svgHotzone.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRcSvgHotzone',
};

mxRc_svgHotzone.prototype.paintVertexShape = function (c, x, y, w, h) {
    const graph = this.state && this.state.view && this.state.view.graph;
    const isEditor = graph ? graph.isEnabled() : true;
    
    if (isEditor) {
        c.setFillColor('#ffffff');
        c.setAlpha(0);
        c.rect(x, y, w, h);
        c.fill();
    }
    
    c.setAlpha(1);
    this.foreground(c, x, y, w, h);
};

mxRc_svgHotzone.prototype.foreground = function (c, x, y, w, h) {
    if (!this.antiAlias) return;

    const cell = this.state.cell;
    const graph = this.state.view.graph;
    const style = graph.getCellStyle(cell);
    const divId = 'div_hotzone_' + cell.id;
    const svgId = 'svg_hotzone_' + cell.id;
    cell.setAttribute('divId', divId);

    const fillColor = style.hotzoneFillColor || '#0078FF';
    const hoverFillColor = style.hotzoneHoverFillColor || fillColor;
    const defaultOpacity = parseInt(style.hotzoneOpacity);
    const opacityVal = isNaN(defaultOpacity) ? 30 : defaultOpacity;
    const hoverOpacity = parseInt(style.hotzoneHoverOpacity);
    const hoverOpacityVal = isNaN(hoverOpacity) ? 70 : hoverOpacity;
    const strokeColor = style.hotzoneStrokeColor || '#0078FF';
    const strokeWidth = parseInt(style.hotzoneStrokeWidth);
    const strokeWidthVal = isNaN(strokeWidth) ? 2 : strokeWidth;
    const hotzonePath = style.hotzonePath || '';
    const isEditor = graph.isEnabled() && !graph.isViewer();

    console.log('[hotzone] foreground: hotzonePath =', hotzonePath, 'w =', w, 'h =', h);

    let shapePointerStyle = '';
    let containerStyle = '';
    let hoverScript = '';

    if (isEditor) {
        containerStyle = 'pointer-events: none !important;';
        shapePointerStyle = 'pointer-events: none;';
    } else {
        containerStyle = 'pointer-events: none !important;';
        shapePointerStyle = 'pointer-events: all; cursor: pointer; transition: all 0.3s ease;';
        var hoverIn = "this.setAttribute('fill-opacity','" + (hoverOpacityVal / 100) + "'); this.previousElementSibling.setAttribute('stroke-opacity','0');";
        var hoverOut = "this.setAttribute('fill-opacity','0'); this.previousElementSibling.setAttribute('stroke-opacity','" + (opacityVal / 100) + "');";
        hoverScript = " onmouseenter=\"" + hoverIn + "\" onmouseleave=\"" + hoverOut + "\"";
    }

    let defs = '';
    let glowShape = '';
    let baseShape = '';

    if (hotzonePath) {
        defs = '<defs><clipPath id="clip-' + divId + '"><path d="' + hotzonePath + '"/></clipPath><filter id="blur-' + divId + '"><feGaussianBlur stdDeviation="8" /></filter></defs>';
        glowShape = '<path d="' + hotzonePath + '" fill="none" stroke="' + fillColor + '" stroke-width="20" filter="url(#blur-' + divId + ')" clip-path="url(#clip-' + divId + ')" stroke-opacity="' + (opacityVal / 100) + '" style="pointer-events:none; transition: stroke-opacity 0.3s ease;"/>';
        baseShape = '<path d="' + hotzonePath + '" fill="' + hoverFillColor + '" fill-opacity="0" stroke="' + strokeColor + '" stroke-width="' + strokeWidthVal + '" vector-effect="non-scaling-stroke" style="' + shapePointerStyle + '"' + hoverScript + '/>';
    } else {
        defs = '<defs><clipPath id="clip-' + divId + '"><rect x="0" y="0" width="' + w + '" height="' + h + '"/></clipPath><filter id="blur-' + divId + '"><feGaussianBlur stdDeviation="8" /></filter></defs>';
        glowShape = '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="none" stroke="' + fillColor + '" stroke-width="20" filter="url(#blur-' + divId + ')" clip-path="url(#clip-' + divId + ')" stroke-opacity="' + (opacityVal / 100) + '" style="pointer-events:none; transition: stroke-opacity 0.3s ease;"/>';
        baseShape = '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + hoverFillColor + '" fill-opacity="0" stroke="' + strokeColor + '" stroke-width="' + strokeWidthVal + '" vector-effect="non-scaling-stroke" style="' + shapePointerStyle + '"' + hoverScript + '/>';
    }

    let svgContent = defs + glowShape + baseShape;

    var htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div svg-hotzone-container" style="width:' + w + 'px;height:' + h + 'px;position:relative;box-sizing:border-box;overflow:visible;' + containerStyle + '">' +
        '<svg id="' + svgId + '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" style="position:absolute;left:0;top:0;pointer-events:none;">' +
        svgContent +
        '</svg></div>';

    c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);
};

// ========== 画布上手绘模式 ==========

window.__hotzoneDrawing = null;

window.__hotzoneStartDraw = function (cell) {
    var graph = window.graph;
    if (!graph) return;
    if (window.__hotzoneDrawing) return; // 防止重复进入

    var style = graph.getCellStyle(cell);
    var geo = cell.geometry;
    var w = Math.round(geo.width);
    var h = Math.round(geo.height);

    var state = graph.view.getState(cell);
    if (!state) return;
    var absX = state.x;
    var absY = state.y;
    var scale = graph.view.scale;

    // 隐藏原始组件渲染
    var origDiv = document.getElementById('div_hotzone_' + cell.id);
    if (origDiv) origDiv.style.display = 'none';

    // 创建overlay
    var graphContainer = graph.container.parentElement || graph.container;
    graphContainer.style.position = 'relative';

    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:9999;cursor:crosshair;';

    // SVG绘制区域
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.style.cssText = 'position:absolute;left:' + absX + 'px;top:' + absY + 'px;width:' + (w * scale) + 'px;height:' + (h * scale) + 'px;overflow:visible;pointer-events:none;';
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);

    // 虚线边框表示绘制区域
    var borderRect = document.createElementNS(svgNS, 'rect');
    borderRect.setAttribute('x', '0');
    borderRect.setAttribute('y', '0');
    borderRect.setAttribute('width', w);
    borderRect.setAttribute('height', h);
    borderRect.setAttribute('fill', 'none');
    borderRect.setAttribute('stroke', '#409eff');
    borderRect.setAttribute('stroke-width', 2);
    borderRect.setAttribute('stroke-dasharray', '6 3');
    svg.appendChild(borderRect);

    // 显示已有路径
    var existingPathEl = null;
    if (style.hotzonePath) {
        existingPathEl = document.createElementNS(svgNS, 'path');
        existingPathEl.setAttribute('d', style.hotzonePath);
        existingPathEl.setAttribute('fill', 'rgba(64,158,255,0.15)');
        existingPathEl.setAttribute('stroke', '#409eff');
        existingPathEl.setAttribute('stroke-width', 2);
        svg.appendChild(existingPathEl);
    }

    overlay.appendChild(svg);

    // 新绘制的路径
    var drawPath = document.createElementNS(svgNS, 'path');
    drawPath.setAttribute('fill', 'rgba(255,102,0,0.2)');
    drawPath.setAttribute('stroke', '#ff6600');
    drawPath.setAttribute('stroke-width', 2);
    drawPath.style.pointerEvents = 'none';
    svg.appendChild(drawPath);

    graphContainer.appendChild(overlay);

    // 工具栏
    var toolbar = document.createElement('div');
    toolbar.style.cssText = 'position:fixed;top:50%;right:20px;transform:translateY(-50%);background:#fff;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);padding:12px;display:flex;flex-direction:column;gap:8px;z-index:10001;';

    var titleEl = document.createElement('div');
    titleEl.textContent = '手绘热区';
    titleEl.style.cssText = 'font-size:13px;font-weight:600;color:#303133;text-align:center;margin-bottom:4px;';
    toolbar.appendChild(titleEl);

    var tipEl = document.createElement('div');
    tipEl.textContent = '按住鼠标左键绘制形状';
    tipEl.style.cssText = 'font-size:11px;color:#909399;text-align:center;margin-bottom:4px;';
    toolbar.appendChild(tipEl);

    var btnClear = document.createElement('button');
    btnClear.textContent = '清除重绘';
    btnClear.style.cssText = 'padding:6px 16px;border:1px solid #dcdfe6;border-radius:4px;background:#fff;color:#606266;font-size:12px;cursor:pointer;';
    toolbar.appendChild(btnClear);

    var btnConfirm = document.createElement('button');
    btnConfirm.textContent = '确认保存';
    btnConfirm.style.cssText = 'padding:6px 20px;border:none;border-radius:4px;background:#409eff;color:#fff;font-size:12px;cursor:pointer;';
    toolbar.appendChild(btnConfirm);

    var btnCancel = document.createElement('button');
    btnCancel.textContent = '取消';
    btnCancel.style.cssText = 'padding:6px 16px;border:1px solid #dcdfe6;border-radius:4px;background:#fff;color:#606266;font-size:12px;cursor:pointer;';
    toolbar.appendChild(btnCancel);

    document.body.appendChild(toolbar);

    // 绘制状态
    var drawPoints = [];
    var isDrawing = false;

    window.__hotzoneDrawing = {
        overlay: overlay,
        toolbar: toolbar,
        cell: cell,
        origDiv: origDiv
    };

    // 禁用graph交互
    graph.setEnabled(false);

    // 坐标转换
    function overlayToSvg(e) {
        var svgRect = svg.getBoundingClientRect();
        var svgX = (e.clientX - svgRect.left) * (w / svgRect.width);
        var svgY = (e.clientY - svgRect.top) * (h / svgRect.height);

        var pt = graph.getPointForEvent(e);
        var logicalX = pt.x - parseFloat(geo.x);
        var logicalY = pt.y - parseFloat(geo.y);

        return { 
            x: Math.round(svgX), 
            y: Math.round(svgY),
            lx: Math.round(logicalX),
            ly: Math.round(logicalY)
        };
    }

    // 更新绘制路径
    function updateDrawPath() {
        if (drawPoints.length < 2) {
            drawPath.setAttribute('d', '');
            return;
        }
        var d = 'M' + drawPoints[0].x + ',' + drawPoints[0].y;
        for (var i = 1; i < drawPoints.length; i++) {
            d += ' L' + drawPoints[i].x + ',' + drawPoints[i].y;
        }
        d += ' Z';
        drawPath.setAttribute('d', d);
    }

    // 鼠标事件
    overlay.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        isDrawing = true;
        drawPoints = [];
        // 隐藏已有路径
        if (existingPathEl) existingPathEl.style.display = 'none';
        var pt = overlayToSvg(e);
        drawPoints.push(pt);
    });

    overlay.addEventListener('mousemove', function (e) {
        if (!isDrawing) return;
        e.preventDefault();
        e.stopPropagation();
        var pt = overlayToSvg(e);
        drawPoints.push(pt);
        updateDrawPath();
    });

    overlay.addEventListener('mouseup', function (e) {
        if (!isDrawing) return;
        e.preventDefault();
        e.stopPropagation();
        isDrawing = false;
    });

    // 清除重绘
    btnClear.addEventListener('click', function (e) {
        e.stopPropagation();
        drawPoints = [];
        isDrawing = false;
        drawPath.setAttribute('d', '');
        if (existingPathEl) existingPathEl.style.display = '';
    });

    // 确认保存
    btnConfirm.addEventListener('click', function (e) {
        e.stopPropagation();

        var pathToSave = '';
        var newGeo = null;
        if (drawPoints.length >= 3) {
            var simplified = douglasPeucker(drawPoints, 2.0);
            if (simplified.length >= 3) {
                // 计算包围盒，使框体收缩到手绘形状
                var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                for (var i = 0; i < simplified.length; i++) {
                    if (simplified[i].lx < minX) minX = simplified[i].lx;
                    if (simplified[i].ly < minY) minY = simplified[i].ly;
                    if (simplified[i].lx > maxX) maxX = simplified[i].lx;
                    if (simplified[i].ly > maxY) maxY = simplified[i].ly;
                }
                // 路径坐标相对包围盒原点偏移
                var d = 'M' + (simplified[0].lx - minX) + ',' + (simplified[0].ly - minY);
                for (var i = 1; i < simplified.length; i++) {
                    d += ' L' + (simplified[i].lx - minX) + ',' + (simplified[i].ly - minY);
                }
                d += ' Z';
                pathToSave = d;
                // 新几何：cell坐标系下偏移并收缩到包围盒
                newGeo = {
                    x: parseFloat(geo.x) + minX,
                    y: parseFloat(geo.y) + minY,
                    width: Math.max(1, maxX - minX),
                    height: Math.max(1, maxY - minY)
                };
            }
        }

        console.log('[hotzone] confirm: pathToSave =', pathToSave, 'newGeo =', newGeo);

        // 恢复graph交互
        graph.setEnabled(true);

        // 清理绘制UI
        cleanup();

        // 用和属性面板相同的方式保存
        if (pathToSave) {
            graph.getModel().beginUpdate();
            try {
                graph.setCellStyles('hotzonePath', pathToSave, [cell]);
                if (newGeo) {
                    var g = cell.geometry.clone();
                    g.x = newGeo.x;
                    g.y = newGeo.y;
                    g.width = newGeo.width;
                    g.height = newGeo.height;
                    graph.getModel().setGeometry(cell, g);
                }
            } finally {
                graph.getModel().endUpdate();
            }
            graph.refresh();
            console.log('[hotzone] saved. cell.style =', cell.style);
        }
    });

    // 取消
    btnCancel.addEventListener('click', function (e) {
        e.stopPropagation();
        graph.setEnabled(true);
        cleanup();
        graph.refresh();
    });

    // ESC取消
    function onKeyDown(e) {
        if (e.key === 'Escape') {
            e.stopPropagation();
            graph.setEnabled(true);
            cleanup();
            graph.refresh();
        }
    }
    document.addEventListener('keydown', onKeyDown, true);

    function cleanup() {
        document.removeEventListener('keydown', onKeyDown, true);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (toolbar.parentNode) toolbar.parentNode.removeChild(toolbar);
        if (origDiv) origDiv.style.display = '';
        window.__hotzoneDrawing = null;
    }
};

// Douglas-Peucker路径简化
function douglasPeucker(points, epsilon) {
    if (points.length <= 2) return points;
    var maxDist = 0, maxIndex = 0;
    var start = points[0], end = points[points.length - 1];
    for (var i = 1; i < points.length - 1; i++) {
        var dist = perpendicularDist(points[i], start, end);
        if (dist > maxDist) { maxDist = dist; maxIndex = i; }
    }
    if (maxDist > epsilon) {
        var left = douglasPeucker(points.slice(0, maxIndex + 1), epsilon);
        var right = douglasPeucker(points.slice(maxIndex), epsilon);
        return left.slice(0, -1).concat(right);
    }
    return [start, end];
}

function perpendicularDist(point, lineStart, lineEnd) {
    var dx = lineEnd.x - lineStart.x, dy = lineEnd.y - lineStart.y;
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.sqrt((point.x - lineStart.x) * (point.x - lineStart.x) + (point.y - lineStart.y) * (point.y - lineStart.y));
    var t = ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    var px = lineStart.x + t * dx, py = lineStart.y + t * dy;
    return Math.sqrt((point.x - px) * (point.x - px) + (point.y - py) * (point.y - py));
}
