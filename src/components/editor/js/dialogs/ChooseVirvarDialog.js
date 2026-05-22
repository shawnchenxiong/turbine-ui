/* eslint-disable*/

/**
 * 点位筛选器对话框 - 重构版
 * 
 * 功能：从后端 API 直接加载所有设备的监控点位，以表格+分页形式展示，
 *       支持设备下拉筛选、节点名称搜索、读/写筛选，用户选择后自动
 *       创建虚拟变量并绑定到组件。
 * 
 * UI 参考：三峡项目 Device.vue 节点信息页面
 * API：/device/getMonitorList (与三峡项目共享相同后端)
 */

import {mxUtils, mxEvent} from "../../core/mxgraph";
import BaseDialog from "./BaseDialog";
import api from "../utils/api.js";
import EditMonitorDialog from "./EditMonitorDialog";
import { rcDeviceJumpUrl } from "../../constant.js";

export default ChooseVirvarDialog;

function ChooseVirvarDialog(editorUi, config = {}) {
    BaseDialog.call(this, editorUi);
    this.config = config;

    // ============ 分页与查询状态 ============
    this.queryParams = {
        deviceId: '',       // 设备ID筛选
        searchField: 'keyword', // 搜索字段 (keyword, name, id, etc.)
        searchValue: '',    // 搜索内容
        page: 1,
        pageSize: 10,
    };
    this.total = 0;
    this.monitorList = [];       // 当前页数据
    this.deviceNameList = [];    // 设备下拉列表
    this.loading = false;
    this.currentTab = 'all';     // 'all' 或 'selected'
    this.selectedDeviceId = '';  // 选中的设备ID（用于自定义搜索下拉框）
    this._hasAutoNavigated = false; // 标记"选择虚拟变量"页是否已自动定位
    this._hasSelectedTabNavigated = false; // 标记"已绑定变量"页是否已自动定位

    // 本地缓存，用于解决后端 API 缺失检索/过滤功能的问题。
    // 在相同设备下，获取一次全量点位后在前端进行极速检索过滤与分页，保证过滤检索功能 100% 正常工作。
    this._cachedDeviceId = null;
    this._cachedAllMonitors = null;
    this._deviceMonitorsCache = null; // 缓存各个设备ID的全部点位详情列表，用于“已选择”分页还原字段

    // ============ 表格列宽配置与本地缓存 ============
    const defaultCols = [
        { key: 'id', title: 'ID', width: 45 },
        { key: 'deviceName', title: '设备名称', width: 80 },
        { key: 'name', title: '节点名称', width: 100 },
        { key: 'logicName', title: '逻辑名称', width: 70 },
        { key: 'address', title: '地址', width: 50 },
        { key: 'latestValue', title: '最新值', width: 50 },
        { key: 'readAndWrite', title: '读/写', width: 50 },
        { key: 'remark', title: '数据备注', width: 70 },
        { key: 'unit', title: '单位', width: 35 },
        { key: 'regexSn', title: '正则SN', width: 70 },
        { key: 'regexFunction', title: '正则功能', width: 70 },
        { key: 'actions', title: '操作', width: 110 }
    ];
    const cachedWidths = localStorage.getItem('cv_col_widths');
    this.colWidths = cachedWidths ? JSON.parse(cachedWidths) : {};
    this.columns = defaultCols.map(col => ({
        ...col,
        width: this.colWidths[col.key] || col.width
    }));

    this.init();
}

mxUtils.extend(ChooseVirvarDialog, BaseDialog);

// =============================================
// 初始化 UI
// =============================================
ChooseVirvarDialog.prototype.init = function () {
    const w = this.config.width || 960;
    const h = this.config.height || 680;
    const title = this.config.title || '选择绑定点位';

    let div = this.createTag('div');
    div.style.cssText = `width:100%;height:100%;font-family:'Microsoft YaHei',sans-serif;font-size:13px;`;
    div.innerHTML = `
    <div class="rcui-layer rcui-layer-dialog" style="display:flex;flex-direction:column;height:100%;overflow:hidden;">
        <div class="rcui-layer-title" style="font-size:15px;font-weight:600;padding:0 20px;">${title}</div>
        <div style="display:flex;flex-direction:column;flex:1;min-height:0;padding:12px 16px 0;">
            <!-- ====== 选项卡菜单 ====== -->
            <div class="cv-tabs" style="display:flex;border-bottom:1px solid #ebeef5;margin-bottom:12px;gap:24px;flex-shrink:0;">
                <div class="cv-tab-item" data-tab="all" style="font-size:14px;font-weight:600;color:#1890ff;border-bottom:2px solid #1890ff;padding:8px 4px;cursor:pointer;user-select:none;transition:all 0.2s;">选择虚拟变量</div>
                <div class="cv-tab-item" data-tab="selected" style="font-size:14px;font-weight:500;color:#606266;border-bottom:2px solid transparent;padding:8px 4px;cursor:pointer;user-select:none;transition:all 0.2s;">已绑定变量</div>
            </div>

            <!-- ====== 查询工具栏 ====== -->
            <div class="cv-toolbar" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                <div class="cv-device-wrapper" style="display:flex;align-items:center;gap:4px;">
                    <label style="font-size:12px;color:#606266;">设备</label>
                    <div class="cv-device-select-container" style="position:relative;display:inline-block;width:180px;z-index:2100;">
                        <input type="text" class="cv-device-input" placeholder="输入或选择设备" style="height:30px;width:100%;box-sizing:border-box;border:1px solid #dcdfe6;border-radius:4px;padding:0 24px 0 8px;font-size:12px;color:#606266;background:#fff;outline:none;" />
                        <span class="cv-device-arrow" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);font-size:10px;color:#c0c4cc;pointer-events:none;cursor:pointer;">▼</span>
                        <div class="cv-device-dropdown" style="display:none;position:absolute;left:0;top:32px;width:100%;max-height:220px;overflow-y:auto;background:#fff;border:1px solid #e4e7ed;box-shadow:0 2px 12px 0 rgba(0,0,0,.1);border-radius:4px;z-index:2100;padding:4px 0;box-sizing:border-box;">
                            <div style="padding:6px 12px;font-size:12px;color:#909399;">加载中...</div>
                        </div>
                    </div>
                </div>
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
            <!-- cv-table-container: 纵向 flex 容器，撑满剩余空间，overflow hidden 防止内容溢出 -->
            <div class="cv-table-container" style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;border:1px solid #ebeef5;border-radius:4px;background:#fff;">
                <!-- cv-table-hscroll: 水平滚动层，包裹表头和表体，使二者同步横向滚动 -->
                <div class="cv-table-hscroll" style="flex:1;min-height:0;overflow-x:auto;overflow-y:hidden;display:flex;flex-direction:column;">
                    <!-- cv-table-inner: 最小宽度撑开，使内容宽度驱动水平滚动条 -->
                    <div class="cv-table-inner" style="display:flex;flex-direction:column;flex:1;min-height:0;min-width:max-content;">
                        <div class="cv-table-header" style="display:flex;flex-shrink:0;background:#fafafa;border-bottom:2px solid #ebeef5;font-weight:600;color:#303133;font-size:12px;">
                        </div>
                        <div class="cv-table-body" style="flex:1;overflow-y:auto;overflow-x:hidden;min-height:0;position:relative;">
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
        <div class="rcui-layer-setwin">
            <span class="rcui-icon rcui-icon-close rcui-layer-close rcui-layer-close1"></span>
        </div>
    </div>`;

    this.container.appendChild(div);

    // 缓存 DOM 引用
    this.deviceInput = div.querySelector('.cv-device-input');
    this.deviceDropdown = div.querySelector('.cv-device-dropdown');
    this.deviceArrow = div.querySelector('.cv-device-arrow');
    this.deviceWrapper = div.querySelector('.cv-device-wrapper');
    this.deviceSelectContainer = div.querySelector('.cv-device-select-container');
    this.searchFieldSelect = div.querySelector('.cv-search-field-select');
    this.searchValueInput = div.querySelector('.cv-search-value-input');
    this.headerContainer = div.querySelector('.cv-table-header');
    this.tableBody = div.querySelector('.cv-table-body');
    this.rowsContainer = div.querySelector('.cv-rows');
    this.loadingEl = div.querySelector('.cv-loading');
    this.emptyEl = div.querySelector('.cv-empty');
    this.totalEl = div.querySelector('.cv-total');
    this.pageSizeSelect = div.querySelector('.cv-pagesize');
    this.pageNumsContainer = div.querySelector('.cv-page-nums');
    this.pageJumpInput = div.querySelector('.cv-page-jump');

    // ====== 初始化表头与列宽拖拽 ======
    this._renderHeaders();

    // ====== 绑定事件 ======
    this._bindEvents(div);

    // ====== 加载初始数据 ======
    this._loadDeviceList();
    // 取消这行：让设备列表加载完再自动调 _loadMonitorList，避免在无设备ID时请求两次
    // this._loadMonitorList();
};

