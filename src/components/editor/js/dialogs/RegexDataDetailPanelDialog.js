/* eslint-disable */
/**
 * @file RegexDataDetailPanelDialog.js
 * @description 正则数据详情 - 数据表单与数据面板模板匹配弹窗
 *   输入正则SN后点击确定，跳出所有满足这个正则SN的数据表单，和数据面板模板。
 *   直观区分已绑定/未绑定状态，并清晰展示每行绑定变量的 dwkey。
 *   升级宽屏 1200px 布局，优化表格各列宽度与无换行(white-space:nowrap)样式，信息显示全不截断。
 *
 * 功能特色：
 *   1. 接入 /device/findMonitorByRegex 后端接口，根据正则SN拉取匹配的数据表单（监控点位列表）。
 *   2. 双栏联动界面：左侧 330px，右侧 870px 宽屏拓展，彻底消除表单横向滚动条与文字截断。
 *   3. 绑定状态高对比度显示：绑定成功后高亮绿框与“✓ 已绑定” Badge 区分，未绑定显黄色“未绑定”标签。
 *   4. 显示变量 Key：在下拉选项及下方均醒目显示 `Key: t_AT_ATxxx` (dwkey) 键值信息。
 *   5. 全量同步 hasUsedPointJson 与 virvarJson，保存不丢选项，写入真实 name 与元数据。
 *   6. 完美融入工业深蓝 UI 风格，符合 Google 编程规范并自带详细中文注释。
 *
 * @author Google DeepMind - Antigravity Architectural Design
 */

import { mxUtils, mxEvent } from '../../core/mxgraph';
import api from '../utils/api';

export default RegexDataDetailPanelDialog;

/**
 * 构造函数
 * @param {object} app       - EditorUi / App 主实例
 * @param {object} cell      - 触发点击的 mxCell
 * @param {object} graph     - 所在 Graph 上下文
 */
function RegexDataDetailPanelDialog(app, cell, graph) {
    this.app = app;
    this.cell = cell;
    this.graph = graph || app.editor.graph;
}

/**
 * 从 virvarValueMap 中安全读取实时变量值（保留2位小数）
 * @param {string|number} virvarId - 虚拟变量 ID / 点位 ID
 * @returns {string} 格式化后的数值或 '--'
 */
RegexDataDetailPanelDialog.prototype._getVirvarValue = function (virvarId) {
    if (!virvarId) return '--';
    const map = this.app.virvarValueMap || {};
    const val = map[String(virvarId)];
    if (val === null || val === undefined) return '--';
    const num = parseFloat(val);
    if (!isNaN(num)) {
        return num.toFixed(2);
    }
    return String(val);
};

/**
 * 解析 Cell Style 中的 regexDataDetailPanelValues JSON 配置
 * @returns {object|null} 配置对象
 */
RegexDataDetailPanelDialog.prototype._parseConfig = function () {
    const style = this.graph.getCellStyle(this.cell);
    const raw = mxUtils.getValue(style, 'regexDataDetailPanelValues', '');
    if (!raw) return null;
    try {
        return JSON.parse(decodeURIComponent(raw));
    } catch (e) {
        console.error('[RegexDataDetailPanel] 解析 regexDataDetailPanelValues 失败', e);
        return null;
    }
};

/**
 * 将配置对象保存回 Cell Style 的 regexDataDetailPanelValues 并在 graph model 中持久化
 * @param {object} cfg - 待保存的配置对象
 */
RegexDataDetailPanelDialog.prototype._saveConfig = function (cfg) {
    if (!this.cell || !this.graph) return;
    try {
        const jsonStr = encodeURIComponent(JSON.stringify(cfg));
        this.graph.getModel().beginUpdate();
        try {
            this.graph.setCellStyles('regexDataDetailPanelValues', jsonStr, [this.cell]);
            if (cfg.regexSn) {
                this.graph.setCellStyles('regexField', cfg.regexSn, [this.cell]);
                this.graph.setCellStyles('rddRegexSn', cfg.regexSn, [this.cell]);
            }
            if (cfg.mainUnit !== undefined) {
                this.graph.setCellStyles('dataTitleUnit', cfg.mainUnit, [this.cell]);
            }
            if (cfg.mainInfoLabel) {
                this.graph.setCellStyles('dataTitle', cfg.mainInfoLabel, [this.cell]);
            }
        } finally {
            this.graph.getModel().endUpdate();
        }

        // 同步全画布已使用点位 JSON，写回 hasUsedPointJson 与 virvarJson
        if (this.app) {
            if (typeof this.app.updateHasUsedPointJson === 'function') {
                this.app.updateHasUsedPointJson();
            }
            if (typeof this.app.persistUsedPoints === 'function') {
                this.app.persistUsedPoints();
            }
        }
    } catch (e) {
        console.error('[RegexDataDetailPanel] 保存配置失败', e);
    }
};

/**
 * 判断点位对象 pt 是否与目标点位标识（id, key, dwkey 等）匹配
 * @param {object} pt - 点位对象
 * @param {string|number} target - 目标标识
 * @returns {boolean}
 */
RegexDataDetailPanelDialog.prototype._isSamePoint = function (pt, target) {
    if (!pt || target === null || target === undefined || target === '') return false;
    var t = String(target).trim().toLowerCase();
    var candidates = [
        pt.id, pt.monitorId, pt.virvarId, pt.key, pt.dwkey,
        (pt.points && pt.points[0])
    ];
    for (var i = 0; i < candidates.length; i++) {
        var c = candidates[i];
        if (c !== undefined && c !== null && c !== '') {
            if (String(c).trim().toLowerCase() === t) return true;
        }
    }
    return false;
};

/**
 * 从 fetchedPointsMap 中查找点位对象
 * @param {object} map - 点位映射表
 * @param {string|number} target - 目标标识
 * @returns {object|null}
 */
RegexDataDetailPanelDialog.prototype._findPointInMap = function (map, target) {
    if (!map || target === null || target === undefined || target === '') return null;
    var t = String(target).trim();
    if (map[t]) return map[t];
    if (map[t.toLowerCase()]) return map[t.toLowerCase()];
    return null;
};

/**
 * 获取虚拟变量对应的 pointKey (dwkey)
 * @param {string|number} virvarId - 虚拟变量 ID
 * @param {object} [ptObj] - 已选点的点位对象
 * @returns {string} dwkey 点位键值或 '--'
 */
RegexDataDetailPanelDialog.prototype._getDwkey = function (virvarId, ptObj) {
    if (ptObj) {
        var pk = (ptObj.points && ptObj.points[0]) || ptObj.dwkey || ptObj.key;
        if (pk) return pk;
    }
    if (!virvarId) return '--';
    const virvar = this._findVirvar(virvarId);
    var pkFromVirvar = virvar && virvar.points && virvar.points.length > 0 ? virvar.points[0] : (virvar ? virvar.dwkey : null);
    return pkFromVirvar || String(virvarId);
};

/**
 * 根据 virvarId 查找虚拟变量定义
 * @param {string|number} virvarId - 虚拟变量 ID
 * @returns {object|null} 虚拟变量对象
 */
RegexDataDetailPanelDialog.prototype._findVirvar = function (virvarId) {
    if (!virvarId) return null;
    try {
        // 1. 优先从设备的已绑定点位列表 (hasUsedPointJson) 中查找，包含最全 of dwkey, address 等物理点位元数据
        const rawUsed = this.app.GLOBAL_CONFIG?.device?.hasUsedPointJson || '[]';
        const arrUsed = typeof rawUsed === 'string' ? JSON.parse(rawUsed) : rawUsed;
        let found = arrUsed.find(v => this._isSamePoint(v, virvarId));
        if (found) return found;

        // 2. 其次从设备的常规变量定义列表 (virvarJson) 中查找
        const raw = this.app.GLOBAL_CONFIG?.device?.virvarJson || '[]';
        const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
        found = arr.find(v => this._isSamePoint(v, virvarId));
        if (found) return found;

        // 3. 最后从模版内置变量列表 (rcVariableList) 中查找
        const rcVars = this.app.GLOBAL_CONFIG?.templete?.rcVariableList || [];
        return rcVars.find(v => this._isSamePoint(v, virvarId)) || null;
    } catch (e) {
        return null;
    }
};

