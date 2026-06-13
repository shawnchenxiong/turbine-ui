/* eslint-disable */
/**
 * 轮播窗口组件 Shape 定义
 *
 * 预加载+缓存模式：所有页面同时创建，切换时只切换显示/隐藏
 * 禁用操作：透明覆盖层阻止iframe交互
 * CSS zoom 缩放组态页面适配窗口（cover 模式，始终铺满）
 */

import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";

export default mxRc_carouselWindow;

var carouselInstances = {};
var carouselTimers = {};
var carouselPageIndex = {};

function mxRc_carouselWindow(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 1;
}

mxUtils.extend(mxRc_carouselWindow, mxShape);

mxRc_carouselWindow.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_carouselWindow',
};

mxRc_carouselWindow.prototype.paintVertexShape = function (c, x, y, w, h) {
    try {
        this.foreground(c, x, y, w, h);
    } catch (e) {
        console.error('[Carousel Debug] paintVertexShape foreground ERROR:', e);
    }
};

mxRc_carouselWindow.prototype.foreground = function (c, x, y, w, h) {
    if (!this.antiAlias) return;

    var cell = this.state.cell;
    var graph = this.state.view.graph;
    var style = graph.getCellStyle(cell);
    var divId = 'div_carousel_' + cell.id;
    cell.setAttribute('divId', divId);

    var pagesStr = mxUtils.getValue(style, 'carouselPages', '[]');
    var pages = [];
    try { 
        pages = JSON.parse(pagesStr); 
    } catch (e) { 
        console.error('[Carousel Debug] 解析 carouselPages JSON 异常:', e, '原始数据:', pagesStr);
        pages = []; 
    }

    var isRuntime = graph.isChromeless === true
        || !graph.isEnabled()
        || (graph.editor && graph.editor.chromeless === true)
        || (typeof window !== 'undefined' && window.location && window.location.pathname === '/preview');


    // ★ 创建容器时立即填入 loading 状态，避免黑屏
    var loadingHtml = isRuntime && pages.length > 0
        ? '<div style="position:absolute;left:0;top:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#1a1a2e;color:rgba(255,255,255,0.6);font-size:14px;font-family:Microsoft YaHei,sans-serif;">'
            + '<div style="text-align:center"><div style="font-size:20px;margin-bottom:8px;">&#8987;</div><div>加载中...</div></div></div>'
        : '';
    var htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div" style="'
        + 'width:' + w + 'px;height:' + h + 'px;box-sizing:border-box;'
        + 'position:relative;overflow:hidden;background:#1a1a2e;'
        + '">' + loadingHtml + '</div>';
    c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);

    var interval = parseInt(mxUtils.getValue(style, 'carouselInterval', '5000')) || 5000;
    var autoPlay = mxUtils.getValue(style, 'carouselAutoPlay', '1') !== '0';
    var showArrows = mxUtils.getValue(style, 'carouselShowArrows', '1') !== '0';
    var showDots = mxUtils.getValue(style, 'carouselShowDots', '1') !== '0';

    var w_ = w, h_ = h;

    if (carouselTimers[divId]) {
        clearTimeout(carouselTimers[divId]);
    }
    // ★ 防抖从 500ms 降到 80ms，DOM 通常在下一帧就绑定
    carouselTimers[divId] = setTimeout(function () {
        delete carouselTimers[divId];
        if (!isRuntime) {
            var dom = document.getElementById(divId);
            if (!dom) {
                console.warn('[Carousel Debug] 编辑器态未找到 DOM 节点. divId:', divId);
                return;
            }
            var title = pages.length > 0 ? '轮播窗口 (' + pages.length + '页)' : '轮播窗口 (请添加页面)';
            dom.style.background = 'linear-gradient(135deg,#f5f7fa,#e4e8ec)';
            dom.style.border = '1px dashed #409eff';
            dom.style.display = 'flex';
            dom.style.flexDirection = 'column';
            dom.style.alignItems = 'center';
            dom.style.justifyContent = 'center';
            dom.innerHTML = '<div style="font-size:24px;color:#409eff;margin-bottom:6px;">&#9654;&#9654;</div>'
                + '<div style="font-size:13px;color:#333;font-weight:bold;margin-bottom:8px;">' + title + '</div>'
                + '<div style="font-size:11px;color:#999;">点击右侧属性面板「编辑轮播页」添加内容</div>';
        } else {
            initCarouselWithRetry(divId, pages, w_, h_, interval, autoPlay, showArrows, showDots, 0);
        }
    }, 80);
};

// ===================== 重试初始化 =====================

