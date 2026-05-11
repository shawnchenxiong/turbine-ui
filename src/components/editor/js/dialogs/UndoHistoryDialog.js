/* eslint-disable */

import { mxEvent, mxUtils } from '../../core/mxgraph';

/**
 * 撤销/重做历史可视化对话框
 */
export default class UndoHistoryDialog {
    constructor(editorUi) {
        this.editorUi = editorUi;
        this.undoManager = editorUi.editor.undoManager;
        this.init();
    }

    init() {
        // 创建对话框容器
        this.dialog = document.createElement('div');
        this.dialog.className = 'undo-history-dialog';
        this.dialog.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 500px;
            max-height: 600px;
            background: white;
            border-radius: 8px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.15);
            z-index: 10000;
            display: none;
            flex-direction: column;
        `;

        // 创建标题栏
        const header = document.createElement('div');
        header.className = 'undo-history-header';
        header.style.cssText = `
            padding: 16px 20px;
            border-bottom: 1px solid #e0e0e0;
            display: flex;
            justify-content: space-between;
            align-items: center;
        `;

        const title = document.createElement('h3');
        title.innerText = '操作历史';
        title.style.cssText = 'margin: 0; font-size: 16px; font-weight: 600;';

        const closeBtn = document.createElement('button');
        closeBtn.innerHTML = '×';
        closeBtn.style.cssText = `
            border: none;
            background: none;
            font-size: 24px;
            cursor: pointer;
            color: #666;
            padding: 0;
            width: 24px;
            height: 24px;
            line-height: 24px;
        `;
        closeBtn.onclick = () => this.hide();

        header.appendChild(title);
        header.appendChild(closeBtn);

        // 创建历史列表容器
        this.historyList = document.createElement('div');
        this.historyList.className = 'undo-history-list';
        this.historyList.style.cssText = `
            flex: 1;
            overflow-y: auto;
            padding: 10px;
        `;

        // 创建底部操作栏
        const footer = document.createElement('div');
        footer.className = 'undo-history-footer';
        footer.style.cssText = `
            padding: 12px 20px;
            border-top: 1px solid #e0e0e0;
            display: flex;
            justify-content: space-between;
            align-items: center;
        `;

        const info = document.createElement('span');
        info.style.cssText = 'font-size: 12px; color: #666;';
        this.infoSpan = info;

        const clearBtn = document.createElement('button');
        clearBtn.innerText = '清空历史';
        clearBtn.style.cssText = `
            padding: 6px 16px;
            border: 1px solid #ddd;
            background: white;
            border-radius: 4px;
            cursor: pointer;
            font-size: 13px;
        `;
        clearBtn.onclick = () => this.clearHistory();

        footer.appendChild(info);
        footer.appendChild(clearBtn);

        // 组装对话框
        this.dialog.appendChild(header);
        this.dialog.appendChild(this.historyList);
        this.dialog.appendChild(footer);

        // 创建遮罩层
        this.overlay = document.createElement('div');
        this.overlay.className = 'undo-history-overlay';
        this.overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0,0,0,0.3);
            z-index: 9999;
            display: none;
        `;
        this.overlay.onclick = () => this.hide();

