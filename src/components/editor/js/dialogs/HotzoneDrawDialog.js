/* eslint-disable */
import { mxEvent, mxUtils } from "../../core/mxgraph";
import BaseDialog from "./BaseDialog";

export default HotzoneDrawDialog;

function HotzoneDrawDialog(editorUi, cell, sureCallBack, cancelCallBack) {
    BaseDialog.call(this, editorUi);
    this.cell = cell;
    this.sureCallBack = sureCallBack;
    this.cancelCallBack = cancelCallBack;
    this.drawPoints = [];
    this.isDrawing = false;
    this.init();
}

mxUtils.extend(HotzoneDrawDialog, BaseDialog);

HotzoneDrawDialog.prototype.init = function () {
    const graph = this.editorUi.editor.graph;
    const style = graph.getCellStyle(this.cell);
    const geo = this.cell.geometry;
    const w = Math.round(geo.width);
    const h = Math.round(geo.height);

    // 容器
    this.container.style.cssText = 'padding:0;background:#fff;border-radius:8px;overflow:hidden;';

    // 标题栏
    const header = this.createTag('div', '');
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:#f5f7fa;border-bottom:1px solid #e4e7ed;';
    header.innerHTML = '<span style="font-size:14px;font-weight:600;color:#303133;">绘制热区形状</span>' +
        '<span style="font-size:12px;color:#909399;">按住鼠标左键自由绘制，松开完成</span>';
    this.container.appendChild(header);

    // Canvas区域
    const canvasWrap = this.createTag('div', '');
    canvasWrap.style.cssText = 'padding:16px;display:flex;justify-content:center;background:#fafafa;';
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.style.cssText = 'border:2px dashed #dcdfe6;border-radius:4px;cursor:crosshair;background:#fff;';
    this.canvasCtx = this.canvas.getContext('2d');
    this.drawExistingPath(style.hotzonePath, w, h);
    canvasWrap.appendChild(this.canvas);
    this.container.appendChild(canvasWrap);

    // 按钮栏
    const footer = this.createTag('div', '');
    footer.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid #e4e7ed;';

    const btnClear = this.createBtn('清除重绘', '');
    btnClear.style.cssText = 'padding:8px 16px;border:1px solid #dcdfe6;border-radius:4px;background:#fff;color:#606266;font-size:13px;cursor:pointer;';
    btnClear.onclick = mxUtils.bind(this, function () {
        this.drawPoints = [];
        this.redrawCanvas(w, h);
    });

    const btnCancel = this.createBtn('取消', '');
    btnCancel.style.cssText = 'padding:8px 16px;border:1px solid #dcdfe6;border-radius:4px;background:#fff;color:#606266;font-size:13px;cursor:pointer;';
    btnCancel.onclick = mxUtils.bind(this, function () {
        this.editorUi.hideDialog(true, false);
        if (this.cancelCallBack) this.cancelCallBack();
    });

    const btnConfirm = this.createBtn('确认', '');
    btnConfirm.style.cssText = 'padding:8px 20px;border:none;border-radius:4px;background:#409eff;color:#fff;font-size:13px;cursor:pointer;';
    btnConfirm.onclick = mxUtils.bind(this, function () {
        const pathStr = this.simplifyToSvgPath(w, h);
        this.editorUi.hideDialog(true, false);
        if (this.sureCallBack) this.sureCallBack(pathStr);
    });

    footer.appendChild(btnClear);
    footer.appendChild(btnCancel);
    footer.appendChild(btnConfirm);
    this.container.appendChild(footer);

    // Canvas事件绑定
    this.canvas.addEventListener('mousedown', mxUtils.bind(this, function (e) {
        this.isDrawing = true;
        this.drawPoints = [];
        const rect = this.canvas.getBoundingClientRect();
        const pt = this.getCanvasPoint(e, rect);
        this.drawPoints.push(pt);
    }));

    this.canvas.addEventListener('mousemove', mxUtils.bind(this, function (e) {
        if (!this.isDrawing) return;
        const rect = this.canvas.getBoundingClientRect();
        const pt = this.getCanvasPoint(e, rect);
        this.drawPoints.push(pt);
        this.redrawCanvas(w, h);
    }));

    this.canvas.addEventListener('mouseup', mxUtils.bind(this, function () {
        this.isDrawing = false;
    }));

    this.canvas.addEventListener('mouseleave', mxUtils.bind(this, function () {
        if (this.isDrawing) {
            this.isDrawing = false;
        }
    }));
};

HotzoneDrawDialog.prototype.getCanvasPoint = function (e, rect) {
    return {
        x: (e.clientX - rect.left) * (this.canvas.width / rect.width),
        y: (e.clientY - rect.top) * (this.canvas.height / rect.height)
    };
};

HotzoneDrawDialog.prototype.drawExistingPath = function (pathStr, w, h) {
    if (!pathStr) return;
    const ctx = this.canvasCtx;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    const path = new Path2D(pathStr);
    ctx.fillStyle = 'rgba(0, 120, 255, 0.15)';
    ctx.fill(path);
    ctx.strokeStyle = 'rgba(0, 120, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke(path);
};

HotzoneDrawDialog.prototype.redrawCanvas = function (w, h) {
    const ctx = this.canvasCtx;
    ctx.clearRect(0, 0, w, h);

    if (this.drawPoints.length < 2) return;

    ctx.beginPath();
    ctx.moveTo(this.drawPoints[0].x, this.drawPoints[0].y);
    for (let i = 1; i < this.drawPoints.length; i++) {
        ctx.lineTo(this.drawPoints[i].x, this.drawPoints[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 120, 255, 0.15)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 120, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
};

// Douglas-Peucker路径简化
HotzoneDrawDialog.prototype.simplifyToSvgPath = function (w, h) {
    if (this.drawPoints.length < 3) return '';

    const simplified = this.douglasPeucker(this.drawPoints, 2.0);
    if (simplified.length < 3) return '';

    let d = 'M' + Math.round(simplified[0].x) + ',' + Math.round(simplified[0].y);
    for (let i = 1; i < simplified.length; i++) {
        d += ' L' + Math.round(simplified[i].x) + ',' + Math.round(simplified[i].y);
    }
    d += ' Z';
    return d;
};

HotzoneDrawDialog.prototype.douglasPeucker = function (points, epsilon) {
    if (points.length <= 2) return points;

    let maxDist = 0;
    let maxIndex = 0;
    const start = points[0];
    const end = points[points.length - 1];

    for (let i = 1; i < points.length - 1; i++) {
        const dist = this.perpendicularDist(points[i], start, end);
        if (dist > maxDist) {
            maxDist = dist;
            maxIndex = i;
        }
    }

    if (maxDist > epsilon) {
        const left = this.douglasPeucker(points.slice(0, maxIndex + 1), epsilon);
        const right = this.douglasPeucker(points.slice(maxIndex), epsilon);
        return left.slice(0, -1).concat(right);
    }

    return [start, end];
};

HotzoneDrawDialog.prototype.perpendicularDist = function (point, lineStart, lineEnd) {
    const dx = lineEnd.x - lineStart.x;
    const dy = lineEnd.y - lineStart.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.sqrt((point.x - lineStart.x) ** 2 + (point.y - lineStart.y) ** 2);
    let t = ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const projX = lineStart.x + t * dx;
    const projY = lineStart.y + t * dy;
    return Math.sqrt((point.x - projX) ** 2 + (point.y - projY) ** 2);
};
