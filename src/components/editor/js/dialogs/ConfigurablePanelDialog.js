/* eslint-disable */
/**
 * @file ConfigurablePanelDialog.js
 * @description 可配置面板弹窗
 *   与数据详情面板风格一致，但参数行可自由配置（最多6行）。
 *   仪表盘指针根据实际值动态走动，支持最小/最大刻度配置。
 *
 * 配置存储于 configurablePanelValues 样式属性，JSON 结构：
 *   {
 *     virvarId, cpdUnit, cpdInfoLabel, cpdGaugeMin, cpdGaugeMax,
 *     cpdField1Label, cpdField1VirvarId, cpdField1Writable,
 *     ... (cpdField2 ~ cpdField6)
 *   }
 */

import { mxUtils, mxEvent } from '../../core/mxgraph';

export default ConfigurablePanelDialog;

function ConfigurablePanelDialog(app, cell, graph) {
    this.app = app;
    this.cell = cell;
    this.graph = graph || app.editor.graph;
}

// ── 工具方法 ──────────────────────────────────────────────────
ConfigurablePanelDialog.prototype._getVirvarValue = function (virvarId) {
    if (!virvarId) return '--';
    var map = this.app.virvarValueMap || {};
    var val = map[String(virvarId)];
    if (val === null || val === undefined) return '--';
    var num = parseFloat(val);
    return !isNaN(num) ? num.toFixed(2) : String(val);
};

ConfigurablePanelDialog.prototype._parseConfig = function () {
    var style = this.graph.getCellStyle(this.cell);
    var raw = mxUtils.getValue(style, 'configurablePanelValues', '');
    if (!raw) return null;
    try { return JSON.parse(decodeURIComponent(raw)); }
    catch (e) { console.error('[ConfigPanel] parseConfig fail', e); return null; }
};

ConfigurablePanelDialog.prototype._findVirvar = function (virvarId) {
    if (!virvarId) return null;
    try {
        var raw = this.app.GLOBAL_CONFIG && this.app.GLOBAL_CONFIG.device
            ? this.app.GLOBAL_CONFIG.device.virvarJson || '[]' : '[]';
        var arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return arr.find(function (v) { return String(v.id) === String(virvarId); }) || null;
    } catch (e) { return null; }
};

ConfigurablePanelDialog.prototype._getPointKey = function (virvarId) {
    var virvar = this._findVirvar(virvarId);
    return (virvar && virvar.points && virvar.points.length > 0) ? virvar.points[0] : null;
};

ConfigurablePanelDialog.prototype._sendCommand = function (pointKey, value) {
    if (!pointKey) return;
    var metadata = this.app.getPointMetadata ? this.app.getPointMetadata(pointKey) : null;
    var commandData = { key: pointKey, value: value };
    if (metadata) { commandData.pointId = metadata.pointId; commandData.sxDeviceId = metadata.sxDeviceId; }
    var command = JSON.stringify({
        deviceId: (this.app.GLOBAL_CONFIG && this.app.GLOBAL_CONFIG.deviceId) || '',
        type: 'changePointValue',
        data: commandData
    });
    console.log('[ConfigPanel] sendCommand:', command);
    if (typeof this.app.sendReverseControlMsg === 'function') {
        this.app.sendReverseControlMsg(command);
    }
};

// ── 仪表指针角度计算 ─────────────────────────────────────────
// 仪表盘从 -120°（左，最小值）到 +120°（右，最大值）
function calcPointerAngle(value, min, max) {
    var mn = parseFloat(min); if (isNaN(mn)) mn = 0;
    var mx = parseFloat(max); if (isNaN(mx)) mx = 100;
    var v  = parseFloat(value); if (isNaN(v)) v = mn;
    var clamped = Math.max(mn, Math.min(mx, v));
    var range = mx - mn;
    var ratio = range > 0 ? (clamped - mn) / range : 0;
    return -120 + ratio * 240;
}