        document.body.appendChild(this.overlay);
        document.body.appendChild(this.dialog);
    }

    /**
     * 显示历史对话框
     */
    show() {
        this.overlay.style.display = 'block';
        this.dialog.style.display = 'flex';
        this.updateHistoryList();
    }

    /**
     * 隐藏历史对话框
     */
    hide() {
        this.overlay.style.display = 'none';
        this.dialog.style.display = 'none';
    }

    /**
     * 更新历史列表
     */
    updateHistoryList() {
        this.historyList.innerHTML = '';

        const history = this.undoManager.history || [];
        const currentIndex = this.undoManager.indexOfNextAdd - 1;

        // 更新信息
        this.infoSpan.innerText = `共 ${history.length} 条记录，当前位置: ${currentIndex + 1}`;

        if (history.length === 0) {
            const emptyTip = document.createElement('div');
            emptyTip.innerText = '暂无操作历史';
            emptyTip.style.cssText = `
                text-align: center;
                padding: 40px;
                color: #999;
                font-size: 14px;
            `;
            this.historyList.appendChild(emptyTip);
            return;
        }

        // 渲染历史列表
        history.forEach((edit, index) => {
            const item = this.createHistoryItem(edit, index, currentIndex);
            this.historyList.appendChild(item);
        });

        // 滚动到当前位置
        setTimeout(() => {
            const currentItem = this.historyList.querySelector('.history-item-current');
            if (currentItem) {
                currentItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, 100);
    }

    /**
     * 创建历史项
     */
    createHistoryItem(edit, index, currentIndex) {
        const item = document.createElement('div');
        item.className = 'history-item';

        const isCurrent = index === currentIndex;
        const isFuture = index > currentIndex;

        if (isCurrent) {
            item.classList.add('history-item-current');
        }
        if (isFuture) {
            item.classList.add('history-item-future');
        }

        item.style.cssText = `
            padding: 12px 16px;
            margin-bottom: 8px;
            border-radius: 6px;
            cursor: pointer;
            transition: all 0.2s;
            border: 2px solid ${isCurrent ? '#409eff' : 'transparent'};
            background: ${isFuture ? '#f5f5f5' : 'white'};
            opacity: ${isFuture ? '0.6' : '1'};
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        `;

        // 获取操作描述
        const description = this.getEditDescription(edit, index);

        // 创建内容
        const content = document.createElement('div');
        content.style.cssText = 'display: flex; align-items: center; justify-content: space-between;';

        const leftPart = document.createElement('div');
        leftPart.style.cssText = 'flex: 1;';

        const indexSpan = document.createElement('span');
        indexSpan.innerText = `#${index + 1}`;
        indexSpan.style.cssText = `
            display: inline-block;
            width: 40px;
            font-weight: 600;
            color: ${isCurrent ? '#409eff' : '#666'};
        `;

        const descSpan = document.createElement('span');
        descSpan.innerText = description;
        descSpan.style.cssText = 'font-size: 14px; color: #333;';

        leftPart.appendChild(indexSpan);
        leftPart.appendChild(descSpan);

        // 当前位置标记
        if (isCurrent) {
            const badge = document.createElement('span');
            badge.innerText = '当前';
            badge.style.cssText = `
                padding: 2px 8px;
                background: #409eff;
                color: white;
                border-radius: 3px;
                font-size: 12px;
            `;
            content.appendChild(leftPart);
            content.appendChild(badge);
        } else {
            content.appendChild(leftPart);
        }

        item.appendChild(content);

        // 鼠标悬停效果
        item.addEventListener('mouseenter', function() {
            if (!isCurrent) {
                item.style.background = isFuture ? '#ebebeb' : '#f9f9f9';
                item.style.borderColor = '#ddd';
            }
        });

        item.addEventListener('mouseleave', function() {
            if (!isCurrent) {
                item.style.background = isFuture ? '#f5f5f5' : 'white';
                item.style.borderColor = 'transparent';
            }
        });

        // 点击跳转
        item.onclick = () => this.jumpToHistory(index);

        return item;
    }

    /**
     * 获取编辑操作的描述
     */
    getEditDescription(edit, index) {
        if (!edit || !edit.changes || edit.changes.length === 0) {
            return '未知操作';
        }

        const changes = edit.changes;
        const changeTypes = new Map();

        // 统计变更类型
        changes.forEach(change => {
            const type = change.constructor.name;
            changeTypes.set(type, (changeTypes.get(type) || 0) + 1);
        });

        // 生成描述
        const descriptions = [];

        if (changeTypes.has('mxChildChange')) {
            const count = changeTypes.get('mxChildChange');
            descriptions.push(`${count > 1 ? '添加/删除' : '添加/删除'}元素`);
        }
        if (changeTypes.has('mxGeometryChange')) {
            const count = changeTypes.get('mxGeometryChange');
            descriptions.push(`移动/调整大小 (${count})`);
        }
        if (changeTypes.has('mxStyleChange')) {
            const count = changeTypes.get('mxStyleChange');
            descriptions.push(`样式修改 (${count})`);
        }
        if (changeTypes.has('mxValueChange')) {
            const count = changeTypes.get('mxValueChange');
            descriptions.push(`内容修改 (${count})`);
        }
        if (changeTypes.has('mxTerminalChange')) {
            const count = changeTypes.get('mxTerminalChange');
            descriptions.push(`连接修改 (${count})`);
        }

        // 其他类型
        changeTypes.forEach((count, type) => {
            if (!['mxChildChange', 'mxGeometryChange', 'mxStyleChange', 'mxValueChange', 'mxTerminalChange'].includes(type)) {
                descriptions.push(`${type} (${count})`);
            }
        });

        return descriptions.length > 0 ? descriptions.join(', ') : '图形操作';
    }

    /**
     * 跳转到指定历史位置
     */
    jumpToHistory(targetIndex) {
        const currentIndex = this.undoManager.indexOfNextAdd - 1;

        if (targetIndex === currentIndex) {
            return; // 已经在当前位置
        }

        const graph = this.editorUi.editor.graph;
        graph.getModel().beginUpdate();
        try {
            if (targetIndex < currentIndex) {
                // 需要撤销
                const steps = currentIndex - targetIndex;
                for (let i = 0; i < steps; i++) {
                    if (this.undoManager.canUndo()) {
                        this.undoManager.undo();
                    }
                }
            } else {
                // 需要重做
                const steps = targetIndex - currentIndex;
                for (let i = 0; i < steps; i++) {
                    if (this.undoManager.canRedo()) {
                        this.undoManager.redo();
                    }
                }
            }
        } finally {
            graph.getModel().endUpdate();
        }

        // 更新列表
        this.updateHistoryList();
    }

    /**
     * 清空历史
     */
    clearHistory() {
        if (confirm('确定要清空所有操作历史吗？此操作不可恢复。')) {
            this.undoManager.clear();
            this.updateHistoryList();
        }
    }

    /**
     * 销毁对话框
     */
    destroy() {
        if (this.overlay && this.overlay.parentNode) {
            this.overlay.parentNode.removeChild(this.overlay);
        }
        if (this.dialog && this.dialog.parentNode) {
            this.dialog.parentNode.removeChild(this.dialog);
        }
    }
}
