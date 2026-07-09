/* eslint-disable*/

/**
 * 趋势图多选点位配置对话框
 *
 * 功能：从后端 API 直接加载所有设备的监控点位，支持设备下拉筛选（含「全部」）、综合搜索，
 *       支持多选；左侧表格仅负责浏览/勾选（列宽可拖拽，含 dwkey 列），
 *       右侧「已选变量」面板集中管理跨页/跨设备已选项，可编辑显示名称、颜色、粗细、线型。
 */

import {mxUtils, mxEvent} from "../../core/mxgraph";
import BaseDialog from "./BaseDialog";
import api from "../utils/api.js";

export default TrendChartConfigDialog;

function TrendChartConfigDialog(editorUi, config = {}) {
    BaseDialog.call(this, editorUi);
    this.editorUi = editorUi;
    this.config = config;

    // 回调函数
    this.onConfirm = this.config.onConfirm;

    // ============ 本地状态存储 ============
    // { id: { checked: boolean, varName: string, displayName: string, color: string, width: number, lineStyle: string } }
    this.trendState = {};

    let initialSelectedKeys = this.config.initialSelectedKeys || [];
    let initialCfg = this.config.initialCfg || {};

    initialSelectedKeys.forEach((key, idx) => {
        let cfg = initialCfg[key] || {};
        this.trendState[key] = {
            checked: true,
            varName: cfg.displayName || key, // 初始如果没有varName暂且用displayName或key顶替
            displayName: cfg.displayName || '',
            color: cfg.color || this._pickColor(idx),
            width: cfg.width || 2,
            lineStyle: cfg.lineStyle || 'solid'
        };
    });

    // ============ 分页与查询状态 ============
    this.queryParams = {
        deviceId: '',
        searchField: 'keyword',
        searchValue: '',
        page: 1,
        pageSize: 10,
    };
    this.total = 0;
    this.monitorList = [];
    this.deviceNameList = [];
    this.loading = false;

    // ============ 选项卡状态 ============
    this.currentTab = 'all'; // 'all' 或 'selected'
    this._tabPageMemory = { all: 1, selected: 1 };
    this._deviceMonitorsCache = {};
    this._cachedDeviceId = null;
    this._cachedAllMonitors = null;
    this._hasSelectedTabNavigated = false;

    // ============ 左侧表格列配置（列宽可拖拽）============
    // 非 flex 列固定 px 宽度可拖拽；末列 dwkey 为 flex:1 自动填充剩余空间。
    this.columnConfig = [
        {key: 'check', label: '选择', width: 46, resizable: false},
        {key: 'id', label: 'ID', width: 90, resizable: true, minWidth: 50},
        {key: 'deviceName', label: '设备名称', width: 180, resizable: true, minWidth: 80},
        {key: 'nodeName', label: '节点名称', width: 170, resizable: true, minWidth: 80},
        {key: 'dwkey', label: 'dwkey', width: 0, resizable: false, flex: true, minWidth: 120},
    ];

    this.init();
}

mxUtils.extend(TrendChartConfigDialog, BaseDialog);

