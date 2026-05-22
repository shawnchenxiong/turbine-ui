/* eslint-disable */
import { mxUtils, mxEvent, mxResources } from "../../core/mxgraph";
import BaseDialog from "./BaseDialog";
import api from "../utils/api.js";
import localforage from "../utils/localforage";

/**
 * 控制面板选择弹窗 (Control Panel Selection Dialog)
 * 
 * 加载策略（与侧边栏「已存控制面板」完全对齐）：
 *   1. 优先读取 Sidebar.controlPanelCache（内存缓存）
 *   2. 其次读取 localforage cpStore（IndexedDB 持久缓存）
 *   3. 两者都没有时才请求后端 API
 *   4. 点击「刷新」按钮时清除缓存后重新从后端加载
 */

// 与 ControlPanelExpands.js 中使用相同的 localforage 实例名称
var cpStore = localforage.createInstance({ name: 'rc_cp_cache' });

function ControlPanelSelectDialog(editorUi, config = {}) {
    BaseDialog.call(this, editorUi);
    this.config = config;
    this.allPanels = { project: [], global: [] };
    this.displayList = [];
    this.currentTab = 'project';
    this.searchTerm = '';
    this.init();
    this.loadData();
}

mxUtils.extend(ControlPanelSelectDialog, BaseDialog);

