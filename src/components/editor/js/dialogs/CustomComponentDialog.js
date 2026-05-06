/* eslint-disable */
/**
 * CustomComponentDialog — 新建自定义组件对话框
 *
 * 提供四种组件模板：
 *   1. 状态图片 — 根据变量值切换不同图片（如开/关/报警）
 *   2. 多变量状态图片 — 多个变量组合条件驱动图片切换
 *   3. 开关控制 — 开关量控制，显示开/关两种状态图片
 *   4. 纯图片 — 静态图片展示，无数据绑定
 *
 * 注意："组合样式"功能已移除，由主画布右键"保存为组合组件"完全取代。
 * 主画布上选中多个组件 → 右键 → "保存为组合组件" 即可完成组合。
 */
import { mxUtils, mxConstants, mxCell, mxGeometry, mxGraphModel, mxCodec } from '../../core/mxgraph';
import api from '../utils/api';

export default CustomComponentDialog;

// ─── 组件模板定义（已移除 composite 组合样式） ───
var TEMPLATES = [
    {
        id: 'stateImage',
        name: '状态图片',
        desc: '根据变量值切换不同图片（如开/关/报警）',
        buildStyle: function (imgUrl, name) {
            return 'shape=mxgraph.rc.mxRc_stateImage;readonly=1;'
                + 'igDprop=commonStrokeColor;'
                + 'rcSprop=imageScaleMode,imageSliceH,imageSliceV,defaultImg,commonOpacity;'
                + 'rcDprop=stateImageValues;'
                + 'defaultImg=' + imgUrl + ';stateImage=;'
                + 'html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;'
                + 'stateValue=0;title=' + name + ';opacity=100;fillColor=none;'
                + mxConstants.STYLE_VERTICAL_LABEL_POSITION + '=bottom;'
                + mxConstants.STYLE_VERTICAL_ALIGN + '=top;';
        }
    },
    {
        id: 'multiVarStateImage',
        name: '多变量状态图片',
        desc: '多个变量组合条件驱动图片切换',
        buildStyle: function (imgUrl, name) {
            return 'shape=mxgraph.rc.singleImage;'
                + 'igDprop=commonStrokeColor;'
                + 'rcSprop=imageScaleMode,imageSliceH,imageSliceV,commonOpacity;'
                + 'rcDprop=multiVarStateImageValues;'
                + 'imgUrl=' + imgUrl + ';stateImage=;'
                + 'html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;'
                + 'opacity=100;fillColor=none;'
                + mxConstants.STYLE_VERTICAL_LABEL_POSITION + '=bottom;'
                + mxConstants.STYLE_VERTICAL_ALIGN + '=top;';
        }
    },
    {
        id: 'switch',
        name: '开关控制',
        desc: '开关量控制，显示开/关两种状态图片',
        buildStyle: function (imgUrl, name) {
            return 'shape=mxgraph.rc.mxRc_stateSwitch;'
                + 'igDprop=commonStrokeColor;'
                + 'rcSprop=imageScaleMode,imageSliceH,imageSliceV,openStateImg,closeStateImg;'
                + 'rcDprop=openCloseValues;'
                + 'openStateImg=' + imgUrl + ';closeStateImg=' + imgUrl + ';'
                + 'html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;'
                + 'stateValue=0;title=' + name + ';opacity=100;fillColor=none;'
                + mxConstants.STYLE_VERTICAL_LABEL_POSITION + '=bottom;'
                + mxConstants.STYLE_VERTICAL_ALIGN + '=top;';
        }
    },
    {
        id: 'plain',
        name: '纯图片',
        desc: '静态图片展示，无数据绑定',
        buildStyle: function (imgUrl, name) {
            return 'shape=mxgraph.rc.singleImage;'
                + 'igDprop=commonStrokeColor;'
                + 'rcSprop=imageScaleMode,imageSliceH,imageSliceV,commonOpacity;'
                + 'imgUrl=' + imgUrl + ';'
                + 'html=1;shadow=0;dashed=0;strokeWidth=1;strokeColor=none;'
                + 'opacity=100;fillColor=none;'
                + mxConstants.STYLE_VERTICAL_LABEL_POSITION + '=bottom;'
                + mxConstants.STYLE_VERTICAL_ALIGN + '=top;';
        }
    }
];

