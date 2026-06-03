/* eslint-disable */
import { mxPoint } from "../../core/mxgraph";

// ========== 画布上手绘模式 ==========

window.__svgFlowLineDrawing = null;

window.__svgFlowLineStartDraw = function (cell) {
    var graph = window.graph;
    if (!graph) return;
    if (window.__svgFlowLineDrawing) return; // 防止重复进入

    var style = graph.getCellStyle(cell);
    var geo = cell.geometry;

    var state = graph.view.getState(cell);
    if (!state) return;

    // 创建overlay覆盖整个graph container
    var graphContainer = graph.container.parentElement || graph.container;
    var origPosition = graphContainer.style.position;
    if (origPosition !== 'absolute' && origPosition !== 'fixed') {
        graphContainer.style.position = 'relative';
    }

    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:9999;cursor:crosshair;';

    // SVG绘制区域
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;';

    // 新绘制的路径
    var drawPath = document.createElementNS(svgNS, 'path');
    drawPath.setAttribute('fill', 'none');
    drawPath.setAttribute('stroke', '#409eff');
    drawPath.setAttribute('stroke-width', 4);
    drawPath.setAttribute('stroke-dasharray', '8 4');
    drawPath.style.pointerEvents = 'none';
    svg.appendChild(drawPath);

    overlay.appendChild(svg);
    graphContainer.appendChild(overlay);

    // 工具栏
    var toolbar = document.createElement('div');
    toolbar.style.cssText = 'position:fixed;top:50%;right:20px;transform:translateY(-50%);background:#fff;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);padding:12px;display:flex;flex-direction:column;gap:8px;z-index:10001;';

    var titleEl = document.createElement('div');
    titleEl.textContent = '手绘流动条轨迹';
    titleEl.style.cssText = 'font-size:13px;font-weight:600;color:#303133;text-align:center;margin-bottom:4px;';
    toolbar.appendChild(titleEl);

    var tipEl = document.createElement('div');
    tipEl.textContent = '按住鼠标左键在画布上绘制轨迹';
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
    var screenPoints = [];
    var logicalPoints = [];
    var isDrawing = false;

    window.__svgFlowLineDrawing = {
        overlay: overlay,
        toolbar: toolbar,
        cell: cell
    };

    // 禁用graph交互
    graph.setEnabled(false);

    // 坐标转换
    function getEventPoints(e) {
        var svgRect = svg.getBoundingClientRect();
        var screenX = e.clientX - svgRect.left;
        var screenY = e.clientY - svgRect.top;

        var logicalPt = graph.getPointForEvent(e);

        return { 
            sx: screenX, 
            sy: screenY,
            lx: logicalPt.x,
            ly: logicalPt.y
        };
    }

    // 更新绘制路径
    function updateDrawPath() {
        if (screenPoints.length < 2) {
            drawPath.setAttribute('d', '');
            return;
        }
        var d = 'M' + screenPoints[0].sx + ',' + screenPoints[0].sy;
        for (var i = 1; i < screenPoints.length; i++) {
            d += ' L' + screenPoints[i].sx + ',' + screenPoints[i].sy;
        }
        drawPath.setAttribute('d', d);
    }

    // 鼠标事件
    overlay.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        isDrawing = true;
        screenPoints = [];
        logicalPoints = [];
        var pt = getEventPoints(e);
        screenPoints.push(pt);
        logicalPoints.push(pt);
    });

    overlay.addEventListener('mousemove', function (e) {
        if (!isDrawing) return;
        e.preventDefault();
        e.stopPropagation();
        var pt = getEventPoints(e);
        screenPoints.push(pt);
        logicalPoints.push(pt);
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
        screenPoints = [];
        logicalPoints = [];
        isDrawing = false;
        drawPath.setAttribute('d', '');
    });

    // 确认保存
    btnConfirm.addEventListener('click', function (e) {
        e.stopPropagation();

        if (logicalPoints.length >= 2) {
            var pts = logicalPoints.map(p => ({ x: p.lx, y: p.ly }));
            // 使用10.0的epsilon，使航点数量更少、更平滑，避免产生过多密集点
            var simplified = douglasPeucker(pts, 10.0); 

            if (simplified.length >= 2) {
                graph.getModel().beginUpdate();
                try {
                    var newGeo = graph.getModel().getGeometry(cell).clone();
                    
                    newGeo.sourcePoint = new mxPoint(simplified[0].x, simplified[0].y);
                    newGeo.targetPoint = new mxPoint(simplified[simplified.length - 1].x, simplified[simplified.length - 1].y);
                    
                    var waypoints = [];
                    for (var i = 1; i < simplified.length - 1; i++) {
                        waypoints.push(new mxPoint(simplified[i].x, simplified[i].y));
                    }
                    newGeo.points = waypoints.length > 0 ? waypoints : null;
                    
                    graph.getModel().setGeometry(cell, newGeo);
                } finally {
                    graph.getModel().endUpdate();
                }
            }
        }

        graph.setEnabled(true);
        cleanup();
        graph.refresh();
        
        if (window.ui && window.ui.ruochenResetPipStyle) {
            setTimeout(() => window.ui.ruochenResetPipStyle(), 50);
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
        window.__svgFlowLineDrawing = null;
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

export default {};