ControlPanelSelectDialog.prototype.init = function () {
    const contentHeight = (this.config.height || 680) - 100;
    const div = this.createTag('div');
    div.style.cssText = `width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; font-family: "Microsoft YaHei", sans-serif;`;

    div.innerHTML = `
        <div class="rcui-layer-title" style="background: #1890ff; color: #fff; padding: 0 20px; height: 50px; line-height: 50px; cursor: move; flex-shrink: 0;">
            ${mxResources.get('select') || '选择'}控制面板
        </div>
        <div style="padding: 15px; flex: 1; display: flex; flex-direction: column; background: #f0f2f5; overflow: hidden;">
            <!-- Tab Switcher -->
            <div style="display: flex; margin-bottom: 15px; background: #fff; border-radius: 4px; padding: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); flex-shrink: 0;">
                <div class="tab-item active" data-tab="project" style="flex: 1; text-align: center; padding: 8px; cursor: pointer; border-radius: 4px; transition: all 0.3s; font-weight: bold;">本项目控制面板 [本]</div>
                <div class="tab-item" data-tab="global" style="flex: 1; text-align: center; padding: 8px; cursor: pointer; border-radius: 4px; transition: all 0.3s;">全局控制面板 [全]</div>
            </div>
            
            <!-- Search Bar -->
            <div style="display: flex; margin-bottom: 15px; flex-shrink: 0;">
                <div class="rcui-transfer-search" style="flex: 1; margin-right: 10px; border: 1px solid #d9d9d9; border-radius: 4px; background: #fff; display: flex; align-items: center; padding: 0 10px;">
                    <i class="rcui-icon rcui-icon-search" style="color: #bfbfbf;"></i>
                    <input type="text" class="search-input" placeholder="输入名称搜索..." style="border: none; outline: none; padding: 8px; flex: 1; font-size: 14px;">
                </div>
                <div class="rcui-btn rcui-btn-blue refresh-btn" style="width: 80px; height: 34px; line-height: 34px; text-align: center; border-radius: 4px;">刷新</div>
            </div>

            <!-- List Container -->
            <div class="list-container" style="flex: 1; background: #fff; border-radius: 4px; overflow-y: auto; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
                <div class="loading-state" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; padding: 40px;">
                    <div class="spinner" style="width: 30px; height: 30px; border: 3px solid #f3f3f3; border-top: 3px solid #1890ff; border-radius: 50%; animation: spin 1s linear infinite;"></div>
                    <div style="margin-top: 10px; color: #999;">正在加载数据...</div>
                </div>
                <div class="panels-list" style="display: none;"></div>
                <div class="empty-state" style="display: none; flex-direction: column; align-items: center; justify-content: center; height: 100%; padding: 40px; color: #999;">
                    <img src="${mxUtils.staticImg('/rcscada/icon_empty.svg')}" style="width: 64px; margin-bottom: 15px; opacity: 0.5;">
                    <div>未找到任何相关面板</div>
                </div>
            </div>
        </div>
        <div class="rcui-layer-setwin" style="position: absolute; top: 15px; right: 15px;">
            <span class="rcui-icon rcui-icon-close rcui-layer-close" style="color: #fff; cursor: pointer; font-size: 18px;"></span>
        </div>

        <style>
            .tab-item.active { background: #1890ff !important; color: #fff !important; }
            .tab-item:not(.active):hover { background: #e6f7ff; color: #1890ff; }
            .panel-row { display: flex; align-items: center; padding: 12px 16px; border-bottom: 1px solid #f0f0f0; cursor: pointer; transition: all 0.2s; }
            .panel-row:hover { background: #fafafa; border-left: 3px solid #1890ff; padding-left: 13px; }
            .panel-row:last-child { border-bottom: none; }
            .panel-name { flex: 1; font-size: 14px; color: #333; }
            .panel-meta { font-size: 12px; color: #999; margin-left: 10px; }
            .select-tag { padding: 2px 8px; border-radius: 2px; font-size: 12px; border: 1px solid #d9d9d9; opacity: 0; transition: opacity 0.2s; }
            .panel-row:hover .select-tag { opacity: 1; border-color: #1890ff; color: #1890ff; }
            @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        </style>
    `;

    this.container.appendChild(div);

    // Bind Events
    this.searchInput = div.querySelector('.search-input');
    this.listPanel = div.querySelector('.panels-list');
    this.loadingPanel = div.querySelector('.loading-state');
    this.emptyPanel = div.querySelector('.empty-state');

    // Tab switching
    div.querySelectorAll('.tab-item').forEach(item => {
        mxEvent.addListener(item, 'click', mxUtils.bind(this, function () {
            div.querySelectorAll('.tab-item').forEach(el => el.classList.remove('active'));
            item.classList.add('active');
            this.currentTab = item.getAttribute('data-tab');
            this.updateDisplayList();
        }));
    });

    // Search
    mxEvent.addListener(this.searchInput, 'input', mxUtils.bind(this, function () {
        this.searchTerm = this.searchInput.value.toLowerCase().trim();
        this.updateDisplayList();
    }));

    // 刷新按钮：清除缓存后强制从后端重新加载（与侧边栏刷新按钮行为一致）
    mxEvent.addListener(div.querySelector('.refresh-btn'), 'click', mxUtils.bind(this, function () {
        this._clearCacheAndReload();
    }));

    // Close
    mxEvent.addListener(div.querySelector('.rcui-layer-close'), 'click', mxUtils.bind(this, function () {
        this.editorUi.hideDialog();
    }));

    // List selection (event delegation)
    mxEvent.addListener(this.listPanel, 'click', mxUtils.bind(this, function (evt) {
        const row = evt.target.closest('.panel-row');
        if (row) {
            const id = row.getAttribute('data-id');
            const panel = this.displayList.find(p => p.id === id);
            if (panel) {
                this.editorUi.hideDialog();
                if (this.config.sureFn) {
                    this.config.sureFn(panel);
                }
            }
        }
    }));
};

/**
 * 获取 scadaId 和 cacheKey（与侧边栏逻辑完全一致）
 */
ControlPanelSelectDialog.prototype._getScadaIdAndCacheKey = function () {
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
        if (typeof URLSearchParams !== 'undefined') {
            var sp = new URLSearchParams(window.location.search);
            if (sp.has(name)) return sp.get(name);
        }
        return null;
    };

    var scadaId = getQueryParam('scadaId') || getQueryParam('id') || getQueryParam('deviceId');
    // Fallback to GLOBAL_CONFIG
    if (!scadaId && this.editorUi && this.editorUi.GLOBAL_CONFIG && this.editorUi.GLOBAL_CONFIG.device) {
        scadaId = this.editorUi.GLOBAL_CONFIG.device.id || this.editorUi.GLOBAL_CONFIG.device.deviceId;
    }
    var cacheKey = scadaId || '_global';
    return { scadaId: scadaId, cacheKey: cacheKey };
};