/**
 * 构造函数
 * @param {Object} ui - 编辑器 UI 实例
 * @param {Function} onSave - 保存成功后的回调
 */
function CustomComponentDialog(ui, onSave) {
    this.ui = ui;
    this.onSave = onSave;
    this.imageUrl = '';
    this.selectedTemplate = TEMPLATES[0];
    this.container = this._buildUI();
}

/**
 * 构建对话框 UI
 * 包含：组件名称输入、图片上传、模板选择、存储位置选择、保存/取消按钮
 */
CustomComponentDialog.prototype._buildUI = function () {
    var div = document.createElement('div');
    div.style.cssText = 'padding:20px;';

    // ── 组件名称输入 ──
    var nameLabel = document.createElement('div');
    nameLabel.style.cssText = 'font-size:13px;font-weight:600;margin-bottom:6px;';
    nameLabel.textContent = '组件名称 *';
    div.appendChild(nameLabel);
    this.nameInput = document.createElement('input');
    this.nameInput.style.cssText = 'width:100%;padding:8px 12px;border:1px solid #d9d9d9;border-radius:6px;font-size:14px;box-sizing:border-box;margin-bottom:16px;';
    this.nameInput.placeholder = '例如：水泵控制组件';
    div.appendChild(this.nameInput);

    // ── 图片上传区域 ──
    this.imgLabel = document.createElement('div');
    this.imgLabel.style.cssText = 'font-size:13px;font-weight:600;margin-bottom:6px;';
    this.imgLabel.textContent = '组件图片 *';
    div.appendChild(this.imgLabel);

    this.uploadArea = document.createElement('div');
    this.uploadArea.style.cssText = 'border:2px dashed #d9d9d9;border-radius:8px;padding:24px;text-align:center;cursor:pointer;background:#fafafa;margin-bottom:16px;';
    this.uploadArea.innerHTML = '<div style="font-size:28px;color:#bbb;">+</div><div style="font-size:13px;color:#999;">点击上传图片（SVG / PNG / JPG）</div>';
    this.uploadArea.addEventListener('click', mxUtils.bind(this, this._handleUpload));
    div.appendChild(this.uploadArea);

    // ── 模板选择列表 ──
    var tplLabel = document.createElement('div');
    tplLabel.style.cssText = 'font-size:13px;font-weight:600;margin-bottom:8px;';
    tplLabel.textContent = '选择组件模板';
    div.appendChild(tplLabel);

    this.templateList = document.createElement('div');
    this.templateList.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-bottom:16px;';
    for (var i = 0; i < TEMPLATES.length; i++) {
        this.templateList.appendChild(this._createTemplateOption(TEMPLATES[i], i === 0));
    }
    div.appendChild(this.templateList);

    // ── 存储位置选择（本项目 / 所有项目共享） ──
    // 参照 ControlPanelSaveDialog 的设计，用户可选择保存到当前项目或全局共享
    var storageLabel = document.createElement('div');
    storageLabel.style.cssText = 'font-size:13px;font-weight:600;margin-bottom:8px;';
    storageLabel.textContent = '存储位置';
    div.appendChild(storageLabel);

    var storageRow = document.createElement('div');
    storageRow.style.cssText = 'display:flex;align-items:center;gap:6px;margin-bottom:16px;font-size:13px;';

    // 读取上次选择的存储类型（默认保存到本项目）
    var lastStorageType = localStorage.getItem('rc_cc_storage_type');

    this._projectRadio = document.createElement('input');
    this._projectRadio.type = 'radio';
    this._projectRadio.name = 'cc_storage_type';
    this._projectRadio.value = 'project';
    this._projectRadio.id = 'cc_save_project';
    this._projectRadio.checked = (lastStorageType !== 'global'); // 默认选中本项目

    var projectLabel = document.createElement('label');
    projectLabel.setAttribute('for', 'cc_save_project');
    projectLabel.textContent = '本项目';
    projectLabel.style.cssText = 'margin-right:15px;cursor:pointer;';

    this._globalRadio = document.createElement('input');
    this._globalRadio.type = 'radio';
    this._globalRadio.name = 'cc_storage_type';
    this._globalRadio.value = 'global';
    this._globalRadio.id = 'cc_save_global';
    this._globalRadio.checked = (lastStorageType === 'global');

    var globalLabel = document.createElement('label');
    globalLabel.setAttribute('for', 'cc_save_global');
    globalLabel.textContent = '所有项目共享';
    globalLabel.style.cssText = 'cursor:pointer;';

    storageRow.appendChild(this._projectRadio);
    storageRow.appendChild(projectLabel);
    storageRow.appendChild(this._globalRadio);
    storageRow.appendChild(globalLabel);
    div.appendChild(storageRow);

    // ── 组合组件提示信息 ──
    var compositeHint = document.createElement('div');
    compositeHint.style.cssText = 'background:#f0f7ff;border:1px solid #d6e4ff;border-radius:6px;padding:10px 14px;margin-bottom:16px;font-size:12px;color:#555;line-height:1.6;';
    compositeHint.innerHTML = '<strong style="color:#1890ff;">&#x1F4A1; 组合组件提示：</strong><br/>'
        + '如需将多个组件组合为一个整体，请在主画布上选中多个组件，然后右键选择<strong>「保存为组合组件」</strong>。';
    div.appendChild(compositeHint);

    // ── 按钮行 ──
    var btnRow = document.createElement('div');
    btnRow.style.cssText = 'text-align:right;margin-top:8px;';
    var cancelBtn = mxUtils.button('取消', mxUtils.bind(this, function () {
        this.ui.hideDialog();
    }));
    cancelBtn.className = 'geBtn';
    cancelBtn.style.marginRight = '8px';
    btnRow.appendChild(cancelBtn);

    var okBtn = mxUtils.button('保存', mxUtils.bind(this, this._onSave));
    okBtn.className = 'geBtn gePrimaryBtn';
    btnRow.appendChild(okBtn);
    div.appendChild(btnRow);

    return div;
};

