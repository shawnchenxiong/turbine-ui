/* eslint-disable*/

/**
 * 趋势图多选点位配置对话框
 *
 * 功能：从后端 API 直接加载所有设备的监控点位，支持设备下拉筛选、综合搜索，
 *       支持多选，并可为每个选中的点位配置显示名称、颜色、粗细、线型。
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
    const defaultColors = ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#fc8452', '#9a60b4', '#ea7ccc'];
    
    initialSelectedKeys.forEach((key, idx) => {
        let cfg = initialCfg[key] || {};
        this.trendState[key] = {
            checked: true,
            varName: cfg.displayName || key, // 初始如果没有varName暂且用displayName或key顶替
            displayName: cfg.displayName || '',
            color: cfg.color || defaultColors[idx % defaultColors.length],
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

    this.init();
}

mxUtils.extend(TrendChartConfigDialog, BaseDialog);

TrendChartConfigDialog.prototype.init = function () {
    const w = this.config.width || 1000;
    const h = this.config.height || 680;
    const title = this.config.title || '配置趋势图监控变量';

    let div = this.createTag('div');
    div.style.cssText = `width:100%;height:100%;font-family:'Microsoft YaHei',sans-serif;font-size:13px;`;
    div.innerHTML = `
    <div class="rcui-layer rcui-layer-dialog" style="display:flex;flex-direction:column;height:100%;overflow:hidden;background:#fff;border-radius:4px;">
        <div class="rcui-layer-title" style="font-size:15px;font-weight:600;padding:15px 20px;border-bottom:1px solid #ebeef5;display:flex;justify-content:space-between;align-items:center;">
            <span>${title}</span>
            <span class="cv-close-btn" style="cursor:pointer;color:#909399;font-size:20px;line-height:1;">&times;</span>
        </div>
        <div style="display:flex;flex-direction:column;flex:1;min-height:0;padding:15px 20px 0;">
            <!-- ====== 查询工具栏 ====== -->
            <div class="cv-toolbar" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                <label style="font-size:12px;color:#606266;">设备</label>
                <select class="cv-device-select" style="height:30px;min-width:160px;border:1px solid #dcdfe6;border-radius:4px;padding:0 8px;font-size:12px;color:#606266;background:#fff;outline:none;">
                    <option value="">加载中...</option>
                </select>
                <select class="cv-search-field-select" style="margin-left:6px;height:30px;min-width:100px;border:1px solid #dcdfe6;border-radius:4px;padding:0 8px;font-size:12px;color:#606266;background:#fff;outline:none;">
                    <option value="keyword">综合搜索</option>
                    <option value="name">节点名称</option>
                    <option value="id">ID</option>
                    <option value="address">地址</option>
                    <option value="remark">数据备注</option>
                    <option value="regexSn">正则SN</option>
                    <option value="regexFunction">正则功能</option>
                </select>
                <input class="cv-search-value-input" type="text" placeholder="请输入查询内容" style="height:30px;width:180px;border:1px solid #dcdfe6;border-radius:4px;padding:0 8px;font-size:12px;color:#606266;outline:none;margin-left:6px;">
                <div class="cv-query-btn rcui-btn rcui-btn-sm" style="background:#1890ff;color:#fff;border:none;height:30px;line-height:30px;padding:0 16px;border-radius:4px;cursor:pointer;font-size:12px;white-space:nowrap;">🔍 查询</div>
                <div class="cv-reset-btn rcui-btn rcui-btn-sm" style="background:#fff;color:#606266;border:1px solid #dcdfe6;height:30px;line-height:30px;padding:0 12px;border-radius:4px;cursor:pointer;font-size:12px;white-space:nowrap;">重置</div>
            </div>

            <!-- ====== 数据表格 ====== -->
            <div style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;border:1px solid #ebeef5;border-radius:4px;">
                <div class="cv-table-header" style="display:flex;background:#fafafa;border-bottom:2px solid #ebeef5;font-weight:600;color:#303133;font-size:12px;flex-shrink:0;">
                    <span style="width:40px;text-align:center;padding:10px 4px;">选择</span>
                    <span style="width:70px;text-align:center;padding:10px 4px;">ID</span>
                    <span style="flex:1.2;text-align:center;padding:10px 4px;">设备名称</span>
                    <span style="flex:1.2;text-align:center;padding:10px 4px;">节点名称</span>
                    <span style="width:120px;text-align:center;padding:10px 4px;">显示名称</span>
                    <span style="width:60px;text-align:center;padding:10px 4px;">颜色</span>
                    <span style="width:70px;text-align:center;padding:10px 4px;">粗细</span>
                    <span style="width:80px;text-align:center;padding:10px 4px;">线型</span>
                </div>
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

            <!-- ====== 分页栏 ====== -->
            <div class="cv-pagination" style="display:flex;align-items:center;justify-content:flex-end;padding:10px 0;gap:8px;flex-shrink:0;font-size:12px;color:#606266;">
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
    this.tableBody = div.querySelector('.cv-table-body');
    this.rowsContainer = div.querySelector('.cv-rows');
    this.loadingEl = div.querySelector('.cv-loading');
    this.emptyEl = div.querySelector('.cv-empty');
    this.totalEl = div.querySelector('.cv-total');
    this.pageSizeSelect = div.querySelector('.cv-pagesize');
    this.pageNumsContainer = div.querySelector('.cv-page-nums');
    this.pageJumpInput = div.querySelector('.cv-page-jump');
    
    // ====== 绑定事件 ======
    this._bindEvents(div);

    // ====== 加载初始数据 ======
    this._loadDeviceList();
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
            if (res.code === 200 && Array.isArray(res.result)) {
                self.deviceNameList = res.result;
                self.deviceSelect.innerHTML = '';
                const fragment = document.createDocumentFragment();
                let firstRealDeviceId = '';
                
                self.deviceNameList.forEach(function (item) {
                    const key = item.key != null ? item.key + '' : (item.id || '');
                    const title = item.title || item.name || '';
                    
                    if (key === '' || key === '-1' || title === '全部' || title === '全部设备') {
                        return; 
                    }

                    const opt = document.createElement('option');
                    opt.value = key;
                    opt.textContent = title;
                    fragment.appendChild(opt);
                    
                    if (!firstRealDeviceId) {
                        firstRealDeviceId = key;
                    }
                });
                self.deviceSelect.appendChild(fragment);

                if (firstRealDeviceId) {
                    self.deviceSelect.value = firstRealDeviceId;
                    self.queryParams.deviceId = firstRealDeviceId;
                    console.log('[趋势图点位筛选器] 自动选中设备:', firstRealDeviceId);
                }
            }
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
    if (!api || !api.getMonitorList) {
        console.warn('api.getMonitorList not found');
        return;
    }

    this._showLoading(true);
    this._syncQueryFromInputs();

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
// 渲染表格
// =============================================
TrendChartConfigDialog.prototype._renderTable = function () {
    this.rowsContainer.innerHTML = '';
    if (this.monitorList.length === 0) {
        this.emptyEl.style.display = 'block';
        return;
    }
    this.emptyEl.style.display = 'none';

    const defaultColors = ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#fc8452', '#9a60b4', '#ea7ccc'];
    const fragment = document.createDocumentFragment();
    
    for (let i = 0; i < this.monitorList.length; i++) {
        const m = this.monitorList[i];
        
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

        const pointId = pointKey;
        
        // Ensure state exists if checked previously, or create default
        let st = this.trendState[pointId];
        if (!st) {
            let existingKeys = Object.keys(this.trendState);
            st = {
                checked: false,
                varName: m.name || '',
                displayName: m.name || '',
                color: defaultColors[existingKeys.length % defaultColors.length],
                width: 2,
                lineStyle: 'solid'
            };
            this.trendState[pointId] = st;
        } else {
            // Update varName just in case
            st.varName = m.name || '';
        }

        let deviceName = m.deviceName || '';
        if (!deviceName && this.deviceNameList && m.deviceId) {
            let dev = this.deviceNameList.find(d => (d.key != null ? String(d.key) : String(d.id)) === String(m.deviceId));
            if (dev) deviceName = dev.title || dev.name || '';
        }
        let displayDeviceName = deviceName || m.deviceId || '-';

        const row = document.createElement('div');
        row.className = 'cv-table-row';
        row.setAttribute('data-id', pointId);
        row.style.cssText = `display:flex;align-items:center;border-bottom:1px solid #ebeef5;font-size:12px;color:#606266;transition:background .15s;background:${st.checked ? '#e6f7ff' : 'transparent'}; `;

        row.onmouseenter = function () { if (!st.checked) this.style.background = '#f5f7fa'; };
        row.onmouseleave = function () { if (!st.checked) this.style.background = 'transparent'; };

        // 宽度选择器HTML
        let widthOptions = '';
        [1,2,3,4,5].forEach(v => {
            widthOptions += `<option value="${v}" ${st.width == v ? 'selected' : ''}>${v}px</option>`;
        });
        
        // 线型选择器HTML
        let styleOptions = '';
        [{v:'solid',l:'实线 ──'},{v:'dashed',l:'虚线 - -'},{v:'dotted',l:'点线 ···'}].forEach(opt => {
            styleOptions += `<option value="${opt.v}" ${st.lineStyle === opt.v ? 'selected' : ''}>${opt.l}</option>`;
        });

        row.innerHTML = `
            <span style="width:40px;text-align:center;padding:10px 4px;">
                <input type="checkbox" class="tc-checkbox" style="cursor:pointer;" ${st.checked ? 'checked' : ''} />
            </span>
            <span style="width:70px;text-align:center;padding:10px 4px;color:#909399;">${m.id || '-'}</span>
            <span style="flex:1.2;text-align:center;padding:10px 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${displayDeviceName}">${displayDeviceName}</span>
            <span style="flex:1.2;text-align:center;padding:10px 4px;color:#1890ff;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${m.name || ''}">${m.name || '-'}</span>
            <span style="width:120px;text-align:center;padding:6px 4px;">
                <input type="text" class="tc-displayname" value="${st.displayName}" style="width:100%;height:24px;border:1px solid #dcdfe6;border-radius:3px;padding:0 4px;font-size:11px;outline:none;" />
            </span>
            <span style="width:60px;text-align:center;padding:6px 4px;">
                <input type="color" class="tc-color" value="${st.color}" style="width:40px;height:24px;border:1px solid #dcdfe6;border-radius:3px;cursor:pointer;padding:0;" />
            </span>
            <span style="width:70px;text-align:center;padding:6px 4px;">
                <select class="tc-width" style="width:100%;height:24px;border:1px solid #dcdfe6;border-radius:3px;font-size:11px;outline:none;">
                    ${widthOptions}
                </select>
            </span>
            <span style="width:80px;text-align:center;padding:6px 4px;">
                <select class="tc-linestyle" style="width:100%;height:24px;border:1px solid #dcdfe6;border-radius:3px;font-size:11px;outline:none;">
                    ${styleOptions}
                </select>
            </span>
        `;
        
        fragment.appendChild(row);
    }
    this.rowsContainer.appendChild(fragment);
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
        self.deviceSelect.value = '';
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

    // 3. 表格内输入事件（复选框、显示名称、颜色、粗细、线型）
    mxEvent.addListener(this.rowsContainer, 'change', function (evt) {
        let target = mxEvent.getSource(evt);
        let row = target.closest('.cv-table-row');
        if (!row) return;

        let id = row.getAttribute('data-id');
        let st = self.trendState[id];
        if (!st) return;

        if (target.classList.contains('tc-checkbox')) {
            st.checked = target.checked;
            row.style.background = st.checked ? '#e6f7ff' : 'transparent';
        } else if (target.classList.contains('tc-width')) {
            st.width = parseInt(target.value);
        } else if (target.classList.contains('tc-linestyle')) {
            st.lineStyle = target.value;
        }
    });

    mxEvent.addListener(this.rowsContainer, 'input', function (evt) {
        let target = mxEvent.getSource(evt);
        let row = target.closest('.cv-table-row');
        if (!row) return;

        let id = row.getAttribute('data-id');
        let st = self.trendState[id];
        if (!st) return;

        if (target.classList.contains('tc-displayname')) {
            st.displayName = target.value;
        } else if (target.classList.contains('tc-color')) {
            st.color = target.value;
        }
    });

    // 点击行即可选中
    mxEvent.addListener(this.rowsContainer, 'click', function (evt) {
        let target = mxEvent.getSource(evt);
        // 如果点击的是输入框等元素，不触发行选择
        if (['INPUT', 'SELECT', 'OPTION'].includes(target.tagName)) return;
        
        let row = target.closest('.cv-table-row');
        if (!row) return;

        let cb = row.querySelector('.tc-checkbox');
        if (cb) {
            cb.checked = !cb.checked;
            // 手动触发 change
            let event = document.createEvent('HTMLEvents');
            event.initEvent('change', true, false);
            cb.dispatchEvent(event);
        }
    });

    // 4. 分页事件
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

TrendChartConfigDialog.prototype.close = function () {
    this.editorUi.hideDialog(true, false);
};

TrendChartConfigDialog.prototype.confirm = function () {
    let selectedKeys = [];
    let newCfg = {};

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
        }
    });

    if (this.onConfirm) {
        this.onConfirm(selectedKeys, newCfg);
    }
    this.close();
};
