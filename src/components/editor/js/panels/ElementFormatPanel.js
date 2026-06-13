/* eslint-disable */

import { mxUtils } from '../../core/mxgraph';
import BaseFormatPanel from "./BaseFormatPanel";
import ElementStylePanel from "./ElementStylePanel";
import ElementTextPanel from "./ElementTextPanel";
import ElementDataPanel from "./ElementDataPanel";
// [重构] regexSn 输入面板已移除 —— regexSn 改为运行时从触发组件的控件名称自动读取
import ElementRegexComponentPanel from "./ElementRegexComponentPanel";
import ElementScadaPanelBindPanel from "./ElementScadaPanelBindPanel";

// 安全提取样式属性，兼容对象和字符串格式
function getStyleProp(c, graph, propKey, defValue = '') {
    if (!c) return defValue;

    // 优先从 getStyle() 获取字符串进行精确匹配
    let styleStr = typeof c.getStyle === 'function' ? c.getStyle() : '';
    if (typeof styleStr === 'string' && styleStr) {
        const pairs = styleStr.split(';');
        for (let i = 0; i < pairs.length; i++) {
            const pair = pairs[i];
            const eqIdx = pair.indexOf('=');
            if (eqIdx > 0 && pair.substring(0, eqIdx) === propKey) {
                return pair.substring(eqIdx + 1);
            }
        }
    }

    // 如果没有或找不到，再尝试 getCellStyle
    const obj = graph.getCellStyle(c);
    if (obj) {
        // mxUtils.getValue 可能无法处理 null
        const val = mxUtils.getValue(obj, propKey, null);
        if (val !== null) return val;
    }

    return defValue;
}

export default ElementFormatPanel;

function ElementFormatPanel(format, editorUi, container) {
    BaseFormatPanel.call(this, format, editorUi, container);
    this.init();
}

mxUtils.extend(ElementFormatPanel, BaseFormatPanel);