// =============================================
// 事件绑定
// =============================================
ChooseVirvarDialog.prototype._bindEvents = function (div) {
    const self = this;

    // 选项卡切换事件
    const tabs = div.querySelectorAll('.cv-tab-item');
    const activeTabStyle = 'font-size:14px;font-weight:600;color:#1890ff;border-bottom:2px solid #1890ff;padding:8px 4px;cursor:pointer;user-select:none;transition:all 0.2s;';
    const inactiveTabStyle = 'font-size:14px;font-weight:500;color:#606266;border-bottom:2px solid transparent;padding:8px 4px;cursor:pointer;user-select:none;transition:all 0.2s;';

    tabs.forEach(tab => {
        mxEvent.addListener(tab, 'click', function () {
            const activeTab = tab.getAttribute('data-tab');
            if (self.currentTab === activeTab) return;
            
            self.currentTab = activeTab;
            
            // 更新 tab 样式
            tabs.forEach(t => {
                if (t.getAttribute('data-tab') === activeTab) {
                    t.style.cssText = activeTabStyle;
                } else {
                    t.style.cssText = inactiveTabStyle;
                }
            });
            
            // 隐藏/显示设备下拉包装容器
            if (activeTab === 'selected') {
                if (self.deviceWrapper) self.deviceWrapper.style.display = 'none';
            } else {
                if (self.deviceWrapper) self.deviceWrapper.style.display = 'flex';
            }
            
            // 重置页码和清空输入，方便重新检索
            self.queryParams.page = 1;
            self.searchValueInput.value = '';
            self.queryParams.searchValue = '';
            
            // 加载并渲染数据
            self._loadMonitorList();
        });
    });

    // 下拉面板的显示与隐藏逻辑
    mxEvent.addListener(self.deviceInput, 'focus', function () {
        self.deviceDropdown.style.display = 'block';
        // 展开时默认展示所有可选项
        const opts = self.deviceDropdown.querySelectorAll('.cv-device-opt');
        opts.forEach(opt => opt.style.display = 'block');
    });

    mxEvent.addListener(self.deviceInput, 'input', function () {
        const val = self.deviceInput.value.trim().toLowerCase();
        self.deviceDropdown.style.display = 'block';
        
        const opts = self.deviceDropdown.querySelectorAll('.cv-device-opt');
        let matchedOpt = null;
        opts.forEach(opt => {
            const text = opt.textContent.toLowerCase();
            if (text.indexOf(val) !== -1) {
                opt.style.display = 'block';
                if (text === val) {
                    matchedOpt = opt;
                }
            } else {
                opt.style.display = 'none';
            }
        });

        // 实时匹配到的完全吻合项直接赋 ID
        if (matchedOpt) {
            self.selectedDeviceId = matchedOpt.getAttribute('data-value');
        }
    });

    // 点击三角箭头，若已显示则隐藏，若隐藏则显示
    mxEvent.addListener(self.deviceArrow, 'click', function (e) {
        e.stopPropagation();
        const isShown = self.deviceDropdown.style.display === 'block';
        self.deviceDropdown.style.display = isShown ? 'none' : 'block';
        if (!isShown) {
            self.deviceInput.focus();
        }
    });

    // 点击外部区域收起并做偏值自动纠正
    const documentClickHandler = function (e) {
        if (!e.target.closest('.cv-device-select-container')) {
            self.deviceDropdown.style.display = 'none';
            
            const val = self.deviceInput.value.trim();
            const opts = self.deviceDropdown.querySelectorAll('.cv-device-opt');
            let found = null;
            opts.forEach(opt => {
                if (opt.textContent === val) {
                    found = opt;
                }
            });
            
            if (found) {
                const key = found.getAttribute('data-value');
                if (self.selectedDeviceId !== key) {
                    self._selectDeviceOption(key, found.textContent);
                }
            } else {
                if (val === '') {
                    if (self.selectedDeviceId !== '') {
                        self._selectDeviceOption('', '全部');
                    }
                } else {
                    // 还原为当前实际选中项的文字
                    let lastTitle = '全部';
                    opts.forEach(opt => {
                        if (opt.getAttribute('data-value') === self.selectedDeviceId) {
                            lastTitle = opt.textContent;
                        }
                    });
                    self.deviceInput.value = lastTitle === '全部' ? '' : lastTitle;
                }
            }
        }
    };
    document.addEventListener('click', documentClickHandler);
    
    // 销毁时清理监听器
    self.closeCallbacks = self.closeCallbacks || [];
    self.closeCallbacks.push(function () {
        document.removeEventListener('click', documentClickHandler);
    });

    // 查询按钮
    mxEvent.addListener(div.querySelector('.cv-query-btn'), 'click', function () {
        self.queryParams.page = 1;
        self._syncQueryFromInputs();
        self._loadMonitorList();
    });

    // 重置按钮
    mxEvent.addListener(div.querySelector('.cv-reset-btn'), 'click', function () {
        if (self.currentTab === 'selected') {
            self.searchFieldSelect.value = 'keyword';
            self.searchValueInput.value = '';
            self.queryParams = { deviceId: 'selected_tab_cache', searchField: 'keyword', searchValue: '', page: 1, pageSize: self.queryParams.pageSize };
        } else {
            self._selectDeviceOption('', '全部');
            self.searchFieldSelect.value = 'keyword';
            self.searchValueInput.value = '';
            self.queryParams = { deviceId: '', searchField: 'keyword', searchValue: '', page: 1, pageSize: self.queryParams.pageSize };
            // 重置时清空本地过滤缓存，以便下一次重新拉取最新数据
            self._cachedDeviceId = null;
            self._cachedAllMonitors = null;
        }
        self._loadMonitorList();
    });

    // 回车搜索
    mxEvent.addListener(self.searchValueInput, 'keyup', function (evt) {
        if (evt.keyCode === 13) {
            self.queryParams.page = 1;
            self._syncQueryFromInputs();
            self._loadMonitorList();
        }
    });

    // 分页大小切换
    mxEvent.addListener(self.pageSizeSelect, 'change', function () {
        self.queryParams.pageSize = parseInt(this.value);
        // 切换每页条数后，重新定位到已绑定变量所在页
        self._locateBoundVariable();
    });

    // 上一页
    mxEvent.addListener(div.querySelector('.cv-page-prev'), 'click', function () {
        if (self.queryParams.page > 1) {
            self.queryParams.page--;
            self._loadMonitorList();
        }
    });

    // 下一页
    mxEvent.addListener(div.querySelector('.cv-page-next'), 'click', function () {
        const maxPage = Math.ceil(self.total / self.queryParams.pageSize) || 1;
        if (self.queryParams.page < maxPage) {
            self.queryParams.page++;
            self._loadMonitorList();
        }
    });

    // 页码跳转
    mxEvent.addListener(self.pageJumpInput, 'keyup', function (evt) {
        if (evt.keyCode === 13) {
            const maxPage = Math.ceil(self.total / self.queryParams.pageSize) || 1;
            let p = parseInt(this.value);
            if (isNaN(p) || p < 1) p = 1;
            if (p > maxPage) p = maxPage;
            self.queryParams.page = p;
            this.value = '';
            self._loadMonitorList();
        }
    });

    // 表格行点击事件委托（选择按钮 + 跳转按钮）
    mxEvent.addListener(self.rowsContainer, 'click', mxUtils.bind(this, function (evt) {
        let target = mxEvent.getSource(evt);
        
        // 1. 处理选择按钮
        let selectBtn = target.closest('.cv-select-btn');
        if (selectBtn) {
            let rowIdx = parseInt(selectBtn.getAttribute('data-idx'));
            let monitor = this.monitorList[rowIdx];
            if (monitor) {
                this._onSelectMonitor(monitor);
            }
            return;
        }

        // 2. 修改节点按钮
        let editBtn = target.closest('.cv-edit-node-btn');
        if (editBtn) {
            let rowIdx = parseInt(editBtn.getAttribute('data-idx'));
            let monitor = self.monitorList[rowIdx];
            if (monitor) {
                let editDialog = new EditMonitorDialog(self.editorUi, monitor, function() {
                    self._cachedDeviceId = null;
                    self._cachedAllMonitors = null;
                    self._deviceMonitorsCache = null;
                    self._loadMonitorList();
                });
                self.editorUi.showDialog(editDialog.container, 600, 680, true, true);
            }
            return;
        }

        // 3. 处理设备名称点击 → 跳转到外部设备节点信息页
        var jumpBtn = target.closest('.cv-jump-device-btn');
        if (jumpBtn) {
            var dataDeviceId = jumpBtn.getAttribute('data-device-id') || '';
            var dataPointId = jumpBtn.getAttribute('data-point-id') || '';

            if (dataDeviceId) {
                var jeecgBaseUrl = rcDeviceJumpUrl || '';
                if (!jeecgBaseUrl) {
                    try {
                        if (window.opener && window.opener.location && window.opener.location.origin) {
                            jeecgBaseUrl = window.opener.location.origin;
                        }
                    } catch (err) {}
                }
                if (!jeecgBaseUrl) {
                    jeecgBaseUrl = window.location.origin;
                }
                var targetUrl = jeecgBaseUrl + '/#/program/Device?action=editDevice&deviceId=' + dataDeviceId;
                if (dataPointId) targetUrl += '&pointId=' + dataPointId;
                window.open(targetUrl, '_blank');
            }
            return;
        }
    }));

    // 关闭按钮
    mxEvent.addListener(div.querySelector('.rcui-layer-close'), 'click', mxUtils.bind(this, function () {
        this.editorUi.hideDialog(true, false);
        if (this.config.cancelFn) this.config.cancelFn();
    }));

    // ESC 关闭
    this._escHandler = mxUtils.bind(this, function (evt) {
        if (evt.keyCode === 27) {
            this.editorUi.hideDialog(true, false);
            if (this.config.cancelFn) this.config.cancelFn();
            document.removeEventListener('keydown', this._escHandler);
        }
    });
    document.addEventListener('keydown', this._escHandler);
};