TrendChartConfigDialog.prototype.init = function () {
    const title = this.config.title || '配置趋势图监控变量';

    let div = this.createTag('div');
    div.style.cssText = `width:100%;height:100%;font-family:'Microsoft YaHei',sans-serif;font-size:13px;`;
    div.innerHTML = `
    <style>
        .cv-col-resize{position:absolute;top:0;right:-5px;width:10px;height:100%;cursor:col-resize;z-index:10;user-select:none;}
        .cv-col-resize::after{content:'';position:absolute;top:20%;left:50%;transform:translateX(-50%);width:2px;height:60%;background:transparent;border-radius:1px;transition:background .15s;}
        .cv-col-resize:hover::after{background:#1890ff;}
        .cv-col-resize:active::after{background:#096dd9;}
        .cv-tab-item{font-size:14px;padding:8px 4px;cursor:pointer;user-select:none;transition:all 0.2s;}
    </style>
    <div class="rcui-layer rcui-layer-dialog" style="display:flex;flex-direction:column;height:100%;overflow:hidden;background:#fff;border-radius:4px;">
        <div class="rcui-layer-title" style="font-size:15px;font-weight:600;padding:15px 20px;border-bottom:1px solid #ebeef5;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;">
            <span>${title}</span>
            <span class="cv-close-btn" style="cursor:pointer;color:#909399;font-size:20px;line-height:1;">&times;</span>
        </div>
        <!-- 主体：左 浏览表格 / 右 已选变量 -->
        <div style="display:flex;flex:1;min-height:0;padding:15px 20px 0;gap:16px;">
            <!-- ====== 左侧：查询 + 表格 + 分页 ====== -->
            <div style="display:flex;flex-direction:column;flex:1;min-width:0;">
                <!-- ====== 选项卡菜单 ====== -->
                <div class="cv-tabs" style="display:flex;border-bottom:1px solid #ebeef5;margin-bottom:12px;gap:24px;flex-shrink:0;">
                    <div class="cv-tab-item" data-tab="all" style="font-weight:600;color:#1890ff;border-bottom:2px solid #1890ff;">选择监控变量</div>
                    <div class="cv-tab-item" data-tab="selected" style="font-weight:500;color:#606266;border-bottom:2px solid transparent;">已绑定变量</div>
                </div>
                <!-- 查询工具栏 -->
                <div class="cv-toolbar" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                    <div class="cv-device-wrapper" style="display:flex;align-items:center;gap:4px;">
                        <label style="font-size:12px;color:#606266;">设备</label>
                        <select class="cv-device-select" style="height:30px;min-width:160px;max-width:200px;border:1px solid #dcdfe6;border-radius:4px;padding:0 8px;font-size:12px;color:#606266;background:#fff;outline:none;">
                            <option value="">加载中...</option>
                        </select>
                    </div>
                    <select class="cv-search-field-select" style="height:30px;min-width:100px;border:1px solid #dcdfe6;border-radius:4px;padding:0 8px;font-size:12px;color:#606266;background:#fff;outline:none;">
                        <option value="keyword">综合搜索</option>
                        <option value="name">节点名称</option>
                        <option value="id">ID</option>
                        <option value="address">地址</option>
                        <option value="remark">数据备注</option>
                        <option value="regexSn">正则SN</option>
                        <option value="regexFunction">正则功能</option>
                    </select>
                    <input class="cv-search-value-input" type="text" placeholder="请输入查询内容" style="height:30px;flex:1;min-width:120px;border:1px solid #dcdfe6;border-radius:4px;padding:0 8px;font-size:12px;color:#606266;outline:none;">
                    <div class="cv-query-btn rcui-btn rcui-btn-sm" style="background:#1890ff;color:#fff;border:none;height:30px;line-height:30px;padding:0 16px;border-radius:4px;cursor:pointer;font-size:12px;white-space:nowrap;">🔍 查询</div>
                    <div class="cv-reset-btn rcui-btn rcui-btn-sm" style="background:#fff;color:#606266;border:1px solid #dcdfe6;height:30px;line-height:30px;padding:0 12px;border-radius:4px;cursor:pointer;font-size:12px;white-space:nowrap;">重置</div>
                </div>

                <!-- 数据表格 -->
                <div style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;border:1px solid #ebeef5;border-radius:4px;">
                    <div class="cv-table-header" style="display:flex;background:#fafafa;border-bottom:2px solid #ebeef5;font-weight:600;color:#303133;font-size:12px;flex-shrink:0;position:relative;"></div>
                    <div class="cv-table-body" style="flex:1;overflow-y:auto;min-height:0;">
                        <div class="cv-loading" style="text-align:center;padding:40px 0;color:#909399;display:none;">
                            <span>加载中...</span>
                        </div>
                        <div class="cv-empty" style="text-align:center;padding:40px 0;color:#909399;display:none;">
                            <div style="font-size:40px;margin-bottom:8px;">📭</div>
                            <div>暂无数据</div>
                        </div>
                        <div class="cv-rows"></div>
                    </div>
                </div>

                <!-- 分页栏 -->
                <div class="cv-pagination" style="display:flex;align-items:center;justify-content:flex-end;padding:10px 0;gap:8px;flex-shrink:0;font-size:12px;color:#606266;flex-wrap:wrap;">
                    <span class="cv-total">共 0 条</span>
                    <select class="cv-pagesize" style="height:28px;border:1px solid #dcdfe6;border-radius:4px;padding:0 4px;font-size:12px;">
                        <option value="10">10条/页</option>
                        <option value="20">20条/页</option>
                        <option value="50">50条/页</option>
                    </select>
                    <div class="cv-page-prev" style="width:28px;height:28px;border:1px solid #dcdfe6;border-radius:4px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;">‹</div>
                    <div class="cv-page-nums" style="display:flex;gap:4px;"></div>
                    <div class="cv-page-next" style="width:28px;height:28px;border:1px solid #dcdfe6;border-radius:4px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;">›</div>
                    <span>前往</span>
                    <input class="cv-page-jump" type="text" style="width:40px;height:28px;border:1px solid #dcdfe6;border-radius:4px;text-align:center;font-size:12px;">
                    <span>页</span>
                </div>
            </div>

            <!-- ====== 右侧：已选变量（可编辑）====== -->
            <div style="display:flex;flex-direction:column;width:340px;flex-shrink:0;border:1px solid #ebeef5;border-radius:4px;background:#fafafa;overflow:hidden;">
                <div style="padding:10px 12px;border-bottom:1px solid #ebeef5;font-size:13px;font-weight:600;color:#303133;display:flex;justify-content:space-between;align-items:center;background:#fff;">
                    <span>已选变量</span>
                    <span class="cv-sel-count" style="font-weight:400;color:#909399;font-size:12px;">0</span>
                </div>
                <div style="padding:8px 12px;font-size:11px;color:#909399;border-bottom:1px solid #f0f0f0;background:#fafafa;">勾选左侧点位后在此配置颜色/粗细/线型</div>
                <div class="cv-selected-body" style="flex:1;overflow-y:auto;min-height:0;padding:8px;">
                    <div class="cv-sel-empty" style="text-align:center;padding:30px 0;color:#c0c4cc;font-size:12px;">暂未选择变量，请在左侧勾选</div>
                    <div class="cv-sel-list"></div>
                </div>
            </div>
        </div>
        <!-- 底部按钮 -->
        <div style="display:flex;justify-content:flex-end;gap:15px;padding:15px 20px;border-top:1px solid #ebeef5;flex-shrink:0;background:#fafafa;">
            <div class="cv-cancel-btn rcui-btn" style="background:#fff;color:#606266;border:1px solid #dcdfe6;padding:0 20px;height:32px;line-height:30px;border-radius:4px;cursor:pointer;">取消</div>
            <div class="cv-save-btn rcui-btn" style="background:#1890ff;color:#fff;border:none;padding:0 20px;height:32px;line-height:32px;border-radius:4px;cursor:pointer;">确定</div>
        </div>
    </div>`;

    this.container = div;

    // 缓存 DOM 引用
    this.deviceSelect = div.querySelector('.cv-device-select');
    this.searchFieldSelect = div.querySelector('.cv-search-field-select');
    this.searchValueInput = div.querySelector('.cv-search-value-input');
    this.tableHeader = div.querySelector('.cv-table-header');
    this.tableBody = div.querySelector('.cv-table-body');
    this.rowsContainer = div.querySelector('.cv-rows');
    this.loadingEl = div.querySelector('.cv-loading');
    this.emptyEl = div.querySelector('.cv-empty');
    this.totalEl = div.querySelector('.cv-total');
    this.pageSizeSelect = div.querySelector('.cv-pagesize');
    this.pageNumsContainer = div.querySelector('.cv-page-nums');
    this.pageJumpInput = div.querySelector('.cv-page-jump');
    // 已选变量面板
    this.selListEl = div.querySelector('.cv-sel-list');
    this.selEmptyEl = div.querySelector('.cv-sel-empty');
    this.selCountEl = div.querySelector('.cv-sel-count');

    // 渲染表头（含拖拽手柄）
    this._renderTableHeader();

    // ====== 绑定事件 ======
    this._bindEvents(div);

    // ====== 渲染初始已选变量（基于 initialSelectedKeys）======
    this._renderSelectedPanel();

    // ====== 加载初始数据 ======
    this._loadDeviceList();
};

// =============================================
// 列样式 / 颜色 / pointKey 解析（工具方法）
// =============================================
TrendChartConfigDialog.prototype._col = function (key) {
    for (let i = 0; i < this.columnConfig.length; i++) {
        if (this.columnConfig[i].key === key) return this.columnConfig[i];
    }
    return {width: 80};
};

TrendChartConfigDialog.prototype._colStyle = function (col) {
    if (col.flex) {
        return `flex:1 1 0;min-width:${col.minWidth || 80}px;`;
    }
    return `flex:0 0 ${col.width}px;width:${col.width}px;min-width:${col.width}px;`;
};