/**
 * 获取虚拟变量对应的 pointKey (dwkey)
 * @param {string|number} virvarId - 虚拟变量 ID
 * @returns {string|null} dwkey 点位键值
 */
RegexDataDetailPanelDialog.prototype._getPointKey = function (virvarId) {
    return this._getDwkey(virvarId, null);
};

/**
 * 发送下发控制命令（通过 MQTT / 反向控制消息）
 * @param {string} pointKey - 点位 Key
 * @param {number|string} value - 下发的数值
 * @param {object} [ptObj] - 已选点位或变量配置对象
 */
RegexDataDetailPanelDialog.prototype._sendCommand = function (pointKey, value, ptObj) {
    console.log('[RegexDataDetailPanel] _sendCommand 开始调用。接收参数 pointKey:', pointKey, 'value:', value, 'ptObj:', ptObj);
    // 自动校正/防错：如果 pointKey 缺失或被同步为了纯数字地址（如 "724"），则使用 ptObj 的 dwkey 或自动拼接出正确的 dwkey （如 "t_AT_AT724"）
    let correctedKey = pointKey;
    if (ptObj) {
        correctedKey = ptObj.dwkey || ptObj.pointKey || ptObj.key || correctedKey;
        const dt = ptObj.dataType || ptObj.identifier || ptObj.logicName || '';
        const addr = ptObj.address || '';
        if ((!correctedKey || correctedKey === '--' || /^\d+$/.test(correctedKey)) && dt && addr) {
            correctedKey = 't_' + dt + '_' + addr;
        }
    }
    console.log('[RegexDataDetailPanel] 校正后 correctedKey:', correctedKey);

    if (!correctedKey || correctedKey === '--') {
        console.warn('[RegexDataDetailPanel] 无效的 pointKey，无法下发');
        return;
    }
    const metadata = this.app.getPointMetadata ? this.app.getPointMetadata(correctedKey) : null;
    console.log('[RegexDataDetailPanel] 获取到的 canvas 元数据 metadata:', metadata);
    
    // 兼容 ptObj (可能是后端点位对象，也可能是编辑器虚拟变量对象)
    const pId = (ptObj && (ptObj.id || ptObj.pointId)) || (metadata && metadata.pointId) || '';
    const devId = (ptObj && (ptObj.deviceId || ptObj.sxDeviceId)) || (metadata && metadata.sxDeviceId) || this.app.GLOBAL_CONFIG?.deviceId || '';
    console.log('[RegexDataDetailPanel] 准备组装数据 - pId:', pId, 'devId:', devId);

    const commandData = {
        key: correctedKey,
        value: String(value), // 必须为字符串格式，与工作 cURL 一致，防止后端反序列化异常
        pointId: pId,
        sxDeviceId: devId
    };
    const command = JSON.stringify({
        deviceId: this.app.GLOBAL_CONFIG?.deviceId,
        type: 'changePointValue',
        data: commandData
    });
    console.log('[RegexDataDetailPanel] 最终构建的反向控制命令 JSON 字符串:', command);
    if (typeof this.app.sendReverseControlMsg === 'function') {
        console.log('[RegexDataDetailPanel] 成功执行：正在调用 this.app.sendReverseControlMsg(command)...');
        this.app.sendReverseControlMsg(command);
    } else {
        console.warn('[RegexDataDetailPanel] 异常失败：this.app.sendReverseControlMsg 不是一个函数');
    }
};

/**
 * 规范化后端响应数据为点位数组
 * @param {any} res - 后端 API 返回数据
 * @returns {Array} 点位/变量列表
 */
RegexDataDetailPanelDialog.prototype._normalizeResponse = function (res) {
    if (!res) return [];
    if (Array.isArray(res)) return res;
    if (res.result) {
        if (Array.isArray(res.result)) return res.result;
        if (Array.isArray(res.result.records)) return res.result.records;
    }
    if (res.data) {
        if (Array.isArray(res.data)) return res.data;
        if (Array.isArray(res.data.records)) return res.data.records;
    }
    if (res.records && Array.isArray(res.records)) return res.records;
    return [];
};

/**
 * 主入口：弹出正则数据匹配与模板配置面板
 */