// =============================================
// 从输入控件同步查询参数
// =============================================
ChooseVirvarDialog.prototype._syncQueryFromInputs = function () {
    this.queryParams.deviceId = this.currentTab === 'selected' ? 'selected_tab_cache' : (this.selectedDeviceId || '');
    this.queryParams.searchField = this.searchFieldSelect.value;
    this.queryParams.searchValue = this.searchValueInput.value.trim();
};

// =============================================
// 加载设备下拉列表
// =============================================
ChooseVirvarDialog.prototype._loadDeviceList = function () {
    api.getDeviceNameList().then(mxUtils.bind(this, function (res) {
        console.log('[点位筛选器] 设备列表返回:', res);
        if (res.code === 200 && Array.isArray(res.result)) {
            this.deviceNameList = res.result;
            
            // 清空下拉框，重新填充
            this.deviceDropdown.innerHTML = '';
            
            const options = [{ key: '', title: '全部' }];
            this.deviceNameList.forEach(function (item) {
                const key = item.key != null ? item.key + '' : (item.id || '');
                const title = item.title || item.name || '';
                
                // 跳过“全部”选项，后端必须传具体设备ID
                if (key === '' || key === '-1' || title === '全部' || title === '全部设备') {
                    return; 
                }
                options.push({ key: key, title: title });
            });

            // 动态生成下拉项
            const self = this;
            options.forEach(function (opt) {
                const optDiv = document.createElement('div');
                optDiv.className = 'cv-device-opt';
                optDiv.textContent = opt.title;
                optDiv.setAttribute('data-value', opt.key);
                optDiv.style.cssText = 'padding:6px 12px;font-size:12px;color:#606266;cursor:pointer;transition:background .15s;user-select:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
                
                optDiv.onmouseenter = function() { this.style.background = '#f5f7fa'; };
                optDiv.onmouseleave = function() { this.style.background = ''; };
                
                optDiv.onclick = function() {
                    self._selectDeviceOption(opt.key, opt.title);
                };
                self.deviceDropdown.appendChild(optDiv);
            });

            // 初始自动选中“全部”并加载数据
            this._selectDeviceOption('', '全部');
        } else {
            this._selectDeviceOption('', '全部');
        }
    })).catch(function (e) {
        console.error('[点位筛选器] 加载设备列表失败:', e);
    });
};