/**
 * 加载数据 —— 对齐侧边栏的三级缓存策略
 * 
 * 优先级：内存缓存 → IndexedDB 缓存 → 后端 API
 */
ControlPanelSelectDialog.prototype.loadData = function () {
    this.loadingPanel.style.display = 'flex';
    this.listPanel.style.display = 'none';
    this.emptyPanel.style.display = 'none';

    var self = this;
    var info = this._getScadaIdAndCacheKey();
    var scadaId = info.scadaId;
    var cacheKey = info.cacheKey;

    // ── 第一优先级：侧边栏的内存缓存 ──
    var sidebar = this.editorUi.sidebar;
    if (sidebar && sidebar.controlPanelCache && Array.isArray(sidebar.controlPanelCache) && sidebar.controlPanelCache.length > 0) {
        self._applyPanelData(sidebar.controlPanelCache, scadaId);
        return;
    }

    // ── 第二优先级：localforage 持久化缓存（IndexedDB）──
    cpStore.getItem(cacheKey).then(function (cachedData) {
        if (cachedData && Array.isArray(cachedData) && cachedData.length > 0) {
            // 过滤掉自定义组件类型的面板（与侧边栏一致）
            var filtered = cachedData.filter(function (p) {
                return !p.content || p.content.indexOf('type="customComponent"') === -1;
            });
            self._applyPanelData(filtered, scadaId);
            // 同步写回内存缓存，供后续使用
            if (sidebar) {
                sidebar.controlPanelCache = filtered;
            }
        } else {
            // ── 第三优先级：从后端 API 加载 ──
            self._fetchFromAPI(scadaId, cacheKey);
        }
    }).catch(function () {
        self._fetchFromAPI(scadaId, cacheKey);
    });
};

/**
 * 从后端 API 加载面板列表（与侧边栏 fetchFromAPI 逻辑一致）
 */
ControlPanelSelectDialog.prototype._fetchFromAPI = function (scadaId, cacheKey) {
    var self = this;
    var sidebar = this.editorUi.sidebar;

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
            // 过滤掉自定义组件类型
            list = list.filter(function (p) {
                return !p.content || p.content.indexOf('type="customComponent"') === -1;
            });
            return list.map(function (p) {
                p.source = typeSource;
                p.id = String(p.id);
                return p;
            });
        }).catch(function () {
            return [];
        });
    };

    var loadProject = scadaId ? fetchRemoteList(scadaId, 'project') : Promise.resolve([]);
    var loadGlobal = fetchRemoteList('', 'global');

    Promise.all([loadProject, loadGlobal]).then(function (results) {
        var allPanels = (results[0] || []).concat((results[1] || []));

        // 写入两级缓存（与侧边栏行为完全一致）
        if (sidebar) {
            sidebar.controlPanelCache = allPanels;
        }
        cpStore.setItem(cacheKey, allPanels).catch(function () {});

        self._applyPanelData(allPanels, scadaId);
    });
};

/**
 * 将面板数据应用到 UI 中（分类 + 渲染）
 */
