/* eslint-disable */
import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";

/**
 * mxRc_iframe
 * 自定义 iframe 播放窗口组件
 * 
 * @param {mxRectangle} bounds 边界对象
 * @param {string} fill 填充颜色
 * @param {string} stroke 边框颜色
 * @param {number} strokewidth 边框宽度
 * @constructor
 */
function mxRc_iframe(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 0;
}

mxUtils.extend(mxRc_iframe, mxShape);

// 定义组件的常量标识
mxRc_iframe.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_iframe',
};

/**
 * 绘制顶点形状
 */
mxRc_iframe.prototype.paintVertexShape = function (c, x, y, w, h) {
    this.foreground(c, x, y, w, h);
};

/**
 * 绘制前台展示内容（在此处渲染 iframe HTML 节点）
 */
mxRc_iframe.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        const cell = this.state.cell;
        const divId = 'div_mxRc_iframe_' + cell.id;
        cell.setAttribute('divId', divId);
        
        const graph = this.state.view.graph;
        const style = graph.getCellStyle(cell);
        
        // 获取配置属性
        let iframeUrl = style['iframeUrl'] || '';
        let iframeHtml = style['iframeHtml'] || '';
        
        // 自动格式化 URL：如果输入的是 IP 或域名加端口等纯地址（例如 192.168.100.181:8083），自动添加 http:// 前缀，防止被浏览器当作相对路径解析
        if (iframeUrl) {
            iframeUrl = iframeUrl.trim();
            if (!/^https?:\/\//i.test(iframeUrl) && !/^\/\//.test(iframeUrl) && !/^\.?\//.test(iframeUrl)) {
                iframeUrl = 'http://' + iframeUrl;
            }
        }
        
        // 构造 iframe 的内容
        let iframeSrc = '';
        if (iframeHtml) {
            // 对 HTML 代码中的双引号进行转义，防止破坏外层属性包裹
            let escapedHtml = iframeHtml.replace(/"/g, '&quot;');
            iframeSrc = '<iframe srcdoc="' + escapedHtml + '" style="width:100%;height:100%;border:none;background:#ffffff;" sandbox="allow-scripts allow-same-origin"></iframe>';
        } else if (iframeUrl) {
            iframeSrc = '<iframe src="' + iframeUrl + '" style="width:100%;height:100%;border:none;background:#ffffff;" sandbox="allow-scripts allow-same-origin"></iframe>';
        } else {
            iframeSrc = '<div style="color:#aaa;font-size:12px;text-align:center;padding-top:40px;height:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;">' +
                '<span>iframe窗口</span>' +
                '<span style="font-size:10px;margin-top:4px;">请在属性面板中配置 URL 或 HTML 内容</span>' +
                '</div>';
        }
        let htmlStr = '';
        if (graph.isChromeless) {
            // 运行/预览状态：直接渲染 iframe 容器，全高度宽度撑满
            htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div" style="width:' + w + 'px;height:' + h + 'px;overflow:hidden;background:#000;">' + iframeSrc + '</div>';
        } else {
            // 编辑器状态：在 iframe 顶层加一个绝对定位的半透明遮罩层 (pointer-events: auto)，拦截鼠标点击、拖拽事件，
            // 使得用户可以在画布中正常选中、缩放、平移该图元，且不影响其拖拽体验。
            htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div" style="width:' + w + 'px;height:' + h + 'px;position:relative;overflow:hidden;background:#1a1a2e;border:1px dashed #409eff;">' +
                iframeSrc +
                '<div style="position:absolute;top:0;left:0;width:100%;height:100%;background:rgba(26,26,46,0.2);cursor:move;z-index:999;display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;text-shadow:1px 1px 2px #000;user-select:none;">' +
                '<div style="text-align:center;pointer-events:none;padding:10px;">' +
                '<div style="font-weight:bold;margin-bottom:4px;font-size:13px;color:#409eff;">Iframe 窗口 (编辑中)</div>' +
                '<div style="font-size:10px;color:#e0e0e0;word-break:break-all;max-width:' + (w - 20) + 'px;line-height:1.2;">' + (iframeUrl || (iframeHtml ? '自定义网页(HTML)' : '双击或在右侧配置属性')) + '</div>' +
                '</div>' +
                '</div>' +
                '</div>';
        }

        // 使用 mxGraph 的 text 机制将 HTML 代码块写入 Vertex 中渲染为 DOM 节点
        c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);
    }
};

export default mxRc_iframe;