function initCarouselWithRetry(divId, pages, w, h, interval, autoPlay, showArrows, showDots, retries) {
    var container = document.getElementById(divId);
    if (!container) {
        // 增加重试次数上限至 40 次（2秒），以应对复杂网络或低配机型渲染延迟
        if (retries < 40) {
            setTimeout(function () {
                initCarouselWithRetry(divId, pages, w, h, interval, autoPlay, showArrows, showDots, retries + 1);
            }, 50);
        } else {
            console.error('[Carousel Debug] 达到最大重试次数，仍未能在 DOM 中找到容器. divId:', divId);
        }
        return;
    }

    // ★ [核心机制] 检测是否已初始化过相同的 DOM 节点
    var existing = carouselInstances[divId];
    if (existing) {
            if (existing.container === container) {
                // DOM 节点没有发生替换，说明只是普通的二次触发（如内部重绘但不重建 DOM）
                // 此时只需检测尺寸是否发生变化，保留已加载 of iframe 等状态，防止闪烁/重载
                if (existing._w !== w || existing._h !== h) {
                    existing.resize(w, h);
                }
                return;
            }
    }

    initCarousel(divId, pages, w, h, interval, autoPlay, showArrows, showDots);
}

// ===================== 预加载+缓存模式 =====================

function initCarousel(divId, pages, w, h, interval, autoPlay, showArrows, showDots) {
    var container = document.getElementById(divId);
    if (!container) {
        console.warn('[Carousel Debug] initCarousel 找不到容器. divId:', divId);
        return;
    }

    try {
        if (carouselInstances[divId]) {
            try { 
                carouselInstances[divId].destroy(); 
            } catch (e) {
                console.error('[Carousel Debug] 销毁旧实例异常:', e);
            }
        }
        
        // 清除加载状态
        container.innerHTML = '';

        if (!pages || pages.length === 0) {
            // 安全过滤，使用 textContent 避免潜在 XSS，只展示纯文本
            var emptyHint = document.createElement('div');
            emptyHint.style.cssText = 'color:#999;display:flex;align-items:center;justify-content:center;height:100%;font-size:14px;';
            emptyHint.textContent = '请添加轮播页';
            container.appendChild(emptyHint);
            return;
        }

        container.addEventListener('mousedown', function (e) { e.stopPropagation(); });
        container.addEventListener('touchstart', function (e) { e.stopPropagation(); }, { passive: false });
        container.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        container.addEventListener('wheel', function (e) { e.stopPropagation(); }, { passive: true });

        var total = pages.length;
        if (total > 1) { 
            showArrows = true; 
            showDots = true; 
        }

        var idx = (typeof carouselPageIndex[divId] === 'number' && carouselPageIndex[divId] < total)
            ? carouselPageIndex[divId] : 0;
        var timer = null;

        // ★ 预加载所有页面
        var pageElements = [];

        for (var pi = 0; pi < total; pi++) {
            var pageWrapper = document.createElement('div');
            pageWrapper.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;'
                + 'display:' + (pi === idx ? 'block' : 'none') + ';';
            container.appendChild(pageWrapper);
            pageElements.push(pageWrapper);

            var p = pages[pi];
            if (p.type === 'image') {
                var img = document.createElement('img');
                // 采用 absolute 定位铺满包裹容器，并将 object-fit 设置为 contain。
                // 这样在图片与容器比例不一致时，图片能够等比例缩放且完整显示，不发生任何剪裁。
                // 未被图片覆盖的区域将显示容器默认背景色。
                img.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;';
                // 先挂载节点，防止 onerror 提早同步触发时 parentNode 为空
                pageWrapper.appendChild(img);
                
                img.onerror = function () {
                    this.style.display = 'none';
                    var errDiv = document.createElement('div');
                    errDiv.style.cssText = 'color:#fff;display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:14px;position:absolute;left:0;top:0;background:rgba(0,0,0,0.5);';
                    errDiv.textContent = '图片加载失败';
                    if (this.parentNode) {
                        this.parentNode.appendChild(errDiv);
                    }
                };
                img.src = mxUtils.fixImg ? mxUtils.fixImg(p.url || '') : (p.url || '');
            } else if (p.type === 'scada' && p.id) {
                // ★ iframe 直接 100% 填满容器，预览页内部自行处理缩放适配（加入 fit=contain 以适应窗口比例且不留滚动条）
                var scadaUrl = window.location.origin + '/preview?deviceId=' + encodeURIComponent(p.id) + '&fit=contain';
                var iframe = document.createElement('iframe');
                iframe.src = scadaUrl;
                iframe.setAttribute('scrolling', 'no');
                iframe.setAttribute('frameborder', '0');
                iframe.style.cssText = 'position:absolute;left:0;top:0;'
                    + 'width:100%;height:100%;border:0 none;margin:0;padding:0;display:block;'
                    + 'pointer-events:none;';
                pageWrapper.appendChild(iframe);
            } else {
                var emptyDiv = document.createElement('div');
                emptyDiv.style.cssText = 'color:#fff;display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:14px;position:absolute;left:0;top:0;';
                emptyDiv.textContent = '页面未配置';
                pageWrapper.appendChild(emptyDiv);
            }
        }

        // ── 禁用操作层 ──
        var blocker = document.createElement('div');
        blocker.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:5;cursor:default;background:transparent;';
        container.appendChild(blocker);

        function showPage(n) {
            for (var i = 0; i < pageElements.length; i++) {
                pageElements[i].style.display = (i === n) ? 'block' : 'none';
            }
        }

        function goTo(n) {
            idx = n;
            if (idx >= total) idx = 0;
            if (idx < 0) idx = total - 1;
            carouselPageIndex[divId] = idx;
            showPage(idx);
            updateDots();
        }

        // ── 箭头 ──
        if (showArrows && total > 1) {
            var leftArrow = document.createElement('div');
            leftArrow.innerHTML = '&#9664;';
            leftArrow.style.cssText = 'position:absolute;left:4px;top:50%;transform:translateY(-50%);'
                + 'width:28px;height:28px;background:rgba(0,0,0,0.5);border-radius:50%;'
                + 'display:flex;align-items:center;justify-content:center;'
                + 'cursor:pointer;color:#fff;font-size:13px;z-index:10;user-select:none;';
            leftArrow.addEventListener('click', function (e) { e.stopPropagation(); stopAuto(); goTo(idx - 1); startAuto(); });
            container.appendChild(leftArrow);

            var rightArrow = document.createElement('div');
            rightArrow.innerHTML = '&#9654;';
            rightArrow.style.cssText = 'position:absolute;right:4px;top:50%;transform:translateY(-50%);'
                + 'width:28px;height:28px;background:rgba(0,0,0,0.5);border-radius:50%;'
                + 'display:flex;align-items:center;justify-content:center;'
                + 'cursor:pointer;color:#fff;font-size:13px;z-index:10;user-select:none;';
            rightArrow.addEventListener('click', function (e) { e.stopPropagation(); stopAuto(); goTo(idx + 1); startAuto(); });
            container.appendChild(rightArrow);
        }

        // ── 圆点 ──
        var dotsContainer = null;
        if (showDots && total > 1) {
            dotsContainer = document.createElement('div');
            dotsContainer.style.cssText = 'position:absolute;bottom:8px;left:50%;transform:translateX(-50%);'
                + 'display:flex;gap:6px;z-index:10;';
            for (var i = 0; i < total; i++) {
                (function (dotIdx) {
                    var dot = document.createElement('div');
                    dot.style.cssText = 'width:8px;height:8px;border-radius:50%;cursor:pointer;'
                        + 'background:' + (dotIdx === idx ? '#409eff' : 'rgba(255,255,255,0.5)') + ';transition:background 0.3s;';
                    dot.addEventListener('click', function (e) {
                        e.stopPropagation(); stopAuto(); goTo(dotIdx); startAuto();
                    });
                    dotsContainer.appendChild(dot);
                })(i);
            }
            container.appendChild(dotsContainer);
        }

        function updateDots() {
            if (!dotsContainer) return;
            var dots = dotsContainer.children;
            for (var i = 0; i < dots.length; i++) {
                dots[i].style.background = i === idx ? '#409eff' : 'rgba(255,255,255,0.5)';
            }
        }

        function startAuto() { 
            if (autoPlay && total > 1) {
                timer = setInterval(function () { goTo(idx + 1); }, interval); 
            }
        }
        function stopAuto() { 
            if (timer) { 
                clearInterval(timer); 
                timer = null; 
            } 
        }

        showPage(idx);
        updateDots();
        startAuto();

        var instance = {
            _w: w,
            _h: h,
            container: container, // ★ 保存当前实例所绑定的 DOM 节点引用，用于二次重绘时的置换判定
            resize: function (newW, newH) {
                instance._w = newW;
                instance._h = newH;
            },
            destroy: function () {
                stopAuto();
                var c = document.getElementById(divId);
                if (c) c.innerHTML = '';
                delete carouselInstances[divId];
            }
        };

        carouselInstances[divId] = instance;
    } catch (err) {
        console.error('[Carousel Error] initCarousel 执行捕获到致命异常:', err);
        // 安全异常处理：清除内容并展示安全的文本报错，不至于无限卡死在「加载中」
        if (container) {
            container.innerHTML = '';
            var errBlock = document.createElement('div');
            errBlock.style.cssText = 'color:#ff4d4f;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;font-size:13px;background:#1a1a2e;padding:12px;text-align:center;box-sizing:border-box;';
            var errTitle = document.createElement('div');
            errTitle.style.cssText = 'font-weight:bold;margin-bottom:6px;';
            errTitle.textContent = '轮播组件初始化异常';
            var errDetail = document.createElement('div');
            errDetail.style.cssText = 'font-size:11px;opacity:0.8;word-break:break-all;';
            errDetail.textContent = String(err.message || err);
            
            errBlock.appendChild(errTitle);
            errBlock.appendChild(errDetail);
            container.appendChild(errBlock);
        }
    }
}