ControlPanelSelectDialog.prototype._applyPanelData = function (panels, scadaId) {
    var projectList = [];
    var globalList = [];
    var idSet = new Set();

    // 正则检测辅助函数 —— 无论数据来源如何，始终重新计算 isRegex 标记
    var detectIsRegex = function (p) {
        var content = p.content || '';
        return content.includes('ctrlPanelType=regex') ||
            content.includes('ctrlPanelType="regex"') ||
            content.includes('ctrlPanelType=&quot;regex&quot;') ||
            /regexFunction=([^;"\\s&>]+)/.test(content) ||
            /regexFunction="([^"]+)"/.test(content) ||
            /regexField=([^;"\\s&>]+)/.test(content) ||
            /regexField="([^"]+)"/.test(content) ||
            /regexSn=([^;"\\s&>]+)/.test(content) ||
            /regexSn="([^"]+)"/.test(content);
    };

    panels.forEach(function (p) {
        // 无论缓存中是否已有 isRegex 标记，始终重新检测
        var isRegex = detectIsRegex(p);

        // 如果已经有 source 标记（来自侧边栏缓存），直接按 source 分类
        if (p.source === 'project') {
            if (!idSet.has(p.id)) {
                idSet.add(p.id);
                projectList.push({ ...p, isRegex: !!isRegex });
            }
            return;
        }
        if (p.source === 'global') {
            if (!idSet.has(p.id)) {
                idSet.add(p.id);
                globalList.push({ ...p, isRegex: !!isRegex });
            }
            return;
        }

        // 未标记 source 的数据（兼容旧的缓存格式），按 scadaId 判断
        var isCurrentProject = scadaId && (p.scadaId === scadaId || p.scadaId === Number(scadaId));
        var isGlobal = !p.scadaId || String(p.scadaId).trim() === '' || p.scadaId === 'null';

        if (!idSet.has(p.id)) {
            if (isCurrentProject) {
                idSet.add(p.id);
                projectList.push({ ...p, source: 'project', id: String(p.id), isRegex: !!isRegex });
            } else if (isGlobal) {
                idSet.add(p.id);
                globalList.push({ ...p, source: 'global', id: String(p.id), isRegex: !!isRegex });
            }
        }
    });

    this.allPanels.project = projectList;
    this.allPanels.global = globalList;
    this.loadingPanel.style.display = 'none';
    this.updateDisplayList();
};

/**
 * 清除缓存并强制从后端重新加载（与侧边栏刷新按钮行为一致）
 */
ControlPanelSelectDialog.prototype._clearCacheAndReload = function () {
    var sidebar = this.editorUi.sidebar;
    // 清空内存缓存
    if (sidebar) {
        sidebar.controlPanelCache = null;
    }
    // 清空 IndexedDB 持久缓存
    cpStore.clear().catch(function () {});

    // 重新从后端加载
    var info = this._getScadaIdAndCacheKey();
    this.loadingPanel.style.display = 'flex';
    this.listPanel.style.display = 'none';
    this.emptyPanel.style.display = 'none';
    this._fetchFromAPI(info.scadaId, info.cacheKey);
};

ControlPanelSelectDialog.prototype.updateDisplayList = function () {
    const list = this.allPanels[this.currentTab] || [];
    this.displayList = list.filter(p => p.name.toLowerCase().includes(this.searchTerm));

    if (this.displayList.length === 0) {
        this.listPanel.style.display = 'none';
        this.emptyPanel.style.display = 'flex';
    } else {
        this.emptyPanel.style.display = 'none';
        this.listPanel.innerHTML = '';
        this.displayList.forEach(panel => {
            const row = document.createElement('div');
            row.className = 'panel-row';
            row.setAttribute('data-id', panel.id);

            const nameSpan = document.createElement('span');
            nameSpan.className = 'panel-name';
            nameSpan.innerText = panel.name;

            const metaSpan = document.createElement('span');
            metaSpan.className = 'panel-meta';
            metaSpan.innerText = panel.source === 'project' ? '项目' : '全局';

            if (panel.isRegex) {
                const regexTag = document.createElement('span');
                regexTag.innerText = '[正则]';
                regexTag.style.cssText = 'color: #ff4d4f; font-size: 12px; margin-left: 5px; font-weight: bold; border: 1px solid #ff4d4f; padding: 0 4px; border-radius: 2px;';
                metaSpan.appendChild(regexTag);
            }

            const tag = document.createElement('span');
            tag.className = 'select-tag';
            tag.innerText = '选择';

            row.appendChild(nameSpan);
            row.appendChild(metaSpan);
            row.appendChild(tag);
            this.listPanel.appendChild(row);
        });
        this.listPanel.style.display = 'block';
    }
};

export default ControlPanelSelectDialog;