/**
 * 创建单个模板选项的 DOM 元素
 * @param {Object} tpl - 模板配置对象
 * @param {boolean} selected - 是否默认选中
 * @returns {HTMLElement} 模板选项 DOM 元素
 */
CustomComponentDialog.prototype._createTemplateOption = function (tpl, selected) {
    var self = this;
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;padding:10px 12px;border:1px solid '
        + (selected ? '#1890ff' : '#e8e8e8') + ';border-radius:6px;cursor:pointer;'
        + (selected ? 'background:#f0f7ff;' : 'background:#fff;');

    var radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'cc_template';
    radio.checked = selected;
    radio.style.cssText = 'margin-right:10px;cursor:pointer;';
    row.appendChild(radio);

    var info = document.createElement('div');
    var tplName = document.createElement('div');
    tplName.style.cssText = 'font-size:13px;font-weight:600;';
    tplName.textContent = tpl.name;
    info.appendChild(tplName);
    var tplDesc = document.createElement('div');
    tplDesc.style.cssText = 'font-size:11px;color:#999;margin-top:2px;';
    tplDesc.textContent = tpl.desc;
    info.appendChild(tplDesc);
    row.appendChild(info);

    // 点击切换模板选中状态
    row.addEventListener('click', function () {
        self.selectedTemplate = tpl;
        var items = self.templateList.children;
        for (var j = 0; j < items.length; j++) {
            var r = items[j];
            var rb = r.querySelector('input[type=radio]');
            if (r === row) {
                r.style.borderColor = '#1890ff';
                r.style.background = '#f0f7ff';
                rb.checked = true;
            } else {
                r.style.borderColor = '#e8e8e8';
                r.style.background = '#fff';
                rb.checked = false;
            }
        }
    });

    return row;
};