RegexDataDetailPanelDialog.prototype.show = function () {
    var self = this;

    // 1. 单例防重
    if (document.getElementById('rddp-overlay-singleton')) {
        return;
    }

    // 2. 读取 Cell 样式与默认配置
    var style = this.graph.getCellStyle(this.cell);
    var cellValue = this.graph.getModel().getValue(this.cell);
    var titleText = mxUtils.getValue(style, 'dataTitle', '')
        || (typeof cellValue === 'string' ? cellValue : '')
        || '正则数据详情';

    var cfg = this._parseConfig() || {};
    cfg.regexSn = cfg.regexSn || mxUtils.getValue(style, 'rddRegexSn', '') || mxUtils.getValue(style, 'regexField', '') || '';
    cfg.virvarId = cfg.virvarId || '';
    cfg.mainUnit = cfg.mainUnit !== undefined ? cfg.mainUnit : (mxUtils.getValue(style, 'dataTitleUnit', '') || '');
    cfg.mainInfoLabel = cfg.mainInfoLabel || titleText;
    cfg.mainWritable = !!cfg.mainWritable;
    cfg.params = Array.isArray(cfg.params) ? cfg.params : [];

    // 如果未配置参数，赋予默认高高/高/低/低低参数模版
    if (cfg.params.length === 0) {
        cfg.params = [
            { label: '高高报警', virvarId: cfg.hhVirvarId || '', unit: '', writable: !!cfg.hhWritable },
            { label: '高报警', virvarId: cfg.hVirvarId || '', unit: '', writable: !!cfg.hWritable },
            { label: '低报警', virvarId: cfg.lVirvarId || '', unit: '', writable: !!cfg.lWritable },
            { label: '低低报警', virvarId: cfg.llVirvarId || '', unit: '', writable: !!cfg.llWritable }
        ];
    }

    // 3. 创建遮罩层
    var overlay = document.createElement('div');
    overlay.style.cssText = [
        'position:fixed;top:0;left:0;width:100%;height:100%;',
        'background:rgba(0,0,10,0.65);z-index:9998;',
        'display:flex;align-items:center;justify-content:center;',
        'backdrop-filter:blur(3px);'
    ].join('');
    overlay.id = 'rddp-overlay-singleton';

    // 4. 创建面板主体 (宽度 1200px 宽屏双栏结构)
    var panel = document.createElement('div');
    panel.style.cssText = [
        'position:relative;',
        'width:1450px;',
        'max-width:96vw;',
        'height:88vh;',
        'background:#0d1b3e;',
        'border:1px solid #1e3a6e;',
        'border-radius:6px;',
        'box-shadow:0 0 40px rgba(0,80,200,0.45),0 0 80px rgba(0,0,0,0.85);',
        'font-family:"Microsoft YaHei",Arial,sans-serif;',
        'display:flex;flex-direction:column;',
        'overflow:hidden;',
        'z-index:9999;',
        'animation:rddpFadeIn 0.25s ease-out;'
    ].join('');

    // 5. 注入 CSS 样式
    var styleEl = document.getElementById('rddp-keyframes');
    if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'rddp-keyframes';
        document.head.appendChild(styleEl);
    }
    styleEl.textContent = [
            '@keyframes rddpFadeIn{from{opacity:0;transform:scale(0.96) translateY(-10px)}to{opacity:1;transform:scale(1) translateY(0)}}',
            '.rddp-header-bar{display:flex;align-items:center;justify-content:space-between;background:#ffffff;padding:0 16px;height:40px;flex-shrink:0;}',
            '.rddp-header-title{font-size:15px;font-weight:bold;color:#111;flex:1;text-align:center;}',
            '.rddp-close-btn{font-size:18px;color:#666;cursor:pointer;transition:color 0.2s;margin-left:12px;}',
            '.rddp-close-btn:hover{color:#ff4d4f;}',
            '.rddp-top-row{display:flex;align-items:center;gap:12px;background:#09142e;padding:12px 18px;border-bottom:1px solid #162b54;flex-shrink:0;}',
            '.rddp-top-group{display:flex;align-items:center;gap:6px;}',
            '.rddp-top-label{color:#90b0d0;font-size:13px;white-space:nowrap;}',
            '.rddp-input{height:30px;line-height:30px;background:#0a2050;border:1px solid #2563b0;border-radius:3px;',
            '  color:#00ccff;font-size:13px;padding:0 8px;outline:none;box-sizing:border-box;transition:border-color 0.2s;}',
            '.rddp-input:focus{border-color:#00aaff;box-shadow:0 0 0 2px rgba(0,170,255,0.15);}',
            '.rddp-input[readonly]{color:#72a0d0;border-color:#1a3060;background:#071530;cursor:default;}',
            '.rddp-btn{height:30px;line-height:28px;padding:0 12px;background:#1890ff;border:1px solid #1890ff;',
            '  color:#fff;border-radius:3px;font-size:12px;cursor:pointer;white-space:nowrap;transition:all 0.2s;}',
            '.rddp-btn:hover{background:#40a9ff;border-color:#40a9ff;}',
            '.rddp-btn-success{background:#28a745;border-color:#28a745;}',
            '.rddp-btn-success:hover{background:#34ce57;}',
            '.rddp-btn-danger{background:#dc3545;border-color:#dc3545;}',
            '.rddp-btn-danger:hover{background:#e4606d;}',
            '.rddp-btn-sm{height:24px;line-height:22px;padding:0 6px;font-size:11px;}',
            '.rddp-body-split{display:flex;flex:1;overflow:hidden;}',
            '.rddp-left-col{width:620px;flex-shrink:0;background:#091530;border-right:1px solid #162b54;display:flex;flex-direction:column;overflow:hidden;}',
            '.rddp-right-col-inner{min-width:400px;}',
            '.rddp-right-col{flex:1;background:#0d1b3e;display:flex;flex-direction:column;overflow-y:auto;}',
            '.rddp-sec-title{padding:10px 16px;background:#102246;color:#409eff;font-size:13px;font-weight:bold;',
            '  display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #162b54;}',
            '.rddp-card-list{flex:1;overflow-y:auto;overflow-x:hidden;padding:6px 0;}',
            '.rddp-form-card{background:#0e2248;border:1px solid #1c3b70;border-radius:4px;padding:8px 10px;margin-bottom:8px;',
            '  display:flex;align-items:center;justify-content:space-between;transition:border-color 0.2s;}',
            '.rddp-form-card:hover{border-color:#409eff;background:#122a57;}',
            '.rddp-card-info{display:flex;flex-direction:column;gap:2px;overflow:hidden;flex:1;margin-right:6px;}',
            '.rddp-card-name{color:#e0eeff;font-size:13px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
            '.rddp-card-sub{color:#7090b0;font-size:11px;}',
            '.rddp-card-actions{display:flex;gap:4px;}',
            '.rddp-table{width:100%;border-collapse:collapse;color:#c8d8f0;font-size:12px;table-layout:fixed;}',
            '.rddp-table th{background:#091632;color:#7090b0;font-weight:bold;padding:6px 6px;text-align:left;border-bottom:1px solid #162b54;}',
            '.rddp-table td{padding:6px 6px;border-bottom:1px solid #132448;vertical-align:middle;}',
            '.rddp-footer-bar{display:flex;align-items:center;justify-content:space-between;padding:10px 18px;',
            '  background:#09142e;border-top:1px solid #162b54;flex-shrink:0;}',
            '.rddp-toast{position:absolute;bottom:50px;left:50%;transform:translateX(-50%);padding:8px 18px;',
            '  border-radius:4px;font-size:13px;z-index:99999;box-shadow:0 4px 12px rgba(0,0,0,0.3);white-space:nowrap;}',
            '.rddp-confirm-overlay{position:absolute;top:0;left:0;width:100%;height:100%;background:rgba(0,0,10,0.7);',
            '  display:flex;align-items:center;justify-content:center;z-index:99999;}',
            '.rddp-confirm-box{background:#1a2a50;border:1px solid #2a5ab0;border-radius:4px;padding:20px;max-width:300px;text-align:center;}',
            '.rddp-confirm-msg{color:#c8d8f0;font-size:14px;margin-bottom:18px;line-height:1.5;}',
            '.rddp-confirm-btns{display:flex;gap:12px;justify-content:center;}',
            '.rddp-confirm-btns button{padding:6px 18px;border-radius:2px;cursor:pointer;font-size:13px;border:1px solid;}'
        ].join('\n');

    // 6. 顶部标题栏
    var titleBar = document.createElement('div');
    titleBar.className = 'rddp-header-bar';
    var titleSpan = document.createElement('span');
    titleSpan.className = 'rddp-header-title';
    titleSpan.textContent = '正则数据详情 - 数据表单与数据面板模板匹配';
    var closeBtn = document.createElement('span');
    closeBtn.className = 'rddp-close-btn';
    closeBtn.innerHTML = '&#x2715;';
    titleBar.appendChild(titleSpan);
    titleBar.appendChild(closeBtn);

    // 7. 顶栏检索行（仅输入正则SN进行表单点位拉取）
    var topRow = document.createElement('div');
    topRow.className = 'rddp-top-row';

    var snGroup = document.createElement('div');
    snGroup.className = 'rddp-top-group';
    snGroup.style.flex = '1';
    var snLbl = document.createElement('span');
    snLbl.className = 'rddp-top-label';
    snLbl.textContent = '正则SN:';
    var snInp = document.createElement('input');
    snInp.type = 'text';
    snInp.className = 'rddp-input';
    snInp.style.flex = '1';
    snInp.value = cfg.regexSn;
    snInp.placeholder = '例如: 1号加药泵';
    snGroup.appendChild(snLbl);
    snGroup.appendChild(snInp);

    var searchBtn = document.createElement('button');
    searchBtn.className = 'rddp-btn';
    searchBtn.textContent = '确定搜索表单点位';

    topRow.appendChild(snGroup);
    topRow.appendChild(searchBtn);

    // 8. 主体双栏区域
    var bodySplit = document.createElement('div');
    bodySplit.className = 'rddp-body-split';

    // === 左栏：满足正则SN的数据表单点位列表 ===
    var leftCol = document.createElement('div');
    leftCol.className = 'rddp-left-col';
    leftCol.style.cssText = 'width:620px;flex-shrink:0;background:#091530;border-right:1px solid #162b54;display:flex;flex-direction:column;overflow:hidden;';

    var leftSecTitle = document.createElement('div');
    leftSecTitle.className = 'rddp-sec-title';
    var leftSecTitleText = document.createElement('span');
    leftSecTitleText.textContent = '满足正则SN的数据表单';
    var importAllBtn = document.createElement('button');
    importAllBtn.className = 'rddp-btn rddp-btn-success rddp-btn-sm';
    importAllBtn.textContent = '一键导入参数列表';
    leftSecTitle.appendChild(leftSecTitleText);
    leftSecTitle.appendChild(importAllBtn);

    var cardListContainer = document.createElement('div');
    cardListContainer.className = 'rddp-card-list';
    cardListContainer.style.cssText = 'flex:1;overflow-y:auto;overflow-x:hidden;padding:6px 0;';

    leftCol.appendChild(leftSecTitle);
    leftCol.appendChild(cardListContainer);

    // === 右栏：数据面板模板与点位匹配 ===
    var rightCol = document.createElement('div');
    rightCol.className = 'rddp-right-col';

    var rightSecTitle = document.createElement('div');
    rightSecTitle.className = 'rddp-sec-title';
    rightSecTitle.textContent = '数据面板模板预览与单独数据配置';
    rightCol.appendChild(rightSecTitle);

    // 右栏上方：实际值/主变量单独配置卡片
    var previewCard = document.createElement('div');
    previewCard.style.cssText = 'padding:12px 16px;background:#0b1735;border-bottom:1px solid #162b54;display:flex;flex-direction:column;gap:10px;';

    // 信息栏预览
    var previewInfoBar = document.createElement('div');
    previewInfoBar.style.cssText = 'background:#1e4b9e;padding:6px 12px;font-size:13px;font-weight:bold;color:#ffffff;border-radius:2px;';
    previewInfoBar.textContent = cfg.mainInfoLabel || cfg.regexSn;

    // 仪表 SVG 模版
    var gaugeSvgHtml = [
        '<svg width="46" height="46" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">',
        '  <circle cx="30" cy="30" r="28" fill="#1e90ff" opacity="0.15" stroke="#1e90ff" stroke-width="1.5"/>',
        '  <circle cx="30" cy="30" r="23" fill="#0d1b3e" stroke="#1e90ff" stroke-width="1"/>',
        '  <line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(-120 30 30)"/>',
        '  <line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(-60 30 30)"/>',
        '  <line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(0 30 30)"/>',
        '  <line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(60 30 30)"/>',
        '  <line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(120 30 30)"/>',
        '  <line x1="30" y1="30" x2="30" y2="12" stroke="#ff6b00" stroke-width="2" stroke-linecap="round" transform="rotate(30 30 30)"/>',
        '  <circle cx="30" cy="30" r="4" fill="#1e90ff"/>',
        '</svg>'
    ].join('\n');

    var gaugeWrap = document.createElement('div');
    gaugeWrap.innerHTML = gaugeSvgHtml;

    // 实际值单独数据匹配配置卡片
    var mainValMatchCard = document.createElement('div');
    mainValMatchCard.style.cssText = 'background:#081836;border:1px solid #1c3d73;border-radius:4px;padding:10px 12px;display:flex;align-items:center;gap:12px;';

    // 左侧图标与指示
    var mainLeftSec = document.createElement('div');
    mainLeftSec.style.cssText = 'display:flex;align-items:center;gap:8px;min-width:130px;';
    mainLeftSec.appendChild(gaugeWrap);

    var mainLblWrap = document.createElement('div');
    mainLblWrap.style.cssText = 'display:flex;flex-direction:column;';
    var mainLblTitle = document.createElement('span');
    mainLblTitle.style.cssText = 'color:#00eeff;font-size:12px;font-weight:bold;';
    mainLblTitle.textContent = '实际值变量';
    var mainLblSub = document.createElement('span');
    mainLblSub.style.cssText = 'color:#7090b0;font-size:10px;';
    mainLblSub.textContent = '主仪表数显';
    mainLblWrap.appendChild(mainLblTitle);
    mainLblWrap.appendChild(mainLblSub);
    mainLeftSec.appendChild(mainLblWrap);

    // 信息栏标签单独输入 (宽度加大到 160px，防截断)
    var mainInfoInput = document.createElement('input');
    mainInfoInput.type = 'text';
    mainInfoInput.className = 'rddp-input';
    mainInfoInput.style.cssText = 'width:160px;';
    mainInfoInput.placeholder = '信息栏标签';
    mainInfoInput.value = cfg.mainInfoLabel;
    mainInfoInput.onchange = function () {
        cfg.mainInfoLabel = mainInfoInput.value;
        previewInfoBar.textContent = cfg.mainInfoLabel || cfg.regexSn;
    };

    // 实际值绑定下拉选择框容器（增加状态 Badge 与 dwkey 醒目显示）
    var mainSelectWrap = document.createElement('div');
    mainSelectWrap.style.cssText = 'flex:1;min-width:240px;display:flex;flex-direction:column;gap:3px;';

    var mainSelectTopRow = document.createElement('div');
    mainSelectTopRow.style.cssText = 'display:flex;align-items:center;gap:6px;';

    var mainSelect = document.createElement('select');
    mainSelect.className = 'rddp-input';
    mainSelect.style.cssText = 'flex:1;min-width:160px;';

    var mainBadge = document.createElement('span');
    mainBadge.style.cssText = 'font-size:10px;padding:2px 6px;border-radius:3px;white-space:nowrap;font-weight:bold;';

    var mainKeyLabel = document.createElement('div');
    mainKeyLabel.style.cssText = 'font-size:11px;color:#00e5ff;font-family:monospace;padding-left:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';

    mainSelectTopRow.appendChild(mainSelect);
    mainSelectTopRow.appendChild(mainBadge);
    mainSelectWrap.appendChild(mainSelectTopRow);
    mainSelectWrap.appendChild(mainKeyLabel);

    // 单位单独输入 (宽度 70px)
    var mainUnitInput = document.createElement('input');
    mainUnitInput.type = 'text';
    mainUnitInput.className = 'rddp-input';
    mainUnitInput.style.cssText = 'width:70px;';
    mainUnitInput.placeholder = '单位';
    mainUnitInput.value = cfg.mainUnit;
    mainUnitInput.onchange = function () {
        cfg.mainUnit = mainUnitInput.value;
    };

    // 实际值数值/输入框 + 下发复选框
    var mainValWrap = document.createElement('div');
    mainValWrap.style.cssText = 'display:flex;align-items:center;gap:6px;';

    var mainValInput = document.createElement('input');
    mainValInput.type = 'text';
    mainValInput.className = 'rddp-input';
    mainValInput.style.cssText = 'width:75px;text-align:right;font-size:14px;font-weight:bold;color:#00eeff;';
    mainValInput.value = self._getVirvarValue(cfg.virvarId);
    if (!cfg.mainWritable) {
        mainValInput.readOnly = true;
    } else {
        mainValInput.title = '修改后按 Enter 下发';
    }

    var mainCmdWrap = document.createElement('label');
    mainCmdWrap.style.cssText = 'display:flex;align-items:center;gap:2px;cursor:pointer;font-size:11px;color:#a0c0e0;';
    var mainCmdCb = document.createElement('input');
    mainCmdCb.type = 'checkbox';
    mainCmdCb.checked = !!cfg.mainWritable;
    mainCmdWrap.appendChild(mainCmdCb);
    mainCmdWrap.appendChild(document.createTextNode('下发'));

    mainValWrap.appendChild(mainValInput);
    mainValWrap.appendChild(mainCmdWrap);

    mainValMatchCard.appendChild(mainLeftSec);
    mainValMatchCard.appendChild(mainInfoInput);
    mainValMatchCard.appendChild(mainSelectWrap);
    mainValMatchCard.appendChild(mainUnitInput);
    mainValMatchCard.appendChild(mainValWrap);

    previewCard.appendChild(previewInfoBar);
    previewCard.appendChild(mainValMatchCard);
    rightCol.appendChild(previewCard);

    // 右栏下方：设备参数单独匹配表格 (优化各列 Width，防换行截断)
    var paramTableWrap = document.createElement('div');
    paramTableWrap.style.cssText = 'padding:14px 16px;flex:1;';

    var tableHeaderRow = document.createElement('div');
    tableHeaderRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;';
    var tableTitle = document.createElement('span');
    tableTitle.style.cssText = 'font-size:14px;color:#409eff;font-weight:bold;';
    tableTitle.textContent = '设备参数单独匹配列表';

    var addParamBtn = document.createElement('button');
    addParamBtn.className = 'rddp-btn rddp-btn-sm';
    addParamBtn.textContent = '+ 添加自定义参数行';

    tableHeaderRow.appendChild(tableTitle);
    tableHeaderRow.appendChild(addParamBtn);
    paramTableWrap.appendChild(tableHeaderRow);

    var paramTable = document.createElement('table');
    paramTable.className = 'rddp-table';
    paramTable.innerHTML = [
        '<thead>',
        '  <tr>',
        '    <th style="width:160px;white-space:nowrap;">信息栏标签/名称</th>',
        '    <th style="white-space:nowrap;">匹配数据表单变量 (含 Key 及绑定区分)</th>',
        '    <th style="width:75px;white-space:nowrap;">单位</th>',
        '    <th style="width:90px;text-align:right;white-space:nowrap;">当前数值</th>',
        '    <th style="width:80px;text-align:center;white-space:nowrap;">下发命令</th>',
        '    <th style="width:50px;text-align:center;white-space:nowrap;">操作</th>',
        '  </tr>',
        '</thead>',
        '<tbody id="rddp-table-body"></tbody>'
    ].join('\n');

    paramTableWrap.appendChild(paramTable);
    rightCol.appendChild(paramTableWrap);

    bodySplit.appendChild(leftCol);
    bodySplit.appendChild(rightCol);

    // 9. 底部操作栏
    var footerBar = document.createElement('div');
    footerBar.className = 'rddp-footer-bar';

    var footerTip = document.createElement('span');
    footerTip.style.cssText = 'color:#6080a0;font-size:12px;';
    footerTip.textContent = '提示：绑定成功显绿框与已绑定 Badge，下方醒目标注 dwkey 键值；按 Enter 触发反向控制下发。';

    var footerBtns = document.createElement('div');
    footerBtns.style.cssText = 'display:flex;gap:12px;';

    var cancelBtn = document.createElement('button');
    cancelBtn.className = 'rddp-btn';
    cancelBtn.style.cssText = 'background:transparent;color:#bbb;border-color:#555;';
    cancelBtn.textContent = '取消';

    var saveApplyBtn = document.createElement('button');
    saveApplyBtn.className = 'rddp-btn rddp-btn-success';
    saveApplyBtn.textContent = '确定保存匹配';

    footerBtns.appendChild(cancelBtn);
    footerBtns.appendChild(saveApplyBtn);
    footerBar.appendChild(footerTip);
    footerBar.appendChild(footerBtns);

    // 组装面板
    panel.appendChild(titleBar);
    panel.appendChild(topRow);
    panel.appendChild(bodySplit);
    panel.appendChild(footerBar);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    // 10. 辅助 Toast 消息
    var showToast = function (message, type) {
        var toast = document.createElement('div');
        toast.className = 'rddp-toast';
        toast.textContent = message;
        toast.style.background = (type === 'success') ? '#52c41a' : '#ff4d4f';
        toast.style.color = '#fff';
        panel.appendChild(toast);
        setTimeout(function () { toast.remove(); }, 2000);
    };

    // 助手函数：获取点位地址并显示主画布的下发成功 Toast 弹窗
    var triggerSuccessToast = function (label, value, unitTxt, virvarId) {
        var addr = '';
        if (virvarId) {
            var v = self._findVirvar(virvarId);
            if (v && v.address) {
                addr = v.address;
            } else {
                var pk = self._getPointKey(virvarId);
                if (!pk && self._findPointInMap(fetchedPointsMap, virvarId)) {
                    var ptObj = self._findPointInMap(fetchedPointsMap, virvarId);
                    addr = ptObj && ptObj.address;
                }
                if (!addr && pk && self.app && typeof self.app.getPointMetadata === 'function') {
                    var metadata = self.app.getPointMetadata(pk);
                    if (metadata && metadata.address) {
                        addr = metadata.address;
                    }
                }
            }
        }
        var toastMessage = '✅ 下发成功：' + label + ' = ' + value + unitTxt + (addr ? ' (' + addr + ')' : '');
        if (self.app && typeof self.app.showCommandToast === 'function') {
            self.app.showCommandToast(toastMessage);
        }
    };

    // 二次确认框
    var showConfirm = function (message) {
        return new Promise(function (resolve) {
            var confOverlay = document.createElement('div');
            confOverlay.className = 'rddp-confirm-overlay';
            var box = document.createElement('div');
            box.className = 'rddp-confirm-box';
            var msg = document.createElement('div');
            msg.className = 'rddp-confirm-msg';
            msg.textContent = message;
            var btns = document.createElement('div');
            btns.className = 'rddp-confirm-btns';
            var cBtn = document.createElement('button');
            cBtn.style.cssText = 'background:transparent;color:#999;border-color:#555!important;';
            cBtn.textContent = '取消';
            var oBtn = document.createElement('button');
            oBtn.style.cssText = 'background:#1890ff;color:#fff;border-color:#1890ff!important;';
            oBtn.textContent = '确定';
            cBtn.onclick = function () { confOverlay.remove(); resolve(false); };
            oBtn.onclick = function () { confOverlay.remove(); resolve(true); };
            btns.appendChild(cBtn);
            btns.appendChild(oBtn);
            box.appendChild(msg);
            box.appendChild(btns);
            confOverlay.appendChild(box);
            panel.appendChild(confOverlay);
            oBtn.focus();
        });
    };

    // 暂存所有匹配点位
    var fetchedPointsList = [];
    var fetchedPointsMap = {};

    // 刷新实际值绑定下拉选项
    var renderMainSelectOptions = function () {
        mainSelect.innerHTML = '';
        var optNull = document.createElement('option');
        optNull.value = '';
        optNull.textContent = '-- 未绑定实际值 --';
        mainSelect.appendChild(optNull);

        var hasMatch = false;
        fetchedPointsList.forEach(function (pt) {
            var ptId = pt.id || pt.monitorId || pt.virvarId || pt.key;
            var ptName = pt.regexFunction || pt.name || pt.monitorName || pt.title || ('点位' + ptId);
            var ptKey = (pt.points && pt.points[0]) || pt.dwkey || pt.key || ptId;
            var opt = document.createElement('option');
            opt.value = ptId;
            opt.textContent = ptName + ' (Key: ' + ptKey + ')';
            if (self._isSamePoint(pt, cfg.virvarId)) {
                opt.selected = true;
                hasMatch = true;
            }
            mainSelect.appendChild(opt);
        });

        if (cfg.virvarId && !hasMatch && !self._findPointInMap(fetchedPointsMap, cfg.virvarId)) {
            var optCustom = document.createElement('option');
            optCustom.value = cfg.virvarId;
            var customKey = self._getDwkey(cfg.virvarId, null);
            optCustom.textContent = (cfg.mainInfoLabel || '已绑定实际值') + ' (Key: ' + customKey + ')';
            optCustom.selected = true;
            mainSelect.appendChild(optCustom);
        }

        // 绑定状态 Badge 与 dwkey 显示
        var curPt = self._findPointInMap(fetchedPointsMap, cfg.virvarId);
        var dwkey = self._getDwkey(cfg.virvarId, curPt);

        if (cfg.virvarId && cfg.virvarId !== '') {
            mainBadge.style.cssText = 'font-size:10px;padding:2px 6px;border-radius:3px;white-space:nowrap;font-weight:bold;background:rgba(82,196,26,0.2);color:#52c41a;border:1px solid #52c41a;';
            mainBadge.textContent = '✓ 已绑定';
            mainSelect.style.borderColor = '#52c41a';
            mainKeyLabel.style.color = '#00e5ff';
            mainKeyLabel.textContent = 'Key: ' + dwkey;
        } else {
            mainBadge.style.cssText = 'font-size:10px;padding:2px 6px;border-radius:3px;white-space:nowrap;background:rgba(250,140,22,0.15);color:#fa8c16;border:1px solid #fa8c16;';
            mainBadge.textContent = '未绑定';
            mainSelect.style.borderColor = '#2563b0';
            mainKeyLabel.style.color = '#7090b0';
            mainKeyLabel.textContent = 'Key: --';
        }
    };

    // 实际值绑定下拉选择改变
    mainSelect.onchange = function () {
        cfg.virvarId = mainSelect.value;
        var ptObj = self._findPointInMap(fetchedPointsMap, cfg.virvarId);
        if (ptObj) {
            var autoFunc = ptObj.regexFunction || ptObj.name || ptObj.monitorName || ptObj.title;
            if (autoFunc) {
                cfg.mainInfoLabel = autoFunc;
                mainInfoInput.value = autoFunc;
                previewInfoBar.textContent = autoFunc;
            }
            if (ptObj.unit || ptObj.unitName) {
                cfg.mainUnit = ptObj.unit || ptObj.unitName;
                mainUnitInput.value = cfg.mainUnit;
            }
        }
        mainValInput.value = self._getVirvarValue(cfg.virvarId);
        renderMainSelectOptions();
    };

    // 实际值下发复选框改变
    mainCmdCb.onchange = function () {
        cfg.mainWritable = mainCmdCb.checked;
        mainValInput.readOnly = !cfg.mainWritable;
        if (cfg.mainWritable) {
            mainValInput.title = '修改后按 Enter 下发';
        } else {
            mainValInput.removeAttribute('title');
        }
    };

    // 实际值 Enter 下发
    mainValInput.addEventListener('keydown', function (evt) {
        if (evt.key === 'Enter' || evt.keyCode === 13) {
            evt.preventDefault();
            if (!cfg.mainWritable) return;
            var vNum = parseFloat(mainValInput.value);
            if (isNaN(vNum)) return;
            var uText = cfg.mainUnit ? ' ' + cfg.mainUnit : '';
            showConfirm('确定下发 实际值 为 ' + vNum + uText + ' ？').then(function (conf) {
                if (conf) {
                    var pointKey = self._getPointKey(cfg.virvarId);
                    if (!pointKey && self._findPointInMap(fetchedPointsMap, cfg.virvarId)) {
                        var ptObj = self._findPointInMap(fetchedPointsMap, cfg.virvarId);
                        pointKey = (ptObj.points && ptObj.points[0]) || ptObj.dwkey || ptObj.key;
                    }
                    if (pointKey && pointKey !== '--') {
                        self._sendCommand(pointKey, vNum, ptObj);
                        mainValInput.style.borderColor = '#52c41a';
                        setTimeout(function () { mainValInput.style.borderColor = ''; }, 800);
                        triggerSuccessToast('实际值', vNum, uText, cfg.virvarId);
                    } else {
                        showToast('未找到实际值下发点位Key，无法下发', 'error');
                    }
                }
            });
        }
    });

    // 渲染右栏：匹配设备参数表格
    var renderParamTable = function () {
        var tbody = panel.querySelector('#rddp-table-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (cfg.params.length === 0) {
            var tr = document.createElement('tr');
            tr.innerHTML = '<td colspan="6" style="text-align:center;color:#6080a0;padding:18px;">暂无匹配设备参数，请在左侧点击“+ 匹配”添加表单点位</td>';
            tbody.appendChild(tr);
            return;
        }

        cfg.params.forEach(function (param, idx) {
            var tr = document.createElement('tr');

            // 1. 信息栏标签 / 参数显示名称 (可编辑，宽度 160px)
            var tdName = document.createElement('td');
            tdName.style.width = '160px';
            var nameInput = document.createElement('input');
            nameInput.type = 'text';
            nameInput.className = 'rddp-input';
            nameInput.style.cssText = 'width:100%;min-width:140px;';
            nameInput.value = param.label || ('参数' + (idx + 1));
            nameInput.onchange = function () {
                param.label = nameInput.value;
            };
            tdName.appendChild(nameInput);

            // 2. 匹配数据表单变量下拉选择（含绑定区分与 dwkey 显式展示）
            var tdVar = document.createElement('td');
            var varWrap = document.createElement('div');
            varWrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;width:100%;';

            var varTopRow = document.createElement('div');
            varTopRow.style.cssText = 'display:flex;align-items:center;gap:6px;width:100%;';

            var varSelect = document.createElement('select');
            varSelect.className = 'rddp-input';
            varSelect.style.cssText = 'flex:1;min-width:160px;';

            var badge = document.createElement('span');
            badge.style.cssText = 'font-size:10px;padding:2px 5px;border-radius:3px;white-space:nowrap;font-weight:bold;';

            var keySub = document.createElement('div');
            keySub.style.cssText = 'font-size:11px;font-family:monospace;padding-left:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';

            varTopRow.appendChild(varSelect);
            varTopRow.appendChild(badge);
            varWrap.appendChild(varTopRow);
            varWrap.appendChild(keySub);
            tdVar.appendChild(varWrap);

            var optNull = document.createElement('option');
            optNull.value = '';
            optNull.textContent = '-- 未选择/手动指定 --';
            varSelect.appendChild(optNull);

            var hasMatch = false;
            fetchedPointsList.forEach(function (pt) {
                var ptId = pt.id || pt.monitorId || pt.virvarId || pt.key;
                var ptName = pt.regexFunction || pt.name || pt.monitorName || pt.title || ('点位' + ptId);
                var ptKey = (pt.points && pt.points[0]) || pt.dwkey || pt.key || ptId;
                var opt = document.createElement('option');
                opt.value = ptId;
                opt.textContent = ptName + ' (Key: ' + ptKey + ')';
                if (self._isSamePoint(pt, param.virvarId)) {
                    opt.selected = true;
                    hasMatch = true;
                }
                varSelect.appendChild(opt);
            });

            if (param.virvarId && !hasMatch && !self._findPointInMap(fetchedPointsMap, param.virvarId)) {
                var optCustom = document.createElement('option');
                optCustom.value = param.virvarId;
                var customKey = self._getDwkey(param.virvarId, null);
                optCustom.textContent = (param.label || '已绑变量') + ' (Key: ' + customKey + ')';
                optCustom.selected = true;
                varSelect.appendChild(optCustom);
            }

            // 更新行内的绑定区分与 dwkey 显示
            var curPt = self._findPointInMap(fetchedPointsMap, param.virvarId);
            var dwkey = self._getDwkey(param.virvarId, curPt);

            if (param.virvarId && param.virvarId !== '') {
                badge.style.cssText = 'font-size:10px;padding:2px 5px;border-radius:3px;white-space:nowrap;font-weight:bold;background:rgba(82,196,26,0.2);color:#52c41a;border:1px solid #52c41a;';
                badge.textContent = '✓ 已绑定';
                varSelect.style.borderColor = '#52c41a';
                keySub.style.color = '#00e5ff';
                keySub.textContent = 'Key: ' + dwkey;
                tr.style.background = 'rgba(24,144,255,0.04)';
            } else {
                badge.style.cssText = 'font-size:10px;padding:2px 5px;border-radius:3px;white-space:nowrap;background:rgba(250,140,22,0.15);color:#fa8c16;border:1px solid #fa8c16;';
                badge.textContent = '未绑定';
                varSelect.style.borderColor = '#2563b0';
                keySub.style.color = '#6080a0';
                keySub.textContent = 'Key: --';
                tr.style.background = 'transparent';
            }

            // 联动：切换点位时，默认以正则功能字段更新信息栏标签与单位
            varSelect.onchange = function () {
                param.virvarId = varSelect.value;
                var ptObj = self._findPointInMap(fetchedPointsMap, param.virvarId);
                if (ptObj) {
                    var autoFunc = ptObj.regexFunction || ptObj.name || ptObj.monitorName || ptObj.title;
                    if (autoFunc) {
                        param.label = autoFunc;
                        nameInput.value = autoFunc;
                    }
                    if (ptObj.unit || ptObj.unitName) {
                        param.unit = ptObj.unit || ptObj.unitName;
                        unitInput.value = param.unit;
                    }
                    var pKey = (ptObj.points && ptObj.points[0]) || ptObj.dwkey || ptObj.key;
                    param.pointMeta = {
                        id: ptObj.id || ptObj.virvarId || param.virvarId,
                        name: autoFunc || param.label,
                        regexFunction: ptObj.regexFunction,
                        dwkey: pKey,
                        points: [pKey],
                        deviceId: ptObj.deviceId || ptObj.sxDeviceId,
                        deviceName: ptObj.deviceName,
                        unit: param.unit
                    };
                }
                var liveV = self._getVirvarValue(param.virvarId);
                tdValInput.value = liveV;
                renderParamTable();
            };

            // 3. 参数单独单位 (可编辑，宽度 75px)
            var tdUnit = document.createElement('td');
            tdUnit.style.width = '75px';
            var unitInput = document.createElement('input');
            unitInput.type = 'text';
            unitInput.className = 'rddp-input';
            unitInput.style.cssText = 'width:100%;';
            unitInput.placeholder = '如 ℃';
            unitInput.value = param.unit || '';
            unitInput.onchange = function () {
                param.unit = unitInput.value;
            };
            tdUnit.appendChild(unitInput);

            // 4. 当前数值 / 输入框 (宽度 90px)
            var tdVal = document.createElement('td');
            tdVal.style.cssText = 'width:90px;text-align:right;';
            var tdValInput = document.createElement('input');
            tdValInput.type = 'text';
            tdValInput.className = 'rddp-input';
            tdValInput.style.cssText = 'width:100%;text-align:right;';
            tdValInput.value = self._getVirvarValue(param.virvarId);

            if (!param.writable) {
                tdValInput.readOnly = true;
            } else {
                tdValInput.title = '修改后按 Enter 下发';
                tdValInput.addEventListener('keydown', function (evt) {
                    if (evt.key === 'Enter' || evt.keyCode === 13) {
                        evt.preventDefault();
                        var vNum = parseFloat(tdValInput.value);
                        if (isNaN(vNum)) return;
                        var uText = param.unit ? ' ' + param.unit : '';
                        showConfirm('确定下发 ' + (param.label || '参数') + ' 值为 ' + vNum + uText + ' ？').then(function (conf) {
                            if (conf) {
                                var pointKey = self._getPointKey(param.virvarId);
                                var ptObj = self._findPointInMap(fetchedPointsMap, param.virvarId);
                                if (!pointKey && ptObj) {
                                    pointKey = (ptObj.points && ptObj.points[0]) || ptObj.dwkey || ptObj.key;
                                }
                                if (pointKey && pointKey !== '--') {
                                    self._sendCommand(pointKey, vNum, ptObj);
                                    tdValInput.style.borderColor = '#52c41a';
                                    setTimeout(function () { tdValInput.style.borderColor = ''; }, 800);
                                    triggerSuccessToast(param.label || '参数', vNum, uText, param.virvarId);
                                } else {
                                    showToast('未找到下发 pointKey，无法下发', 'error');
                                }
                            }
                        });
                    }
                });
            }
            tdVal.appendChild(tdValInput);

            // 5. 下发命令 Switch 复选框 (宽度 80px)
            var tdCmd = document.createElement('td');
            tdCmd.style.cssText = 'width:80px;text-align:center;';
            var cmdCb = document.createElement('input');
            cmdCb.type = 'checkbox';
            cmdCb.checked = !!param.writable;
            cmdCb.style.cursor = 'pointer';
            cmdCb.onchange = function () {
                param.writable = cmdCb.checked;
                tdValInput.readOnly = !param.writable;
                if (param.writable) {
                    tdValInput.title = '修改后按 Enter 下发';
                } else {
                    tdValInput.removeAttribute('title');
                }
            };
            tdCmd.appendChild(cmdCb);

            // 6. 操作 (删除，宽度 50px)
            var tdAct = document.createElement('td');
            tdAct.style.cssText = 'width:50px;text-align:center;';
            var delSpan = document.createElement('span');
            delSpan.innerHTML = '&#x2715;';
            delSpan.style.cssText = 'color:#ff4d4f;cursor:pointer;font-size:15px;font-weight:bold;';
            delSpan.title = '删除此行';
            delSpan.onclick = function () {
                cfg.params.splice(idx, 1);
                renderParamTable();
            };
            tdAct.appendChild(delSpan);

            tr.appendChild(tdName);
            tr.appendChild(tdVar);
            tr.appendChild(tdUnit);
            tr.appendChild(tdVal);
            tr.appendChild(tdCmd);
            tr.appendChild(tdAct);
            tbody.appendChild(tr);
        });
    };

    // 渲染左栏：满足正则SN的数据表单点位列表
    var renderLeftFormCards = function () {
        cardListContainer.innerHTML = '';
        if (fetchedPointsList.length === 0) {
            var emptyDiv = document.createElement('div');
            emptyDiv.style.cssText = 'color:#6080a0;font-size:12px;text-align:center;padding:30px 10px;';
            emptyDiv.textContent = '暂无匹配数据表单，请输入正则SN后点击“确定搜索表单点位”';
            cardListContainer.appendChild(emptyDiv);
            return;
        }

        var table = document.createElement('table');
        table.className = 'rddp-table';
        table.style.width = '100%';
        table.style.borderCollapse = 'collapse';
        table.style.tableLayout = 'fixed';

        var thead = document.createElement('thead');
        thead.innerHTML = '<tr>' +
            '<th style="width:25%;">名称</th>' +
            '<th style="width:30%;">Key</th>' +
            '<th style="width:28%;">设备</th>' +
            '<th style="width:17%;text-align:center;">操作</th>' +
            '</tr>';
        table.appendChild(thead);

        var tbody = document.createElement('tbody');
        table.appendChild(tbody);

        fetchedPointsList.forEach(function (pt) {
            var ptId = pt.id || pt.monitorId || pt.virvarId || pt.key;
            var autoLabel = pt.regexFunction || pt.name || pt.monitorName || pt.title || ('点位' + ptId);
            var ptKey = (pt.points && pt.points[0]) || pt.dwkey || pt.key || '--';
            var ptUnit = pt.unit || pt.unitName || '';
            var ptDeviceName = pt.deviceName || '--';

            var tr = document.createElement('tr');
            tr.style.borderBottom = '1px solid #132448';

            // 名称
            var tdName = document.createElement('td');
            tdName.style.cssText = 'color:#e0eeff;font-size:12px;font-weight:bold;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            tdName.textContent = autoLabel;
            tdName.title = autoLabel;
            tr.appendChild(tdName);

            // Key
            var tdKey = document.createElement('td');
            tdKey.style.cssText = 'color:#7090b0;font-size:12px;font-family:monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            tdKey.textContent = ptKey + (ptUnit ? (' (' + ptUnit + ')') : '');
            tdKey.title = ptKey + (ptUnit ? (' (' + ptUnit + ')') : '');
            tr.appendChild(tdKey);

            // 设备名称
            var tdDevice = document.createElement('td');
            tdDevice.style.cssText = 'color:#7090b0;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            tdDevice.textContent = ptDeviceName;
            tdDevice.title = ptDeviceName;
            tr.appendChild(tdDevice);

            // 操作
            var tdActions = document.createElement('td');
            tdActions.style.cssText = 'text-align:center;';
            
            var actionsWrap = document.createElement('div');
            actionsWrap.style.cssText = 'display:flex;gap:4px;justify-content:center;align-items:center;';

            // 设为实际值按钮
            var setMainBtn = document.createElement('button');
            setMainBtn.className = 'rddp-btn rddp-btn-sm';
            setMainBtn.style.cssText = 'background:#00b4d8;border-color:#00b4d8;height:22px;line-height:20px;padding:0 4px;font-size:10px;';
            setMainBtn.textContent = '实际值';
            setMainBtn.onclick = function () {
                cfg.virvarId = ptId;
                cfg.mainInfoLabel = autoLabel;
                if (ptUnit) cfg.mainUnit = ptUnit;
                cfg.mainPointMeta = {
                    id: ptId,
                    name: autoLabel,
                    regexFunction: pt.regexFunction,
                    dwkey: ptKey,
                    points: [ptKey],
                    deviceId: pt.deviceId || pt.sxDeviceId,
                    deviceName: pt.deviceName,
                    unit: ptUnit
                };
                mainInfoInput.value = cfg.mainInfoLabel;
                mainUnitInput.value = cfg.mainUnit;
                previewInfoBar.textContent = cfg.mainInfoLabel;
                renderMainSelectOptions();
                mainValInput.value = self._getVirvarValue(cfg.virvarId);
                showToast('已设为实际值: ' + autoLabel, 'success');
            };

            // 匹配到参数按钮
            var mapBtn = document.createElement('button');
            mapBtn.className = 'rddp-btn rddp-btn-sm';
            mapBtn.style.cssText = 'height:22px;line-height:20px;padding:0 4px;font-size:10px;';
            mapBtn.textContent = '匹配';
            mapBtn.onclick = function () {
                var exists = cfg.params.some(function (p) { return self._isSamePoint(pt, p.virvarId); });
                if (exists) {
                    showToast('已在参数匹配列表中', 'error');
                    return;
                }
                cfg.params.push({
                    label: autoLabel,
                    virvarId: ptId,
                    unit: ptUnit,
                    writable: false,
                    pointMeta: {
                        id: ptId,
                        name: autoLabel,
                        regexFunction: pt.regexFunction,
                        dwkey: ptKey,
                        points: [ptKey],
                        deviceId: pt.deviceId || pt.sxDeviceId,
                        deviceName: pt.deviceName,
                        unit: ptUnit
                    }
                });
                renderParamTable();
                showToast('已匹配参数: ' + autoLabel, 'success');
            };

            actionsWrap.appendChild(setMainBtn);
            actionsWrap.appendChild(mapBtn);
            tdActions.appendChild(actionsWrap);
            tr.appendChild(tdActions);

            tbody.appendChild(tr);
        });

        cardListContainer.appendChild(table);
    };

    // 执行 findMonitorByRegex 后端搜索
    var executeRegexSearch = function () {
        var snVal = snInp.value.trim();
        if (!snVal) {
            showToast('请输入正则SN进行匹配', 'error');
            return;
        }
        searchBtn.disabled = true;
        searchBtn.textContent = '搜索中...';
        cardListContainer.innerHTML = '<div style="color:#409eff;font-size:12px;text-align:center;padding:30px;">正在从后端检索数据表单...</div>';

        api.findMonitorByRegex({ regexSn: snVal, regexFunction: '' }).then(function (res) {
            searchBtn.disabled = false;
            searchBtn.textContent = '确定搜索表单点位';
            fetchedPointsList = self._normalizeResponse(res);
            console.log('[RegexDataDetailPanel] findMonitorByRegex 匹配表单数据:', fetchedPointsList.length, fetchedPointsList);

            // 多维度建立 fetchedPointsMap
            fetchedPointsMap = {};
            fetchedPointsList.forEach(function (pt) {
                [pt.id, pt.monitorId, pt.virvarId, pt.key, pt.dwkey, (pt.points && pt.points[0])].forEach(function (k) {
                    if (k !== undefined && k !== null && k !== '') {
                        var kStr = String(k).trim();
                        fetchedPointsMap[kStr] = pt;
                        fetchedPointsMap[kStr.toLowerCase()] = pt;
                    }
                });
            });

            // 自动将首个匹配点位设为实际值（若当前未绑定）
            if (!cfg.virvarId && fetchedPointsList.length > 0) {
                var first = fetchedPointsList[0];
                cfg.virvarId = first.id || first.monitorId || first.virvarId || first.key;
                var autoFunc = first.regexFunction || first.name || first.monitorName || snVal;
                if (!cfg.mainInfoLabel) cfg.mainInfoLabel = autoFunc;
                if (!cfg.mainUnit && (first.unit || first.unitName)) cfg.mainUnit = first.unit || first.unitName;
            }

            cfg.regexSn = snVal;
            if (!cfg.mainInfoLabel) cfg.mainInfoLabel = snVal;

            mainInfoInput.value = cfg.mainInfoLabel;
            mainUnitInput.value = cfg.mainUnit;
            previewInfoBar.textContent = cfg.mainInfoLabel;
            mainValInput.value = self._getVirvarValue(cfg.virvarId);

            renderMainSelectOptions();
            renderLeftFormCards();
            renderParamTable();

            if (fetchedPointsList.length > 0) {
                showToast('获取到 ' + fetchedPointsList.length + ' 个数据表单点位', 'success');
            } else {
                showToast('未找到匹配该正则SN的数据表单点位', 'error');
            }
        }).catch(function (e) {
            searchBtn.disabled = false;
            searchBtn.textContent = '确定搜索表单点位';
            console.error('[RegexDataDetailPanel] findMonitorByRegex 接口失败:', e);
            showToast('数据表单点位搜索失败', 'error');
            renderLeftFormCards();
        });
    };

    // 事件绑定：顶栏输入框与按钮
    searchBtn.onclick = executeRegexSearch;
    snInp.onkeydown = function (e) {
        if (e.key === 'Enter') executeRegexSearch();
    };

    // 一键导入参数列表
    importAllBtn.onclick = function () {
        if (fetchedPointsList.length === 0) {
            showToast('请先执行正则SN搜索获取表单点位', 'error');
            return;
        }
        var count = 0;
        fetchedPointsList.forEach(function (pt) {
            var ptId = pt.id || pt.monitorId || pt.virvarId || pt.key;
            var autoLabel = pt.regexFunction || pt.name || pt.monitorName || pt.title || ('点位' + ptId);
            var ptKey = (pt.points && pt.points[0]) || pt.dwkey || pt.key || '--';
            var ptUnit = pt.unit || pt.unitName || '';
            var exists = cfg.params.some(function (p) { return self._isSamePoint(pt, p.virvarId); });
            if (!exists) {
                cfg.params.push({
                    label: autoLabel,
                    virvarId: ptId,
                    unit: ptUnit,
                    writable: false,
                    pointMeta: {
                        id: ptId,
                        name: autoLabel,
                        regexFunction: pt.regexFunction,
                        dwkey: ptKey,
                        points: [ptKey],
                        deviceId: pt.deviceId || pt.sxDeviceId,
                        deviceName: pt.deviceName,
                        unit: ptUnit
                    }
                });
                count++;
            }
        });
        renderParamTable();
        showToast('已批量导入 ' + count + ' 个表单点位到参数列表', 'success');
    };

    // 添加自定义参数行
    addParamBtn.onclick = function () {
        cfg.params.push({
            label: '自定义参数' + (cfg.params.length + 1),
            virvarId: '',
            unit: '',
            writable: false
        });
        renderParamTable();
    };

    // 确定保存匹配按钮
    saveApplyBtn.onclick = function () {
        cfg.regexSn = snInp.value.trim();
        cfg.mainInfoLabel = mainInfoInput.value.trim() || cfg.regexSn;
        cfg.mainUnit = mainUnitInput.value.trim();
        if (mainSelect.value !== undefined) {
            cfg.virvarId = mainSelect.value;
        }

        // 重新同步表格中所有的 DOM 输入框数据到 cfg.params
        var tbody = panel.querySelector('#rddp-table-body');
        if (tbody) {
            var trs = tbody.children;
            cfg.params.forEach(function (p, idx) {
                if (trs[idx]) {
                    var nameInp = trs[idx].children[0] ? trs[idx].children[0].querySelector('input') : null;
                    var varSel = trs[idx].children[1] ? trs[idx].children[1].querySelector('select') : null;
                    var unitInp = trs[idx].children[2] ? trs[idx].children[2].querySelector('input') : null;
                    var cmdCb = trs[idx].children[4] ? trs[idx].children[4].querySelector('input[type="checkbox"]') : null;

                    if (nameInp && nameInp.value.trim()) p.label = nameInp.value.trim();
                    if (varSel && varSel.value !== undefined) p.virvarId = varSel.value;
                    if (unitInp) p.unit = unitInp.value.trim();
                    if (cmdCb) p.writable = cmdCb.checked;
                }
            });
        }

        self._saveConfig(cfg);
        showToast('正则数据匹配与参数配置保存成功', 'success');
        setTimeout(function () {
            closeAndRemove();
        }, 600);
    };

    // 取消按钮
    cancelBtn.onclick = function () {
        closeAndRemove();
    };

    // 关闭与清理
    var closeAndRemove = function () {
        if (overlay && overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
        }
        if (self._updateListener && self.app.removeListener) {
            self.app.removeListener(self._updateListener);
        }
    };

    mxEvent.addListener(closeBtn, 'click', function (e) {
        mxEvent.consume(e);
        closeAndRemove();
    });

    mxEvent.addListener(overlay, 'click', function (e) {
        if (e.target === overlay) closeAndRemove();
    });

    var escHandler = function (e) {
        if (e.keyCode === 27) {
            closeAndRemove();
            document.removeEventListener('keydown', escHandler);
        }
    };
    document.addEventListener('keydown', escHandler);

    // 初始渲染
    renderMainSelectOptions();
    renderLeftFormCards();
    renderParamTable();

    // 如果包含正则SN，自动触发一次搜索拉取数据表单
    if (cfg.regexSn) {
        executeRegexSearch();
    }

    // MQTT 实时数据监听更新
    this._updateListener = mxUtils.bind(this, function () {
        var liveMain = self._getVirvarValue(cfg.virvarId);
        mainValInput.value = liveMain;

        // 刷新表格只读数值
        var tbody = panel.querySelector('#rddp-table-body');
        if (tbody) {
            var trs = tbody.children;
            cfg.params.forEach(function (p, idx) {
                if (trs[idx] && !p.writable) {
                    var inputEl = trs[idx].children[3] ? trs[idx].children[3].querySelector('input') : null;
                    if (inputEl) {
                        var lv = self._getVirvarValue(p.virvarId);
                        if (lv !== '--') inputEl.value = lv;
                    }
                }
            });
        }
    });

    if (typeof this.app.addListener === 'function') {
        this.app.addListener('deviceDataUpdated', this._updateListener);
    }
};