// =============================================
// 加载监控点位列表（分页）
// =============================================
ChooseVirvarDialog.prototype._loadMonitorList = function () {
    this._showLoading(true);
    // 同步UI到查询参数
    this._syncQueryFromInputs();

    if (this.currentTab === 'selected') {
        const boundList = this._getBoundVariables();
        
        // 查找所有需要加载详情的设备 ID
        const deviceIds = [];
        boundList.forEach(v => {
            if (v.deviceId && deviceIds.indexOf(String(v.deviceId)) === -1) {
                deviceIds.push(String(v.deviceId));
            }
        });

        // 过滤掉已经缓存在本地的设备
        if (!this._deviceMonitorsCache) {
            this._deviceMonitorsCache = {};
        }
        const pendingDeviceIds = deviceIds.filter(id => !this._deviceMonitorsCache[id]);

        if (pendingDeviceIds.length === 0) {
            // 所有设备详情已缓存，直接进行渲染
            this._renderSelectedTabWithCache(boundList);
        } else {
            // 并行加载所有未缓存设备的点位列表
            const promises = pendingDeviceIds.map(id => {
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
                    console.error('[已选择分页] 加载设备点位详情失败, deviceId:', id, err);
                });
            });

            Promise.all(promises).then(mxUtils.bind(this, function () {
                this._renderSelectedTabWithCache(boundList);
            })).catch(mxUtils.bind(this, function (err) {
                console.error('[已选择分页] 并行加载点位详情出错:', err);
                this._renderSelectedTabWithCache(boundList);
            }));
        }
        return;
    }

    const deviceId = this.queryParams.deviceId || '';
    const params = {
        // 后端分页参数：page 从 1 开始，为 0 时返回全量数据；pageSize 为 0 时返回全量数据
        page: this.queryParams.page,
        pageSize: this.queryParams.pageSize
    };

    if (deviceId && deviceId !== '-1') {
        params.deviceId = deviceId;
    }

    const searchValue = (this.queryParams.searchValue || '').trim();
    if (searchValue) {
        const searchField = this.queryParams.searchField || 'keyword';
        // 映射前端字段至后端 API 参数
        if (searchField === 'keyword') {
            params.keyword = searchValue;
        } else if (searchField === 'id') {
            params.id = searchValue;
        } else if (searchField === 'name') {
            params.monitorName = searchValue;
        } else if (searchField === 'logicName') {
            params.logicName = searchValue;
        } else if (searchField === 'address') {
            params.address = searchValue;
        } else if (searchField === 'remark') {
            params.remark = searchValue;
        } else if (searchField === 'regexSn') {
            params.regexSn = searchValue;
        } else if (searchField === 'regexFunction') {
            params.regexFunction = searchValue;
        }
    }

    console.log('[点位筛选器] 从后端请求分页数据, params:', params);

    api.getMonitorList(params).then(mxUtils.bind(this, function (res) {
        this._showLoading(false);
        
        let records = [];
        let total = 0;
        
        console.log('[点位筛选器] 后端返回原始数据:', res);
        
        // 后端实际返回格式：{ code: 200, data: Array(N), total: 806, message: '' }
        // data 是当前页的记录数组，total 是顶层的总记录数
        if (Array.isArray(res.data)) {
            records = res.data;
        } else if (res.result && Array.isArray(res.result.records)) {
            records = res.result.records;
        } else if (res.result && Array.isArray(res.result)) {
            records = res.result;
        }
        
        // total 优先从顶层 res.total 读取，其次尝试 res.result.total，最后降级为 records.length
        if (res.total !== undefined && res.total !== null) {
            total = Number(res.total);
        } else if (res.result && res.result.total !== undefined) {
            total = Number(res.result.total);
        } else {
            total = records.length;
        }
        
        console.log('[点位筛选器] 解析结果: records.length=', records.length, 'total=', total);
        
        this.monitorList = records;
        this.total = total;

        this._renderTable();
        this._renderPagination();

        // 首次加载完成后，自动跳转到已绑定变量所在页
        if (!this._hasAutoNavigated && this.config.currentValue) {
            this._autoNavigateToCurrentValue();
        }
    })).catch(mxUtils.bind(this, function (e) {
        this._showLoading(false);
        console.error('[点位筛选器] 从后端加载分页点位失败:', e);
        this.monitorList = [];
        this.total = 0;
        this._renderTable();
        this._renderPagination();
    }));
};

