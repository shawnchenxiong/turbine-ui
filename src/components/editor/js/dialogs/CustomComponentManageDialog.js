/* eslint-disable */
import { mxUtils } from '../../core/mxgraph';
import api from '../utils/api';
import { exportCustomComponent } from "../utils/ccImportExport";

export default CustomComponentManageDialog;

/**
 * 自定义组件管理对话框
 * 支持查看本项目和全局共享的自定义组件，提供删除操作
 * @param {Object} editorUi - 编辑器 UI 实例
 * @param {Function} onRefresh - 数据变更后的刷新回调
 */
function CustomComponentManageDialog(editorUi, onRefresh) {
    this.editorUi = editorUi;
    this.onRefresh = onRefresh;
    this.container = this._buildUI();
    this._loadList();
}

CustomComponentManageDialog.prototype._buildUI = function () {
    var div = document.createElement('div');
    div.style.cssText = 'padding:20px;';

    var title = document.createElement('h3');
    title.style.cssText = 'margin:0 0 16px 0;font-size:16px;';
    title.textContent = '自定义组件管理';
    div.appendChild(title);

    this.tableContainer = document.createElement('div');
    this.tableContainer.style.cssText = 'min-height:100px;display:flex;align-items:center;justify-content:center;color:#999;font-size:13px;';
    this.tableContainer.textContent = '加载中...';
    div.appendChild(this.tableContainer);

    var btnRow = document.createElement('div');
    btnRow.style.cssText = 'text-align:right;margin-top:16px;';
    var closeBtn = mxUtils.button('关闭', mxUtils.bind(this, function () {
        this.editorUi.hideDialog();
    }));
    closeBtn.className = 'geBtn';
    btnRow.appendChild(closeBtn);
    div.appendChild(btnRow);

    return div;
};

/**
 * 从 URL 查询参数中获取指定参数值
 * @param {string} name - 参数名
 * @returns {string|null} 参数值
 */
CustomComponentManageDialog.prototype._getQueryParam = function (name) {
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

/**
 * 加载自定义组件列表
 * 同时请求本项目和全局共享的组件，合并后渲染
 */
CustomComponentManageDialog.prototype._loadList = function (callback) {
    var self = this;
    var sidebar = this.editorUi.sidebar;

    // 优先使用 Sidebar 中的内存缓存
    if (sidebar && sidebar.customComponentList) {
        self._renderTable(sidebar.customComponentList);
        if (callback) callback();
        return;
    }

    var scadaId = this._getQueryParam('scadaId') || this._getQueryParam('id') || this._getQueryParam('deviceId') || '';

    // 统一解析函数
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
        list = list.filter(function (item) {
            return item.content && item.content.indexOf('type="customComponent"') > -1;
        });
        // 全局列表过滤掉有 scadaId 的（避免与项目列表重复）
        if (sourceType === 'global') {
            list = list.filter(function (item) { return !item.scadaId; });
        }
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
        self._renderTable(merged);
        if (callback) callback();
    }).catch(function () {
        self.tableContainer.innerHTML = '';
        self.tableContainer.textContent = '加载失败';
        if (callback) callback();
    });
};

