/* eslint-disable */
import {mxUtils, mxCell, mxGeometry, mxGraphModel, mxCodec, mxRectangle, mxEvent, mxClient} from '../../core/mxgraph';
import {Sidebar} from '../Sidebar';
import api from '../utils/api';
import CustomComponentDialog from '../dialogs/CustomComponentDialog';
import CustomComponentManageDialog from '../dialogs/CustomComponentManageDialog';

(function () {

    Sidebar.prototype.customComponentList = null;

    Sidebar.prototype.addCustomUserComponentPalette = function (expand) {
        var sidebar = this;

        // Toolbar
        var toolbar = document.createElement('div');
        toolbar.style.cssText = 'padding:6px 8px;background:#fff;border-bottom:1px solid #e8e8e8;display:flex;justify-content:space-between;align-items:center;';

        var leftDiv = document.createElement('div');
        leftDiv.style.cssText = 'display:flex;gap:8px;align-items:center;';
        var badge = document.createElement('span');
        badge.style.cssText = 'background:#f0f0f0;padding:1px 6px;border-radius:10px;font-size:11px;color:#999;';
        badge.textContent = '0';
        leftDiv.appendChild(badge);

        var btnDiv = document.createElement('div');
        btnDiv.style.cssText = 'display:flex;gap:6px;';

        var manageBtn = document.createElement('button');
        manageBtn.style.cssText = 'padding:2px 8px;border:1px solid #d9d9d9;border-radius:3px;background:#fff;font-size:11px;cursor:pointer;';
        manageBtn.textContent = '管理';
        manageBtn.addEventListener('click', function () {
            var dlg = new CustomComponentManageDialog(sidebar.editorUi, function () {
                sidebar.customComponentList = null;
                sidebar._ccRefresh();
            });
            // 宽度从 500 增加到 620（新增了"存储位置"列）
            sidebar.editorUi.showDialog(dlg.container, 620, 400, true, true);
        });
        btnDiv.appendChild(manageBtn);

        var addBtn = document.createElement('button');
        addBtn.style.cssText = 'padding:2px 8px;border:none;border-radius:3px;background:#1890ff;color:#fff;font-size:11px;cursor:pointer;';
        addBtn.textContent = '+ 新建';
        addBtn.addEventListener('click', function () {
            var dlg = new CustomComponentDialog(sidebar.editorUi, function () {
                sidebar.customComponentList = null;
                sidebar._ccRefresh();
            });
            // 高度 560：模板选择 + 存储位置选择 + 组合提示（已移除小画布，但新增了存储位置选择器）
            sidebar.editorUi.showDialog(dlg.container, 460, 560, false, true);
        });
        btnDiv.appendChild(addBtn);

        toolbar.appendChild(leftDiv);
        toolbar.appendChild(btnDiv);
        this.elementPanel.appendChild(toolbar);

        // 内容区域容器
        var contentArea = document.createElement('div');
        contentArea.style.cssText = 'border-bottom:1px solid #EEE;box-sizing:border-box;background:#EFEFEF;overflow-y:auto;flex:1;';
        this.elementPanel.appendChild(contentArea);
        this._ccContentArea = contentArea;

        // ── 子栏目 1：本项目组件 ──
        this._ccProjectSection = this._ccCreateSection('本项目组件', '#1890ff', true);
        contentArea.appendChild(this._ccProjectSection.container);

        // ── 子栏目 2：全局共享组件 ──
        this._ccGlobalSection = this._ccCreateSection('全局共享组件', '#fa8c16', true);
        contentArea.appendChild(this._ccGlobalSection.container);

        this._ccBadge = badge;
        this._ccLoadList();
    };

    /**
     * 创建一个可折叠的子栏目（包含标题栏 + 内容网格）
     * @param {string} title - 栏目标题
     * @param {string} color - 标题栏强调色
     * @param {boolean} expanded - 是否默认展开
     * @returns {{ container: HTMLElement, grid: HTMLElement, badge: HTMLElement }}
     */
    Sidebar.prototype._ccCreateSection = function (title, color, expanded) {
        var container = document.createElement('div');
        container.style.cssText = 'margin-bottom:1px;';

        // 标题栏（可点击折叠/展开）
        var header = document.createElement('div');
        header.style.cssText = 'padding:6px 10px;background:#fff;border-bottom:1px solid #e8e8e8;cursor:pointer;display:flex;align-items:center;justify-content:space-between;user-select:none;';

        var headerLeft = document.createElement('div');
        headerLeft.style.cssText = 'display:flex;align-items:center;gap:6px;';

        // 折叠箭头
        var arrow = document.createElement('span');
        arrow.style.cssText = 'font-size:10px;color:#999;transition:transform 0.2s;display:inline-block;';
        arrow.textContent = '\u25BC';
        if (!expanded) arrow.style.transform = 'rotate(-90deg)';
        headerLeft.appendChild(arrow);

        // 栏目标题
        var titleSpan = document.createElement('span');
        titleSpan.style.cssText = 'font-size:12px;font-weight:600;color:' + color + ';';
        titleSpan.textContent = title;
        headerLeft.appendChild(titleSpan);

        // 数量徽章
        var badge = document.createElement('span');
        badge.style.cssText = 'background:#f0f0f0;padding:0 5px;border-radius:8px;font-size:10px;color:#999;';
        badge.textContent = '0';
        headerLeft.appendChild(badge);

        header.appendChild(headerLeft);
        container.appendChild(header);

        // 内容网格
        var grid = document.createElement('div');
        grid.style.cssText = 'background:#EFEFEF;' + (expanded ? '' : 'display:none;');
        container.appendChild(grid);

        // 点击标题栏折叠/展开
        header.addEventListener('click', function () {
            var isVisible = grid.style.display !== 'none';
            grid.style.display = isVisible ? 'none' : '';
            arrow.style.transform = isVisible ? 'rotate(-90deg)' : '';
        });

        return { container: container, grid: grid, badge: badge };
    };

    /**
     * 从 URL 查询参数中获取 scadaId（支持 search 和 hash 两种模式）
     * 与 ControlPanelExpands.js 中的 getQueryParam 保持一致
     */
    Sidebar.prototype._ccGetScadaId = function () {
        var getParam = function (name) {
            var reg = new RegExp('(^|&|\\\\?)' + name + '=([^&]*)(&|$)');
            var r = window.location.search.substr(1).match(reg);
            if (r != null) return unescape(r[2]);
            var hash = window.location.hash;
            var qIdx = hash.indexOf('?');
            if (qIdx > -1) {
                r = hash.substring(qIdx + 1).match(reg);
                if (r != null) return unescape(r[2]);
            }
            return null;
        };
        return getParam('scadaId') || getParam('id') || getParam('deviceId') || '';
    };

    /**
     * 加载自定义组件列表
     * 同时请求本项目和全局共享的组件，合并后渲染
     * 参照 ControlPanelExpands.js 的 refreshStoredControlPanels 逻辑
     */
    Sidebar.prototype._ccLoadList = function () {
        var sidebar = this;
        if (sidebar.customComponentList) {
            sidebar._ccRenderGrid(sidebar.customComponentList);
            return;
        }

        var scadaId = sidebar._ccGetScadaId();

        // 统一的列表解析函数
        var parseList = function (res, sourceType) {
            var list = [];
            if (res && (res.code === 200 || res.success)) {
                if (res.result && Array.isArray(res.result.records)) {
                    list = res.result.records;
                } else if (res.result && Array.isArray(res.result)) {
                    list = res.result;
                } else if (Array.isArray(res)) {
                    list = res;
                }
            }
            // 仅保留 customComponent 类型
            list = list.filter(function (item) {
                return item.content && item.content.indexOf('type="customComponent"') > -1;
            });
            // 全局列表需过滤掉有 scadaId 的（避免与项目列表重复）
            if (sourceType === 'global') {
                list = list.filter(function (item) { return !item.scadaId; });
            }
            // 标记来源
            return list.map(function (item) {
                item.source = sourceType;
                return item;
            });
        };

        // 并行请求本项目和全局共享列表
        var loadProject = scadaId
            ? api.getControlPanelListRemote({ pageNo: 1, pageSize: 200, scadaId: scadaId })
                .then(function (res) { return parseList(res, 'project'); })
                .catch(function () { return []; })
            : Promise.resolve([]);

        var loadGlobal = api.getControlPanelListRemote({ pageNo: 1, pageSize: 200, scadaId: '' })
            .then(function (res) { return parseList(res, 'global'); })
            .catch(function () { return []; });

        Promise.all([loadProject, loadGlobal]).then(function (results) {
            var merged = (results[0] || []).concat(results[1] || []);
            sidebar.customComponentList = merged;
            sidebar._ccRenderGrid(merged);
        });
    };

    Sidebar.prototype._ccRefresh = function () {
        this.customComponentList = null;
        this._ccLoadList();
    };

    /**
     * 渲染自定义组件列表
     * 将组件按 source 分成“本项目”和“全局共享”两个子栏目分别渲染
     */
    Sidebar.prototype._ccRenderGrid = function (list) {
        // 更新总数徽章
        if (this._ccBadge) {
            this._ccBadge.textContent = String(list.length);
        }

        // 按来源分组
        var projectList = [];
        var globalList = [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].source === 'project') {
                projectList.push(list[i]);
            } else {
                globalList.push(list[i]);
            }
        }

        // 渲染本项目子栏目
        this._ccRenderSectionGrid(this._ccProjectSection, projectList, '本项目暂无自定义组件');
        // 渲染全局共享子栏目
        this._ccRenderSectionGrid(this._ccGlobalSection, globalList, '全局暂无共享组件');
    };

    /**
     * 渲染单个子栏目的组件网格
     * @param {Object} section - _ccCreateSection 返回的子栏目对象
     * @param {Array} items - 组件数据列表
     * @param {string} emptyText - 空列表提示文本
     */
    Sidebar.prototype._ccRenderSectionGrid = function (section, items, emptyText) {
        var grid = section.grid;
        grid.innerHTML = '';
        section.badge.textContent = String(items.length);

        if (!items || items.length === 0) {
            grid.innerHTML = '<div style="text-align:center;color:#999;padding:12px;font-size:11px;">' + emptyText + '</div>';
            return;
        }

        for (var i = 0; i < items.length; i++) {
            var item = this._ccCreateItem(items[i]);
            if (item) grid.appendChild(item);
        }
    };

    /**
     * Build a sidebar item with separate cells for thumbnail rendering vs
     * drag-and-drop placement.  Thumb cells are flattened for visual display;
     * drag cells preserve the group structure so the composite is placed as a
     * single grouped unit on the main canvas.
     */
    Sidebar.prototype._ccBuildItem = function (thumbCells, dragCells, title, w, h, thumbImg) {
        var sb = this;
        var tw = this.thumbWidth;
        var th = this.thumbHeight;

        var elt = document.createElement('div');
        elt.style.cssText = 'cursor:pointer;display:inline-block;background:#FFF;width:100%;aspect-ratio:1;overflow:hidden;';
        mxEvent.addListener(elt, 'click', function (evt) { mxEvent.consume(evt); });

        // Render thumbnail using flattened cells
        var thumbClone = this.graph.cloneCells(thumbCells);
        this.editorUi.insertHandler(thumbClone, null, this.graph.model,
            this.editorUi.editor.graph.defaultVertexStyle,
            this.editorUi.editor.graph.defaultEdgeStyle, true, true);
        if (thumbImg) {
            var node = document.createElement('div');
            node.className = 'single-img';
            var img = document.createElement('img');
            img.style.width = '90%';
            img.style.margin = '10% 0 0 10%';
            img.style.aspectRatio = '1';
            img.setAttribute('src', thumbImg);
            node.appendChild(img);
            node.style.position = 'relative';
            node.style.overflow = 'hidden';
            node.style.left = this.thumbBorder + 'px';
            node.style.top = this.thumbBorder + 'px';
            node.style.width = tw + 'px';
            node.style.height = th + 'px';
            this.disablePointerEvents(node);
            elt.appendChild(node);
        } else {
            this.createThumb(thumbClone, tw, th, elt, title, true, true, w, h, null, null, null, null, null);
        }

        // Clone drag cells for drop handler
        var dropCells = this.graph.cloneCells(dragCells);
        for (var di = 0; di < dragCells.length; di++) {
            if (dragCells[di] != null && dropCells[di] != null) {
                dragCells[di].sidebarDragCell = dropCells[di];
                this.syncSidebarCellSize(dragCells[di], dragCells[di].geometry.width, dragCells[di].geometry.height);
            }
        }
        this.editorUi.insertHandler(dragCells, null, this.graph.model,
            this.editorUi.editor.graph.defaultVertexStyle,
            this.editorUi.editor.graph.defaultEdgeStyle, true, true);

        var bounds = new mxRectangle(0, 0, w, h);
        var ds = this.createDragSource(elt, this.createDropHandler(dropCells, true, true, bounds),
            this.createDragPreview(w, h), dropCells, bounds);
        this.addClickHandler(elt, ds, dropCells);
        ds.isGuidesEnabled = mxUtils.bind(this, function () {
            return this.editorUi.editor.graph.graphHandler.guidesEnabled;
        });

        // Tooltip
        if (!mxClient.IS_IOS) {
            mxEvent.addGestureListeners(elt, null, mxUtils.bind(this, function (evt) {
                if (mxEvent.isMouseEvent(evt)) {
                    this.showTooltip(elt, thumbClone, bounds.width, bounds.height, title, true, thumbImg);
                }
            }));
        }
        return elt;
    };

    /**
     * Create a standard sidebar item for a custom component.
     * For multi-cell composites, preserves the group structure for drag-and-drop
     * so the placed component behaves like a grouped selection on the main canvas.
     */
    Sidebar.prototype._ccCreateItem = function (comp) {
        if (!comp.content) return null;

        try {
            var doc = mxUtils.parseXml(comp.content);
            var codec = new mxCodec(doc);
            var tempModel = new mxGraphModel();
            codec.decode(doc.documentElement, tempModel);

            // Collect vertex cells from the stored model
            var cells = [];
            var root = tempModel.getRoot();
            for (var li = 0; li < tempModel.getChildCount(root); li++) {
                var layer = tempModel.getChildAt(root, li);
                for (var ci = 0; ci < tempModel.getChildCount(layer); ci++) {
                    var cell = tempModel.getChildAt(layer, ci);
                    if (cell && cell.vertex) {
                        cells.push(cell);
                    }
                }
            }
            if (cells.length === 0) return null;

            // Check if this is a grouped composite (has children)
            var hasGroup = false;
            for (var hi = 0; hi < cells.length; hi++) {
                if (cells[hi].children && cells[hi].children.length > 0) {
                    hasGroup = true;
                    break;
                }
            }

            // Flatten group cells for thumbnail rendering
            var flatCells = [];
            for (var fi = 0; fi < cells.length; fi++) {
                var fc = cells[fi];
                var cc = (fc.children != null) ? fc.children.length : 0;
                if (cc > 0) {
                    for (var gi = 0; gi < cc; gi++) {
                        var child = fc.children[gi];
                        if (child && child.vertex) {
                            if (child.geometry && fc.geometry) {
                                child.geometry.x += fc.geometry.x;
                                child.geometry.y += fc.geometry.y;
                            }
                            flatCells.push(child);
                        }
                    }
                } else {
                    flatCells.push(fc);
                }
            }

            // Normalize flat cells to (0,0) for thumbnail
            var thumbCells = flatCells.length > 0 ? flatCells : cells;
            this._ccNormalizeOrigin(thumbCells);

            // Compute total bounds
            var w = 120, h = 120;
            this._ccComputeBounds(thumbCells, function (cw, ch) { w = cw; h = ch; });

            var title = comp.name || '';

            // Extract image URL for thumbnail (single-cell components)
            var thumbImg = null;
            if (thumbCells.length === 1) {
                var sc = thumbCells[0];
                if (sc.style) {
                    var styleObj = mxUtils.getCellStyleWithStr ? mxUtils.getCellStyleWithStr(sc.style) : {};
                    var imgUrl = styleObj['imgUrl'] || styleObj['defaultImg'] || styleObj['openStateImg'] || '';
                    if (imgUrl) {
                        thumbImg = mxUtils.fixImg ? mxUtils.fixImg(imgUrl) : imgUrl;
                    }
                }
            }

            // For grouped composites: drag cells keep group structure
            // For single cells: use the same cells for both
            var dragCells = cells;
            if (hasGroup) {
                this._ccNormalizeOrigin(dragCells);
            }

            var item;
            if (hasGroup) {
                item = this._ccBuildItem(thumbCells, dragCells, title, w, h, thumbImg);
            } else {
                item = this.createItem(thumbCells, title, true, true, w, h, true, true, null, null, null, null, null, null, thumbImg);
            }
            if (!item) return null;

            // Wrap: icon same size as standard sidebar items, name on separate line below
            var wrapper = document.createElement('div');
            wrapper.style.cssText = 'display:inline-block;vertical-align:top;text-align:center;width:calc(calc(100% - 10px) / 4);margin:0 0 2px 2px;';
            item.style.width = '100%';
            item.style.margin = '0';
            wrapper.appendChild(item);
            var label = document.createElement('div');
            label.style.cssText = 'font-size:10px;color:#666;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:2px 2px 0;line-height:1.3;';
            label.textContent = title;
            label.title = title;
            wrapper.appendChild(label);
            return wrapper;
        } catch (e) {
            return null;
        }
    };

    Sidebar.prototype._ccNormalizeOrigin = function (cells) {
        var minNX = Infinity, minNY = Infinity;
        for (var i = 0; i < cells.length; i++) {
            var g = cells[i].geometry;
            if (g) {
                if (g.x < minNX) minNX = g.x;
                if (g.y < minNY) minNY = g.y;
            }
        }
        if (minNX !== 0 || minNY !== 0) {
            for (var j = 0; j < cells.length; j++) {
                if (cells[j].geometry) {
                    cells[j].geometry.x -= minNX;
                    cells[j].geometry.y -= minNY;
                }
            }
        }
    };

    Sidebar.prototype._ccComputeBounds = function (cells, cb) {
        if (cells.length === 0) return;
        var first = cells[0];
        var w = first.geometry ? first.geometry.width : 120;
        var h = first.geometry ? first.geometry.height : 120;
        if (cells.length > 1) {
            var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (var k = 0; k < cells.length; k++) {
                var g = cells[k].geometry;
                if (g) {
                    if (g.x < minX) minX = g.x;
                    if (g.y < minY) minY = g.y;
                    if (g.x + g.width > maxX) maxX = g.x + g.width;
                    if (g.y + g.height > maxY) maxY = g.y + g.height;
                }
            }
            if (maxX > minX && maxY > minY) {
                w = maxX - minX;
                h = maxY - minY;
            }
        }
        cb(w <= 0 ? 120 : w, h <= 0 ? 120 : h);
    };

})();