// =============================================
// 本地检索过滤与分页数据渲染（解决后端搜索字段失效问题）
// =============================================
ChooseVirvarDialog.prototype._filterAndRenderLocalData = function () {
    this._showLoading(false);
    const allData = this._cachedAllMonitors || [];
    const searchValue = (this.queryParams.searchValue || '').trim().toLowerCase();
    const searchField = this.queryParams.searchField || 'keyword';

    // 1. 根据搜索关键字进行本地多维字段检索
    let filtered = allData;
    if (searchValue) {
        filtered = allData.filter(function (item) {
            // 安全进行字段值提取与小写转换
            const idVal = (item.id != null ? item.id + '' : '').toLowerCase();
            const nameVal = (item.name || '').toLowerCase();
            const addressVal = (item.address != null ? item.address + '' : '').toLowerCase();
            const remarkVal = (item.remark || '').toLowerCase();
            const regexSnVal = (item.regexSn || '').toLowerCase();
            const regexFunctionVal = (item.regexFunction || '').toLowerCase();
            // 兼容逻辑名称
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
                    // 综合搜索：支持 ID、节点名称、逻辑名称、地址、备注、正则SN、正则功能的全方位匹配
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

    // 2. 本地分页逻辑计算
    const total = filtered.length;
    const pageSize = this.queryParams.pageSize || 10;
    const maxPage = Math.ceil(total / pageSize) || 1;
    
    // 边界安全校验与修正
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

    // 3. 渲染视图
    this._renderTable();
    this._renderPagination();
};

// =============================================
// 渲染表格
// =============================================
ChooseVirvarDialog.prototype._renderTable = function () {
    this.rowsContainer.innerHTML = '';
    if (this.monitorList.length === 0) {
        this.emptyEl.style.display = 'block';
        return;
    }
    this.emptyEl.style.display = 'none';

    // 当前已绑定的变量ID（用于高亮）
    const currentValue = this.config.currentValue || '';
    const tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < this.monitorList.length; i++) {
        const m = this.monitorList[i];
        
        let isSelected = false;
        if (currentValue) {
            if (currentValue === m.id + '' || currentValue === m.dwkey || (m._varId && currentValue === m._varId + '')) {
                isSelected = true;
            } else {
                // currentValue 可能是模板变量索引（如 "2"），查找该模板变量映射的监控点位
                var sysVar = tempRcVarList[parseInt(currentValue)];
                if (sysVar && ((sysVar.pointId && String(sysVar.pointId) === String(m.id)) || (sysVar.id && String(sysVar.id) === String(m.id)) || (sysVar.dwkey && m.dwkey && sysVar.dwkey === m.dwkey))) {
                    isSelected = true;
                }
            }
        }

        const rwText = m.readAndWrite === 0 || m.readAndWrite === '0' ? '读&写' : '只读';
        const rwColor = m.readAndWrite === 0 || m.readAndWrite === '0' ? '#e6a23c' : '#909399';

        const row = document.createElement('div');
        row.style.cssText = `display:flex;align-items:center;min-width:100%;box-sizing:border-box;border-bottom:1px solid #ebeef5;font-size:12px;color:#606266;transition:background .15s;cursor:default;${isSelected ? 'background:#e6f7ff;' : ''}`;

        // 悬停效果
        row.onmouseenter = function () { if (!isSelected) this.style.background = '#f5f7fa'; };
        row.onmouseleave = function () { if (!isSelected) this.style.background = ''; };

        let latestVal = m.latestValue === null || m.latestValue === undefined || m.latestValue === '' ? '-' : m.latestValue;
        if(latestVal === 'true') latestVal = '1';
        if(latestVal === 'false') latestVal = '0';

        // 查找设备名称
        let deviceName = m.deviceName || '';
        if (!deviceName && this.deviceNameList && m.deviceId) {
            let dev = this.deviceNameList.find(function(d) { 
                return (d.key != null ? String(d.key) : String(d.id)) === String(m.deviceId); 
            });
            if (dev) deviceName = dev.title || dev.name || '';
        }
        let displayDeviceName = deviceName || m.deviceId || '-';

        const self = this;
        const colStyle = function (idx) {
            const col = self.columns[idx];
            let borderStyle = idx < self.columns.length - 1 ? 'border-right: 1px solid #ebeef5;' : '';
            let flexStyle = idx === self.columns.length - 1 
                ? `flex:1 1 0%; min-width:${col.width}px;` 
                : `width:${col.width}px; flex:0 0 ${col.width}px;`;
            return `${flexStyle} text-align:center; padding:10px 4px; box-sizing:border-box; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:inline-block; vertical-align:middle; ${borderStyle}`;
        };

        row.innerHTML = `
            <span class="cv-col-0" style="${colStyle(0)} color:#909399;">${m.id || '-'}</span>
            <span class="cv-col-1" style="${colStyle(1)}" title="点击跳转至该设备节点信息页: ${displayDeviceName}">
                <a href="javascript:void(0);" class="cv-jump-device-btn" data-device-id="${m.deviceId || ''}" data-point-id="${m.id || ''}" style="color:#52c41a;text-decoration:underline;cursor:pointer;">${displayDeviceName}</a>
            </span>
            <span class="cv-col-2" style="${colStyle(2)} color:#1890ff;font-weight:500;" title="${m.name || ''}">${m.name || '-'}</span>
            <span class="cv-col-3" style="${colStyle(3)}" title="${m.dataType || ''}">${m.dataType || '-'}</span>
            <span class="cv-col-4" style="${colStyle(4)}">${m.address || '-'}</span>
            <span class="cv-col-5" style="${colStyle(5)} font-weight:bold;color:#ff5722;">${latestVal}</span>
            <span class="cv-col-6" style="${colStyle(6)} color:${rwColor};font-weight:500;">${rwText}</span>
            <span class="cv-col-7" style="${colStyle(7)}" title="${m.remark || ''}">${m.remark || '-'}</span>
            <span class="cv-col-8" style="${colStyle(8)}">${m.unit || '-'}</span>
            <span class="cv-col-9" style="${colStyle(9)}" title="${m.regexSn || ''}">${m.regexSn || '-'}</span>
            <span class="cv-col-10" style="${colStyle(10)}" title="${m.regexFunction || ''}">${m.regexFunction || '-'}</span>
            <span class="cv-col-11" style="${colStyle(11)} display:inline-flex;justify-content:center;gap:6px;vertical-align:middle;">
                <div class="cv-select-btn" data-idx="${i}" style="padding:4px 10px;border-radius:4px;cursor:pointer;font-size:12px;font-weight:500;${isSelected ? 'background:#52c41a;color:#fff;' : 'background:#1890ff;color:#fff;'}">${isSelected ? '✓ 已绑' : '选择'}</div>
                <div class="cv-edit-node-btn" data-idx="${i}" data-device-id="${m.deviceId || ''}" data-point-id="${m.id || ''}" style="padding:4px 10px;border-radius:4px;cursor:pointer;font-size:12px;font-weight:500;background:#faad14;color:#fff;">修改</div>
            </span>`;
        fragment.appendChild(row);

        // 记录选中行以便渲染后滚动到可见位置
        if (isSelected) {
            self._selectedRowEl = row;
        }
    }
    this.rowsContainer.appendChild(fragment);

    // 自动滚动到选中行
    if (this._selectedRowEl) {
        try {
            this._selectedRowEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch (e) { /* ignore */ }
        this._selectedRowEl = null;
    }
};

// =============================================
// 渲染分页
// =============================================
ChooseVirvarDialog.prototype._renderPagination = function () {
    const total = this.total;
    const pageSize = this.queryParams.pageSize;
    const currentPage = this.queryParams.page;
    const maxPage = Math.ceil(total / pageSize) || 1;

    this.totalEl.textContent = `共 ${total} 条`;
    this.pageNumsContainer.innerHTML = '';

    // 生成页码按钮（最多显示 7 个）
    let pages = [];
    if (maxPage <= 7) {
        for (let i = 1; i <= maxPage; i++) pages.push(i);
    } else {
        pages.push(1);
        let start = Math.max(2, currentPage - 2);
        let end = Math.min(maxPage - 1, currentPage + 2);
        if (start > 2) pages.push('...');
        for (let i = start; i <= end; i++) pages.push(i);
        if (end < maxPage - 1) pages.push('...');
        pages.push(maxPage);
    }

    const self = this;
    pages.forEach(function (p) {
        const btn = document.createElement('div');
        btn.textContent = p;
        if (p === currentPage) {
            btn.style.cssText = 'min-width:28px;height:28px;border-radius:4px;display:flex;align-items:center;justify-content:center;background:#1890ff;color:#fff;font-size:12px;font-weight:600;cursor:default;user-select:none;';
        } else if (p === '...') {
            btn.style.cssText = 'min-width:28px;height:28px;display:flex;align-items:center;justify-content:center;color:#909399;font-size:12px;user-select:none;';
        } else {
            btn.style.cssText = 'min-width:28px;height:28px;border:1px solid #dcdfe6;border-radius:4px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:12px;user-select:none;';
            btn.onmouseenter = function () { this.style.borderColor = '#1890ff'; this.style.color = '#1890ff'; };
            btn.onmouseleave = function () { this.style.borderColor = '#dcdfe6'; this.style.color = ''; };
            mxEvent.addListener(btn, 'click', function () {
                self.queryParams.page = p;
                self._loadMonitorList();
            });
        }
        self.pageNumsContainer.appendChild(btn);
    });
};

// =============================================
// 选择监控点位 → 生成虚拟变量 → 回调
// =============================================
ChooseVirvarDialog.prototype._onSelectMonitor = function (monitor) {
    // 1. 优先尝试从全局模板配置中的变量列表 (rcVariableList) 匹配该点位，获取正确的 dwkey 和模板索引 ID
    var tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];
    var pointKey = '';
    var matchedIndex = -1;
    for (var i = 0; i < tempRcVarList.length; i++) {
        var v = tempRcVarList[i];
        if (!v) continue;
        
        // 匹配策略：
        // - v.pointId: 来自 virvarJson 中已保存变量的 pointId 字段（指向监控点位 DB ID）
        // - v.id: 来自原始模板 rcVariableList，就是监控点位 DB ID（不是数组索引）
        // - v.dwkey: 点位 key，用于 MQTT 数据匹配
        var matched = false;
        if (v.pointId && String(v.pointId) === String(monitor.id)) {
            matched = true;
        } else if (v.id && String(v.id) === String(monitor.id)) {
            matched = true;
        } else if (v.dwkey && monitor.dwkey && v.dwkey === monitor.dwkey) {
            matched = true;
        }
        
        if (matched) {
            matchedIndex = i;
            if (v.dwkey) {
                pointKey = v.dwkey;
            }
            console.log('[点位筛选器] 模板变量匹配成功: templateIndex=', i, 'v.pointId=', v.pointId, 'v.dwkey=', v.dwkey, 'monitor.id=', monitor.id);
            break;
        }
    }

    // 2. 降级方案：从 monitor 对象本身的属性中提取 key
    if (!pointKey) {
        pointKey = monitor.pointKey || monitor.dwkey || monitor.key || monitor.dataKey || '';
        if (typeof pointKey === 'string' && (pointKey.trim() === '' || pointKey === '-')) {
            pointKey = '';
        }
    }
    // 3. 终极兜底：使用点位自增 ID 作为 key (不再基于 dataType 和 address 合成，因为这与 MQTT 报文通常使用的点位 ID Key 不符)
    if (!pointKey) {
        pointKey = String(monitor.id);
    }

    // 确定虚拟变量 ID：若是模板内的系统变量，必须使用其模板索引字符串作为变量 ID（如 "2"），以契合 legacy mapping 逻辑；否则使用 monitor.id 作为 ID
    var virvarId = monitor.id + '';
    if (matchedIndex !== -1) {
        virvarId = String(matchedIndex);
    }

    // 将后端监控点位转为虚拟变量格式，保留 dwkey 和 points 以便运行时数据接收匹配
    const virvar = {
        id: virvarId,
        name: monitor.name || '',
        pointId: monitor.id,
        sxDeviceId: monitor.deviceId,
        dwkey: pointKey,
        address: monitor.address || '',
        valueType: 0,
        defaultValue: '',
        points: [pointKey],
        sys: true,
        customFunc: `const params = arguments[0];\nconst defaultValue = arguments[1];\nif(!params || params.length <= 0) return defaultValue;\nreturn params[0];`,
        // 保存完整元数据字段以供“已选择”分页展示
        dataType: monitor.dataType || monitor.identifier || monitor.logicName || '-',
        identifier: monitor.dataType || monitor.identifier || monitor.logicName || '-',
        logicName: monitor.dataType || monitor.identifier || monitor.logicName || '-',
        latestValue: monitor.latestValue != null ? monitor.latestValue : '-',
        readAndWrite: monitor.readAndWrite != null ? monitor.readAndWrite : 0,
        remark: monitor.remark || '',
        unit: monitor.unit || '',
        regexSn: monitor.regexSn || '',
        regexFunction: monitor.regexFunction || '',
    };

    // 自动保存到 virvarJson
    if (this.editorUi.autoSaveVirvarIfNeeded) {
        this.editorUi.autoSaveVirvarIfNeeded(virvar);
    }

    // 关闭对话框
    if (this._escHandler) document.removeEventListener('keydown', this._escHandler);
    this.editorUi.hideDialog(true, false);

    // 触发选择回调
    if (this.config.sureFn) {
        this.config.sureFn(null, this, virvar);
    }
};

// =============================================
// 加载状态控制
// =============================================
ChooseVirvarDialog.prototype._showLoading = function (show) {
    this.loading = show;
    this.loadingEl.style.display = show ? 'block' : 'none';
    if (show) {
        this.emptyEl.style.display = 'none';
        this.rowsContainer.innerHTML = '';
    }
};

// =============================================
// 扫描画板获取当前项目中所有已绑定的变量并进行数据结构适配
// =============================================
ChooseVirvarDialog.prototype._getBoundVariables = function () {
    // 强制触发刷新以获取当前画板中最新的绑定状态
    if (this.editorUi && typeof this.editorUi.refreshHasUsedPointJson === 'function') {
        this.editorUi.refreshHasUsedPointJson();
    }
    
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
        // 优先在 tempRcVarList 中寻找原始点位以还原最完整的字段
        let orig = tempRcVarList.find(p => {
            return String(p.pointId || p.id) === String(v.pointId || v.id) || p.dwkey === v.dwkey;
        });

        // 合并数据：优先使用原始点位的字段，其次使用 v 中保存的字段，最后进行兜底
        const targetId = v.pointId || v.id || (orig && (orig.pointId || orig.id));
        const targetDeviceId = v.sxDeviceId || v.deviceId || (orig && (orig.sxDeviceId || orig.deviceId));
        const targetName = v.name || (orig && orig.name) || '';
        
        const rawDataType = (orig && (orig.dataType || orig.identifier || orig.logicName)) || v.dataType || v.identifier || v.logicName || '-';
        const targetAddress = (orig && orig.address) != null ? orig.address : (v.address != null ? v.address : '');
        const targetLatestValue = (orig && orig.latestValue) != null ? orig.latestValue : (v.latestValue != null ? v.latestValue : '-');
        const targetReadAndWrite = (orig && orig.readAndWrite) != null ? orig.readAndWrite : (v.readAndWrite != null ? v.readAndWrite : 0);
        const targetRemark = (orig && orig.remark) != null ? orig.remark : (v.remark != null ? v.remark : '');
        const targetUnit = (orig && orig.unit) != null ? orig.unit : (v.unit != null ? v.unit : '');
        const targetRegexSn = (orig && orig.regexSn) != null ? orig.regexSn : (v.regexSn != null ? v.regexSn : '');
        const targetRegexFunction = (orig && orig.regexFunction) != null ? orig.regexFunction : (v.regexFunction != null ? v.regexFunction : '');
        const targetDwkey = v.dwkey || (orig && orig.dwkey) || (v.points && v.points[0]) || '';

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

ChooseVirvarDialog.prototype._renderSelectedTabWithCache = function (boundList) {
    const self = this;
    const enrichedList = boundList.map(v => {
        const devCache = this._deviceMonitorsCache && this._deviceMonitorsCache[String(v.deviceId)];
        let monitor = null;
        if (devCache) {
            monitor = devCache.find(m => String(m.id) === String(v.id));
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
            };
        }
        return v;
    });

    this._cachedDeviceId = 'selected_tab_cache';
    this._cachedAllMonitors = enrichedList;

    // 定位到当前绑定变量在已绑定列表中的位置
    var currentValue = this.config.currentValue;
    if (currentValue && !this._hasSelectedTabNavigated) {
        this._hasSelectedTabNavigated = true;
        var tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];
        var pageSize = this.queryParams.pageSize || 10;
        var targetIdx = -1;

        for (var i = 0; i < enrichedList.length; i++) {
            var item = enrichedList[i];
            if (currentValue === item._varId + '' || currentValue === item.id + '' || currentValue === item.dwkey) {
                targetIdx = i;
                break;
            }
            // 通过模板变量索引映射：模板项的 id 就是 monitor DB ID
            var idx = parseInt(currentValue);
            if (!isNaN(idx) && idx >= 0 && idx < tempRcVarList.length) {
                var tv = tempRcVarList[idx];
                if (tv && ((tv.pointId && String(tv.pointId) === String(item.id)) || (tv.id && String(tv.id) === String(item.id)))) {
                    targetIdx = i;
                    break;
                }
            }
        }

        if (targetIdx !== -1) {
            this.queryParams.page = Math.floor(targetIdx / pageSize) + 1;
        }
    }

    this._filterAndRenderLocalData();
};

ChooseVirvarDialog.prototype._renderHeaders = function () {
    const self = this;
    this.headerContainer.innerHTML = '';
    
    this.columns.forEach((col, index) => {
        const span = document.createElement('span');
        span.className = `cv-col-${index}`;
        
        let borderStyle = index < this.columns.length - 1 ? 'border-right: 1px solid #ebeef5;' : '';
        let flexStyle = index === this.columns.length - 1 
            ? `flex:1 1 0%; min-width:${col.width}px;` 
            : `width:${col.width}px; flex:0 0 ${col.width}px;`;

        span.style.cssText = `position:relative; ${flexStyle} text-align:center; padding:10px 4px; box-sizing:border-box; user-select:none; font-weight:600; color:#303133; display:inline-block; vertical-align:middle; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; ${borderStyle}`;
        span.textContent = col.title;
        
        // 除了最后一列，添加拖拽手柄
        if (index < this.columns.length - 1) {
            const resizer = document.createElement('div');
            resizer.className = 'cv-resizer';
            resizer.setAttribute('data-col-idx', index);
            resizer.style.cssText = 'position:absolute; right:0; top:0; bottom:0; width:6px; cursor:col-resize; z-index:10; background:transparent; transition:background 0.15s;';
            
            resizer.onmouseenter = function() { this.style.background = '#1890ff'; };
            resizer.onmouseleave = function() { this.style.background = 'transparent'; };
            
            span.appendChild(resizer);
        }
        this.headerContainer.appendChild(span);
    });

    // 绑定拖拽事件
    mxEvent.addListener(this.headerContainer, 'mousedown', function(e) {
        const resizer = e.target.closest('.cv-resizer');
        if (!resizer) return;
        
        e.preventDefault();
        const colIdx = parseInt(resizer.getAttribute('data-col-idx'));
        const col = self.columns[colIdx];
        const startX = e.clientX;
        const startWidth = col.width;
        
        const mousemoveHandler = function(evt) {
            const deltaX = evt.clientX - startX;
            const newWidth = Math.max(30, startWidth + deltaX); // 最小宽度限制为 30px
            col.width = newWidth;
            
            // 缓存并保存到本地存储
            self.colWidths[col.key] = newWidth;
            localStorage.setItem('cv_col_widths', JSON.stringify(self.colWidths));
            
            // 实时更新 DOM 宽度以提供流畅体验
            self._updateColumnWidthsInDOM(colIdx, newWidth);
        };
        
        const mouseupHandler = function() {
            document.removeEventListener('mousemove', mousemoveHandler);
            document.removeEventListener('mouseup', mouseupHandler);
        };
        
        document.addEventListener('mousemove', mousemoveHandler);
        document.addEventListener('mouseup', mouseupHandler);
    });
};

ChooseVirvarDialog.prototype._updateColumnWidthsInDOM = function(colIdx, newWidth) {
    // 更新表头单元格
    const headerCell = this.headerContainer.querySelector(`.cv-col-${colIdx}`);
    if (headerCell) {
        headerCell.style.width = newWidth + 'px';
        headerCell.style.flex = `0 0 ${newWidth}px`;
    }
    
    // 更新所有数据行的对应列单元格
    const rowCells = this.rowsContainer.querySelectorAll(`.cv-col-${colIdx}`);
    rowCells.forEach(cell => {
        cell.style.width = newWidth + 'px';
        cell.style.flex = `0 0 ${newWidth}px`;
    });
};

// =============================================
// 自动跳转到已绑定变量所在页（对话框首次打开时触发）
// =============================================
ChooseVirvarDialog.prototype._autoNavigateToCurrentValue = function () {
    if (!this.config.currentValue || this._hasAutoNavigated) return;
    this._hasAutoNavigated = true;

    var currentValue = this.config.currentValue;
    var tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];

    // 检查当前页是否已经包含已绑定的变量（如果在第1页就不用跳转）
    for (var i = 0; i < this.monitorList.length; i++) {
        var m = this.monitorList[i];
        if (currentValue === m.id + '' || currentValue === m.dwkey) {
            return; // 已在当前页，无需跳转
        }
        var idx = parseInt(currentValue);
        if (!isNaN(idx) && idx >= 0 && idx < tempRcVarList.length) {
            var v = tempRcVarList[idx];
            if (v && ((v.pointId && String(v.pointId) === String(m.id)) || (v.id && String(v.id) === String(m.id)) || (v.dwkey && m.dwkey && v.dwkey === m.dwkey))) {
                return; // 已在当前页
            }
        }
    }

    // 从 tempRcVarList 或 virvarJson 中解析目标监控点位的 ID 和设备 ID
    var targetMonitorId = null;
    var targetDeviceId = null;
    var targetDwkey = null;

    // 尝试1：currentValue 可能是模板变量索引（如 "2"），模板项的 id 就是 monitor DB ID
    var vidx = parseInt(currentValue);
    if (!isNaN(vidx) && vidx >= 0 && vidx < tempRcVarList.length && tempRcVarList[vidx]) {
        var tv = tempRcVarList[vidx];
        targetMonitorId = tv.pointId || tv.id;
        targetDeviceId = tv.sxDeviceId || tv.deviceId;
        targetDwkey = tv.dwkey;
    }

    // 尝试2：从 virvarJson 中查找
    if (!targetMonitorId) {
        try {
            var virvarJsonStr = '';
            if (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.device) {
                virvarJsonStr = this.editorUi.GLOBAL_CONFIG.device.virvarJson || '';
            }
            if (virvarJsonStr) {
                var virvarList = JSON.parse(virvarJsonStr);
                for (var j = 0; j < virvarList.length; j++) {
                    if (virvarList[j] && String(virvarList[j].id) === String(currentValue)) {
                        targetMonitorId = virvarList[j].pointId;
                        targetDeviceId = virvarList[j].sxDeviceId || virvarList[j].deviceId;
                        targetDwkey = virvarList[j].dwkey;
                        break;
                    }
                }
            }
        } catch (e) {
            console.error('[点位筛选器] 解析 virvarJson 失败:', e);
        }
    }

    // 尝试3：currentValue 可能直接是 monitor ID
    if (!targetMonitorId && !targetDwkey) {
        targetMonitorId = currentValue;
    }

    console.log('[点位筛选器] 自动跳转到已绑定变量: currentValue=', currentValue, 'monitorId=', targetMonitorId, 'deviceId=', targetDeviceId);

    // 执行定位跳转
    this._navigateToPoint(targetDeviceId, targetMonitorId, targetDwkey);
};