ElementFormatPanel.prototype.init = function () {
    const ui = this.editorUi;
    const graph = ui.editor.graph;
    this.currentIndex = -1;
    this.currentPanel = null;
    if (graph.isEditing()) {
        this.tabs = [
            { key: 'text', title: '文本', panel: ElementTextPanel },
        ];
    } else {
        const ss = this.editorUi.getSelectionState();
        if (ss.cells.length > 0) {
            const cellStyle = graph.getCellStyle(ss.cells[0]);
            if (graph.isCellEditable(ss.cells[0])) {
                this.tabs = [
                    { key: 'style', title: '样式', panel: ElementStylePanel },
                    { key: 'text', title: '文本', panel: ElementTextPanel },
                ];
            } else {
                let showFontStyle = mxUtils.getValue(cellStyle, 'showFontStyle', null);
                if (showFontStyle == '1') {
                    this.tabs = [
                        { key: 'style', title: '样式', panel: ElementStylePanel },
                        { key: 'text', title: '文本', panel: ElementTextPanel },
                    ];
                } else {
                    this.tabs = [
                        { key: 'style', title: '样式', panel: ElementStylePanel },
                    ];
                }
            }
            if (ss.cells.length === 1) {
                this.tabs.push({ key: 'data', title: '数据', panel: ElementDataPanel });

                // 检测当前选中组件是否为组态数据面板，若是，则展示专属的“关联组件”配置栏
                const isScadaDataPanel = getStyleProp(ss.cells[0], graph, 'scadaDataPanel', '0') === '1';
                if (isScadaDataPanel) {
                    this.tabs.push({ key: 'scadaPanelBind', title: '关联组件', panel: ElementScadaPanelBindPanel });
                }

                const rcDprop = getStyleProp(ss.cells[0], graph, 'rcDprop', '');
                const ctrlPanel = getStyleProp(ss.cells[0], graph, 'ctrlPanel', '0');
                const ctrlPanelType = getStyleProp(ss.cells[0], graph, 'ctrlPanelType', '');

                // 递归向上查找，判断是否在任何控制面板（正则或普通）内部
                let isInsideRegexPanel = false;
                let isInsideAnyCtrlPanel = false;
                let currentParent = graph.getModel().getParent(ss.cells[0]);
                while (currentParent) {
                    let parentCtrlPanelType = getStyleProp(currentParent, graph, 'ctrlPanelType', '');
                    let parentCtrlPanel = getStyleProp(currentParent, graph, 'ctrlPanel', '0');
                    if (parentCtrlPanelType === 'regex') {
                        isInsideRegexPanel = true;
                    }
                    if (parentCtrlPanel === '1') {
                        isInsideAnyCtrlPanel = true;
                    }
                    currentParent = graph.getModel().getParent(currentParent);
                }

                // 【容错增强】如果因为组件缺乏特定的 drop 约束，导致没挂载为 Regex 面板的子节点，这里基于几何中心坐标再次探测
                if (!isInsideRegexPanel) {
                    const cState = graph.getView().getState(ss.cells[0]);
                    if (cState) {
                        const allCells = graph.getModel().cells;
                        for (let k in allCells) {
                            const pCell = allCells[k];
                            // 遍历所有的正则模板区域，判断坐标范围
                            if (pCell && pCell.isVertex() && getStyleProp(pCell, graph, 'ctrlPanelType', '') === 'regex') {
                                const pState = graph.getView().getState(pCell);
                                if (pState) {
                                    // 计算选中图元的中心点
                                    const cx = cState.x + cState.width / 2;
                                    const cy = cState.y + cState.height / 2;
                                    // 检查是否在面板的范围内
                                    if (cx >= pState.x && cx <= pState.x + pState.width && cy >= pState.y && cy <= pState.y + pState.height) {
                                        isInsideRegexPanel = true;
                                        break;
                                    }
                                }
                            }
                        }
                    }
                }

                // [重构] 正则规则模板面板不再展示 regexSn 输入 tab
                // regexSn 改为运行时从触发组件的控件名称自动读取
                if (ctrlPanelType === 'regex') {
                    // 不再添加 regexControl tab
                } else if (isInsideRegexPanel) {
                    // 只要图元被置入正则控制面板内，就一律显示正则字段配置（忽略图元类型）
                    this.tabs.push({ key: 'regexComponent', title: '正则功能', panel: ElementRegexComponentPanel });
                }
            }
        } else {
            this.tabs = [
                { key: 'style', title: '样式', panel: ElementStylePanel },
            ];
        }
    }

    const titleTabDiv = this.createDiv('rcui-tab');
    titleTabDiv.style.backgroundColor = this.activeTabBackgroundColor;
    this.container.appendChild(titleTabDiv);

    for (let i = 0; i < this.tabs.length; i++) {
        const childDiv = this.createTabCell(this.tabs[i].title);
        mxUtils.addStyleClass(childDiv, 'rcui-tab-item');
        titleTabDiv.appendChild(childDiv);
        childDiv.onclick = mxUtils.bind(this, function (evt) {
            this.changeTab(i);
        });
    }
    this.titleTabDiv = titleTabDiv;
    if (this.format.lastElementKey) {
        for (let i = 0; i < this.tabs.length; i++) {
            if (this.tabs[i].key === this.format.lastElementKey) {
                this.changeTab(i);
                return
            }
        }
    }
    this.changeTab(0);
    // 拦截 Enter 键，回车保存内容但不丢失焦点
    this.container.addEventListener('keyup', (evt) => {
        if (evt.keyCode === 13 || evt.key === 'Enter') {
            const activeElement = document.activeElement;
            if (activeElement && this.container.contains(activeElement) && activeElement.tagName === 'INPUT') {
                if (!activeElement.hasAttribute('readonly')) {
                    evt.stopPropagation();
                }
            }
        }
    });

    // 添加 Tab 键切换面板及回车保存功能
    this.container.addEventListener('keydown', (evt) => {
        if (evt.keyCode === 13 || evt.key === 'Enter') {
            const activeElement = document.activeElement;
            if (activeElement && this.container.contains(activeElement) && activeElement.tagName === 'INPUT') {
                if (activeElement.hasAttribute('readonly')) {
                    return; // 放行只读输入框（如下拉菜单），让其内部处理回车展开
                }
                
                evt.preventDefault();
                evt.stopPropagation();
                
                this.format.isTabbing = true;
                activeElement.blur(); // 触发保存，底层 stopEditing 会把焦点切到 Canvas
                activeElement.focus(); // 立即抢回焦点
                if (typeof activeElement.select === 'function') activeElement.select();
                this.format.isTabbing = false;
                return;
            }
        }
        
        if (evt.keyCode === 9 || evt.key === 'Tab') {
            if (this.currentPanel && this.currentPanel.container) {
                const selector = 'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';
                const focusables = Array.from(this.currentPanel.container.querySelectorAll(selector)).filter(el => {
                    return el.offsetParent !== null && el.style.display !== 'none' && el.style.visibility !== 'hidden';
                });
                
                if (focusables.length > 0) {
                    const currentIndex = focusables.indexOf(document.activeElement);
                    if (currentIndex !== -1) {
                        evt.preventDefault();
                        evt.stopPropagation();
                        
                        if (!evt.shiftKey) {
                            // 正向 Tab
                            if (currentIndex === focusables.length - 1) {
                                // 到底部，切换到下一个面板（如果到底则循环回到第一个）
                                this.format.isTabbing = true;
                                if (document.activeElement && typeof document.activeElement.blur === 'function') {
                                    document.activeElement.blur();
                                }
                                this.format.isTabbing = false;
                                
                                let nextTabIndex = this.currentIndex + 1;
                                if (nextTabIndex >= this.tabs.length) {
                                    nextTabIndex = 0;
                                }
                                
                                this.changeTab(nextTabIndex);
                                if (this.currentPanel && this.currentPanel.container) {
                                    const nextFocusables = Array.from(this.currentPanel.container.querySelectorAll(selector)).filter(el => {
                                        return el.offsetParent !== null && el.style.display !== 'none' && el.style.visibility !== 'hidden';
                                    });
                                    if (nextFocusables.length > 0) {
                                        this.format.isTabbing = true;
                                        nextFocusables[0].focus();
                                        if (typeof nextFocusables[0].select === 'function') nextFocusables[0].select();
                                        this.format.isTabbing = false;
                                    }
                                }
                            } else {
                                // 焦点移到下一个输入框
                                this.format.isTabbing = true;
                                if (document.activeElement && typeof document.activeElement.blur === 'function') {
                                    document.activeElement.blur();
                                }
                                focusables[currentIndex + 1].focus();
                                if (typeof focusables[currentIndex + 1].select === 'function') focusables[currentIndex + 1].select();
                                this.format.isTabbing = false;
                            }
                        } else {
                            // 逆向 Shift+Tab
                            if (currentIndex === 0) {
                                // 到顶部，切换到上一个面板（如果到顶则循环回到最后一个）
                                this.format.isTabbing = true;
                                if (document.activeElement && typeof document.activeElement.blur === 'function') {
                                    document.activeElement.blur();
                                }
                                this.format.isTabbing = false;
                                
                                let prevTabIndex = this.currentIndex - 1;
                                if (prevTabIndex < 0) {
                                    prevTabIndex = this.tabs.length - 1;
                                }
                                
                                this.changeTab(prevTabIndex);
                                if (this.currentPanel && this.currentPanel.container) {
                                    const prevFocusables = Array.from(this.currentPanel.container.querySelectorAll(selector)).filter(el => {
                                        return el.offsetParent !== null && el.style.display !== 'none' && el.style.visibility !== 'hidden';
                                    });
                                    if (prevFocusables.length > 0) {
                                        this.format.isTabbing = true;
                                        prevFocusables[prevFocusables.length - 1].focus();
                                        if (typeof prevFocusables[prevFocusables.length - 1].select === 'function') prevFocusables[prevFocusables.length - 1].select();
                                        this.format.isTabbing = false;
                                    }
                                }
                            } else {
                                // 焦点移到上一个输入框
                                this.format.isTabbing = true;
                                if (document.activeElement && typeof document.activeElement.blur === 'function') {
                                    document.activeElement.blur();
                                }
                                focusables[currentIndex - 1].focus();
                                if (typeof focusables[currentIndex - 1].select === 'function') focusables[currentIndex - 1].select();
                                this.format.isTabbing = false;
                            }
                        }
                    }
                }
            }
        }
    });
}

ElementFormatPanel.prototype.changeTab = function (index) {
    if (this.currentIndex === index) return;
    if (this.currentPanel) {
        this.currentPanel.destroy();
    }
    this.format.lastElementKey = this.tabs[index].key;
    for (let i = 0; i < this.tabs.length; i++) {
        const ele = this.titleTabDiv.childNodes[i];
        if (index === i) {
            mxUtils.addStyleClass(ele, 'rcui-tab-item-active');
            this.currentPanel = new this.tabs[i].panel(this.format, this.editorUi);
        } else {
            mxUtils.removeStyleClass(ele, 'rcui-tab-item-active');
        }
    }
    this.container.appendChild(this.currentPanel.container);
    this.currentIndex = index;
}

