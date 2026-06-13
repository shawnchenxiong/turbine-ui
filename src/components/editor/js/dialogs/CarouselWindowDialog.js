/* eslint-disable */
/**
 * 轮播窗口页面编辑弹窗
 *
 * 功能：
 * - 添加/删除/排序轮播页
 * - 每页支持类型：图片（URL）或 组态页面（从后端列表选择）
 * - 确认后更新 cell 的 carouselPages 样式属性
 */

import { mxUtils, mxEventObject } from "../../core/mxgraph";
import api from "../utils/api.js";

/**
 * 打开轮播页面编辑弹窗
 * @param {mxCell} cell - 当前选中的轮播窗口 cell
 * @param {mxGraph} graph - graph 实例
 * @param {EditorUi} editorUi - 编辑器UI实例
 */
export function openCarouselWindowDialog(cell, graph, editorUi) {
    // 从 cell style 读取已有页面
    var style = graph.getCellStyle(cell);
    var pagesStr = mxUtils.getValue(style, 'carouselPages', '[]');
    var pages = [];
    try { 
        pages = JSON.parse(pagesStr); 
    } catch (e) { 
        console.error('[Carousel Debug] openCarouselWindowDialog JSON.parse 失败:', e);
        pages = []; 
    }

    /**
     * 调整新打开的图片库弹窗及其背景遮罩层的 z-index，以防被轮播弹窗遮挡
     */
    function adjustImageDialogZIndex() {
        // 由于 showImageDialog 为同步执行，此时 DOM 节点已被追加至 document.body
        setTimeout(function () {
            // 1. 查找并提升背景遮罩层的 z-index (ChooseImageDialog 的 backdrop)
            var backdrops = document.querySelectorAll('div.background');
            if (backdrops && backdrops.length > 0) {
                var lastBackdrop = backdrops[backdrops.length - 1];
                lastBackdrop.style.zIndex = '100001';
            }
            // 2. 查找并提升图片库对话框本身的 z-index (ChooseImageDialog container)
            var dialogs = document.querySelectorAll('div.geDialog, div.geTransDialog');
            if (dialogs && dialogs.length > 0) {
                var lastDialog = dialogs[dialogs.length - 1];
                lastDialog.style.zIndex = '100002';
            }
        }, 0);
    }

    // ── 创建全局悬停预览浮窗（单例） ──
    var previewEl = document.getElementById('carousel-image-hover-preview');
    if (!previewEl) {
        previewEl = document.createElement('div');
        previewEl.id = 'carousel-image-hover-preview';
        // 外部样式：支持过渡动画的悬浮卡片
        previewEl.style.cssText = 'position:fixed;display:none;z-index:100005;background:#fff;border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,0.15);border:1px solid #eee;padding:6px;pointer-events:none;transition:opacity 0.15s;opacity:0;';
        
        // 1. 图片预览容器元素
        var previewImg = document.createElement('img');
        previewImg.style.cssText = 'max-width:180px;max-height:180px;display:block;border-radius:4px;object-fit:contain;background:#f5f5f5;';
        previewEl.appendChild(previewImg);

        document.body.appendChild(previewEl);
    }

    // 强健壮性保障：即使复用已存在的全局 previewEl 节点，也必须核验组态 iframe 容器是否存在。
    // 缺失时动态创建并追加，避免因先前的图片预览初始化跳过组态节点创建导致显示空白。
    var previewScadaContainer = previewEl.querySelector('#carousel-scada-hover-container');
    if (!previewScadaContainer) {
        previewScadaContainer = document.createElement('div');
        previewScadaContainer.id = 'carousel-scada-hover-container';
        previewScadaContainer.style.cssText = 'width:180px;height:180px;position:relative;overflow:hidden;border-radius:4px;background:#1a1a2e;display:none;';
        
        var previewIframe = document.createElement('iframe');
        previewIframe.setAttribute('scrolling', 'no');
        previewIframe.setAttribute('frameborder', '0');
        // 将 1024x1024 像素的组态页面等比例缩小为 180x180 像素的预览 (scale = 180 / 1024 = 0.17578)
        previewIframe.style.cssText = 'position:absolute;left:0;top:0;width:1024px;height:1024px;border:0 none;margin:0;padding:0;transform-origin:0 0;transform:scale(0.17578);pointer-events:none;';
        previewScadaContainer.appendChild(previewIframe);
        previewEl.appendChild(previewScadaContainer);
    }

    /**
     * 显示图片或组态页的悬停预览窗
     * @param {HTMLElement} targetEl - 触发源缩略图元素
     * @param {string} imgUrl - 图片原始地址（选填，与 scadaId 二选一）
     * @param {string} scadaId - 组态 ID（选填，与 imgUrl 二选一）
     */
    function showHoverPreview(targetEl, imgUrl, scadaId) {
        if (!previewEl) return;
        var pImg = previewEl.querySelector('img');
        var pScadaContainer = previewEl.querySelector('#carousel-scada-hover-container');
        var pIframe = pScadaContainer ? pScadaContainer.querySelector('iframe') : null;

        // 1. 先将悬浮浮窗设为可见，确定定位并进行首帧绘制，确保容器获得真实非零大小以防 Canvas 布局计算陷入死循环
        previewEl.style.display = 'block';
        var rect = targetEl.getBoundingClientRect();
        var left = rect.right + 10;
        var top = rect.top + (rect.height / 2) - 90; // 居中对齐

        // 防止超出屏幕右侧和上下边界
        if (left + 200 > window.innerWidth) {
            left = rect.left - 200;
        }
        if (top < 10) top = 10;
        if (top + 200 > window.innerHeight) {
            top = window.innerHeight - 200;
        }

        previewEl.style.left = left + 'px';
        previewEl.style.top = top + 'px';

        // 2. 根据选定的类型加载内容或 iframe src
        if (scadaId) {
            // 展示组态页运行态预览：隐藏图片，显示并载入 iframe
            pImg.style.display = 'none';
            if (pScadaContainer && pIframe) {
                // 确保容器自身也是可见状态以正确展现其宽度和高度 (180px)
                pScadaContainer.style.display = 'block';
                
                // 从父页面提取认证 Token 和租户 ID
                var token = localStorage.getItem('Access-Token') || '';
                var tenantId = localStorage.getItem('TENANT_ID') || '';
                
                // 拼接 SSO 认证参数（tt & tenantId），促使 iframe 内路由自动回写鉴权凭证（添加 fit=contain 参数以自适应窗口）
                var scadaUrl = window.location.origin + '/preview?deviceId=' + encodeURIComponent(scadaId) + '&fit=contain';
                if (token) {
                    scadaUrl += '&tt=' + encodeURIComponent(token);
                }
                if (tenantId) {
                    scadaUrl += '&tenantId=' + encodeURIComponent(tenantId);
                }
                
                // 关键修复：完全显示之后再对 iframe.src 赋值加载
                pIframe.src = scadaUrl;
            }
        } else if (imgUrl) {
            // 展示图片预览：隐藏组态容器，显示并载入图片
            if (pScadaContainer) pScadaContainer.style.display = 'none';
            pImg.style.display = 'block';
            pImg.src = mxUtils.fixImg ? mxUtils.fixImg(imgUrl) : imgUrl;
        } else {
            return;
        }

        previewEl.offsetHeight; // 强制重绘以生效 transition 过渡动画
        previewEl.style.opacity = '1';
    }

    /**
     * 隐藏并重置悬停预览窗，清空 iframe 的 src 释放资源
     */
    function hideHoverPreview() {
        if (previewEl) {
            previewEl.style.opacity = '0';
            previewEl.style.display = 'none';
            // 将 iframe 赋值为空，彻底释放组态运行中的网络长连接及刷新脚本，确保系统内存与性能安全
            var pIframe = previewEl.querySelector('#carousel-scada-hover-container iframe');
            if (pIframe) {
                pIframe.src = '';
            }
        }
    }

    /**
     * 打开全屏灯箱大图/组态实时查看器
     * @param {string} imgUrl - 图片原始地址（选填）
     * @param {string} scadaId - 组态 ID（选填）
     */
    function openLightbox(imgUrl, scadaId) {
        var lbOverlay = document.createElement('div');
        lbOverlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:200010;display:flex;align-items:center;justify-content:center;cursor:zoom-out;';
        
        if (scadaId) {
            // 组态大图预览：创建一个 90% 宽高的交互 iframe 区域
            var iframeContainer = document.createElement('div');
            iframeContainer.style.cssText = 'width:90%;height:90%;background:#1a1a2e;border-radius:6px;box-shadow:0 8px 32px rgba(0,0,0,0.5);overflow:hidden;position:relative;cursor:default;';
            
            // 增加右上角圆形关闭按钮，以便交互区无法触发遮罩点击事件时进行关闭
            var closeBtn = document.createElement('div');
            closeBtn.innerHTML = '&#10005;';
            closeBtn.style.cssText = 'position:absolute;right:16px;top:16px;width:32px;height:32px;background:rgba(0,0,0,0.5);color:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:16px;z-index:10;font-weight:bold;transition:background 0.2s;';
            closeBtn.onmouseover = function() { this.style.background = 'rgba(0,0,0,0.7)'; };
            closeBtn.onmouseout = function() { this.style.background = 'rgba(0,0,0,0.5)'; };
            iframeContainer.appendChild(closeBtn);
            
            var bigIframe = document.createElement('iframe');
            bigIframe.setAttribute('frameborder', '0');
            bigIframe.style.cssText = 'width:100%;height:100%;border:none;background:#1a1a2e;';
            
            // 确保先将 iframe 挂载至容器中，再将容器挂载至遮罩层
            iframeContainer.appendChild(bigIframe);
            lbOverlay.appendChild(iframeContainer);
            
            // 关键修复：必须先将整个遮罩覆盖层挂载到 body 中以获得正确的 90% 宽度和高度布局
            document.body.appendChild(lbOverlay);
            
            var token = localStorage.getItem('Access-Token') || '';
            var tenantId = localStorage.getItem('TENANT_ID') || '';
            var scadaUrl = window.location.origin + '/preview?deviceId=' + encodeURIComponent(scadaId) + '&fit=contain';
            if (token) {
                scadaUrl += '&tt=' + encodeURIComponent(token);
            }
            if (tenantId) {
                scadaUrl += '&tenantId=' + encodeURIComponent(tenantId);
            }
            
            // 在整体节点显示并完成几何排版之后，再对 iframe 的 src 赋值，彻底避开 Canvas 缩放适配时除零导致的无限死循环卡死
            bigIframe.src = scadaUrl;
            
            closeBtn.onclick = function(e) {
                e.stopPropagation();
                if (lbOverlay.parentNode) {
                    lbOverlay.parentNode.removeChild(lbOverlay);
                }
            };
        } else if (imgUrl) {
            // 图片大图预览
            var lbImg = document.createElement('img');
            lbImg.src = mxUtils.fixImg ? mxUtils.fixImg(imgUrl) : imgUrl;
            lbImg.style.cssText = 'max-width:90%;max-height:90%;border-radius:4px;box-shadow:0 8px 32px rgba(0,0,0,0.5);background:#fff;';
            lbOverlay.appendChild(lbImg);
            document.body.appendChild(lbOverlay);
        } else {
            return;
        }
        
        lbOverlay.onclick = function(e) {
            // 只有直接点击黑色背景遮罩层时才关闭灯箱，防止点击内部交互组件时误关闭
            if (e.target === lbOverlay) {
                if (lbOverlay.parentNode) {
                    lbOverlay.parentNode.removeChild(lbOverlay);
                }
            }
        };
    }
    if (!Array.isArray(pages)) pages = [];

    // ★ 从后端 API 加载组态设备列表（/configuration/device/list）
    var scadaList = [];
    var scadaListLoaded = false;

    function loadScadaList() {
        if (!api || typeof api.getConfigurationDeviceList !== 'function') {
            scadaListLoaded = true;
            renderList();
            return;
        }
        api.getConfigurationDeviceList({ pageSize: 1000 }).then(function (res) {
            var list = [];
            if (res && (res.code === 200 || res.success)) {
                if (res.result && Array.isArray(res.result.data)) list = res.result.data;
                else if (res.result && Array.isArray(res.result.records)) list = res.result.records;
                else if (res.result && Array.isArray(res.result)) list = res.result;
                else if (Array.isArray(res)) list = res;
            }
            scadaList = list.map(function (p) { p.id = String(p.id); return p; });
            scadaListLoaded = true;
            renderList();
        }).catch(function () {
            scadaListLoaded = true;
            renderList();
        });
    }

    // ── 创建弹窗 DOM ──
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.45);z-index:99999;display:flex;align-items:center;justify-content:center;';

    var dlg = document.createElement('div');
    dlg.style.cssText = 'width:520px;max-height:80vh;background:#fff;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,0.3);display:flex;flex-direction:column;overflow:hidden;font-family:"Microsoft YaHei",sans-serif;';

    // 标题栏
    var header = document.createElement('div');
    header.style.cssText = 'background:#1890ff;color:#fff;padding:0 20px;height:46px;line-height:46px;font-size:15px;font-weight:bold;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;';
    header.innerHTML = '<span>编辑轮播页面</span><span style="cursor:pointer;font-size:18px;" id="carouselDlgClose">&#10005;</span>';

    // 内容区
    var body = document.createElement('div');
    body.style.cssText = 'flex:1;overflow-y:auto;padding:16px;';

    // 操作按钮行
    var btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:8px;margin-bottom:12px;';

    var btnAddImg = document.createElement('button');
    btnAddImg.textContent = '+ 添加图片页';
    btnAddImg.style.cssText = 'padding:7px 16px;border:none;border-radius:4px;background:#409eff;color:#fff;cursor:pointer;font-size:13px;';
    btnAddImg.onmouseover = function(){this.style.background='#66b1ff';};
    btnAddImg.onmouseout = function(){this.style.background='#409eff';};

    var btnAddScada = document.createElement('button');
    btnAddScada.textContent = '+ 添加组态页';
    btnAddScada.style.cssText = 'padding:7px 16px;border:none;border-radius:4px;background:#67c23a;color:#fff;cursor:pointer;font-size:13px;';
    btnAddScada.onmouseover = function(){this.style.background='#85ce61';};
    btnAddScada.onmouseout = function(){this.style.background='#67c23a';};

    btnRow.appendChild(btnAddImg);
    btnRow.appendChild(btnAddScada);
    body.appendChild(btnRow);

    // 列表容器
    var listContainer = document.createElement('div');
    listContainer.style.cssText = 'min-height:120px;';
    body.appendChild(listContainer);

    // 底部按钮
    var footer = document.createElement('div');
    footer.style.cssText = 'padding:12px 20px;display:flex;justify-content:flex-end;gap:8px;border-top:1px solid #eee;flex-shrink:0;';

    var btnCancel = document.createElement('button');
    btnCancel.textContent = '取消';
    btnCancel.style.cssText = 'padding:7px 24px;border:1px solid #d9d9d9;border-radius:4px;background:#fff;cursor:pointer;font-size:13px;';

    var btnConfirm = document.createElement('button');
    btnConfirm.textContent = '确定';
    btnConfirm.style.cssText = 'padding:7px 24px;border:none;border-radius:4px;background:#1890ff;color:#fff;cursor:pointer;font-size:13px;font-weight:bold;';

    footer.appendChild(btnCancel);
    footer.appendChild(btnConfirm);

    dlg.appendChild(header);
    dlg.appendChild(body);
    dlg.appendChild(footer);
    overlay.appendChild(dlg);
    document.body.appendChild(overlay);

    // ── 关闭弹窗 ──
    function closeDlg() {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        hideHoverPreview();
    }

    header.querySelector('#carouselDlgClose').addEventListener('click', closeDlg);
    btnCancel.addEventListener('click', closeDlg);
    overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeDlg();
    });

    // ── 渲染列表 ──
    function renderList() {
        listContainer.innerHTML = '';
        if (pages.length === 0) {
            listContainer.innerHTML = '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:120px;color:#999;font-size:14px;">暂无页面，请点击上方按钮添加</div>';
            return;
        }
        for (var i = 0; i < pages.length; i++) {
            (function(idx) {
                var p = pages[idx];
                var typeLabel = p.type === 'image' ? '📷 图片' : '📊 组态';
                var typeColor = p.type === 'image' ? '#409eff' : '#67c23a';
                var desc = p.type === 'image'
                    ? (p.url ? p.url.split('/').pop() : '未设置')
                    : (p.title || (p.id ? 'ID: ' + p.id : '未选择'));

                var row = document.createElement('div');
                row.style.cssText = 'display:flex;align-items:center;padding:10px 12px;border:1px solid #e8e8e8;border-radius:4px;margin-bottom:6px;background:#fafafa;';

                var numSpan = document.createElement('span');
                numSpan.style.cssText = 'width:24px;text-align:center;color:#666;font-size:12px;margin-right:8px;';
                numSpan.textContent = (idx + 1);

                var typeSpan = document.createElement('span');
                typeSpan.style.cssText = 'padding:2px 8px;border-radius:3px;font-size:11px;background:' + typeColor + '22;color:' + typeColor + ';margin-right:8px;white-space:nowrap;';
                typeSpan.textContent = typeLabel;

                var descSpan = document.createElement('span');
                descSpan.style.cssText = 'flex:1;font-size:12px;color:#333;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
                descSpan.textContent = desc;

                var editBtn = document.createElement('button');
                editBtn.textContent = '编辑';
                editBtn.style.cssText = 'margin-left:6px;padding:2px 8px;border:1px solid #d9d9d9;border-radius:3px;background:#fff;cursor:pointer;font-size:11px;';
                editBtn.addEventListener('click', function () { editPage(idx); });

                var upBtn = null;
                if (idx > 0) {
                    upBtn = document.createElement('button');
                    upBtn.textContent = '↑';
                    upBtn.style.cssText = 'margin-left:4px;padding:2px 6px;border:1px solid #d9d9d9;border-radius:3px;background:#fff;cursor:pointer;font-size:11px;';
                    upBtn.addEventListener('click', function () {
                        var tmp = pages[idx]; pages[idx] = pages[idx - 1]; pages[idx - 1] = tmp; renderList();
                    });
                }

                var downBtn = null;
                if (idx < pages.length - 1) {
                    downBtn = document.createElement('button');
                    downBtn.textContent = '↓';
                    downBtn.style.cssText = 'margin-left:4px;padding:2px 6px;border:1px solid #d9d9d9;border-radius:3px;background:#fff;cursor:pointer;font-size:11px;';
                    downBtn.addEventListener('click', function () {
                        var tmp = pages[idx]; pages[idx] = pages[idx + 1]; pages[idx + 1] = tmp; renderList();
                    });
                }

                var delBtn = document.createElement('button');
                delBtn.textContent = '删除';
                delBtn.style.cssText = 'margin-left:4px;padding:2px 8px;border:1px solid #ff4d4f;border-radius:3px;background:#fff;color:#ff4d4f;cursor:pointer;font-size:11px;';
                delBtn.addEventListener('click', function () { pages.splice(idx, 1); renderList(); });

                // 生成预览缩略图（支持图片与组态页运行态）
                var thumbEl = null;
                if (p.type === 'image' && p.url) {
                    // 图片页缩略图：直接创建图片标签
                    thumbEl = document.createElement('img');
                    thumbEl.src = mxUtils.fixImg ? mxUtils.fixImg(p.url) : p.url;
                    thumbEl.style.cssText = 'width:28px;height:28px;object-fit:cover;border-radius:4px;border:1px solid #d9d9d9;margin-right:8px;cursor:pointer;background:#fff;transition:transform 0.2s;';
                    thumbEl.title = '悬停预览，点击放大';
                    thumbEl.onmouseover = function () {
                        this.style.transform = 'scale(1.1)';
                        showHoverPreview(this, p.url);
                    };
                    thumbEl.onmouseout = function () {
                        this.style.transform = 'scale(1.0)';
                        hideHoverPreview();
                    };
                    thumbEl.onclick = function () {
                        openLightbox(p.url);
                    };
                } else if (p.type === 'scada' && p.id) {
                    // 组态页缩略图：利用 iframe 加载运行态预览，并用 CSS scale 将 1024x1024 容器缩放至 28x28 像素内
                    thumbEl = document.createElement('div');
                    thumbEl.style.cssText = 'width:28px;height:28px;border-radius:4px;border:1px solid #d9d9d9;margin-right:8px;cursor:pointer;background:#f5f5f5;position:relative;overflow:hidden;transition:transform 0.2s;';
                    thumbEl.title = '悬停预览，点击放大';

                    // 1. 创建默认的📊图标作为异步加载中的占位提示
                    var placeholder = document.createElement('div');
                    placeholder.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:12px;color:#1890ff;background:#eef5fe;font-weight:bold;';
                    placeholder.textContent = '📊';
                    thumbEl.appendChild(placeholder);

                    // 2. 创建异步懒加载 iframe，并进行 0.02734 等比例缩水 (28 / 1024)
                    var miniIframe = document.createElement('iframe');
                    miniIframe.setAttribute('scrolling', 'no');
                    miniIframe.setAttribute('frameborder', '0');
                    miniIframe.setAttribute('loading', 'lazy'); // 设定延迟懒加载，防范同一弹窗中加载大量 iframe 导致的严重网络开销
                    miniIframe.style.cssText = 'position:absolute;left:0;top:0;width:1024px;height:1024px;border:0 none;margin:0;padding:0;transform-origin:0 0;transform:scale(0.02734);pointer-events:none;opacity:0;transition:opacity 0.2s;';
                    
                    // 加强兼容性与抗卡死：先将 iframe append 挂载到父节点中，再拼装鉴权参数并赋值 src
                    thumbEl.appendChild(miniIframe);
                    
                    var token = localStorage.getItem('Access-Token') || '';
                    var tenantId = localStorage.getItem('TENANT_ID') || '';
                    var scadaUrl = window.location.origin + '/preview?deviceId=' + encodeURIComponent(p.id) + '&fit=contain';
                    if (token) {
                        scadaUrl += '&tt=' + encodeURIComponent(token);
                    }
                    if (tenantId) {
                        scadaUrl += '&tenantId=' + encodeURIComponent(tenantId);
                    }
                    
                    miniIframe.src = scadaUrl;
                    
                    miniIframe.onload = function () {
                        miniIframe.style.opacity = '1';
                        placeholder.style.display = 'none'; // 载入成功后，淡出移除加载占位
                    };

                    thumbEl.onmouseover = function () {
                        this.style.transform = 'scale(1.1)';
                        showHoverPreview(this, null, p.id);
                    };
                    thumbEl.onmouseout = function () {
                        this.style.transform = 'scale(1.0)';
                        hideHoverPreview();
                    };
                    thumbEl.onclick = function () {
                        openLightbox(null, p.id);
                    };
                }

                row.appendChild(numSpan);
                row.appendChild(typeSpan);
                if (thumbEl) {
                    row.appendChild(thumbEl);
                }
                row.appendChild(descSpan);
                row.appendChild(editBtn);
                if (upBtn) row.appendChild(upBtn);
                if (downBtn) row.appendChild(downBtn);
                row.appendChild(delBtn);
                listContainer.appendChild(row);
            })(i);
        }
    }

    // ★ 根据 ID 从组态设备列表中匹配组态名称
    function findScadaName(id) {
        if (!id || !scadaList || scadaList.length === 0) return null;
        for (var i = 0; i < scadaList.length; i++) {
            if (String(scadaList[i].id) === String(id)) {
                return scadaList[i].name || scadaList[i].id;
            }
        }
        return null;
    }

    /**
     * 打开组态页面下拉选择器弹窗，替代原有的手动 prompt 录入形式
     * 遵循 Google JS 编程规范，采用详细的中文注释与安全性防范逻辑
     * @param {string} currentId - 当前已被选择的组态 ID
     * @param {function(string, string)} callback - 选择确认后的回调函数，参数为 (selectedId, selectedName)
     */
    function showScadaSelectDialog(currentId, callback) {
        // 1. 创建全屏背景遮罩，设置较高层级的 z-index (100010) 防止被外部弹窗遮盖
        var selectOverlay = document.createElement('div');
        selectOverlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:100010;display:flex;align-items:center;justify-content:center;';

        // 2. 弹窗主容器，具有现代感的圆角阴影和微软雅黑色彩
        var selectDlg = document.createElement('div');
        selectDlg.style.cssText = 'width:380px;background:#fff;border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,0.2);padding:20px;display:flex;flex-direction:column;font-family:"Microsoft YaHei",sans-serif;box-sizing:border-box;';

        // 3. 弹窗标题
        var titleEl = document.createElement('div');
        titleEl.style.cssText = 'font-size:15px;font-weight:bold;color:#333;margin-bottom:14px;';
        titleEl.textContent = '选择组态页面';
        selectDlg.appendChild(titleEl);

        // 4. 选择器下拉框元素
        var selectEl = document.createElement('select');
        selectEl.style.cssText = 'width:100%;height:34px;padding:0 8px;border:1px solid #d9d9d9;border-radius:4px;font-size:13px;color:#333;outline:none;margin-bottom:18px;box-sizing:border-box;transition:border-color 0.2s;';
        selectEl.onfocus = function () { this.style.borderColor = '#1890ff'; };
        selectEl.onblur = function () { this.style.borderColor = '#d9d9d9'; };

        // 5. 确定按钮定义（后续根据状态进行禁用状态设置）
        var confirmBtn = document.createElement('button');
        confirmBtn.textContent = '确定';
        confirmBtn.style.cssText = 'padding:6px 16px;border:none;border-radius:4px;background:#1890ff;color:#fff;cursor:pointer;font-size:12px;font-weight:bold;transition:background-color 0.2s;';
        confirmBtn.onmouseover = function () { if (!this.disabled) this.style.background = '#40a9ff'; };
        confirmBtn.onmouseout = function () { if (!this.disabled) this.style.background = '#1890ff'; };

        // 6. 加载状态控制，注入 Option 项
        if (!scadaListLoaded) {
            var opt = document.createElement('option');
            opt.textContent = '正在加载组态列表...';
            opt.disabled = true;
            selectEl.appendChild(opt);
            confirmBtn.disabled = true;
            confirmBtn.style.opacity = '0.6';
            confirmBtn.style.cursor = 'not-allowed';
        } else if (!scadaList || scadaList.length === 0) {
            var opt = document.createElement('option');
            opt.textContent = '暂无可选组态页面';
            opt.disabled = true;
            selectEl.appendChild(opt);
            confirmBtn.disabled = true;
            confirmBtn.style.opacity = '0.6';
            confirmBtn.style.cursor = 'not-allowed';
        } else {
            for (var i = 0; i < scadaList.length; i++) {
                var item = scadaList[i];
                var opt = document.createElement('option');
                opt.value = item.id;
                // 防范 XSS 跨站脚本攻击：使用 textContent 安全设置页面名称
                opt.textContent = (item.name || '未命名') + ' (ID: ' + item.id + ')';
                if (String(item.id) === String(currentId)) {
                    opt.selected = true;
                }
                selectEl.appendChild(opt);
            }
        }
        selectDlg.appendChild(selectEl);

        // 7. 底部按钮容器
        var footerEl = document.createElement('div');
        footerEl.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;';

        var cancelBtn = document.createElement('button');
        cancelBtn.textContent = '取消';
        cancelBtn.style.cssText = 'padding:6px 16px;border:1px solid #d9d9d9;border-radius:4px;background:#fff;cursor:pointer;font-size:12px;color:#555;transition:background-color 0.2s;';
        cancelBtn.onmouseover = function () { this.style.background = '#f5f5f5'; };
        cancelBtn.onmouseout = function () { this.style.background = '#fff'; };

        footerEl.appendChild(cancelBtn);
        footerEl.appendChild(confirmBtn);
        selectDlg.appendChild(footerEl);

        selectOverlay.appendChild(selectDlg);
        document.body.appendChild(selectOverlay);

        // 关闭弹窗的局部辅助函数
        function closeSelectDlg() {
            if (selectOverlay.parentNode) {
                selectOverlay.parentNode.removeChild(selectOverlay);
            }
        }

        // 事件绑定
        cancelBtn.onclick = closeSelectDlg;
        selectOverlay.onclick = function (e) {
            if (e.target === selectOverlay) closeSelectDlg();
        };

        confirmBtn.onclick = function () {
            var val = selectEl.value;
            if (val) {
                var name = findScadaName(val) || val;
                callback(val, name);
            }
            closeSelectDlg();
        };
    }

    // ── 编辑某一页 ──
    function editPage(idx) {
        var p = pages[idx];
        if (!p) return;
        if (p.type === 'image') {
            // 优先使用编辑器自带的图片库和上传功能
            var ui = editorUi || window._editorUi;
            if (ui && typeof ui.showImageDialog === 'function') {
                ui.showImageDialog('选择图片', p.url || '', function (newValue) {
                    if (newValue) {
                        p.url = newValue;
                        p.title = newValue.split('/').pop();
                        renderList();
                    }
                });
                // 解决由于 z-index 冲突导致被轮播编辑弹窗遮挡的问题
                adjustImageDialogZIndex();
            } else {
                // 如果无编辑器 UI，降级使用 prompt 录入
                var newUrl = prompt('修改图片URL：', p.url || '');
                if (newUrl !== null && newUrl.trim()) {
                    p.url = newUrl.trim();
                    p.title = newUrl.trim().split('/').pop();
                    renderList();
                }
            }
        } else {
            // 组态类型使用下拉菜单弹窗
            showScadaSelectDialog(p.id || '', function (selectedId, selectedName) {
                p.id = selectedId;
                p.title = selectedName;
                renderList();
            });
        }
    }

    // ── 添加图片页 ──
    btnAddImg.addEventListener('click', function () {
        // 优先使用编辑器自带的图片库和上传功能
        var ui = editorUi || window._editorUi;
        if (ui && typeof ui.showImageDialog === 'function') {
            ui.showImageDialog('选择图片', '', function (newValue) {
                if (newValue) {
                    pages.push({ type: 'image', url: newValue, title: newValue.split('/').pop() });
                    renderList();
                }
            });
            // 解决由于 z-index 冲突导致被轮播编辑弹窗遮挡的问题
            adjustImageDialogZIndex();
        } else {
            // 如果无编辑器 UI，降级使用 prompt 录入
            var url = prompt('请输入图片URL（如 /rcscada/images/xxx.png）：', '');
            if (url && url.trim()) {
                pages.push({ type: 'image', url: url.trim(), title: url.trim().split('/').pop() });
                renderList();
            }
        }
    });

    // ── 添加组态页：读取组态列表并使用下拉框 ──
    btnAddScada.addEventListener('click', function () {
        showScadaSelectDialog('', function (selectedId, selectedName) {
            pages.push({ type: 'scada', id: selectedId, title: selectedName });
            renderList();
        });
    });

    // ── 确认保存 ──
    btnConfirm.addEventListener('click', function () {
        var pagesJson = JSON.stringify(pages);
        graph.getModel().beginUpdate();
        try {
            graph.setCellStyles('carouselPages', pagesJson, [cell]);
            // 显式触发 styleChanged 事件，同步更新至 DiagramPage node，保证在保存时能正常序列化输出到 XML 文件中并标记 dirty
            editorUi.fireEvent(new mxEventObject('styleChanged', 'keys', ['carouselPages'], 'values', [pagesJson], 'cells', [cell]));
        } finally {
            graph.getModel().endUpdate();
        }
        closeDlg();
    });

    // 初始渲染 & 异步加载组态列表
    renderList();
    loadScadaList();
}

// ── 全局入口：供 StaticPropMap onClick 调用 ──
window.__carouselWindowEditPages = function (cell, graph, editorUi) {
    openCarouselWindowDialog(cell, graph, editorUi);
};

export default openCarouselWindowDialog;