TrendChartConfigDialog.prototype._pickColor = function (idx) {
    const c = ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#fc8452', '#9a60b4', '#ea7ccc'];
    return c[(idx || 0) % c.length];
};

TrendChartConfigDialog.prototype._resolvePointKey = function (m) {
    // 1. 优先尝试从全局模板配置中的变量列表 (rcVariableList) 匹配该点位，获取正确的 dwkey
    var tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];
    var pointKey = '';
    var rcVar = tempRcVarList.find(function (v) { return v && String(v.pointId || v.id) === String(m.id); });
    if (rcVar && rcVar.dwkey) {
        pointKey = rcVar.dwkey;
    }

    // 2. 降级方案：从 monitor 对象本身的属性中提取 key
    if (!pointKey) {
        pointKey = m.pointKey || m.dwkey || m.key || m.dataKey || '';
        if (typeof pointKey === 'string' && (pointKey.trim() === '' || pointKey === '-')) {
            pointKey = '';
        }
    }

    // 3. 兜底合成：基于 deviceSn、dataType 和 address 进行合成
    const hasDataType = m.dataType !== undefined && m.dataType !== null && m.dataType !== '';
    const hasAddress = m.address !== undefined && m.address !== null && m.address !== '';
    if (!pointKey && m.deviceSn && hasDataType && hasAddress) {
        pointKey = `t_${m.deviceSn}_${m.dataType}${m.address}`;
    } else if (!pointKey && m.deviceSn && hasAddress) {
        pointKey = `t_${m.deviceSn}_${m.address}`;
    }

    // 4. 终极兜底：使用点位自增 ID 作为 key
    if (!pointKey) {
        pointKey = String(m.id);
    }
    return pointKey;
};

// =============================================
// 表头渲染（含列宽拖拽手柄）
// =============================================
TrendChartConfigDialog.prototype._renderTableHeader = function () {
    this.tableHeader.innerHTML = '';
    const self = this;
    this.columnConfig.forEach(function (col) {
        const cell = document.createElement('span');
        cell.setAttribute('data-col', col.key);
        // 表头单元格不裁剪（overflow:visible），以便拖拽手柄完整显示；文本本身较短无需省略
        cell.style.cssText = self._colStyle(col) + 'text-align:center;padding:10px 4px;white-space:nowrap;position:relative;';
        cell.textContent = col.label;
        if (col.resizable) {
            const handle = document.createElement('span');
            handle.className = 'cv-col-resize';
            handle.setAttribute('data-resize-col', col.key);
            handle.title = '拖动调整列宽';
            cell.appendChild(handle);
        }
        self.tableHeader.appendChild(cell);
    });
};

// =============================================
// 数据加载
// =============================================
TrendChartConfigDialog.prototype._syncQueryFromInputs = function () {
    this.queryParams.deviceId = this.deviceSelect.value;
    this.queryParams.searchField = this.searchFieldSelect.value;
    this.queryParams.searchValue = this.searchValueInput.value.trim();
};

TrendChartConfigDialog.prototype._loadDeviceList = function () {
    var self = this;
    if (api && api.getDeviceNameList) {
        api.getDeviceNameList().then(mxUtils.bind(this, function (res) {
            console.log('[趋势图点位筛选器] 设备列表返回:', res);
            self.deviceSelect.innerHTML = '';
            const fragment = document.createDocumentFragment();

            // 顶部固定「全部」选项：value 为空 → getMonitorList 不传 deviceId → 返回全部设备点位
            const allOpt = document.createElement('option');
            allOpt.value = '';
            allOpt.textContent = '全部';
            fragment.appendChild(allOpt);

            if (res.code === 200 && Array.isArray(res.result)) {
                self.deviceNameList = res.result;
                self.deviceNameList.forEach(function (item) {
                    const key = item.key != null ? item.key + '' : (item.id || '');
                    const title = item.title || item.name || '';

                    // 跳过后端自带的「全部」项，避免与顶部固定项重复
                    if (key === '' || key === '-1' || title === '全部' || title === '全部设备') {
                        return;
                    }

                    const opt = document.createElement('option');
                    opt.value = key;
                    opt.textContent = title;
                    fragment.appendChild(opt);
                });
            }
            self.deviceSelect.appendChild(fragment);

            // 默认选中「全部」
            self.deviceSelect.value = '';
            self.queryParams.deviceId = '';
            console.log('[趋势图点位筛选器] 默认选中: 全部');
            self._loadMonitorList();
        })).catch(mxUtils.bind(this, function (e) {
            console.error('[趋势图配置] 获取设备列表失败:', e);
            self._loadMonitorList();
        }));
    } else {
        self._loadMonitorList();
    }
};

TrendChartConfigDialog.prototype._showLoading = function (show) {
    this.loading = show;
    this.loadingEl.style.display = show ? 'block' : 'none';
    if (show) {
        this.rowsContainer.innerHTML = '';
        this.emptyEl.style.display = 'none';
    }
};