CustomComponentManageDialog.prototype._renderTable = function (list) {
    this.tableContainer.innerHTML = '';

    if (!list || list.length === 0) {
        this.tableContainer.style.cssText = 'min-height:200px;display:flex;align-items:center;justify-content:center;color:#999;font-size:13px;';
        this.tableContainer.textContent = '暂无自定义组件';
        return;
    }

    var table = document.createElement('table');
    table.style.cssText = 'width:100%;border-collapse:collapse;font-size:13px;';

    var thead = document.createElement('thead');
    var headerRow = document.createElement('tr');
    headerRow.style.cssText = 'background:#fafafa;border-bottom:2px solid #e8e8e8;';
    // 增加"存储位置"列
    var headers = ['组件名称', '存储位置', '创建时间', '操作'];
    for (var i = 0; i < headers.length; i++) {
        var th = document.createElement('th');
        th.style.cssText = 'padding:10px 12px;text-align:left;font-weight:600;';
        if (i === 3) th.style.textAlign = 'center';
        th.textContent = headers[i];
        headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    for (var j = 0; j < list.length; j++) {
        tbody.appendChild(this._createRow(list[j]));
    }
    table.appendChild(tbody);

    this.tableContainer.style.cssText = 'max-height:280px;overflow-y:auto;';
    this.tableContainer.appendChild(table);
};

CustomComponentManageDialog.prototype._createRow = function (item) {
    var self = this;
    var tr = document.createElement('tr');
    tr.style.cssText = 'border-bottom:1px solid #f0f0f0;';

    // 组件名称
    var tdName = document.createElement('td');
    tdName.style.cssText = 'padding:10px 12px;font-weight:500;';
    tdName.textContent = item.name || '-';
    tr.appendChild(tdName);

    // 存储位置标签（蓝色=本项目，橙色=全局共享）
    var tdSource = document.createElement('td');
    tdSource.style.cssText = 'padding:10px 12px;font-size:12px;';
    var sourceSpan = document.createElement('span');
    if (item.source === 'project') {
        sourceSpan.textContent = '本项目';
        sourceSpan.style.cssText = 'color:#1890ff;background:#e6f7ff;border:1px solid #91d5ff;border-radius:3px;padding:1px 6px;font-size:11px;';
    } else {
        sourceSpan.textContent = '全局共享';
        sourceSpan.style.cssText = 'color:#fa8c16;background:#fff7e6;border:1px solid #ffd591;border-radius:3px;padding:1px 6px;font-size:11px;';
    }
    tdSource.appendChild(sourceSpan);
    tr.appendChild(tdSource);

    // 创建时间
    var tdTime = document.createElement('td');
    tdTime.style.cssText = 'padding:10px 12px;color:#999;font-size:12px;';
    tdTime.textContent = item.createTime ? new Date(item.createTime).toLocaleString() : '-';
    tr.appendChild(tdTime);

    // 操作（删除）
    var tdOp = document.createElement('td');
    tdOp.style.cssText = 'padding:10px 12px;text-align:center;';

    var delSpan = document.createElement('span');
    delSpan.style.cssText = 'color:#ff4d4f;cursor:pointer;font-size:12px;';
    delSpan.textContent = '删除';
    delSpan.addEventListener('click', function () {
        var sourceHint = item.source === 'project' ? '（本项目）' : '（全局共享）';
        if (!confirm('确认删除组件「' + item.name + '」' + sourceHint + '？\n已使用该组件的画面不受影响。')) return;

        delSpan.textContent = '删除中...';
        delSpan.style.color = '#999';
        delSpan.style.cursor = 'wait';

        api.deleteControlPanelRemote({ id: item.id }).then(function (res) {
            if (res && (res.code === 200 || res.code === 0 || res.success)) {
                // 立即更新 UI，避免等待接口回包慢导致弹窗列表不更新
                tr.parentNode.removeChild(tr);
                
                // 同步删除缓存中的数据
                var sidebar = self.editorUi.sidebar;
                if (sidebar && sidebar.customComponentList) {
                    sidebar.customComponentList = sidebar.customComponentList.filter(function(c) {
                        return c.id !== item.id;
                    });
                }
                
                if (self.onRefresh) self.onRefresh();
            } else {
                alert('删除失败: ' + ((res && res.message) || '未知错误'));
                delSpan.textContent = '删除';
                delSpan.style.color = '#ff4d4f';
                delSpan.style.cursor = 'pointer';
            }
        }).catch(function () {
            alert('删除失败，网络错误');
            delSpan.textContent = '删除';
            delSpan.style.color = '#ff4d4f';
            delSpan.style.cursor = 'pointer';
        });
    });

    var exportSpan = document.createElement('span');
    exportSpan.style.cssText = 'color:#1890ff;cursor:pointer;font-size:12px;margin-right:12px;';
    exportSpan.textContent = '导出';
    exportSpan.addEventListener('click', function () {
        exportCustomComponent(item);
    });

    tdOp.appendChild(exportSpan);
    tdOp.appendChild(delSpan);
    tr.appendChild(tdOp);

    return tr;
};