// ── 主入口 ────────────────────────────────────────────────────
ConfigurablePanelDialog.prototype.show = function () {
    var self = this;

    // 单例防重
    if (document.getElementById('cpd-overlay-singleton')) return;

    // ① 读取样式
    var style = this.graph.getCellStyle(this.cell);
    var cellValue = this.graph.getModel().getValue(this.cell);
    var titleText = mxUtils.getValue(style, 'dataTitle', '')
        || (typeof cellValue === 'string' ? cellValue : '')
        || '自定义面板';

    // ② 解析配置
    var cfg = this._parseConfig() || {};

    // 回退读取 erchenchiDataValues
    if (!cfg.virvarId) {
        var baseRaw = mxUtils.getValue(style, 'erchenchiDataValues', '');
        if (baseRaw) {
            try {
                var baseCfg = JSON.parse(decodeURIComponent(baseRaw));
                if (baseCfg && baseCfg.virvarId) cfg.virvarId = baseCfg.virvarId;
                else if (Array.isArray(baseCfg) && baseCfg[0] && baseCfg[0].virvarId) cfg.virvarId = baseCfg[0].virvarId;
            } catch (e) { }
        }
    }

    var infoLabel = cfg.cpdInfoLabel || ((this._findVirvar(cfg.virvarId) || {}).name) || '';
    var unit = cfg.cpdUnit || '';
    var gaugeMin = cfg.cpdGaugeMin !== undefined ? parseFloat(cfg.cpdGaugeMin) : 0;
    var gaugeMax = cfg.cpdGaugeMax !== undefined ? parseFloat(cfg.cpdGaugeMax) : 100;
    if (isNaN(gaugeMin)) gaugeMin = 0;
    if (isNaN(gaugeMax)) gaugeMax = 100;

    // ③ 遮罩层
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;'
        + 'background:rgba(0,0,10,0.55);z-index:9998;'
        + 'display:flex;align-items:center;justify-content:center;'
        + 'backdrop-filter:blur(2px);';
    overlay.id = 'cpd-overlay-singleton';

    // ④ 面板主体
    var panel = document.createElement('div');
    panel.style.cssText = 'position:relative;width:320px;background:#0d1b3e;'
        + 'border:1px solid #1e3a6e;border-radius:4px;'
        + 'box-shadow:0 0 30px rgba(0,80,200,0.4),0 0 60px rgba(0,0,0,0.8);'
        + 'font-family:"Microsoft YaHei",Arial,sans-serif;overflow:hidden;z-index:9999;'
        + 'animation:cpdFadeIn 0.2s ease;';

    // ⑤ CSS（复用 ddp 的，额外加 cpd 前缀关键帧）
    if (!document.getElementById('cpd-keyframes')) {
        var styleEl = document.createElement('style');
        styleEl.id = 'cpd-keyframes';
        styleEl.textContent =
            '@keyframes cpdFadeIn{from{opacity:0;transform:translateY(-12px)}to{opacity:1;transform:translateY(0)}}'
            + '.cpd-param-row{display:flex;align-items:center;padding:12px 20px;border-bottom:1px solid #132040;}'
            + '.cpd-param-row:last-child{border-bottom:none;}'
            + '.cpd-param-label{flex:1;color:#c8d8f0;font-size:14px;}'
            + '.cpd-param-input{width:90px;background:#0a2050;border:1px solid #2563b0;border-radius:3px;'
            + '  color:#00ccff;font-size:14px;text-align:right;padding:4px 8px;outline:none;transition:border-color 0.2s;}'
            + '.cpd-param-input:focus{border-color:#409eff;}'
            + '.cpd-param-input[readonly]{color:#72a0d0;border-color:#1a3060;background:#071530;cursor:default;}'
            + '.cpd-param-unit{color:#7090b0;font-size:13px;margin-left:6px;width:24px;}';
        document.head.appendChild(styleEl);
    }

    // ⑥ 标题栏（白色，居中标题 + 关闭按钮）
    var titleBar = document.createElement('div');
    titleBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;'
        + 'background:#ffffff;padding:0 12px;height:36px;';
    var titleSpan = document.createElement('span');
    titleSpan.textContent = titleText;
    titleSpan.style.cssText = 'font-size:15px;font-weight:bold;color:#000;flex:1;text-align:center;';
    var closeBtn = document.createElement('span');
    closeBtn.innerHTML = '&#x2715;';
    closeBtn.style.cssText = 'font-size:16px;color:#555;cursor:pointer;transition:color 0.2s;margin-left:8px;';
    closeBtn.onmouseover = function () { closeBtn.style.color = '#ff4d4f'; };
    closeBtn.onmouseout  = function () { closeBtn.style.color = '#555'; };
    titleBar.appendChild(titleSpan);
    titleBar.appendChild(closeBtn);

    // ⑦ 信息栏（蓝色）
    var infoBar = null;
    if (infoLabel) {
        infoBar = document.createElement('div');
        infoBar.style.cssText = 'background:#1e4b9e;padding:8px 16px;font-size:14px;font-weight:bold;color:#fff;';
        infoBar.textContent = infoLabel;
    }

    // ⑧ 仪表 + 实际值区域（底部对齐）
    var valueSection = document.createElement('div');
    valueSection.style.cssText = 'display:flex;align-items:flex-end;padding:18px 20px;border-bottom:1px solid #132040;';

    // ── 仪表 SVG（带 data-role 标记，方便动态更新指针）──
    var initVal = self._getVirvarValue(cfg.virvarId);
    if (initVal === '--') {
        var st = self.graph.view.getState(self.cell);
        var stTxt = (st && st.text) ? st.text.value : '';
        var rawTxt = stTxt || (typeof cellValue === 'string' ? cellValue : '');
        var m = rawTxt.match(/[-+]?[0-9]*\.?[0-9]+/);
        if (m) initVal = m[0];
    }
    var initAngle = calcPointerAngle(parseFloat(initVal) || 0, gaugeMin, gaugeMax);

    var gaugeHtml = '<svg width="60" height="60" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">'
        + '<circle cx="30" cy="30" r="28" fill="#1e90ff" opacity="0.15" stroke="#1e90ff" stroke-width="1.5"/>'
        + '<circle cx="30" cy="30" r="23" fill="#0d1b3e" stroke="#1e90ff" stroke-width="1"/>'
        // 刻度线 (9条，-120 到 +120 每30度)
        + '<line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(-120 30 30)"/>'
        + '<line x1="30" y1="8" x2="30" y2="11" stroke="#7ab5ff" stroke-width="1"   transform="rotate(-90 30 30)"/>'
        + '<line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(-60 30 30)"/>'
        + '<line x1="30" y1="8" x2="30" y2="11" stroke="#7ab5ff" stroke-width="1"   transform="rotate(-30 30 30)"/>'
        + '<line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(0 30 30)"/>'
        + '<line x1="30" y1="8" x2="30" y2="11" stroke="#7ab5ff" stroke-width="1"   transform="rotate(30 30 30)"/>'
        + '<line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(60 30 30)"/>'
        + '<line x1="30" y1="8" x2="30" y2="11" stroke="#7ab5ff" stroke-width="1"   transform="rotate(90 30 30)"/>'
        + '<line x1="30" y1="8" x2="30" y2="13" stroke="#7ab5ff" stroke-width="1.5" transform="rotate(120 30 30)"/>'
        // 最小/最大刻度标签
        + '<text x="12" y="44" fill="#7ab5ff" font-size="7" text-anchor="middle">' + gaugeMin + '</text>'
        + '<text x="48" y="44" fill="#7ab5ff" font-size="7" text-anchor="middle">' + gaugeMax + '</text>'
        // 指针
        + '<line x1="30" y1="30" x2="30" y2="12" stroke="#ff6b00" stroke-width="2" stroke-linecap="round"'
        + '  transform="rotate(' + initAngle + ' 30 30)" data-role="pointer"/>'
        + '<circle cx="30" cy="30" r="4" fill="#1e90ff"/>'
        + '<rect x="18" y="43" width="24" height="5" rx="1" fill="#1e90ff" opacity="0.6"/>'
        + '</svg>';

    var gaugeDiv = document.createElement('div');
    gaugeDiv.innerHTML = gaugeHtml;
    gaugeDiv.style.marginRight = '16px';

    // 实际值文字
    var valueInfo = document.createElement('div');
    valueInfo.style.display = 'flex';
    valueInfo.style.flexDirection = 'column';

    var valueLabel = document.createElement('span');
    valueLabel.textContent = '实际值';
    valueLabel.style.cssText = 'color:#c8d8f0;font-size:13px;margin-bottom:4px;';

    var valueRow = document.createElement('div');
    valueRow.style.display = 'flex';
    valueRow.style.alignItems = 'baseline';
    valueRow.style.gap = '8px';

    var valueNum = document.createElement('span');
    valueNum.style.cssText = 'font-size:26px;font-weight:bold;color:#00eeff;';
    valueNum.textContent = initVal;

    var valueUnit = document.createElement('span');
    valueUnit.style.cssText = 'font-size:14px;color:#7090b0;';
    valueUnit.textContent = unit;

    valueRow.appendChild(valueNum);
    valueRow.appendChild(valueUnit);
    valueInfo.appendChild(valueLabel);
    valueInfo.appendChild(valueRow);

    valueSection.appendChild(gaugeDiv);
    valueSection.appendChild(valueInfo);

    // ⑨ 参数区标题
    var paramHeader = document.createElement('div');
    paramHeader.style.cssText = 'padding:10px 20px 6px 20px;font-size:14px;color:#409eff;font-weight:bold;';
    paramHeader.textContent = '设备参数';

    // ⑩ 可配置参数行（field1 ~ field6）
    var fieldRows = [];
    for (var fi = 1; fi <= 6; fi++) {
        var fl = cfg['cpdField' + fi + 'Label'];
        if (fl) {
            fieldRows.push({
                label: fl,
                virvarId: cfg['cpdField' + fi + 'VirvarId'],
                writable: cfg['cpdField' + fi + 'Writable']
            });
        }
    }

    var paramSection = document.createElement('div');
    var allInputs = []; // 保存所有 input 引用，方便实时刷新

    fieldRows.forEach(function (row) {
        var rowDiv = document.createElement('div');
        rowDiv.className = 'cpd-param-row';

        var lbl = document.createElement('span');
        lbl.className = 'cpd-param-label';
        lbl.textContent = row.label;

        var inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'cpd-param-input';
        inp.value = self._getVirvarValue(row.virvarId);
        inp._virvarId = row.virvarId;
        inp._writable = !!row.writable;
        if (!row.writable) inp.readOnly = true;

        var unitSpan = document.createElement('span');
        unitSpan.className = 'cpd-param-unit';
        unitSpan.textContent = unit;

        // 可写时 Enter 下发
        if (row.writable && row.virvarId) {
            inp.title = '修改后按 Enter 下发';
            inp.addEventListener('keydown', function (evt) {
                if (evt.key === 'Enter' || evt.keyCode === 13) {
                    var val = parseFloat(inp.value);
                    if (!isNaN(val)) {
                        self._sendCommand(self._getPointKey(row.virvarId), val);
                        inp.style.borderColor = '#52c41a';
                        setTimeout(function () { inp.style.borderColor = ''; }, 800);
                    }
                }
            });
        }

        rowDiv.appendChild(lbl);
        rowDiv.appendChild(inp);
        rowDiv.appendChild(unitSpan);
        paramSection.appendChild(rowDiv);
        allInputs.push(inp);
    });

    // 如果没有配置任何参数行，隐藏参数区标题
    if (fieldRows.length === 0) {
        paramHeader.style.display = 'none';
    }

    // ⑪ 提示
    var tipBar = document.createElement('div');
    tipBar.style.cssText = 'padding:6px 20px 10px 20px;font-size:11px;color:#405070;';
    tipBar.textContent = '可写参数修改后按 Enter 键下发';

    // ⑫ 组装
    panel.appendChild(titleBar);
    if (infoBar) panel.appendChild(infoBar);
    panel.appendChild(valueSection);
    panel.appendChild(paramHeader);
    panel.appendChild(paramSection);
    panel.appendChild(tipBar);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    // ⑬ 关闭
    var closeAndRemove = function () {
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (self._updateListener && self.app.removeListener) self.app.removeListener(self._updateListener);
    };
    mxEvent.addListener(closeBtn, 'click', function (e) { mxEvent.consume(e); closeAndRemove(); });
    mxEvent.addListener(overlay, 'click', function (e) { if (e.target === overlay) closeAndRemove(); });
    var escHandler = function (e) { if (e.keyCode === 27) { closeAndRemove(); document.removeEventListener('keydown', escHandler); } };
    document.addEventListener('keydown', escHandler);

    // ⑭ 实时数据刷新
    this._updateListener = function () {
        // 刷新实际值
        var newVal = self._getVirvarValue(cfg.virvarId);
        if (newVal === '--') {
            var st = self.graph.view.getState(self.cell);
            var stTxt = (st && st.text) ? st.text.value : '';
            var rawV = self.graph.getModel().getValue(self.cell);
            var rawT = stTxt || (typeof rawV === 'string' ? rawV : '');
            var m2 = rawT.match(/[-+]?[0-9]*\.?[0-9]+/);
            if (m2) newVal = m2[0];
        }
        valueNum.textContent = newVal;

        // 更新仪表指针
        var svgEl = gaugeDiv.querySelector('svg');
        if (svgEl) {
            var pointer = svgEl.querySelector('[data-role="pointer"]');
            if (pointer) {
                var angle = calcPointerAngle(parseFloat(newVal) || 0, gaugeMin, gaugeMax);
                pointer.setAttribute('transform', 'rotate(' + angle + ' 30 30)');
            }
        }

        // 刷新参数行（只刷只读框）
        allInputs.forEach(function (inp) {
            if (!inp._writable && inp._virvarId) {
                var fv = self._getVirvarValue(inp._virvarId);
                if (fv !== '--') inp.value = fv;
            }
        });
    };

    if (typeof this.app.addListener === 'function') {
        this.app.addListener('deviceDataUpdated', this._updateListener);
    }
};