// =============================================
// 跳转到指定设备的指定点位所在页（通用方法）
// 流程：切换设备 → 加载该设备全量数据（page=0）→ 查找目标点位位置 → 计算目标页码 → 加载目标页
// =============================================
ChooseVirvarDialog.prototype._navigateToPoint = function (deviceId, monitorId, dwkey) {
    var self = this;

    // 1. 如果指定了设备，切换设备下拉框（不自动触发 _loadMonitorList）
    if (deviceId) {
        var deviceName = '';
        if (this.deviceNameList) {
            for (var i = 0; i < this.deviceNameList.length; i++) {
                var dev = this.deviceNameList[i];
                var devKey = dev.key != null ? dev.key + '' : (dev.id || '');
                if (devKey === String(deviceId)) {
                    deviceName = dev.title || dev.name || '';
                    break;
                }
            }
        }
        this.selectedDeviceId = String(deviceId);
        this.deviceInput.value = deviceName || deviceId;
        this.deviceDropdown.style.display = 'none';
        this.queryParams.deviceId = String(deviceId);
    }

    // 2. 加载当前设备筛选下的全量数据（page=0 返回全量），用于查找目标点位的位置
    var params = { page: 0, pageSize: 0 };
    var curDeviceId = this.queryParams.deviceId || this.selectedDeviceId || '';
    if (curDeviceId && curDeviceId !== '-1' && curDeviceId !== '') {
        params.deviceId = curDeviceId;
    }

    this._showLoading(true);
    api.getMonitorList(params).then(mxUtils.bind(this, function (res) {
        var allRecords = Array.isArray(res.data) ? res.data : [];
        var position = -1;

        for (var i = 0; i < allRecords.length; i++) {
            var r = allRecords[i];
            if ((monitorId && String(r.id) === String(monitorId)) ||
                (dwkey && r.dwkey && r.dwkey === dwkey)) {
                position = i;
                break;
            }
        }

        if (position !== -1) {
            var targetPage = Math.floor(position / this.queryParams.pageSize) + 1;
            this.queryParams.page = targetPage;
            console.log('[点位筛选器] 定位到目标点位: position=', position, 'targetPage=', targetPage);
        } else {
            this.queryParams.page = 1;
            console.log('[点位筛选器] 未找到目标点位, 停留在第1页');
        }
        this._showLoading(false);
        this._loadMonitorList();
    })).catch(mxUtils.bind(this, function (e) {
        console.error('[点位筛选器] 定位加载失败:', e);
        this.queryParams.page = 1;
        this._showLoading(false);
        this._loadMonitorList();
    }));
};

