import { mxCell, mxGeometry, mxUtils, mxEvent, mxCodec, mxRectangle, mxPoint, mxGraphModel } from "../../core/mxgraph";
import { Sidebar } from "../Sidebar";
import api from "../utils/api";
import ControlPanelDisplayDialog from "../dialogs/ControlPanelDisplayDialog";
import ControlPanelImportDialog from "../dialogs/ControlPanelImportDialog";
import localforage from "../utils/localforage";

(function () {
    var cpStore = localforage.createInstance({ name: 'rc_cp_cache' });

    // 暴露 cpStore 到原型，供 _loadSharedPanelsRemote 读写控制面板缓存
    Sidebar.prototype._cpStore = cpStore;

    Sidebar.prototype.controlPanelCache = null;

    Sidebar.prototype.clearCPCacheStore = function () {
        this.controlPanelCache = null;
        cpStore.clear().catch(function () {});
    };

    Sidebar.prototype.addControlPanelPalette = function (expand) {
        // 添加背景调色板
        this.addBackgroundPalette(expand);

        // 注意：「控制面板-组件」已合并到「变量控制」栏，此处不再单独注册

        // 添加已存控制面板调色板
        this.addStoredControlPanelPalette(expand);

        // 为控制面板分割线注册自动布局监听器
        var graph = this.editorUi.editor.graph;
        if (!graph.controlPanelDividerListenerInstalled) {
            var model = graph.getModel();

            // 辅助函数：更新分割线布局
            var updateDivider = function (cell, parent) {
                if (parent == null) parent = model.getParent(cell);
                if (parent == null) return;

                var parentStyle = graph.getCellStyle(parent);
                var geo = model.getGeometry(cell);
                if (geo == null) return;

                var clone = geo.clone();

                // 检查是否在控制面板内
                if (mxUtils.getValue(parentStyle, 'ctrlPanel', '0') == '1') {
                    var parentGeo = model.getGeometry(parent);
                    if (parentGeo != null) {
                        // 根据父级宽度强制执行全宽布局
                        clone.relative = true;
                        clone.x = 0;
                        clone.width = parentGeo.width; // 使用与父级匹配的绝对像素值
                        clone.height = 3;

                        // 使用 offset.y 保持其相对于顶部的相对位置
                        // 如果已经是相对/偏移量，保持当前的 Y 轴视觉位置
                        if (!clone.offset) {
                            clone.offset = new mxPoint(0, clone.y);
                            clone.y = 0;
                        } else if (clone.y !== 0) {
                            // If y is not 0, it might have been moved manually?
                            // 标准化为 y=0, offset=Y
                            clone.offset.y += clone.y; // approximate? or just use y as offset
                            clone.y = 0;
                        }

                        model.setGeometry(cell, clone);
                    }
                } else {
                    // 在面板外部 -> 使用固定宽度
                    if (clone.relative || clone.width != 280) {
                        clone.relative = false;
                        clone.width = 280;
                        clone.height = 3;
                        if (clone.offset) {
                            clone.y = clone.offset.y;
                            clone.offset = null;
                        }
                        model.setGeometry(cell, clone);
                    }
                }
            };

            // 处理添加/移动的句柄
            var layoutHandler = function (sender, evt) {
                var cells = evt.getProperty('cells');
                if (cells == null) return;

                model.beginUpdate();
                try {
                    for (var i = 0; i < cells.length; i++) {
                        var cell = cells[i];
                        if (model.isEdge(cell)) continue;

                        var style = graph.getCellStyle(cell);
                        if (mxUtils.getValue(style, 'divider', '0') == '1') {
                            updateDivider(cell, null);
                        }
                    }
                } finally {
                    model.endUpdate();
                }
            };

            // 处理调整大小（父级被调整）的句柄
            var resizeHandler = function (sender, evt) {
                var cells = evt.getProperty('cells');
                if (cells == null) return;

                model.beginUpdate();
                try {
                    for (var i = 0; i < cells.length; i++) {
                        var parent = cells[i];
                        var childCount = model.getChildCount(parent);
                        for (var j = 0; j < childCount; j++) {
                            var child = model.getChildAt(parent, j);
                            var style = graph.getCellStyle(child);
                            if (mxUtils.getValue(style, 'divider', '0') == '1') {
                                updateDivider(child, parent);
                            }
                        }
                    }
                } finally {
                    model.endUpdate();
                }
            };

            graph.addListener(mxEvent.CELLS_ADDED, layoutHandler);
            graph.addListener(mxEvent.CELLS_MOVED, layoutHandler);
            graph.addListener(mxEvent.CELLS_RESIZED, resizeHandler);

            graph.controlPanelDividerListenerInstalled = true;
        }
    };

    Sidebar.prototype.addBackgroundPalette = function (expand) {
        var sb = this;
        var fns = [];

        // 面板容器的通用样式配置
        // verticalAlign=top: 文字置顶
        // startSize=30: 标题栏区域高度
        // swimlaneFillColor=#ffffff: 内容区域（主体）颜色
        // fillColor=#ffffff: 标题栏（页眉）颜色        // 在 mxGraph 的 swimlane 中：
        // fillColor = 标题栏背景色
        // swimlaneFillColor = 内容区域背景色
        // fontColor = 标题文字颜色

        // 基础样式：标题栏白色，文字黑色，内容区域透明/白色
        var baseStyle = 'swimlane;startSize=30;horizontal=1;collapsible=1;marginBottom=0;html=1;whiteSpace=wrap;ctrlPanel=1;verticalAlign=top;align=center;spacingTop=0;';

        // 1. 工业深蓝 (主体深色，标题栏白色)
        // 需求：“默认背景白色（用于标题），字体黑色”
        // But body should be Industrial Blue? Or whole thing white?
        // 用户提到：“标题框默认白色，字体黑色”
        // 理解为：标题栏为白色背景背景、黑色文字。主体部分为工业深蓝色。

        var s1 = baseStyle + 'fillColor=#ffffff;fontColor=#000000;swimlaneFillColor=#0a1a3c;strokeColor=#1e3a6e;fontSize=14;fontStyle=1;ctrlPanel=1;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(s1, 280, 400, '面板标题', '蓝色面板', null, null, '蓝色面板'));

        // 2. 浅灰/白色 (全白)
        var s2 = baseStyle + 'fillColor=#ffffff;fontColor=#000000;swimlaneFillColor=#ffffff;strokeColor=#d9d9d9;fontSize=14;fontStyle=1;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(s2, 280, 400, '面板标题', '白色面板', null, null, '白色面板'));

        // 3. 深灰色 (主体深色，标题栏白色)
        var s3 = baseStyle + 'fillColor=#ffffff;fontColor=#000000;swimlaneFillColor=#262626;strokeColor=#434343;fontSize=14;fontStyle=1;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(s3, 280, 400, '面板标题', '黑色面板', null, null, '黑色面板'));

        // 4. 正则规则控制面板 (特殊类型，默认深色背景)
        // [重构] 移除 regexSn=; —— regexSn 改为运行时从触发组件的控件名称自动读取
        var sRegex = baseStyle + 'fillColor=#ffffff;fontColor=#000000;swimlaneFillColor=#0a1a3c;strokeColor=#1890ff;fontSize=14;fontStyle=1;ctrlPanel=1;ctrlPanelType=regex;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(sRegex, 280, 400, '正则规则模板', '正则面板', null, null, '正则面板'));

        // 5. 数据详情面板 (预配置控制面板模板，包含仪表盘 + 报警阈值行)
        // 使用 swimlane 容器 + 预配置子组件，支持普通绑定点位和正则绑定点位
        (function () {
            var ps = 'swimlane;startSize=36;horizontal=1;collapsible=0;marginBottom=0;html=1;whiteSpace=wrap;'
                + 'ctrlPanel=1;verticalAlign=top;align=center;spacingTop=0;'
                + 'fillColor=#ffffff;fontColor=#000000;swimlaneFillColor=#0a1a3c;strokeColor=#1e3a6e;'
                + 'fontSize=15;fontStyle=1;connectable=0;';
            // 布局说明：swimlane startSize=36 占据顶部 36px 作为标题栏，
            // 信息栏及所有子组件从 y=36 开始，避免遮挡标题
            var panelCell = new mxCell('数据详情模板', new mxGeometry(0, 0, 300, 350), ps);
            panelCell.vertex = true;

            // 1) 信息栏（y=36，紧接标题栏下方）
            var infoBar = new mxCell('${snSerial} ${deviceName}', new mxGeometry(0, 36, 300, 26),
                'text;html=1;strokeColor=none;fillColor=#1e4b9e;align=left;verticalAlign=middle;whiteSpace=wrap;fontColor=#ffffff;fontSize=12;spacingLeft=10;ctrlPanel=1;connectable=0;erchenchiType=infoBar;');
            infoBar.vertex = true;
            panelCell.insert(infoBar);

            // 2) 圆形迷你仪表盘 (60x60)
            var gauge = new mxCell('', new mxGeometry(12, 66, 60, 60),
                'shape=mxgraph.rc.mxRc_miniGauge;html=1;'
                + 'gaugeMin=0;gaugeMax=100;gaugeValue=0;gaugeUnit=;'
                + 'ringColor=#1e90ff;innerColor=#0d1b3e;tickColor=#7ab5ff;pointerColor=#ff6b00;dotColor=#1e90ff;'
                + 'showMinMax=1;showValue=1;fontSize=8;fontColor=#00eeff;'
                + 'rcDprop=gaugeValues;ctrlPanel=1;connectable=0;regexField=mainValue;');
            gauge.vertex = true;
            panelCell.insert(gauge);

            // 3) "实际值" 标签
            var lbl1 = new mxCell('实际值', new mxGeometry(80, 70, 80, 18),
                'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;fontColor=#c8d8f0;fontSize=13;ctrlPanel=1;connectable=0;');
            lbl1.vertex = true;
            panelCell.insert(lbl1);

            // 4) "参数名称" 标签
            var lbl2 = new mxCell('参数名称', new mxGeometry(80, 88, 150, 18),
                'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;fontColor=#c8d8f0;fontSize=12;ctrlPanel=1;connectable=0;');
            lbl2.vertex = true;
            panelCell.insert(lbl2);

            // 5) 实际值数值
            var valDisp = new mxCell('0.00', new mxGeometry(80, 108, 100, 28),
                'shape=rectangle;html=1;whiteSpace=wrap;rounded=0;strokeColor=none;fillColor=none;'
                + 'fontColor=#00eeff;fontSize=22;fontStyle=1;align=left;verticalAlign=middle;'
                + 'ctrlPanel=1;connectable=0;erchenchiType=dataDisplay;'
                + 'dataTitle=实际值;dataTitleFontColor=#c8d8f0;dataValueFontColor=#00eeff;'
                + 'rcDprop=erchenchiDataValues;regexField=mainValue;');
            valDisp.vertex = true;
            panelCell.insert(valDisp);

            // 6) 单位
            var unt = new mxCell('mg/L', new mxGeometry(180, 108, 50, 28),
                'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;fontColor=#7090b0;fontSize=14;ctrlPanel=1;connectable=0;');
            unt.vertex = true;
            panelCell.insert(unt);

            // 7) 分割线
            var divLine = new mxCell('', new mxGeometry(0, 130, 300, 3),
                'shape=line;strokeWidth=2;strokeColor=#1e3a6e;fillColor=none;divider=1;ctrlPanel=1;connectable=0;');
            divLine.vertex = true;
            panelCell.insert(divLine);

            // 8) "设备参数" 标题
            var paramHdr = new mxCell('设备参数', new mxGeometry(15, 138, 270, 22),
                'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;fontColor=#409eff;fontSize=14;fontStyle=1;ctrlPanel=1;connectable=0;');
            paramHdr.vertex = true;
            panelCell.insert(paramHdr);

            // 9-12) 报警阈值行 (高高 / 高 / 低 / 低低)
            var alarms = [
                { label: '高高报警', regex: 'hhAlarm', y: 164 },
                { label: '高报警',   regex: 'hAlarm',  y: 196 },
                { label: '低报警',   regex: 'lAlarm',  y: 228 },
                { label: '低低报警', regex: 'llAlarm', y: 260 },
            ];
            alarms.forEach(function (a) {
                // 标签
                var rLbl = new mxCell(a.label, new mxGeometry(12, a.y, 72, 30),
                    'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=wrap;fontColor=#c8d8f0;fontSize=12;ctrlPanel=1;connectable=0;');
                rLbl.vertex = true;
                panelCell.insert(rLbl);

                // 文本输入框 (开启下发模式)
                var rInp = new mxCell('--', new mxGeometry(86, a.y + 1, 150, 28),
                    'shape=mxgraph.rc.mxRc_htmlInput;rounded=1;whiteSpace=wrap;html=1;perimeterSpacing=3;'
                    + 'fillColor=#0a2050;strokeColor=#2563b0;fontColor=#00ccff;fontSize=13;align=center;'
                    + 'inputMode=control;placeholderText=;'
                    + 'rcDprop=htmlTextInputDefaultValues;regexField=' + a.regex + ';'
                    + 'ctrlPanel=1;connectable=0;');
                rInp.vertex = true;
                panelCell.insert(rInp);

                // 单位
                var rUnt = new mxCell('mg/L', new mxGeometry(240, a.y, 50, 30),
                    'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=wrap;fontColor=#7090b0;fontSize=12;ctrlPanel=1;connectable=0;');
                rUnt.vertex = true;
                panelCell.insert(rUnt);
            });

            // 13) 底部提示
            var footer = new mxCell('可写参数修改后按 Enter 键下发', new mxGeometry(15, 296, 270, 22),
                'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;fontColor=#405070;fontSize=11;ctrlPanel=1;connectable=0;');
            footer.vertex = true;
            panelCell.insert(footer);

            fns.push(sb.addEntry('数据详情面板', function () {
                return sb.createVertexTemplateFromCells([panelCell], 300, 350, '数据详情面板');
            }));
        })();

        // 6. 区域分割线 (原先在控制面板-组件中，现按要求移入控制面板-背景中)
        fns.push(function (content) {
            var div = document.createElement('div');
            div.style.cssText = 'cursor: pointer;display: inline-block;background: #FFF;width: calc(calc(100% - 10px) / 4);aspect-ratio:1;overflow:hidden;margin: 0px 0px 2px 2px;vertical-align: top;';
            div.title = '分割线';
            var inner = document.createElement('div');
            inner.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:center;';
            var line = document.createElement('div');
            line.style.width = '60%';
            line.style.height = '3px';
            line.style.backgroundColor = '#1890ff';
            inner.appendChild(line);
            div.appendChild(inner);
            var cellStyle = 'shape=line;strokeWidth=3;strokeColor=#1890ff;fillColor=none;dashed=0;resizeHeight=0;divider=1;ctrlPanel=1;connectable=0;';
            var cell = new mxCell('', new mxGeometry(0, 0, 280, 3), cellStyle);
            cell.vertex = true;
            var dropHandler = function (graph, evt, target, x, y) {
                var c = cell.clone();
                if (target == null) target = graph.getCellAt(x, y);
                var parent = target;
                while (parent != null) {
                    if (graph.isValidDropTarget(parent, [c], evt)) break;
                    parent = graph.getModel().getParent(parent);
                }
                if (parent != null && (graph.getModel().isLayer(parent) || graph.getModel().isRoot(parent))) {
                    parent = null;
                }
                graph.getModel().beginUpdate();
                try { graph.importCells([c], x, y, parent); }
                finally { graph.getModel().endUpdate(); }
            };
            var preview = document.createElement('div');
            preview.style.border = '1px solid #1890ff';
            preview.style.width = '280px';
            preview.style.height = '2px';
            var ds = sb.createDragSource(div, dropHandler, preview, [cell], new mxRectangle(0, 0, 280, 10));
            sb.addClickHandler(div, ds, [cell]);
            if (!mxClient.IS_IOS) {
                mxEvent.addGestureListeners(div, null, mxUtils.bind(sb, function (evt) {
                    if (mxEvent.isMouseEvent(evt)) this.showTooltip(div, [cell], 280, 10, '分割线', true);
                }));
            }
            return div;
        });

        this.addPaletteFunctions('controlPanelBackground', '控制面板-背景', expand, fns);
    };

    Sidebar.prototype.addComponentPalette = function (expand) {
        var sb = this;
        var fns = [];

        // 1. 标题栏
        var sHeader = 'text;html=1;strokeColor=none;fillColor=#ffffff;align=center;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#000000;fontSize=14;fontStyle=1;ctrlPanel=1;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(sHeader, 280, 30, '设备名称/标题', '标题栏', null, null, '标题栏', mxUtils.staticImg('/rcscada/menu/ic_menu_title_bar.svg'), ''));

        // 2. 状态指示灯 (二沉池专用动态指示灯)
        var sStatus = 'shape=hexagon;perimeter=hexagonPerimeter2;whiteSpace=wrap;html=1;fixedSize=1;erchenchiType=statusIndicator;rcDprop=erchenchiStatusValues;fillColor=none;strokeColor=#ff4d4f;fontColor=#ff4d4f;strokeWidth=2;fontSize=12;fontStyle=1;ctrlPanel=1;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(sStatus, 60, 50, 'STOP', '状态指示灯', null, null, '状态指示灯'));

        // 3. 操作按钮
        var sBtn = 'rounded=1;whiteSpace=wrap;html=1;fillColor=#007bff;strokeColor=none;fontColor=#ffffff;fontSize=12;arcSize=10;ctrlPanel=1;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(sBtn, 80, 32, '操作按钮', '按钮', null, null, '操作按钮', mxUtils.staticImg('/rcscada/menu/ic_menu_action_btn.svg'), ''));

        // 4. 文字标签 (键名)
        var sLabel = 'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#ffffff;fontSize=12;ctrlPanel=1;connectable=0;';
        fns.push(sb.createVertexTemplateEntry(sLabel, 100, 20, '参数名称', '文本标签', null, null, '文本标签', mxUtils.staticImg('/rcscada/menu/ic_menu_text_label.svg'), ''));

        // 5. 数据显示 (名称 + 数值)
        // 5. 数据显示 (升级为单组件整体，解决出框和箭头拉取问题)
        // 5. 数据显示 (升级为单组件整体，解决出框和箭头拉取问题)
        var sData = 'shape=rectangle;html=1;whiteSpace=wrap;rounded=1;strokeColor=#409EFF;fillColor=#1e4b9e;fontColor=#FFFF00;fontSize=14;fontStyle=1;align=center;verticalAlign=middle;ctrlPanel=1;connectable=0;erchenchiType=dataDisplay;dataTitle=数据显示;dataTitleFontColor=#ffffff;dataValueFontColor=#FFFF00;rcDprop=erchenchiDataValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sData, 160, 28, '0.00', '数据显示', null, null, '数据显示', mxUtils.staticImg('/rcscada/menu/ic_menu_data_display.svg'), ''));

        // 5.5 数据详情 (点击后弹出详细面板：实际值 + 高高/高/低/低低报警)
        // 外观同数据显示组件，erchenchiType=dataDetailDisplay 标识其为详情类型
        // rcDprop 指向 erchenchiDataValues（保证外观数值实时更新）
        // dataDetailPanelValues 存储弹窗绑定配置（实际值变量 + 4 个报警变量）
        var sDetail = 'shape=rectangle;html=1;whiteSpace=wrap;rounded=1;strokeColor=#409EFF;fillColor=#1e4b9e;fontColor=#FFFF00;fontSize=14;fontStyle=1;align=center;verticalAlign=middle;ctrlPanel=1;connectable=0;erchenchiType=dataDetailDisplay;dataTitle=数据详情;dataTitleFontColor=#ffffff;dataValueFontColor=#FFFF00;rcDprop=erchenchiDataValues;cursor=pointer;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sDetail, 160, 28, '0.00', '数据详情', null, null, '数据详情（点击展开）', mxUtils.staticImg('/rcscada/menu/ic_menu_data_detail.svg'), ''));

        // 6. 区域分割线 (已移动到 addBackgroundPalette)

        // 7. 信息栏 (子页眉)
        var sInfo = 'text;html=1;strokeColor=none;fillColor=#1e4b9e;align=left;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#ffffff;fontSize=12;spacingLeft=10;ctrlPanel=1;connectable=0;erchenchiType=infoBar;';
        fns.push(sb.createVertexTemplateEntry(sInfo, 280, 24, '${snSerial} ${deviceName}', '信息栏', null, null, '信息栏', mxUtils.staticImg('/rcscada/menu/ic_menu_info_bar.svg'), ''));

        // 7.5 进度滑块
        var sSlider = 'shape=mxgraph.rc.mxRc_progressSlider;whiteSpace=wrap;html=1;fillColor=#FF8800;strokeColor=none;trackColor=#505050;thumbColor=#FF9900;fontColor=#CCCCCC;sliderMin=0;sliderMax=100;sliderValue=37;showThumb=1;ctrlPanel=1;connectable=0;rcDprop=progressSliderValues;sliderTextMode=percent;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sSlider, 220, 40, '', '进度滑块', null, null, '进度滑块', mxUtils.staticImg('/rcscada/menu/ic_menu_slider.svg'), ''));

        // === 新增效率组件 ===

        // 8. 圆形指示灯 (更符合常规视觉)
        // 增加默认尺寸和字体配置，解决文字超出边界问题
        var sIndicatorCircle = 'ellipse;whiteSpace=wrap;html=1;aspect=fixed;fillColor=#52c41a;strokeColor=#ffffff;strokeWidth=1;align=center;verticalAlign=middle;fontColor=#ffffff;fontSize=12;ctrlPanel=1;connectable=0;erchenchiType=statusIndicator;rcDprop=erchenchiStatusValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sIndicatorCircle, 50, 50, 'RUN', '圆形指示灯', null, null, '圆形指示灯'));

        // 9. 开关切换器 (UI 模拟型 - 增强版)
        var sSwitch = 'rounded=1;whiteSpace=wrap;html=1;arcSize=50;fillColor=#2d8cf0;strokeColor=#2d8cf0;strokeWidth=1;ctrlPanel=1;connectable=0;fontColor=#ffffff;fontSize=10;align=left;spacingLeft=5;rcDprop=openCloseValues;rcSprop=openStateImg,closeStateImg;regexField=;openStateImg=;closeStateImg=;';
        var switchCell = new mxCell('ON', new mxGeometry(0, 0, 50, 24), sSwitch);
        switchCell.vertex = true;
        // 滑块固定在右侧表示 ON
        var switchKnob = new mxCell('', new mxGeometry(1, 0, 20, 20), 'ellipse;whiteSpace=wrap;html=1;aspect=fixed;fillColor=#ffffff;strokeColor=none;connectable=0;shadow=1;part=1;selectable=0;movable=0;resizable=0;');
        switchKnob.vertex = true;
        switchKnob.geometry.relative = true;
        switchKnob.geometry.offset = new mxPoint(-22, 2);
        switchCell.insert(switchKnob);
        fns.push(sb.addEntry('开关切换', function () {
            return sb.createVertexTemplateFromCells([switchCell], 50, 24, '开关切换');
        }));

        // 10. 参数设定组合 (Label + Input + Unit)
        // 本体保持透明，但增加明显的黑色边框，方便预览和操作
        var sSettingRow = 'html=1;ctrlPanel=1;connectable=0;rcDprop=singleDataBindValues;fillColor=none;strokeColor=#000000;pointerEvents=1;container=1;movable=1;rounded=0;regexField=;';
        var settingCell = new mxCell('', new mxGeometry(0, 0, 260, 30), sSettingRow);
        settingCell.vertex = true;

        // 变量名零件 (像素坐标，支持递归缩放)
        var labelPart = new mxCell('设定压力', new mxGeometry(0, 0, 100, 30), 'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#FFFF00;fontSize=12;connectable=0;part=1;selectable=1;');
        labelPart.vertex = true;

        // 输入控件零件 (显示 HTML Input 形状，支持递归缩放)
        var inputPart = new mxCell('0.50', new mxGeometry(100, 2, 120, 26), 'shape=mxgraph.rc.mxRc_htmlInput;rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#d9d9d9;fontColor=#333333;fontSize=12;align=center;connectable=0;part=1;selectable=1;childType=inputPart;editable=0;');
        inputPart.vertex = true;

        // 单位零件 (像素坐标，支持递归缩放)
        var unitPart = new mxCell('MPa', new mxGeometry(225, 0, 35, 30), 'text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontColor=#FFFF00;fontSize=12;connectable=0;part=1;selectable=1;');
        unitPart.vertex = true;

        settingCell.insert(labelPart);
        settingCell.insert(inputPart);
        settingCell.insert(unitPart);

        fns.push(sb.addEntry('参数设定行', function () {
            return sb.createVertexTemplateFromCells([settingCell], 260, 30, '参数设定行');
        }, mxUtils.staticImg('/rcscada/menu/ic_menu_param_row.svg')));

        // 11. 半圆形仪表盘 (动态指针，可绑定变量)
        var sGauge = 'shape=mxgraph.rc.mxRc_gauge;html=1;whiteSpace=wrap;ctrlPanel=1;connectable=0;' +
            'gaugeMin=0;gaugeMax=100;gaugeValue=50;gaugeValueMode=raw;' +
            'dialColor=#2d3436;scaleColor=#636e72;pointerColor=#e74c3c;' +
            'normalColor=#27ae60;warningColor=#f39c12;dangerColor=#e74c3c;' +
            'warningThreshold=70;dangerThreshold=90;gaugeAlarmMode=high;' +
            'lowDangerThreshold=10;lowWarningThreshold=30;highWarningThreshold=70;highDangerThreshold=90;' +
            'showValue=1;gaugeUnit=m/s;gaugeTitle=;' +
            'fontSize=14;fontColor=#ffffff;' +
            'rcDprop=gaugeValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sGauge, 200, 120, '', '半圆仪表盘', null, null, '半圆仪表盘 Gauge'));

        // 11.5 圆形迷你仪表盘 (全圆形，蓝色外环，可绑定变量)
        var sMiniGauge = 'shape=mxgraph.rc.mxRc_miniGauge;html=1;whiteSpace=wrap;ctrlPanel=1;connectable=0;' +
            'gaugeMin=0;gaugeMax=100;gaugeValue=50;gaugeUnit=;' +
            'ringColor=#1e90ff;innerColor=#0d1b3e;tickColor=#7ab5ff;pointerColor=#ff6b00;dotColor=#1e90ff;' +
            'showMinMax=1;showValue=1;fontSize=10;fontColor=#00eeff;' +
            'rcDprop=gaugeValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sMiniGauge, 100, 100, '', '圆形迷你仪表盘', null, null, '圆形迷你仪表盘 MiniGauge'));

        var sKnob = 'shape=mxgraph.rc.mxRc_panelKnob;html=1;whiteSpace=wrap;ctrlPanel=1;connectable=0;' +
            'knobMin=0;knobMax=100;knobValue=65;knobUnit=%;knobLabel=旋钮;' +
            'knobBgColor=#17345c;knobTrackColor=#35567a;knobActiveColor=#409eff;knobPointerColor=#ffffff;knobTextColor=#ffffff;knobBorderColor=#6c93bf;' +
            'rcDprop=knobValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sKnob, 140, 140, '', '旋钮组件', null, null, '旋钮组件'));

        var sStepper = 'shape=mxgraph.rc.mxRc_stepAdjuster;html=1;whiteSpace=wrap;ctrlPanel=1;connectable=0;' +
            'stepperMin=0;stepperMax=100;stepperStep=1;stepperValue=10;stepperUnit=;stepperLabel=步进微调;' +
            'stepperBgColor=#0f2b5b;stepperBorderColor=#409eff;stepperButtonBgColor=#1890ff;stepperButtonTextColor=#ffffff;stepperValueBgColor=#102c61;stepperValueTextColor=#ffffff;' +
            'rcDprop=stepperValues;regexField=;';
        fns.push(sb.createVertexTemplateEntry(sStepper, 220, 60, '', '步进微调器', null, null, '步进微调器'));

        this.addPaletteFunctions('controlPanelComponents', '控制面板-组件', expand, fns);
    };

    // ============================================
    // 图表组件栏目
    // ============================================
    Sidebar.prototype.addChartComponentsPalette = function (expand) {
        var sb = this;
        var fns = [];

        // 1. 趋势图 (时序数据库历史数据展示)
        // 支持配置开始时间、结束时间、设备SN，从时序数据库获取数据并显示趋势曲线
        var sTrendChart = 'shape=mxgraph.rc.mxRc_trendChart;html=1;whiteSpace=wrap;connectable=0;' +
            'trendTitle=趋势图;' +
            'trendTimeMode=realtime;trendTimePreset=hour_1;' +
            'trendStartTime=0;trendEndTime=0;' +
            'trendSnList=;' +
            'trendBgColor=#1a1a2e;trendBorderColor=#16213e;trendBorderRadius=8;' +
            'trendTitleColor=#ffffff;trendTextColor=#aaaaaa;trendGridColor=#2a2a4a;' +
            'trendShowLegend=1;trendShowTitle=1;trendShowTooltip=1;trendShowArea=1;' +
            'rcDprop=trendChartValues;';
        fns.push(sb.createVertexTemplateEntry(sTrendChart, 400, 250, '', '趋势图', null, null, '趋势图 TrendChart 历史数据 时序'));

        // 2. 演示趋势图 (MQTT topic订阅实时数据)
        // 通过配置MQTT topic订阅实时数据，不依赖历史数据API
        var sDemoTrendChart = 'shape=mxgraph.rc.mxRc_demoTrendChart;html=1;whiteSpace=wrap;connectable=0;' +
            'demoTitle=演示趋势图;' +
            'trendTimeMode=realtime;trendTimePreset=minute_5;' +
            'trendStartTime=0;trendEndTime=0;' +
            'demoTopicList=;' +
            'trendBgColor=#1a1a2e;trendBorderColor=#16213e;trendBorderRadius=8;' +
            'trendTitleColor=#ffffff;trendTextColor=#aaaaaa;trendGridColor=#2a2a4a;' +
            'trendShowLegend=1;trendShowTitle=1;trendShowTooltip=1;trendShowArea=1;' +
            'trendChartStyle=dark;';
        fns.push(sb.createVertexTemplateEntry(sDemoTrendChart, 400, 250, '', '演示趋势图', null, null, '演示趋势图 DemoTrendChart MQTT Topic 实时数据'));

        this.addPaletteFunctions('chartComponents', '图表组件', expand, fns);
    };

    Sidebar.prototype.addStoredControlPanelPalette = function (expand) {
        var sb = this;
        this.addPalette('storedControlPanel', '已存控制面板', expand, function (content) {
            sb.refreshStoredControlPanels(content);
        });
    };

    Sidebar.prototype._cpCreateSection = function (title, color, expanded) {
        var container = document.createElement('div');
        container.style.cssText = 'margin-bottom:1px;';

        var header = document.createElement('div');
        header.style.cssText = 'padding:6px 10px;background:#fff;border-bottom:1px solid #e8e8e8;cursor:pointer;display:flex;align-items:center;justify-content:space-between;user-select:none;';

        var headerLeft = document.createElement('div');
        headerLeft.style.cssText = 'display:flex;align-items:center;gap:6px;';

        var arrow = document.createElement('span');
        arrow.style.cssText = 'font-size:10px;color:#999;transition:transform 0.2s;display:inline-block;';
        arrow.textContent = '▼';
        if (!expanded) arrow.style.transform = 'rotate(-90deg)';
        headerLeft.appendChild(arrow);

        var titleSpan = document.createElement('span');
        titleSpan.style.cssText = 'font-size:12px;font-weight:600;color:' + color + ';';
        titleSpan.textContent = title;
        headerLeft.appendChild(titleSpan);

        var badge = document.createElement('span');
        badge.style.cssText = 'background:#f0f0f0;padding:0 5px;border-radius:8px;font-size:10px;color:#999;';
        badge.textContent = '0';
        headerLeft.appendChild(badge);

        header.appendChild(headerLeft);
        container.appendChild(header);

        var grid = document.createElement('div');
        grid.style.cssText = 'background:#EFEFEF;' + (expanded ? '' : 'display:none;');
        container.appendChild(grid);

        header.addEventListener('click', function () {
            var isVisible = grid.style.display !== 'none';
            grid.style.display = isVisible ? 'none' : '';
            arrow.style.transform = isVisible ? 'rotate(-90deg)' : '';
        });

        return { container: container, grid: grid, badge: badge };
    };

    Sidebar.prototype._cpRenderSectionGrid = function (section, items, emptyText) {
        var grid = section.grid;
        grid.innerHTML = '';
        section.badge.textContent = String(items.length);

        if (!items || items.length === 0) {
            grid.innerHTML = '<div style="text-align:center;color:#999;padding:12px;font-size:11px;">' + emptyText + '</div>';
            return;
        }

        for (var i = 0; i < items.length; i++) {
            var item = this._cpCreateItem(items[i]);
            if (item) grid.appendChild(item);
        }
    };

    Sidebar.prototype._cpCreateItem = function (panel) {
        var sb = this;
        var title = panel.name || '';

        // Parse cells for thumbnail + drag
        var cells = [];
        var bw = 280, bh = 400;
        if (panel.content) {
            try {
                var doc = mxUtils.parseXml(panel.content);
                var codec = new mxCodec(doc);
                var tempModel = new mxGraphModel();
                codec.decode(doc.documentElement, tempModel);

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

                if (cells.length > 0) {
                    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                    for (var bi = 0; bi < cells.length; bi++) {
                        var c = cells[bi];
                        if (c.geometry) {
                            if (c.geometry.x < minX) minX = c.geometry.x;
                            if (c.geometry.y < minY) minY = c.geometry.y;
                            if (c.geometry.x + c.geometry.width > maxX) maxX = c.geometry.x + c.geometry.width;
                            if (c.geometry.y + c.geometry.height > maxY) maxY = c.geometry.y + c.geometry.height;
                        }
                    }
                    bw = Math.max(1, maxX - minX);
                    bh = Math.max(1, maxY - minY);
                }
            } catch (e) {
                // Fall through
            }
        }

        var wrapper = document.createElement('div');
        wrapper.style.cssText = 'display:inline-block;vertical-align:top;text-align:center;width:calc(calc(100% - 6px) / 2);margin:0 0 2px 2px;position:relative;';

        // Use a large thumbnail size that fills the container
        var tw = 100;
        var th = Math.round(100 * bh / bw);
        var maxTh = 130;
        if (th > maxTh) th = maxTh;

        // Thumbnail element (also serves as drag source)
        var elt = document.createElement('div');
        elt.style.cssText = 'cursor:move;background:#FFF;width:100%;height:' + th + 'px;overflow:hidden;position:relative;';
        mxEvent.addListener(elt, 'click', function (evt) { mxEvent.consume(evt); });

        var thumbClone = null;
        var thumbRendered = false;
        if (cells.length > 0) {
            try {
                thumbClone = this.graph.cloneCells(cells);
                this.editorUi.insertHandler(thumbClone, null, this.graph.model,
                    this.editorUi.editor.graph.defaultVertexStyle,
                    this.editorUi.editor.graph.defaultEdgeStyle, true, true);
                this.createThumb(thumbClone, tw, th, elt, title, false, false, bw, bh);
                // Make the thumb node fill the container
                var thumbNode = elt.firstChild;
                if (thumbNode) {
                    thumbNode.style.left = '0';
                    thumbNode.style.top = '0';
                    thumbNode.style.width = '100%';
                    thumbNode.style.height = th + 'px';
                }
                thumbRendered = true;
            } catch (e) {
                // Fall through to placeholder
            }
        }

        if (!thumbRendered) {
            var placeholder = document.createElement('div');
            placeholder.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#f5f5f5;';
            placeholder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 50" width="40" height="50">'
                + '<rect x="2" y="2" width="36" height="46" rx="3" fill="#e0e0e0" stroke="#bbb" stroke-width="1"/>'
                + '<line x1="8" y1="12" x2="32" y2="12" stroke="#bbb" stroke-width="1.5"/>'
                + '<rect x="8" y="18" width="10" height="6" rx="1" fill="#ccc"/>'
                + '<rect x="22" y="18" width="10" height="6" rx="1" fill="#ccc"/>'
                + '<rect x="8" y="28" width="24" height="4" rx="1" fill="#ddd"/>'
                + '<rect x="8" y="36" width="24" height="4" rx="1" fill="#eee"/>'
                + '</svg>';
            elt.appendChild(placeholder);
        }

        // Hover overlay with action buttons - centered at bottom of thumbnail
        var overlay = document.createElement('div');
        overlay.style.cssText = 'position:absolute;bottom:4px;left:50%;transform:translateX(-50%);display:flex;gap:3px;opacity:0;transition:opacity 0.2s;z-index:10;pointer-events:auto;';

        var overlayBtnStyle = 'cursor:pointer;font-size:13px;color:#fff;background:rgba(0,0,0,0.55);border-radius:3px;width:22px;height:22px;display:flex;align-items:center;justify-content:center;line-height:1;';

        // Preview button
        var previewBtn = document.createElement('span');
        previewBtn.innerHTML = '&#x1f50d;';
        previewBtn.style.cssText = overlayBtnStyle;
        previewBtn.title = '预览';
        mxEvent.addListener(previewBtn, 'click', function (evt) {
            mxEvent.consume(evt);
            new ControlPanelDisplayDialog(sb.editorUi, panel).show();
        });
        overlay.appendChild(previewBtn);

        // Delete button
        var deleteBtn = document.createElement('span');
        deleteBtn.innerHTML = '&#x2716;';
        deleteBtn.style.cssText = overlayBtnStyle;
        deleteBtn.title = '删除';
        mxEvent.addListener(deleteBtn, 'click', function (evt) {
            mxEvent.consume(evt);
            if (confirm('确定删除该控制面板吗？')) {
                api.deleteControlPanelRemote({ id: panel.id }).then(function (res) {
                    if (res && (res.code === 200 || (res.data && res.data.code === 200))) {
                        sb.controlPanelCache = null;
                        sb.customComponentList = null;
                        sb._sharedPanelsPromise = null;
                        cpStore.clear().catch(function () {});
                        if (typeof sb.clearCCStore === 'function') sb.clearCCStore();
                        var palette = sb.palettes['storedControlPanel'];
                        if (palette && palette[1] && palette[1].firstChild) {
                            sb.refreshStoredControlPanels(palette[1].firstChild);
                        }
                    } else {
                        mxUtils.alert((res && res.message) || (res && res.data && res.data.message) || '删除失败');
                    }
                }).catch(function () {
                    mxUtils.alert('删除请求失败');
                });
            }
        });
        overlay.appendChild(deleteBtn);

        // 导出按钮 —— 将面板数据以 .txt 文件下载到本地
        var exportBtn = document.createElement('span');
        exportBtn.innerHTML = '&#x2B07;';  // ⬇ 下载图标
        exportBtn.style.cssText = overlayBtnStyle;
        exportBtn.title = '导出';
        mxEvent.addListener(exportBtn, 'click', function (evt) {
            mxEvent.consume(evt);
            try {
                // 构建导出数据结构（JSON 格式，包含名称和内容）
                var exportData = {
                    _format: 'rc-scada-control-panel',  // 格式标识，用于导入时校验
                    _version: 1,                        // 版本号，便于后续兼容
                    name: panel.name || '未命名面板',
                    content: panel.content || ''
                };
                var jsonStr = JSON.stringify(exportData, null, 2);
                // 创建 Blob 并触发下载
                var blob = new Blob([jsonStr], { type: 'text/plain;charset=utf-8' });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url;
                // 文件名：面板名称（过滤非法字符）+ .txt
                var safeName = (panel.name || 'panel').replace(/[\\/:*?"<>|]/g, '_');
                a.download = safeName + '.txt';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            } catch (e) {
                console.error('导出控制面板失败:', e);
                mxUtils.alert('导出失败: ' + (e.message || '未知错误'));
            }
        });
        overlay.appendChild(exportBtn);

        elt.appendChild(overlay);

        // Show/hide overlay on hover
        mxEvent.addListener(wrapper, 'mouseenter', function () {
            overlay.style.opacity = '1';
        });
        mxEvent.addListener(wrapper, 'mouseleave', function () {
            overlay.style.opacity = '0';
        });

        wrapper.appendChild(elt);

        // Label: name on line 1, regex badge on line 2
        var label = document.createElement('div');
        label.style.cssText = 'padding:2px 2px 0;line-height:1.3;';

        var nameSpan = document.createElement('div');
        nameSpan.style.cssText = 'font-size:10px;color:#666;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
        nameSpan.textContent = title;
        nameSpan.title = title;
        label.appendChild(nameSpan);

        var isRegex = panel.content && panel.content.indexOf('ctrlPanelType=regex') > -1;
        if (isRegex) {
            var regexSpan = document.createElement('span');
            regexSpan.textContent = '正则';
            regexSpan.style.cssText = 'font-size:9px;color:#52c41a;border:1px solid #b7eb8f;background:#f6ffed;border-radius:2px;padding:0 2px;line-height:12px;white-space:nowrap;';
            label.appendChild(regexSpan);
        }

        wrapper.appendChild(label);

        // Setup drag-and-drop
        if (cells.length > 0) {
            // Normalize cells to (0,0) so drop lands at mouse position
            var minNX = Infinity, minNY = Infinity;
            for (var ni = 0; ni < cells.length; ni++) {
                var g = cells[ni].geometry;
                if (g) {
                    if (g.x < minNX) minNX = g.x;
                    if (g.y < minNY) minNY = g.y;
                }
            }
            if (minNX !== 0 || minNY !== 0) {
                for (var nj = 0; nj < cells.length; nj++) {
                    if (cells[nj].geometry) {
                        cells[nj].geometry.x -= minNX;
                        cells[nj].geometry.y -= minNY;
                    }
                }
            }

            var dragCells = this.graph.cloneCells(cells);

            // 将面板来源信息嵌入拖拽单元格样式，确保放置到画布后保存时能正确识别来源
            // 始终用当前面板数据覆盖，不依赖 XML 中可能残留的旧值
            var panelSourceValue = (panel.source === 'project') ? 'local' : 'remote';
            for (var dci = 0; dci < dragCells.length; dci++) {
                if (dragCells[dci] && dragCells[dci].setStyle) {
                    var cs = dragCells[dci].getStyle() || '';
                    // 先清除可能残留的旧值，再写入当前值
                    cs = cs.replace(/;panelId=[^;]*/g, '').replace(/;panelSource=[^;]*/g, '').replace(/;originalPanelName=[^;]*/g, '');
                    if (panel.id) cs += ';panelId=' + panel.id;
                    cs += ';panelSource=' + panelSourceValue;
                    if (panel.name) cs += ';originalPanelName=' + panel.name;
                    dragCells[dci].setStyle(cs);
                }
            }

            for (var di = 0; di < cells.length; di++) {
                if (cells[di] != null && dragCells[di] != null) {
                    cells[di].sidebarDragCell = dragCells[di];
                    this.syncSidebarCellSize(cells[di], cells[di].geometry.width, cells[di].geometry.height);
                }
            }
            this.editorUi.insertHandler(dragCells, null, this.graph.model,
                this.editorUi.editor.graph.defaultVertexStyle,
                this.editorUi.editor.graph.defaultEdgeStyle, true, true);

            var bounds = new mxRectangle(0, 0, bw, bh);
            var ds = this.createDragSource(elt, this.createDropHandler(dragCells, true, true, bounds),
                this.createDragPreview(bw, bh), dragCells, bounds);
            this.addClickHandler(elt, ds, dragCells);
            ds.isGuidesEnabled = mxUtils.bind(this, function () {
                return this.editorUi.editor.graph.graphHandler.guidesEnabled;
            });

            // Tooltip on hover (same as other sidebar items)
            if (thumbClone && !mxClient.IS_IOS) {
                mxEvent.addGestureListeners(elt, null, mxUtils.bind(this, function (evt) {
                    if (mxEvent.isMouseEvent(evt)) {
                        this.showTooltip(elt, thumbClone, bounds.width, bounds.height, title, true);
                    }
                }));
            }
        }

        return wrapper;
    };

    Sidebar.prototype.refreshStoredControlPanels = function (content) {
        content.innerHTML = '';
        var sb = this;

        // Toolbar: search input + refresh button
        var toolbar = document.createElement('div');
        toolbar.style.cssText = 'padding:6px 8px;background:#fff;border-bottom:1px solid #e8e8e8;display:flex;gap:6px;align-items:center;';

        var badge = document.createElement('span');
        badge.style.cssText = 'background:#f0f0f0;padding:1px 6px;border-radius:10px;font-size:11px;color:#999;';
        badge.textContent = '0';
        toolbar.appendChild(badge);

        var searchInput = document.createElement('input');
        searchInput.setAttribute('type', 'text');
        searchInput.setAttribute('placeholder', '搜索面板...');
        searchInput.style.cssText = 'flex:1;min-width:0;padding:3px 8px;box-sizing:border-box;border:1px solid #d9d9d9;border-radius:4px;font-size:11px;outline:none;';
        toolbar.appendChild(searchInput);

        var cpRefreshBtn = document.createElement('span');
        cpRefreshBtn.innerHTML = '&#x21bb;';
        cpRefreshBtn.style.cssText = 'cursor:pointer;font-size:14px;color:#999;padding:0 2px;user-select:none;transition:color 0.2s;line-height:1;flex-shrink:0;';
        cpRefreshBtn.title = '刷新列表';
        cpRefreshBtn.addEventListener('click', function () {
            cpRefreshBtn.style.color = '#1890ff';
            sb._loadSharedPanelsRemote(true);
            setTimeout(function () { cpRefreshBtn.style.color = '#999'; }, 500);
        });
        cpRefreshBtn.addEventListener('mouseenter', function () { cpRefreshBtn.style.color = '#1890ff'; });
        cpRefreshBtn.addEventListener('mouseleave', function () { cpRefreshBtn.style.color = '#999'; });
        toolbar.appendChild(cpRefreshBtn);

        // ── 导入按钮 —— 打开导入对话框（支持粘贴文本 + 上传文件）──
        var cpImportBtn = document.createElement('span');
        cpImportBtn.innerHTML = '&#x2B06;';  // ⬆ 上传图标
        cpImportBtn.style.cssText = 'cursor:pointer;font-size:14px;color:#999;padding:0 2px;user-select:none;transition:color 0.2s;line-height:1;flex-shrink:0;';
        cpImportBtn.title = '导入控制面板';
        cpImportBtn.addEventListener('click', function () {
            var dlg = new ControlPanelImportDialog(sb.editorUi, function (name, panelContent, storageType) {
                sb._cpDoImport(name, panelContent, storageType, content);
            });
            sb.editorUi.showDialog(dlg.container, 420, 420, true, true);
        });
        cpImportBtn.addEventListener('mouseenter', function () { cpImportBtn.style.color = '#52c41a'; });
        cpImportBtn.addEventListener('mouseleave', function () { cpImportBtn.style.color = '#999'; });
        toolbar.appendChild(cpImportBtn);

        content.appendChild(toolbar);

        // Content area with sections
        var contentArea = document.createElement('div');
        contentArea.style.cssText = 'border-bottom:1px solid #EEE;box-sizing:border-box;background:#EFEFEF;overflow-y:auto;flex:1;';
        content.appendChild(contentArea);

        var projectSection = sb._cpCreateSection('本项目控制面板', '#1890ff', true);
        contentArea.appendChild(projectSection.container);

        var globalSection = sb._cpCreateSection('全局共享控制面板', '#fa8c16', true);
        contentArea.appendChild(globalSection.container);

        var allPanels = [];

        var renderSections = function (panels) {
            var projectList = panels.filter(function (p) { return p.source === 'project'; });
            var globalList = panels.filter(function (p) { return p.source !== 'project'; });
            sb._cpRenderSectionGrid(projectSection, projectList, '本项目暂无控制面板');
            sb._cpRenderSectionGrid(globalSection, globalList, '暂无全局共享控制面板');
            badge.textContent = String(panels.length);
        };
        sb._cpRenderSectionsObj = renderSections;

        sb._cpShowLoading = function() {
            var loadingHtml = '<div style="display:flex;align-items:center;justify-content:center;padding:20px;color:#999;font-size:12px;">'
                + '<div style="width:16px;height:16px;border:2px solid #e0e0e0;border-top:2px solid #1890ff;border-radius:50%;margin-right:8px;animation:cc-spin 0.8s linear infinite;"></div>'
                + '加载中...</div>';
            projectSection.grid.innerHTML = loadingHtml;
            globalSection.grid.innerHTML = loadingHtml;
            if (!document.getElementById('cc-spin-style')) {
                var style = document.createElement('style');
                style.id = 'cc-spin-style';
                style.textContent = '@keyframes cc-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }';
                document.head.appendChild(style);
            }
        };

        mxEvent.addListener(searchInput, 'input', function () {
            var keyword = searchInput.value.toLowerCase().trim();
            var filtered = (sb.controlPanelCache || []).filter(function (p) {
                return (p.name || '').toLowerCase().indexOf(keyword) > -1;
            });
            renderSections(filtered);
        });

        // 绑定刷新事件给全局调用
        sb._cpRefresh = function() {
            sb._loadSharedPanelsRemote(true);
        };

        sb._loadSharedPanelsRemote(false);
    };

    /**
     * 统一的面板加载逻辑
     * 项目级数据按 scadaId 缓存，全局数据只加载一次跨组态复用
     * forceRefresh 时清除缓存重新请求 API
     */
    Sidebar.prototype._loadSharedPanelsRemote = function(forceRefresh) {
        var sb = this;
        if (forceRefresh) {
            sb.controlPanelCache = null;
            sb.customComponentList = null;
            sb._sharedPanelsPromise = null;
            sb._sharedPanelsFetchId = 0;
        }

        if (sb.controlPanelCache && sb.customComponentList) {
            if (sb._cpRenderSectionsObj) sb._cpRenderSectionsObj(sb.controlPanelCache);
            if (sb._ccRenderGrid) sb._ccRenderGrid(sb.customComponentList);
            return Promise.resolve();
        }

        if (sb._sharedPanelsPromise) {
            if (sb._cpShowLoading) sb._cpShowLoading();
            if (sb._ccShowLoading) sb._ccShowLoading();
            return sb._sharedPanelsPromise;
        }

        var getQueryParam = function (name) {
            var reg = new RegExp('(^|&|\\?)' + name + '=([^&]*)(&|$)');
            var r = window.location.search.substr(1).match(reg);
            if (r != null) return unescape(r[2]);
            var hash = window.location.hash;
            var qIndex = hash.indexOf('?');
            if (qIndex > -1) {
                r = hash.substring(qIndex + 1).match(reg);
                if (r != null) return unescape(r[2]);
            }
            return null;
        };

        var scadaId = getQueryParam('scadaId') || getQueryParam('id') || getQueryParam('deviceId');
        var projectCacheKey = '__project_' + (scadaId || '_none');
        var globalCacheKey = '__global';

        var fetchRemoteList = function (targetScadaId, typeSource) {
            return api.getControlPanelListRemote({ pageNo: 1, pageSize: 1000, scadaId: targetScadaId }).then(function (res) {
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
                if (typeSource === 'global') {
                    list = list.filter(function (p) { return !p.scadaId; });
                }
                return list.map(function (p) {
                    p.source = typeSource;
                    p.id = String(p.id);
                    return p;
                });
            }).catch(function () {
                return [];
            });
        };

        // 合并项目+全局数据，拆分控制面板/自定义组件，缓存并渲染
        var mergeCacheAndRender = function(projectData, globalData) {
            var merged = (projectData || []).concat(globalData || []);
            var cps = [];
            var ccs = [];
            merged.forEach(function(p) {
                if (p.content && p.content.indexOf('type="customComponent"') > -1) {
                    ccs.push(p);
                } else {
                    cps.push(p);
                }
            });
            sb.controlPanelCache = cps;
            sb.customComponentList = ccs;
            if (sb._cpRenderSectionsObj) sb._cpRenderSectionsObj(cps);
            if (sb._ccRenderGrid) sb._ccRenderGrid(ccs);
        };

        var store = sb._cpStore;

        // 主流程
        sb._sharedPanelsPromise = new Promise(function(resolve) {
            // Step 1: 读本地缓存（项目级 + 全局级分开读）
            var readCache = !forceRefresh && store
                ? Promise.all([store.getItem(projectCacheKey), store.getItem(globalCacheKey)])
                : Promise.resolve([null, null]);

            readCache.then(function(cached) {
                var cachedProject = cached[0];
                var cachedGlobal = cached[1];
                var needProject = !cachedProject || !Array.isArray(cachedProject.cps);
                var needGlobal = !cachedGlobal || !Array.isArray(cachedGlobal.cps);

                // 两者都有缓存 → 直接用
                if (!needProject && !needGlobal) {
                    mergeCacheAndRender(
                        cachedProject.cps.concat(cachedProject.ccs),
                        cachedGlobal.cps.concat(cachedGlobal.ccs)
                    );
                    sb._sharedPanelsPromise = null;
                    resolve();
                    return;
                }

                // 有缺失，显示加载
                if (sb._cpShowLoading) sb._cpShowLoading();
                if (sb._ccShowLoading) sb._ccShowLoading();

                var fetchId = (sb._sharedPanelsFetchId || 0) + 1;
                sb._sharedPanelsFetchId = fetchId;

                // 只请求缺失的部分
                var fetchProject = (needProject && scadaId)
                    ? fetchRemoteList(scadaId, 'project') : Promise.resolve(null);
                var fetchGlobal = needGlobal
                    ? fetchRemoteList('', 'global') : Promise.resolve(null);

                Promise.all([fetchProject, fetchGlobal]).then(function(results) {
                    if (sb._sharedPanelsFetchId !== fetchId) { resolve(); return; }

                    var projectData = needProject ? results[0] : cachedProject.cps.concat(cachedProject.ccs);
                    var globalData = needGlobal ? results[1] : cachedGlobal.cps.concat(cachedGlobal.ccs);

                    // 写缓存（只写新拉取的部分）
                    if (store) {
                        if (needProject && results[0]) {
                            var pCps = [], pCcs = [];
                            results[0].forEach(function(p) {
                                if (p.content && p.content.indexOf('type="customComponent"') > -1) pCcs.push(p);
                                else pCps.push(p);
                            });
                            store.setItem(projectCacheKey, { cps: pCps, ccs: pCcs, ts: Date.now() }).catch(function(){});
                        }
                        if (needGlobal && results[1]) {
                            var gCps = [], gCcs = [];
                            results[1].forEach(function(p) {
                                if (p.content && p.content.indexOf('type="customComponent"') > -1) gCcs.push(p);
                                else gCps.push(p);
                            });
                            store.setItem(globalCacheKey, { cps: gCps, ccs: gCcs, ts: Date.now() }).catch(function(){});
                        }
                    }

                    mergeCacheAndRender(projectData, globalData);
                    sb._sharedPanelsPromise = null;
                    resolve();
                }).catch(function() {
                    if (sb._sharedPanelsFetchId === fetchId) {
                        sb._sharedPanelsPromise = null;
                    }
                    resolve();
                });
            }).catch(function() {
                // 缓存读取失败，全量拉取
                if (sb._cpShowLoading) sb._cpShowLoading();
                if (sb._ccShowLoading) sb._ccShowLoading();
                var fetchId = (sb._sharedPanelsFetchId || 0) + 1;
                sb._sharedPanelsFetchId = fetchId;
                Promise.all([
                    scadaId ? fetchRemoteList(scadaId, 'project') : Promise.resolve([]),
                    fetchRemoteList('', 'global')
                ]).then(function(results) {
                    if (sb._sharedPanelsFetchId !== fetchId) return;
                    mergeCacheAndRender(results[0], results[1]);
                    sb._sharedPanelsPromise = null;
                    resolve();
                }).catch(function() {
                    if (sb._sharedPanelsFetchId === fetchId) sb._sharedPanelsPromise = null;
                    resolve();
                });
            });
        });

        return sb._sharedPanelsPromise;
    };

    /**
     * 导入面板的核心逻辑 —— 调用后端 API 保存面板并刷新侧边栏

     * @param {string} name - 面板名称
     * @param {string} content - 面板 XML 内容
     * @param {string} type - 存储类型 ('project' 或 'global')
     * @param {HTMLElement} contentEl - 侧边栏内容容器（用于刷新渲染）
     */
    Sidebar.prototype._cpDoImport = function (name, content, type, contentEl) {
        var sb = this;

        // 根据存储位置确定 scadaId
        var getQueryParam = function (pname) {
            var reg = new RegExp('(^|&|\\\\?)' + pname + '=([^&]*)(&|$)');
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

        var scadaId = '';
        if (type === 'project') {
            scadaId = getQueryParam('scadaId') || getQueryParam('id') || getQueryParam('deviceId') || '';
            if (!scadaId) {
                mxUtils.alert('无法获取项目 ID，将保存为全局共享。');
            }
        }

        var params = {
            name: name,
            content: content,
            scadaId: scadaId
        };

        // 调用后端保存 API
        api.saveControlPanelRemote(params).then(function (res) {
            if (res && (res.code === 200 || res.code === 0 || res.success)) {
                // 清除缓存并刷新列表
                sb.controlPanelCache = null;
                sb.customComponentList = null;
                sb._sharedPanelsPromise = null;
                cpStore.clear().catch(function () {});
                if (typeof sb.clearCCStore === 'function') sb.clearCCStore();
                if (contentEl) {
                    sb.refreshStoredControlPanels(contentEl);
                } else {
                    // 尝试从 palettes 引用获取内容容器
                    var palette = sb.palettes['storedControlPanel'];
                    if (palette && palette[1] && palette[1].firstChild) {
                        sb.refreshStoredControlPanels(palette[1].firstChild);
                    }
                }
                sb.editorUi.editor.setStatus('控制面板导入成功' + (type === 'project' ? '（本项目）' : '（全局共享）'));
            } else {
                mxUtils.alert('导入失败: ' + ((res && res.message) || (res && res.msg) || '未知错误'));
            }
        }).catch(function (e) {
            console.error('导入控制面板 API 失败:', e);
            mxUtils.alert('导入失败: ' + (e.message || '网络错误'));
        });
    };
})();