TrendChartConfigDialog.prototype._loadMonitorList = function () {
    var self = this;

    this._showLoading(true);
    this._syncQueryFromInputs();

    if (this.currentTab === 'selected') {
        const boundList = this._getBoundVariables();
        
        // 收集需要加载的设备 ID
        const deviceIds = [];
        boundList.forEach(v => {
            if (v.deviceId && deviceIds.indexOf(String(v.deviceId)) === -1) {
                deviceIds.push(String(v.deviceId));
            }
        });

        // 检查哪些设备在缓存中没有
        if (!this._deviceMonitorsCache) {
            this._deviceMonitorsCache = {};
        }
        const pendingDeviceIds = deviceIds.filter(id => !this._deviceMonitorsCache[id]);

        if (pendingDeviceIds.length === 0) {
            this._renderSelectedTabWithCache(boundList);
        } else {
            const promises = pendingDeviceIds.map(id => {
                if (!api || !api.getMonitorList) return Promise.resolve();
                return api.getMonitorList({
                    deviceId: id,
                    page: 0,
                    pageSize: 100000
                }).then(res => {
                    let records = [];
                    if (res.result && res.result.records) {
                        records = res.result.records;
                    } else if (res.data && res.data.records) {
                        records = res.data.records;
                    } else if (Array.isArray(res.result)) {
                        records = res.result;
                    } else if (Array.isArray(res.data)) {
                        records = res.data;
                    }
                    this._deviceMonitorsCache[id] = records;
                }).catch(err => {
                    console.error('[已绑定变量页] 加载设备点位失败, deviceId:', id, err);
                });
            });

            Promise.all(promises).then(mxUtils.bind(this, function () {
                this._renderSelectedTabWithCache(boundList);
            })).catch(mxUtils.bind(this, function (err) {
                console.error('[已绑定变量页] 加载缓存失败:', err);
                this._renderSelectedTabWithCache(boundList);
            }));
        }
        return;
    }

    if (!api || !api.getMonitorList) {
        console.warn('api.getMonitorList not found');
        this._showLoading(false);
        return;
    }

    const deviceId = this.queryParams.deviceId;
    const params = {
        page: this.queryParams.page,
        pageSize: this.queryParams.pageSize
    };

    if (this.queryParams.searchValue) {
        if (this.queryParams.searchField === 'name') {
            params.monitorName = this.queryParams.searchValue;
            params.name = this.queryParams.searchValue;
        } else if (this.queryParams.searchField === 'keyword') {
            params.keyword = this.queryParams.searchValue;
        } else {
            params[this.queryParams.searchField] = this.queryParams.searchValue;
        }
    }

    if (deviceId && deviceId !== '-1' && deviceId !== '') {
        params.deviceId = deviceId;
    }

    console.log('[趋势图点位筛选器] 请求参数:', JSON.stringify(params));

    api.getMonitorList(params).then(mxUtils.bind(this, function (res) {
        this._showLoading(false);
        console.log('[趋势图点位筛选器] API返回:', res);
        let records = [];
        let total = 0;

        if (res.result && res.result.records) {
            records = res.result.records;
            total = res.result.total || 0;
        } else if (res.data && res.data.records) {
            records = res.data.records;
            total = res.data.total || 0;
        } else if (Array.isArray(res.result)) {
            records = res.result;
            total = records.length;
        } else if (Array.isArray(res.data)) {
            records = res.data;
            total = records.length;
        }

        this.monitorList = records;
        this.total = total;
        this._renderTable();
        this._renderPagination();
    })).catch(mxUtils.bind(this, function (e) {
        this._showLoading(false);
        console.error('[趋势图配置] 加载点位失败:', e);
        this.monitorList = [];
        this.total = 0;
        this._renderTable();
        this._renderPagination();
    }));
};

// =============================================
// 渲染左侧表格（浏览/勾选）
// =============================================
TrendChartConfigDialog.prototype._renderTable = function () {
    this.rowsContainer.innerHTML = '';
    if (this.monitorList.length === 0) {
        this.emptyEl.style.display = 'block';
        return;
    }
    this.emptyEl.style.display = 'none';

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < this.monitorList.length; i++) {
        const m = this.monitorList[i];
        const pointKey = this._resolvePointKey(m);
        const pointId = pointKey;

        // Ensure state exists if checked previously, or create default
        let st = this.trendState[pointId];
        if (!st) {
            let existingKeys = Object.keys(this.trendState);
            st = {
                checked: false,
                varName: m.name || '',
                displayName: m.name || '',
                color: this._pickColor(existingKeys.length),
                width: 2,
                lineStyle: 'solid'
            };
            this.trendState[pointId] = st;
        } else {
            // Update varName just in case
            st.varName = m.name || '';
        }

        // 缓存原始 monitor 与计算出的 pointKey，confirm 时用于注册虚拟变量（与普通组件对齐）
        st.monitor = m;
        st.pointKey = pointKey;

        let deviceName = m.deviceName || '';
        if (!deviceName && this.deviceNameList && m.deviceId) {
            let dev = this.deviceNameList.find(d => (d.key != null ? String(d.key) : String(d.id)) === String(m.deviceId));
            if (dev) deviceName = dev.title || dev.name || '';
        }
        let displayDeviceName = deviceName || m.deviceId || '-';

        const row = document.createElement('div');
        row.className = 'cv-table-row';
        row.setAttribute('data-id', pointId);
        row.style.cssText = `display:flex;align-items:center;border-bottom:1px solid #ebeef5;font-size:12px;color:#606266;transition:background .15s;background:${st.checked ? '#e6f7ff' : 'transparent'};`;

        row.onmouseenter = function () { if (!st.checked) this.style.background = '#f5f7fa'; };
        row.onmouseleave = function () { if (!st.checked) this.style.background = 'transparent'; };

        row.innerHTML = `
            <span data-col="check" style="${this._colStyle(this._col('check'))}text-align:center;padding:10px 4px;">
                <input type="checkbox" class="cv-row-check" style="cursor:pointer;" ${st.checked ? 'checked' : ''} />
            </span>
            <span data-col="id" style="${this._colStyle(this._col('id'))}text-align:center;padding:10px 4px;color:#909399;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${m.id || ''}">${m.id || '-'}</span>
            <span data-col="deviceName" style="${this._colStyle(this._col('deviceName'))}text-align:center;padding:10px 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${displayDeviceName}">${displayDeviceName}</span>
            <span data-col="nodeName" style="${this._colStyle(this._col('nodeName'))}text-align:center;padding:10px 4px;color:#1890ff;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${m.name || ''}">${m.name || '-'}</span>
            <span data-col="dwkey" style="${this._colStyle(this._col('dwkey'))}text-align:center;padding:10px 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:Consolas,monospace;color:#606266;" title="${pointKey}">${pointKey}</span>
        `;

        fragment.appendChild(row);
    }
    this.rowsContainer.appendChild(fragment);
};