ChooseVirvarDialog.prototype._selectDeviceOption = function (key, title) {
    this.selectedDeviceId = key;
    this.deviceInput.value = title === '未选择' ? '' : title;
    this.deviceDropdown.style.display = 'none';
    this.queryParams.deviceId = key;
    this.queryParams.page = 1;
    this._loadMonitorList();
};

// =============================================
// 解析当前绑定变量对应的 monitorId / deviceId / dwkey
// =============================================
ChooseVirvarDialog.prototype._resolveBoundTarget = function () {
    var currentValue = this.config.currentValue;
    if (!currentValue) return null;

    var tempRcVarList = (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.templete && this.editorUi.GLOBAL_CONFIG.templete.rcVariableList) || [];

    // 尝试1：currentValue 是模板变量索引（如 "2"），模板项的 id 就是 monitor DB ID
    var vidx = parseInt(currentValue);
    if (!isNaN(vidx) && vidx >= 0 && vidx < tempRcVarList.length && tempRcVarList[vidx]) {
        var tv = tempRcVarList[vidx];
        return {
            monitorId: tv.pointId || tv.id,
            deviceId: tv.sxDeviceId || tv.deviceId,
            dwkey: tv.dwkey
        };
    }

    // 尝试2：从 virvarJson 中查找
    try {
        var virvarJsonStr = '';
        if (this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.device) {
            virvarJsonStr = this.editorUi.GLOBAL_CONFIG.device.virvarJson || '';
        }
        if (virvarJsonStr) {
            var virvarList = JSON.parse(virvarJsonStr);
            for (var j = 0; j < virvarList.length; j++) {
                if (virvarList[j] && String(virvarList[j].id) === String(currentValue)) {
                    return {
                        monitorId: virvarList[j].pointId,
                        deviceId: virvarList[j].sxDeviceId || virvarList[j].deviceId,
                        dwkey: virvarList[j].dwkey
                    };
                }
            }
        }
    } catch (e) { /* ignore */ }

    // 尝试3：currentValue 可能直接是 monitor ID
    return { monitorId: currentValue, deviceId: null, dwkey: null };
};

// =============================================
// 切换每页条数等场景下重新定位到已绑定变量
// =============================================
ChooseVirvarDialog.prototype._locateBoundVariable = function () {
    var target = this._resolveBoundTarget();
    if (!target || !target.monitorId) {
        this.queryParams.page = 1;
        this._loadMonitorList();
        return;
    }
    this._navigateToPoint(target.deviceId, target.monitorId, target.dwkey);
};
