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
    var hotzonePath = style.hotzonePath || '';

    // 安全校验：防范存储型 XSS，仅允许 SVG Path 的标准指令与数值字符
    var safePathRegex = /^[MmLlHhVvCcSsQqTtAaZz0-9\s,\.\-+]+$/;
    if (hotzonePath && !safePathRegex.test(hotzonePath)) {
        console.warn('[Security Warning] Invalid characters in hotzonePath, dropping value to prevent XSS:', hotzonePath);
        hotzonePath = '';
    }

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

// ========== 画布上手绘模式与多边形绘制 ==========

window.__hotzoneDrawing = null;

window.__hotzoneStartDraw = function (cell, mode) {
    var graph = window.graph || window._editorGraph;
    if (!graph) return;
    if (window.__hotzoneDrawing) return; // 防止重复进入

    var currentMode = mode || 'freehand'; // 'freehand' 或 'polygon'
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
    overlay.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:9999;cursor:default;user-select:none;-webkit-user-select:none;-moz-user-select:none;-ms-user-select:none;';

    // 阻止浏览器拖拽与选择默认行为，防止手绘拖拽时鼠标指针被系统隐藏或变为不可用状态
    overlay.addEventListener('selectstart', function (e) { e.preventDefault(); });
    overlay.addEventListener('dragstart', function (e) { e.preventDefault(); });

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

    // 多边形起点高亮圆点
    var startHighlightCircle = document.createElementNS(svgNS, 'circle');
    startHighlightCircle.setAttribute('r', '5');
    startHighlightCircle.setAttribute('fill', '#ffffff');
    startHighlightCircle.setAttribute('stroke', '#ff6600');
    startHighlightCircle.setAttribute('stroke-width', '2');
    startHighlightCircle.style.display = 'none';
    svg.appendChild(startHighlightCircle);

    graphContainer.appendChild(overlay);

    // 工具栏
    var toolbar = document.createElement('div');
    toolbar.style.cssText = 'position:fixed;top:50%;right:20px;transform:translateY(-50%);background:#ffffff;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,0.15);padding:16px;display:flex;flex-direction:column;gap:12px;z-index:10001;width:240px;font-family:PingFang SC,Microsoft YaHei,sans-serif;border:1px solid #e4e7ed;';

    var titleEl = document.createElement('div');
    titleEl.textContent = '热区编辑工具';
    titleEl.style.cssText = 'font-size:14px;font-weight:600;color:#1f2f3d;text-align:center;margin-bottom:2px;';
    toolbar.appendChild(titleEl);

    // 模式切换选项卡 (Segmented Control)
    var modeTabContainer = document.createElement('div');
    modeTabContainer.style.cssText = 'display:flex;background:#f5f7fa;border-radius:6px;padding:3px;margin-bottom:4px;';

    var tabFreehand = document.createElement('button');
    tabFreehand.textContent = '自由手绘';
    tabFreehand.style.cssText = 'flex:1;border:none;border-radius:4px;padding:6px 0;font-size:12px;cursor:pointer;transition:all 0.2s ease;';

    var tabPolygon = document.createElement('button');
    tabPolygon.textContent = '多边形绘制';
    tabPolygon.style.cssText = 'flex:1;border:none;border-radius:4px;padding:6px 0;font-size:12px;cursor:pointer;transition:all 0.2s ease;';

    modeTabContainer.appendChild(tabFreehand);
    modeTabContainer.appendChild(tabPolygon);
    toolbar.appendChild(modeTabContainer);

    // 提示文本区
    var tipEl = document.createElement('div');
    tipEl.style.cssText = 'font-size:11px;color:#909399;line-height:1.5;background:#fafafc;padding:8px;border-radius:6px;border:1px solid #f0f2f5;';
    toolbar.appendChild(tipEl);

    // 智能吸附复选框
    var snapContainer = document.createElement('label');
    snapContainer.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:12px;color:#606266;cursor:pointer;margin-top:4px;user-select:none;';

    var snapCheckbox = document.createElement('input');
    snapCheckbox.type = 'checkbox';
    snapCheckbox.checked = true;
    snapCheckbox.style.cssText = 'cursor:pointer;margin:0;';

    snapContainer.appendChild(snapCheckbox);
    snapContainer.appendChild(document.createTextNode('启用智能正交吸附(自动拉直)'));
    toolbar.appendChild(snapContainer);

    var sep = document.createElement('div');
    sep.style.cssText = 'height:1px;background:#e4e7ed;margin:4px 0;';
    toolbar.appendChild(sep);

    var btnConfirm = document.createElement('button');
    btnConfirm.textContent = '确认保存';
    btnConfirm.style.cssText = 'padding:8px;border:none;border-radius:6px;background:#409eff;color:#ffffff;font-size:13px;font-weight:600;cursor:pointer;transition:background 0.2s ease;';
    btnConfirm.onmouseenter = function() { this.style.background = '#66b1ff'; };
    btnConfirm.onmouseleave = function() { this.style.background = '#409eff'; };
    toolbar.appendChild(btnConfirm);

    var btnClear = document.createElement('button');
    btnClear.textContent = '清除重绘';
    btnClear.style.cssText = 'padding:8px;border:1px solid #dcdfe6;border-radius:6px;background:#ffffff;color:#606266;font-size:13px;cursor:pointer;transition:all 0.2s ease;';
    btnClear.onmouseenter = function() { this.style.color = '#409eff'; this.style.borderColor = '#c6e2ff'; this.style.background = '#ecf5ff'; };
    btnClear.onmouseleave = function() { this.style.color = '#606266'; this.style.borderColor = '#dcdfe6'; this.style.background = '#ffffff'; };
    toolbar.appendChild(btnClear);

    var btnCancel = document.createElement('button');
    btnCancel.textContent = '取消退出';
    btnCancel.style.cssText = 'padding:8px;border:1px solid #dcdfe6;border-radius:6px;background:#ffffff;color:#606266;font-size:13px;cursor:pointer;transition:all 0.2s ease;';
    btnCancel.onmouseenter = function() { this.style.color = '#f56c6c'; this.style.borderColor = '#fde2e2'; this.style.background = '#fef0f0'; };
    btnCancel.onmouseleave = function() { this.style.color = '#606266'; this.style.borderColor = '#dcdfe6'; this.style.background = '#ffffff'; };
    toolbar.appendChild(btnCancel);

    document.body.appendChild(toolbar);

    // 绘制状态变量
    var drawPoints = [];
    var isDrawing = false;
    var isCtrlPressed = false;
    var ctrlStartIndex = -1;
    var ctrlStartPt = null;
    var isShiftActiveInFreehand = false;
    var shiftStartPt = null;
    var shiftStartIndex = -1;
    var lastMousePt = null;
    var tempPoint = null;
    var shiftActive = false;

    window.__hotzoneDrawing = {
        overlay: overlay,
        toolbar: toolbar,
        cell: cell,
        origDiv: origDiv
    };

    // 禁用graph交互
    graph.setEnabled(false);

    // 更新模式相关的 UI 及提示文字
    function updateModeUI() {
        if (currentMode === 'freehand') {
            tabFreehand.style.cssText += 'background:#409eff;color:#ffffff;font-weight:600;box-shadow:0 2px 4px rgba(64,158,255,0.2);';
            tabPolygon.style.cssText += 'background:transparent;color:#606266;font-weight:normal;box-shadow:none;';
            tipEl.innerHTML = '<div style="margin-bottom:4px;color:#303133;"><b>自由手绘模式操作：</b></div>' +
                '1. 按住鼠标左键并拖拽绘制自由形状<br/>' +
                '2. 按住 <code style="background:#eee;padding:1px 3px;border-radius:3px;font-family:monospace;">Shift</code> 锁定方向为 15° 间隔的 24 个方向之一<br/>' +
                '3. 按住 <code style="background:#eee;padding:1px 3px;border-radius:3px;font-family:monospace;">Ctrl</code> 将当前点作为起点以直线连接到释放 CTRL 的鼠标位置';
        } else {
            tabPolygon.style.cssText += 'background:#409eff;color:#ffffff;font-weight:600;box-shadow:0 2px 4px rgba(64,158,255,0.2);';
            tabFreehand.style.cssText += 'background:transparent;color:#606266;font-weight:normal;box-shadow:none;';
            tipEl.innerHTML = '<div style="margin-bottom:4px;color:#303133;"><b>多边形绘制模式操作：</b></div>' +
                '1. 鼠标单击画布确定多边形的顶点<br/>' +
                '2. 按住 <code style="background:#eee;padding:1px 3px;border-radius:3px;font-family:monospace;">Shift</code> 限制连线方向为 15° 间隔的 24 个方向之一<br/>' +
                '3. 移至起点处点击（带吸附）或双击、按 Enter 闭合形状';
        }
        
        // 模式切换时，重置非全局绘制状态，避免状态冲突
        isDrawing = false;
        isCtrlPressed = false;
        ctrlStartPt = null;
        ctrlStartIndex = -1;
        isShiftActiveInFreehand = false;
        shiftStartPt = null;
        shiftStartIndex = -1;
        tempPoint = null;
        if (startHighlightCircle) startHighlightCircle.style.display = 'none';
        
        // 保持绘制的点以便继续，如果需要也可以在此处清空
        updateDrawPath();
    }

    // 绑定切换选项卡事件
    tabFreehand.addEventListener('click', function(e) {
        e.stopPropagation();
        if (currentMode !== 'freehand') {
            currentMode = 'freehand';
            updateModeUI();
        }
    });

    tabPolygon.addEventListener('click', function(e) {
        e.stopPropagation();
        if (currentMode !== 'polygon') {
            currentMode = 'polygon';
            updateModeUI();
        }
    });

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
        if (drawPoints.length === 0) {
            drawPath.setAttribute('d', '');
            return;
        }

        var d = 'M' + drawPoints[0].x + ',' + drawPoints[0].y;
        for (var i = 1; i < drawPoints.length; i++) {
            d += ' L' + drawPoints[i].x + ',' + drawPoints[i].y;
        }

        if (currentMode === 'freehand') {
            // 如果在自由手绘中按住了 CTRL，需要绘制直线段预览
            if (isCtrlPressed && ctrlStartPt && tempPoint) {
                var targetPt = tempPoint;
                if (shiftActive) {
                    targetPt = constrainPoint(ctrlStartPt, tempPoint);
                }
                d += ' L' + targetPt.x + ',' + targetPt.y;
            } else if (isShiftActiveInFreehand && shiftStartPt && tempPoint) {
                // 如果在自由手绘中按住了 SHIFT，需要绘制正交约束直线段预览
                var targetPt = constrainPoint(shiftStartPt, tempPoint);
                d += ' L' + targetPt.x + ',' + targetPt.y;
            }
            if (drawPoints.length >= 2 || (isCtrlPressed && ctrlStartPt && tempPoint) || (isShiftActiveInFreehand && shiftStartPt && tempPoint)) {
                d += ' Z';
            }
        } else {
            // 多边形模式下，如果正在绘制，显示临时连线到当前鼠标位置
            if (isDrawing && tempPoint) {
                var targetPt = tempPoint;
                if (shiftActive && drawPoints.length > 0) {
                    targetPt = constrainPoint(drawPoints[drawPoints.length - 1], tempPoint);
                }
                d += ' L' + targetPt.x + ',' + targetPt.y;
            }
            if (drawPoints.length >= 2) {
                d += ' Z';
            }
        }

        drawPath.setAttribute('d', d);
    }

    // 初始化 UI 呈现
    updateModeUI();

    // 鼠标事件
    overlay.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();

        var pt = overlayToSvg(e);
        lastMousePt = pt;

        if (currentMode === 'freehand') {
            isDrawing = true;
            drawPoints = [];
            if (existingPathEl) existingPathEl.style.display = 'none';

            isCtrlPressed = e.ctrlKey;
            isShiftActiveInFreehand = e.shiftKey;
            ctrlStartPt = null;
            ctrlStartIndex = -1;
            shiftStartPt = null;
            shiftStartIndex = -1;

            if (isCtrlPressed) {
                ctrlStartPt = pt;
                drawPoints.push(pt);
                ctrlStartIndex = 0;
            } else if (isShiftActiveInFreehand) {
                shiftStartPt = pt;
                drawPoints.push(pt);
                shiftStartIndex = 0;
            } else {
                drawPoints.push(pt);
            }
            updateDrawPath();
        } else {
            // 多边形模式
            if (!isDrawing) {
                isDrawing = true;
                drawPoints = [];
                if (existingPathEl) existingPathEl.style.display = 'none';
                drawPoints.push(pt);
            } else {
                // 如果按住了 Shift，约束当前点击的点
                if (e.shiftKey && drawPoints.length > 0) {
                    pt = constrainPoint(drawPoints[drawPoints.length - 1], pt);
                }

                // 判断是否靠近起点，若 <= 10 像素则闭合多边形
                var startPt = drawPoints[0];
                var dist = Math.sqrt(Math.pow(pt.x - startPt.x, 2) + Math.pow(pt.y - startPt.y, 2));
                if (dist <= 10 && drawPoints.length >= 3) {
                    isDrawing = false;
                    if (startHighlightCircle) startHighlightCircle.style.display = 'none';
                } else {
                    drawPoints.push(pt);
                }
            }
            updateDrawPath();
        }
    });

    overlay.addEventListener('mousemove', function (e) {
        var pt = overlayToSvg(e);
        lastMousePt = pt;
        shiftActive = e.shiftKey;

        if (!isDrawing) return;

        e.preventDefault();
        e.stopPropagation();

        if (currentMode === 'freehand') {
            // 双重校验 CTRL 状态变化，以防丢失 keydown/keyup
            if (e.ctrlKey && !isCtrlPressed) {
                isCtrlPressed = true;
                if (drawPoints.length > 0) {
                    ctrlStartPt = drawPoints[drawPoints.length - 1];
                    ctrlStartIndex = drawPoints.length - 1;
                } else {
                    ctrlStartPt = pt;
                    drawPoints.push(pt);
                    ctrlStartIndex = 0;
                }
            } else if (!e.ctrlKey && isCtrlPressed) {
                isCtrlPressed = false;
                var endPt = pt;
                if (e.shiftKey && ctrlStartPt) {
                    endPt = constrainPoint(ctrlStartPt, pt);
                }
                drawPoints.push(endPt);
                ctrlStartPt = null;
                ctrlStartIndex = -1;
            }

            // 双重校验 SHIFT 状态变化，以防丢失 keydown/keyup
            if (e.shiftKey && !isShiftActiveInFreehand) {
                isShiftActiveInFreehand = true;
                if (drawPoints.length > 0) {
                    shiftStartPt = drawPoints[drawPoints.length - 1];
                    shiftStartIndex = drawPoints.length - 1;
                } else {
                    shiftStartPt = pt;
                    drawPoints.push(pt);
                    shiftStartIndex = 0;
                }
            } else if (!e.shiftKey && isShiftActiveInFreehand) {
                isShiftActiveInFreehand = false;
                if (shiftStartPt) {
                    var endPt = constrainPoint(shiftStartPt, pt);
                    drawPoints.push(endPt);
                }
                shiftStartPt = null;
                shiftStartIndex = -1;
            }

            if (isCtrlPressed || isShiftActiveInFreehand) {
                tempPoint = pt;
            } else {
                drawPoints.push(pt);
            }
            updateDrawPath();
        } else {
            // 多边形模式
            tempPoint = pt;
            
            // 如果靠近起点，则在起点显示高亮效果
            if (drawPoints.length >= 3) {
                var startPt = drawPoints[0];
                var targetPt = tempPoint;
                if (shiftActive) {
                    targetPt = constrainPoint(drawPoints[drawPoints.length - 1], tempPoint);
                }
                var dist = Math.sqrt(Math.pow(targetPt.x - startPt.x, 2) + Math.pow(targetPt.y - startPt.y, 2));
                if (dist <= 10) {
                    startHighlightCircle.setAttribute('cx', startPt.x);
                    startHighlightCircle.setAttribute('cy', startPt.y);
                    startHighlightCircle.style.display = '';
                } else {
                    startHighlightCircle.style.display = 'none';
                }
            } else {
                startHighlightCircle.style.display = 'none';
            }
            
            updateDrawPath();
        }
    });

    overlay.addEventListener('mouseup', function (e) {
        if (!isDrawing) return;
        e.preventDefault();
        e.stopPropagation();

        if (currentMode === 'freehand') {
            isDrawing = false;
            // 鼠标松开时若依然按着 Ctrl，补充直线段的终点
            if (isCtrlPressed) {
                var pt = overlayToSvg(e);
                if (shiftActive && ctrlStartPt) {
                    pt = constrainPoint(ctrlStartPt, pt);
                }
                drawPoints.push(pt);
                isCtrlPressed = false;
                ctrlStartPt = null;
                ctrlStartIndex = -1;
            }
            // 鼠标松开时若依然按着 Shift，补充正交直线段的终点
            if (isShiftActiveInFreehand) {
                var pt = overlayToSvg(e);
                if (shiftStartPt) {
                    pt = constrainPoint(shiftStartPt, pt);
                }
                drawPoints.push(pt);
                isShiftActiveInFreehand = false;
                shiftStartPt = null;
                shiftStartIndex = -1;
            }
            updateDrawPath();
        }
    });

    // 双击直接完成并闭合多边形
    overlay.addEventListener('dblclick', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (currentMode === 'polygon' && isDrawing && drawPoints.length >= 3) {
            isDrawing = false;
            if (startHighlightCircle) startHighlightCircle.style.display = 'none';
            updateDrawPath();
        }
    });

    // 清除重绘
    btnClear.addEventListener('click', function (e) {
        e.stopPropagation();
        drawPoints = [];
        isDrawing = false;
        isCtrlPressed = false;
        ctrlStartPt = null;
        ctrlStartIndex = -1;
        isShiftActiveInFreehand = false;
        shiftStartPt = null;
        shiftStartIndex = -1;
        tempPoint = null;
        if (startHighlightCircle) startHighlightCircle.style.display = 'none';
        drawPath.setAttribute('d', '');
        if (existingPathEl) existingPathEl.style.display = '';
    });

    // 确认保存
    btnConfirm.addEventListener('click', function (e) {
        e.stopPropagation();

        var pathToSave = '';
        var newGeo = null;
        
        // 若在多边形绘制中没有点击闭合，确认时自动闭合
        if (currentMode === 'polygon' && isDrawing) {
            isDrawing = false;
        }

        if (drawPoints.length >= 3) {
            var pointsToProcess = drawPoints;
            
            // 如果启用了智能对齐吸附，则将多边形横平竖直边拉直
            if (snapCheckbox.checked) {
                pointsToProcess = straightenPath(drawPoints, 8);
            }

            var simplified = douglasPeucker(pointsToProcess, 2.0);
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

        // 保存热区数据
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

    // 键盘监听
    function onKeyDown(e) {
        if (e.key === 'Escape') {
            e.stopPropagation();
            graph.setEnabled(true);
            cleanup();
            graph.refresh();
        } else if (e.key === 'Control') {
            if (isDrawing && currentMode === 'freehand' && !isCtrlPressed && lastMousePt) {
                isCtrlPressed = true;
                ctrlStartPt = lastMousePt;
                drawPoints.push(ctrlStartPt);
                ctrlStartIndex = drawPoints.length - 1;
                updateDrawPath();
            }
        } else if (e.key === 'Shift') {
            shiftActive = true;
            if (isDrawing && currentMode === 'freehand' && !isShiftActiveInFreehand && lastMousePt) {
                isShiftActiveInFreehand = true;
                shiftStartPt = drawPoints[drawPoints.length - 1] || lastMousePt;
                shiftStartIndex = drawPoints.indexOf(shiftStartPt);
            }
            updateDrawPath();
        } else if (e.key === 'Enter') {
            if (currentMode === 'polygon' && isDrawing && drawPoints.length >= 3) {
                isDrawing = false;
                if (startHighlightCircle) startHighlightCircle.style.display = 'none';
                updateDrawPath();
            }
        }
    }

    function onKeyUp(e) {
        if (e.key === 'Control') {
            if (isDrawing && currentMode === 'freehand' && isCtrlPressed && lastMousePt) {
                isCtrlPressed = false;
                var pt = lastMousePt;
                if (shiftActive) {
                    pt = constrainPoint(ctrlStartPt, lastMousePt);
                }
                drawPoints.push(pt);
                ctrlStartPt = null;
                ctrlStartIndex = -1;
                updateDrawPath();
            }
        } else if (e.key === 'Shift') {
            shiftActive = false;
            if (isDrawing && currentMode === 'freehand' && isShiftActiveInFreehand && lastMousePt) {
                isShiftActiveInFreehand = false;
                if (shiftStartPt) {
                    var pt = constrainPoint(shiftStartPt, lastMousePt);
                    drawPoints.push(pt);
                }
                shiftStartPt = null;
                shiftStartIndex = -1;
            }
            updateDrawPath();
        }
    }

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keyup', onKeyUp, true);

    function cleanup() {
        document.removeEventListener('keydown', onKeyDown, true);
        document.removeEventListener('keyup', onKeyUp, true);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (toolbar.parentNode) toolbar.parentNode.removeChild(toolbar);
        if (origDiv) origDiv.style.display = '';
        window.__hotzoneDrawing = null;
    }
};

// 15度角正交化顶点约束计算（支持24个方向）
function constrainPoint(lastPt, currPt) {
    if (!lastPt) return currPt;
    var dx = currPt.x - lastPt.x;
    var dy = currPt.y - lastPt.y;
    var angle = Math.atan2(dy, dx) * 180 / Math.PI;
    
    // 限制为 15 度的整数倍（24个方向）
    var snappedAngle = Math.round(angle / 15) * 15;
    var rad = snappedAngle * Math.PI / 180;
    
    var len = Math.sqrt(dx * dx + dy * dy);
    
    var ldx = currPt.lx - lastPt.lx;
    var ldy = currPt.ly - lastPt.ly;
    var llen = Math.sqrt(ldx * ldx + ldy * ldy);
    
    var snappedPt = {
        x: Math.round(lastPt.x + len * Math.cos(rad)),
        y: Math.round(lastPt.y + len * Math.sin(rad)),
        lx: Math.round(lastPt.lx + llen * Math.cos(rad)),
        ly: Math.round(lastPt.ly + llen * Math.sin(rad))
    };
    
    return snappedPt;
}

// 智能正交化/直角吸附过滤器：自动拉直几乎垂直或水平的边
function straightenPath(points, threshold) {
    if (points.length < 3) return points;
    threshold = threshold || 8;
    var result = JSON.parse(JSON.stringify(points));
    var n = result.length;
    for (var i = 0; i < n; i++) {
        var curr = result[i];
        var next = result[(i + 1) % n];
        var dx = Math.abs(next.lx - curr.lx);
        var dy = Math.abs(next.ly - curr.ly);
        if (dx <= threshold) {
            // 几乎垂直，强制对齐 X 坐标
            var avgX = Math.round((curr.x + next.x) / 2);
            var avgLx = Math.round((curr.lx + next.lx) / 2);
            curr.x = next.x = avgX;
            curr.lx = next.lx = avgLx;
        } else if (dy <= threshold) {
            // 几乎水平，强制对齐 Y 坐标
            var avgY = Math.round((curr.y + next.y) / 2);
            var avgLy = Math.round((curr.ly + next.ly) / 2);
            curr.y = next.y = avgY;
            curr.ly = next.ly = avgLy;
        }
    }
    return result;
}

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

// 点到线段距离计算
function perpendicularDist(point, lineStart, lineEnd) {
    var dx = lineEnd.x - lineStart.x, dy = lineEnd.y - lineStart.y;
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.sqrt((point.x - lineStart.x) * (point.x - lineStart.x) + (point.y - lineStart.y) * (point.y - lineStart.y));
    var t = ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    var px = lineStart.x + t * dx, py = lineStart.y + t * dy;
    return Math.sqrt((point.x - px) * (point.x - px) + (point.y - py) * (point.y - py));
}