// =============================================
// 渲染右侧「已选变量」面板（可编辑）
// =============================================
TrendChartConfigDialog.prototype._renderSelectedPanel = function () {
    const self = this;
    this.selListEl.innerHTML = '';

    const checkedKeys = Object.keys(this.trendState).filter(function (k) { return self.trendState[k].checked; });
    this.selCountEl.textContent = checkedKeys.length;

    if (checkedKeys.length === 0) {
        this.selEmptyEl.style.display = 'block';
        return;
    }
    this.selEmptyEl.style.display = 'none';

    const fragment = document.createDocumentFragment();
    checkedKeys.forEach(function (key) {
        const st = self.trendState[key];
        const m = st.monitor || {};
        const dwkey = st.pointKey || key;

        let deviceName = m.deviceName || '';
        if (!deviceName && self.deviceNameList && m.deviceId) {
            let dev = self.deviceNameList.find(d => (d.key != null ? String(d.key) : String(d.id)) === String(m.deviceId));
            if (dev) deviceName = dev.title || dev.name || '';
        }

        let widthOptions = '';
        [1, 2, 3, 4, 5].forEach(function (v) {
            widthOptions += `<option value="${v}" ${st.width == v ? 'selected' : ''}>${v}px</option>`;
        });
        let styleOptions = '';
        [{v: 'solid', l: '实线 ──'}, {v: 'dashed', l: '虚线 - -'}, {v: 'dotted', l: '点线 ···'}].forEach(function (opt) {
            styleOptions += `<option value="${opt.v}" ${st.lineStyle === opt.v ? 'selected' : ''}>${opt.l}</option>`;
        });

        const safeDisp = (st.displayName || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

        const card = document.createElement('div');
        card.className = 'cv-sel-card';
        card.setAttribute('data-id', key);
        card.style.cssText = 'background:#fff;border:1px solid #ebeef5;border-left:3px solid ' + st.color + ';border-radius:6px;padding:8px 10px;margin-bottom:8px;';
        card.innerHTML = `
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
                <span class="cv-sel-remove" data-id="${key}" title="移除" style="cursor:pointer;color:#c0c4cc;font-size:14px;line-height:1;padding:2px;flex-shrink:0;">✕</span>
                <input type="color" class="tc-color" value="${st.color}" style="width:26px;height:24px;border:1px solid #dcdfe6;border-radius:3px;cursor:pointer;padding:0;flex-shrink:0;background:#fff;" />
                <input type="text" class="tc-displayname" value="${safeDisp}" placeholder="显示名称" style="flex:1;min-width:0;height:24px;border:1px solid #dcdfe6;border-radius:3px;padding:0 6px;font-size:12px;outline:none;" />
            </div>
            <div style="display:flex;align-items:center;gap:4px;font-size:11px;color:#909399;margin-bottom:6px;overflow:hidden;">
                <span style="font-family:Consolas,monospace;color:#606266;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${dwkey}">${dwkey}</span>
                ${deviceName ? `<span style="color:#c0c4cc;flex-shrink:0;">·</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${deviceName}">${deviceName}</span>` : ''}
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
                <label style="font-size:11px;color:#909399;flex-shrink:0;">粗细</label>
                <select class="tc-width" style="flex:1;min-width:0;height:24px;border:1px solid #dcdfe6;border-radius:3px;font-size:11px;outline:none;">${widthOptions}</select>
                <label style="font-size:11px;color:#909399;flex-shrink:0;">线型</label>
                <select class="tc-linestyle" style="flex:1;min-width:0;height:24px;border:1px solid #dcdfe6;border-radius:3px;font-size:11px;outline:none;">${styleOptions}</select>
            </div>
        `;
        fragment.appendChild(card);
    });
    this.selListEl.appendChild(fragment);
};

// 右侧移除一项 → 同步左侧可见行
TrendChartConfigDialog.prototype._removeSelected = function (id) {
    let st = this.trendState[id];
    if (st) st.checked = false;

    const safeId = (window.CSS && CSS.escape) ? CSS.escape(id) : id.replace(/["\\]/g, '\\$&');
    const row = this.rowsContainer.querySelector('.cv-table-row[data-id="' + safeId + '"]');
    if (row) {
        let cb = row.querySelector('.cv-row-check');
        if (cb) cb.checked = false;
        row.style.background = 'transparent';
    }
    this._renderSelectedPanel();
};

// =============================================
// 渲染分页
// =============================================
TrendChartConfigDialog.prototype._renderPagination = function () {
    let pageSize = this.queryParams.pageSize;
    let maxPage = Math.ceil(this.total / pageSize) || 1;
    let currPage = this.queryParams.page;

    this.totalEl.innerText = `共 ${this.total} 条`;
    this.pageSizeSelect.value = pageSize;

    this.pageNumsContainer.innerHTML = '';

    let startPage = Math.max(1, currPage - 2);
    let endPage = Math.min(maxPage, currPage + 2);

    if (currPage <= 2) endPage = Math.min(maxPage, 5);
    if (currPage >= maxPage - 1) startPage = Math.max(1, maxPage - 4);

    for (let i = startPage; i <= endPage; i++) {
        let isCurr = (i === currPage);
        let pDiv = document.createElement('div');
        pDiv.className = 'cv-page-num-btn';
        pDiv.setAttribute('data-page', i);
        pDiv.style.cssText = `width:28px;height:28px;border:1px solid ${isCurr ? '#1890ff' : '#dcdfe6'};border-radius:4px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:12px;background:${isCurr ? '#1890ff' : '#fff'};color:${isCurr ? '#fff' : '#606266'};user-select:none;`;
        pDiv.innerText = i;
        this.pageNumsContainer.appendChild(pDiv);
    }

    this.pageJumpInput.value = currPage;
};

// =============================================
// 绑定事件
// =============================================
TrendChartConfigDialog.prototype._bindEvents = function (div) {
    var self = this;

    // 1. 关闭/取消/确定按钮
    let closeBtn = div.querySelector('.cv-close-btn');
    let cancelBtn = div.querySelector('.cv-cancel-btn');
    let saveBtn = div.querySelector('.cv-save-btn');

    mxEvent.addListener(closeBtn, 'click', mxUtils.bind(this, this.close));
    mxEvent.addListener(cancelBtn, 'click', mxUtils.bind(this, this.close));
    mxEvent.addListener(saveBtn, 'click', mxUtils.bind(this, this.confirm));

    // 选项卡切换事件
    const tabs = div.querySelectorAll('.cv-tab-item');
    const deviceWrapper = div.querySelector('.cv-device-wrapper');
    const activeTabStyle = 'font-weight:600;color:#1890ff;border-bottom:2px solid #1890ff;';
    const inactiveTabStyle = 'font-weight:500;color:#606266;border-bottom:2px solid transparent;';

    tabs.forEach(tab => {
        mxEvent.addListener(tab, 'click', function () {
            const activeTab = tab.getAttribute('data-tab');
            if (self.currentTab === activeTab) return;

            // 保存离开时当前选项卡的页码
            self._tabPageMemory[self.currentTab] = self.queryParams.page;

            self.currentTab = activeTab;
            
            // 切换 tab 样式
            tabs.forEach(t => {
                if (t.getAttribute('data-tab') === activeTab) {
                    t.style.cssText = activeTabStyle;
                } else {
                    t.style.cssText = inactiveTabStyle;
                }
            });
            
            // 显示/隐藏设备选择
            if (activeTab === 'selected') {
                if (deviceWrapper) deviceWrapper.style.display = 'none';
            } else {
                if (deviceWrapper) deviceWrapper.style.display = 'flex';
            }

            // 恢复或重置状态
            self.queryParams.page = self._tabPageMemory[activeTab] || 1;
            self.searchValueInput.value = '';
            self.queryParams.searchValue = '';
            
            // 重新加载点位
            self._loadMonitorList();
        });
    });

    // 2. 查询和重置
    let queryBtn = div.querySelector('.cv-query-btn');
    let resetBtn = div.querySelector('.cv-reset-btn');

    mxEvent.addListener(queryBtn, 'click', function () {
        self.queryParams.deviceId = self.deviceSelect.value;
        self.queryParams.searchField = self.searchFieldSelect.value;
        self.queryParams.searchValue = self.searchValueInput.value.trim();
        self.queryParams.page = 1;
        self._loadMonitorList();
    });

    mxEvent.addListener(resetBtn, 'click', function () {
        self.deviceSelect.value = ''; // 重置为「全部」
        self.searchFieldSelect.value = 'keyword';
        self.searchValueInput.value = '';
        self.queryParams.deviceId = '';
        self.queryParams.searchField = 'keyword';
        self.queryParams.searchValue = '';
        self.queryParams.page = 1;
        self._loadMonitorList();
    });

    mxEvent.addListener(this.searchValueInput, 'keydown', function (e) {
        if (e.keyCode === 13) queryBtn.click();
    });

    // 3. 左侧表格：复选框变更
    mxEvent.addListener(this.rowsContainer, 'change', function (evt) {
        let target = mxEvent.getSource(evt);
        if (!target.classList.contains('cv-row-check')) return;
        let row = target.closest('.cv-table-row');
        if (!row) return;

        let id = row.getAttribute('data-id');
        let st = self.trendState[id];
        if (!st) return;

        st.checked = target.checked;
        row.style.background = st.checked ? '#e6f7ff' : 'transparent';
        self._renderSelectedPanel();
    });

    // 点击行即可选中（点击控件本身除外）
    mxEvent.addListener(this.rowsContainer, 'click', function (evt) {
        let target = mxEvent.getSource(evt);
        if (['INPUT', 'SELECT', 'OPTION'].includes(target.tagName)) return;

        let row = target.closest('.cv-table-row');
        if (!row) return;

        let cb = row.querySelector('.cv-row-check');
        if (cb) {
            cb.checked = !cb.checked;
            // 手动触发 change
            let event = document.createEvent('HTMLEvents');
            event.initEvent('change', true, false);
            cb.dispatchEvent(event);
        }
    });

    // 4. 右侧「已选变量」面板：移除 / 编辑
    mxEvent.addListener(this.selListEl, 'click', function (evt) {
        let target = mxEvent.getSource(evt);
        if (target.classList.contains('cv-sel-remove')) {
            let id = target.getAttribute('data-id');
            self._removeSelected(id);
        }
    });

    mxEvent.addListener(this.selListEl, 'change', function (evt) {
        let target = mxEvent.getSource(evt);
        let card = target.closest('.cv-sel-card');
        if (!card) return;
        let id = card.getAttribute('data-id');
        let st = self.trendState[id];
        if (!st) return;

        if (target.classList.contains('tc-width')) {
            st.width = parseInt(target.value);
        } else if (target.classList.contains('tc-linestyle')) {
            st.lineStyle = target.value;
        }
    });

    mxEvent.addListener(this.selListEl, 'input', function (evt) {
        let target = mxEvent.getSource(evt);
        let card = target.closest('.cv-sel-card');
        if (!card) return;
        let id = card.getAttribute('data-id');
        let st = self.trendState[id];
        if (!st) return;

        if (target.classList.contains('tc-displayname')) {
            st.displayName = target.value;
        } else if (target.classList.contains('tc-color')) {
            st.color = target.value;
            // 同步卡片左侧色条
            card.style.borderLeftColor = target.value;
        }
    });

    // 5. 列宽拖拽
    this._bindColumnResize();

    // 6. 分页事件
    mxEvent.addListener(this.pageSizeSelect, 'change', function () {
        self.queryParams.pageSize = parseInt(this.value);
        self.queryParams.page = 1;
        self._loadMonitorList();
    });

    mxEvent.addListener(div.querySelector('.cv-page-prev'), 'click', function () {
        if (self.queryParams.page > 1) {
            self.queryParams.page--;
            self._loadMonitorList();
        }
    });

    mxEvent.addListener(div.querySelector('.cv-page-next'), 'click', function () {
        let maxPage = Math.ceil(self.total / self.queryParams.pageSize) || 1;
        if (self.queryParams.page < maxPage) {
            self.queryParams.page++;
            self._loadMonitorList();
        }
    });

    mxEvent.addListener(this.pageNumsContainer, 'click', function (evt) {
        let target = mxEvent.getSource(evt);
        let btn = target.closest('.cv-page-num-btn');
        if (btn) {
            let p = parseInt(btn.getAttribute('data-page'));
            if (p !== self.queryParams.page) {
                self.queryParams.page = p;
                self._loadMonitorList();
            }
        }
    });

    mxEvent.addListener(this.pageJumpInput, 'keydown', function (evt) {
        if (evt.keyCode === 13) {
            let p = parseInt(this.value);
            let maxPage = Math.ceil(self.total / self.queryParams.pageSize) || 1;
            if (isNaN(p) || p < 1) p = 1;
            if (p > maxPage) p = maxPage;
            self.queryParams.page = p;
            this.value = '';
            self._loadMonitorList();
        }
    });
};

// =============================================
// 列宽拖拽逻辑
// =============================================
TrendChartConfigDialog.prototype._bindColumnResize = function () {
    const self = this;
    const handles = this.tableHeader.querySelectorAll('.cv-col-resize');

    for (let i = 0; i < handles.length; i++) {
        const handle = handles[i];
        const key = handle.getAttribute('data-resize-col');
        const col = self._col(key);
        if (!col) continue;

        handle.addEventListener('mousedown', function (e) {
            e.preventDefault();
            e.stopPropagation();

            const startX = e.clientX;
            const startW = col.width;
            const minW = col.minWidth || 40;

            const onMove = function (ev) {
                const newW = Math.max(minW, startW + (ev.clientX - startX));
                col.width = newW;
                self._applyColumnWidth(key, newW);
            };
            const onUp = function () {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
            };

            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });
    }
};

TrendChartConfigDialog.prototype._applyColumnWidth = function (key, w) {
    const patch = function (el) {
        if (!el) return;
        el.style.flexBasis = w + 'px';
        el.style.width = w + 'px';
        el.style.minWidth = w + 'px';
    };
    patch(this.tableHeader.querySelector('[data-col="' + key + '"]'));
    const cells = this.rowsContainer.querySelectorAll('[data-col="' + key + '"]');
    for (let i = 0; i < cells.length; i++) patch(cells[i]);
};

TrendChartConfigDialog.prototype.close = function () {
    this.editorUi.hideDialog(true, false);
};

TrendChartConfigDialog.prototype.confirm = function () {
    let selectedKeys = [];
    let newCfg = {};
    let selectedVirvars = [];

    let keys = Object.keys(this.trendState);
    keys.forEach(key => {
        let st = this.trendState[key];
        if (st.checked) {
            selectedKeys.push(key);
            newCfg[key] = {
                displayName: st.displayName,
                color: st.color,
                width: st.width,
                lineStyle: st.lineStyle
            };
            // 构造虚拟变量，供调用方注册进 virvarJson，使趋势图绑定的变量与普通组件一样
            // 进入 MQTT 订阅列表与变量名回显体系。字段对齐 ChooseVirvarDialog._createVirvarFromMonitor 核心子集。
            if (st.monitor) {
                let m = st.monitor;
                let pk = st.pointKey || key;
                selectedVirvars.push({
                    id: pk,
                    name: m.name || '',
                    pointId: m.id,
                    sxDeviceId: m.deviceId,
                    dwkey: pk,
                    points: [pk],
                    address: m.address || '',
                    readAndWrite: (m.readAndWrite != null) ? m.readAndWrite : 0,
                    regexSn: m.regexSn || '',
                    regexFunction: m.regexFunction || '',
                    sys: true
                });
            }
        }
    });

    if (this.onConfirm) {
        this.onConfirm(selectedKeys, newCfg, selectedVirvars);
    }
    this.close();
};

// =============================================
// 获取已绑定的所有变量
// =============================================
TrendChartConfigDialog.prototype._getBoundVariables = function () {
    const usedJson = (this.editorUi && this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.device) ? this.editorUi.GLOBAL_CONFIG.device.hasUsedPointJson : '';
    const virvarJsonStr = (this.editorUi && this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.device) ? this.editorUi.GLOBAL_CONFIG.device.virvarJson : '';
    
    let list = [];
    if (usedJson) {
        try {
            list = JSON.parse(usedJson);
        } catch (e) {
            console.error('[已选择分页] 解析 hasUsedPointJson 失败:', e);
        }
    }
    if (!Array.isArray(list)) list = [];

    let virvarList = [];
    if (virvarJsonStr) {
        try {
            virvarList = JSON.parse(virvarJsonStr);
        } catch (e) {
            console.error('[已选择分页] 解析 virvarJson 失败:', e);
        }
    }
    if (!Array.isArray(virvarList)) virvarList = [];

    // 合并 list (已绑定到画板组件的变量) 和 virvarList (在配置虚拟变量界面中添加的所有变量)
    const mergedMap = {};
    const getUniqueKey = (v) => {
        return String(v.id || v.pointId || '');
    };

    // 先添加已配置的所有变量
    virvarList.forEach(v => {
        if (v) {
            const key = getUniqueKey(v);
            if (key) {
                mergedMap[key] = v;
            }
        }
    });

    // 再合并已绑定的变量
    list.forEach(v => {
        if (v) {
            const key = getUniqueKey(v);
            if (key) {
                if (mergedMap[key]) {
                    mergedMap[key] = { ...mergedMap[key], ...v };
                } else {
                    mergedMap[key] = v;
                }
            }
        }
    });

    const mergedList = Object.keys(mergedMap).map(k => mergedMap[k]);

    const tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];

    // 将变量对象适配为 monitor 点位结构以复用表格与过滤检索逻辑
    return mergedList.map(v => {
        let orig = tempRcVarList.find(p => {
            return String(p.pointId || p.id) === String(v.pointId || v.id);
        });
        if (!orig) {
            const vDwkey = v.dwkey || (v.points && v.points[0]) || '';
            const _isUUID = function (s) { return typeof s === 'string' && /^[0-9a-f]{20,}$/i.test(s); };
            if (!_isUUID(vDwkey) && vDwkey) {
                orig = tempRcVarList.find(p => p.dwkey === vDwkey);
            }
        }

        const targetId = v.pointId || v.id || (orig && (orig.pointId || orig.id));
        const currentDevId = this.editorUi && this.editorUi.GLOBAL_CONFIG && (this.editorUi.GLOBAL_CONFIG.deviceId || (this.editorUi.GLOBAL_CONFIG.device && (this.editorUi.GLOBAL_CONFIG.device.id || this.editorUi.GLOBAL_CONFIG.device.deviceId)));
        const targetDeviceId = v.sxDeviceId || v.deviceId || (orig && (orig.sxDeviceId || orig.deviceId)) || currentDevId;
        const targetName = v.name || (orig && orig.name) || '';
        
        const rawDataType = v.dataType || v.identifier || v.logicName || (orig && (orig.dataType || orig.identifier || orig.logicName)) || '-';
        const targetAddress = v.address != null && v.address !== '' ? v.address : ((orig && orig.address) != null ? orig.address : '');
        const targetLatestValue = v.latestValue != null && v.latestValue !== '' ? v.latestValue : ((orig && orig.latestValue) != null ? orig.latestValue : '-');
        const targetReadAndWrite = v.readAndWrite != null && v.readAndWrite !== '' ? v.readAndWrite : ((orig && orig.readAndWrite) != null ? orig.readAndWrite : 0);
        const targetRemark = v.remark != null && v.remark !== '' ? v.remark : ((orig && orig.remark) != null ? orig.remark : '');
        const targetUnit = v.unit != null && v.unit !== '' ? v.unit : ((orig && orig.unit) != null ? orig.unit : '');
        const targetRegexSn = v.regexSn != null && v.regexSn !== '' ? v.regexSn : ((orig && orig.regexSn) != null ? orig.regexSn : '');
        const targetRegexFunction = v.regexFunction != null && v.regexFunction !== '' ? v.regexFunction : ((orig && orig.regexFunction) != null ? orig.regexFunction : '');
        
        const _isUUID = function (s) { return typeof s === 'string' && /^[0-9a-f]{20,}$/i.test(s); };
        const vDwkey = v.dwkey || (v.points && v.points[0]) || '';
        const origDwkey = (orig && orig.dwkey) || '';
        const targetDwkey = (!_isUUID(origDwkey) && origDwkey) || (!_isUUID(vDwkey) && vDwkey) || vDwkey || '';

        return {
            id: targetId,
            deviceId: targetDeviceId,
            name: targetName,
            dataType: rawDataType,
            identifier: rawDataType,
            logicName: rawDataType,
            address: targetAddress,
            latestValue: targetLatestValue,
            readAndWrite: targetReadAndWrite,
            remark: targetRemark,
            unit: targetUnit,
            regexSn: targetRegexSn,
            regexFunction: targetRegexFunction,
            dwkey: targetDwkey,
            _varId: v.id
        };
    });
};

// =============================================
// 加载已绑定变量缓存并补充点位信息
// =============================================
TrendChartConfigDialog.prototype._renderSelectedTabWithCache = function (boundList) {
    const self = this;
    const currentDevId = this.editorUi && this.editorUi.GLOBAL_CONFIG && (this.editorUi.GLOBAL_CONFIG.deviceId || (this.editorUi.GLOBAL_CONFIG.device && (this.editorUi.GLOBAL_CONFIG.device.id || this.editorUi.GLOBAL_CONFIG.device.deviceId)));

    const enrichedList = boundList.map(v => {
        let devCache = this._deviceMonitorsCache && this._deviceMonitorsCache[String(v.deviceId)];
        if ((!devCache || devCache.length === 0) && currentDevId) {
            devCache = this._deviceMonitorsCache && this._deviceMonitorsCache[String(currentDevId)];
        }
        let monitor = null;
        if (devCache) {
            const _isDatabaseId = function (s) {
                return typeof s === 'string' && s.length >= 15;
            };
            const targetPointId = v.pointId || v.id;
            if (targetPointId && _isDatabaseId(String(targetPointId))) {
                monitor = devCache.find(m => String(m.id) === String(targetPointId));
            }
            if (!monitor) {
                const vDwkey = v.dwkey || (v.points && v.points[0]) || '';
                if (vDwkey) {
                    monitor = devCache.find(m => {
                        const pk = m.pointKey || m.dwkey || m.key || m.dataKey || '';
                        return pk && pk !== '-' && pk === vDwkey;
                    });
                }
            }
            if (!monitor && v.name) {
                const cleanName = (name) => {
                    if (!name) return '';
                    return name.replace(/\s*[\(（][^\)）]+[\)）]\s*$/, '').trim();
                };
                const cvName = cleanName(v.name);
                if (cvName) {
                    monitor = devCache.find(m => {
                        if (!m || !m.name) return false;
                        const mClean = cleanName(m.name);
                        return mClean && mClean === cvName;
                    });
                }
            }
        }

        if (monitor) {
            const rawDataType = monitor.dataType || monitor.identifier || monitor.logicName || '-';
            return {
                ...v,
                dataType: rawDataType,
                identifier: rawDataType,
                logicName: rawDataType,
                address: monitor.address != null ? monitor.address : v.address,
                latestValue: monitor.latestValue != null ? monitor.latestValue : v.latestValue,
                readAndWrite: monitor.readAndWrite != null ? monitor.readAndWrite : v.readAndWrite,
                remark: monitor.remark != null ? monitor.remark : v.remark,
                unit: monitor.unit != null ? monitor.unit : v.unit,
                regexSn: monitor.regexSn != null ? monitor.regexSn : v.regexSn,
                regexFunction: monitor.regexFunction != null ? monitor.regexFunction : v.regexFunction,
                deviceId: monitor.deviceId || v.deviceId,
                sxDeviceId: monitor.deviceId || v.sxDeviceId,
                pointId: monitor.id || v.pointId
            };
        }
        return v;
    });

    this._cachedDeviceId = 'selected_tab_cache';
    this._cachedAllMonitors = enrichedList;

    this._filterAndRenderLocalData();
};

// =============================================
// 本地过滤与渲染
// =============================================
TrendChartConfigDialog.prototype._filterAndRenderLocalData = function () {
    this._showLoading(false);
    const allData = this._cachedAllMonitors || [];
    const searchValue = (this.queryParams.searchValue || '').trim().toLowerCase();
    const searchField = this.queryParams.searchField || 'keyword';

    let filtered = allData;
    if (searchValue) {
        filtered = allData.filter(function (item) {
            const idVal = (item.id != null ? item.id + '' : '').toLowerCase();
            const nameVal = (item.name || '').toLowerCase();
            const addressVal = (item.address != null ? item.address + '' : '').toLowerCase();
            const remarkVal = (item.remark || '').toLowerCase();
            const regexSnVal = (item.regexSn || '').toLowerCase();
            const regexFunctionVal = (item.regexFunction || '').toLowerCase();
            const logicNameVal = (item.identifier || item.logicName || '').toLowerCase();

            switch (searchField) {
                case 'id':
                    return idVal.indexOf(searchValue) !== -1;
                case 'name':
                    return nameVal.indexOf(searchValue) !== -1;
                case 'address':
                    return addressVal.indexOf(searchValue) !== -1;
                case 'remark':
                    return remarkVal.indexOf(searchValue) !== -1;
                case 'regexSn':
                    return regexSnVal.indexOf(searchValue) !== -1;
                case 'regexFunction':
                    return regexFunctionVal.indexOf(searchValue) !== -1;
                case 'keyword':
                default:
                    return idVal.indexOf(searchValue) !== -1 ||
                           nameVal.indexOf(searchValue) !== -1 ||
                           logicNameVal.indexOf(searchValue) !== -1 ||
                           addressVal.indexOf(searchValue) !== -1 ||
                           remarkVal.indexOf(searchValue) !== -1 ||
                           regexSnVal.indexOf(searchValue) !== -1 ||
                           regexFunctionVal.indexOf(searchValue) !== -1;
            }
        });
    }

    const total = filtered.length;
    const pageSize = this.queryParams.pageSize || 10;
    const maxPage = Math.ceil(total / pageSize) || 1;
    
    if (this.queryParams.page > maxPage) {
        this.queryParams.page = maxPage;
    }
    if (this.queryParams.page < 1) {
        this.queryParams.page = 1;
    }

    const startIndex = (this.queryParams.page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    
    this.monitorList = filtered.slice(startIndex, endIndex);
    this.total = total;

    this._renderTable();
    this._renderPagination();
};