/**
 * 处理图片上传
 * 打开文件选择器，上传图片后显示预览
 */
CustomComponentDialog.prototype._handleUpload = function () {
    var self = this;
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', function (evt) {
        var file = evt.target.files[0];
        if (!file) return;
        api.uploadFile(file).then(function (res) {
            if (res && res.code === 200) {
                self.imageUrl = res.data;
                self.uploadArea.innerHTML = '';
                var img = document.createElement('img');
                img.src = mxUtils.remoteImg(self.imageUrl);
                img.style.cssText = 'max-width:120px;max-height:80px;border-radius:4px;';
                self.uploadArea.appendChild(img);
                var hint = document.createElement('div');
                hint.style.cssText = 'font-size:11px;color:#999;margin-top:4px;';
                hint.textContent = '点击更换图片';
                self.uploadArea.appendChild(hint);
            } else {
                alert('上传失败');
            }
        }).catch(function () {
            alert('上传失败');
        });
    });
    input.click();
};

/**
 * 从 URL 查询参数中获取指定参数值
 * 支持从 search 和 hash 中查找（与 ControlPanelExpands.js 中的实现一致）
 * @param {string} name - 参数名
 * @returns {string|null} 参数值
 */
CustomComponentDialog.prototype._getQueryParam = function (name) {
    var reg = new RegExp('(^|&|\\?)' + name + '=([^&]*)(&|$)');
    var r = window.location.search.substr(1).match(reg);
    if (r != null) return unescape(r[2]);
    // 尝试从 hash 部分查找（Vue Router hash 模式）
    var hash = window.location.hash;
    var qIndex = hash.indexOf('?');
    if (qIndex > -1) {
        r = hash.substring(qIndex + 1).match(reg);
        if (r != null) return unescape(r[2]);
    }
    return null;
};

/**
 * 保存自定义组件
 * 校验输入 -> 确定存储位置 -> 根据模板生成 XML -> 调用 API 保存
 */
CustomComponentDialog.prototype._onSave = function () {
    var name = this.nameInput.value.trim();
    if (!name) { alert('请输入组件名称'); return; }
    if (!this.imageUrl) { alert('请上传组件图片'); return; }

    // 确定存储位置（本项目 / 所有项目共享）
    var storageType = this._projectRadio.checked ? 'project' : 'global';
    localStorage.setItem('rc_cc_storage_type', storageType);

    // 获取当前项目的 scadaId（与 ControlPanelExpands.js 保持一致）
    var scadaId = this._getQueryParam('scadaId') || this._getQueryParam('id') || this._getQueryParam('deviceId');
    var targetScadaId = (storageType === 'global') ? '' : (scadaId || '');

    // 如果选择了"本项目"但无法获取 scadaId，给出警告并回退到全局共享
    if (storageType === 'project' && !targetScadaId) {
        alert('无法获取项目 ID，请检查 URL 参数。将保存为全局共享。');
        targetScadaId = '';
    }

    // 根据选中的模板构建组件样式
    var style = this.selectedTemplate.buildStyle(this.imageUrl, name);
    var tempModel = new mxGraphModel();
    var parent = tempModel.getChildAt(tempModel.getRoot(), 0);
    var cell = new mxCell('', new mxGeometry(0, 0, 120, 120), style);
    cell.vertex = true;
    tempModel.add(parent, cell);
    var xml = mxUtils.getXml(new mxCodec().encode(tempModel));
    xml = xml.replace('<mxGraphModel>', '<mxGraphModel type="customComponent">');

    var params = {
        name: name,
        content: xml,
        scadaId: targetScadaId
    };

    var self = this;
    api.saveControlPanelRemote(params).then(function (res) {
        if (res && (res.code === 200 || res.code === 0 || res.success)) {
            self.ui.hideDialog();
            if (self.onSave) self.onSave();
        } else {
            alert('保存失败: ' + ((res && res.message) || (res && res.msg) || '未知错误'));
        }
    }).catch(function (e) {
        alert('保存失败: ' + (e.message || '网络错误'));
    });
};
