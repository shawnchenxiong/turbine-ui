/* eslint-disable */
/**
 * ControlPanelImportDialog — 控制面板导入对话框
 *
 * 支持两种导入方式：
 *   1. 直接粘贴文本内容（JSON 或纯 XML）到文本域
 *   2. 点击「选择文件」按钮上传 .txt 文件，内容自动填入文本域
 *
 * 导入格式兼容：
 *   - 标准导出格式：{ _format: 'rc-scada-control-panel', name, content }
 *   - 简化 JSON：{ name, content }
 *   - 纯文本/XML：直接作为面板 content
 *
 * 安全性说明：
 *   - 导入内容仅传递给后端 API，不在前端直接执行
 *   - 文件读取使用 FileReader + UTF-8 编码
 *   - 对话框内所有用户输入通过 textContent 渲染，不使用 innerHTML 注入
 */
import { mxUtils } from '../../core/mxgraph';

export default ControlPanelImportDialog;

/**
 * 构造函数
 * @param {Object} ui - 编辑器 UI 实例
 * @param {Function} onImport - 导入确认回调 (name, content, storageType)
 */
function ControlPanelImportDialog(ui, onImport) {
    this.ui = ui;
    this.onImport = onImport;
    this.container = this._buildUI();
}

/**
 * 构建对话框 UI
 * 布局：面板名称输入 → 文本域（粘贴区）→ 文件上传按钮 → 存储位置 → 操作按钮
 */
ControlPanelImportDialog.prototype._buildUI = function () {
    var self = this;
    var div = document.createElement('div');
    div.style.cssText = 'padding:16px 20px;';

    // ── 面板名称输入 ──
    var nameLabel = document.createElement('div');
    nameLabel.style.cssText = 'font-size:13px;font-weight:600;margin-bottom:4px;color:#333;';
    nameLabel.textContent = '面板名称';
    div.appendChild(nameLabel);

    this._nameInput = document.createElement('input');
    this._nameInput.setAttribute('type', 'text');
    this._nameInput.setAttribute('placeholder', '输入名称，或从文件自动识别');
    this._nameInput.style.cssText = 'width:100%;padding:6px 10px;border:1px solid #d9d9d9;border-radius:4px;font-size:13px;box-sizing:border-box;margin-bottom:12px;outline:none;';
    this._nameInput.addEventListener('focus', function () { self._nameInput.style.borderColor = '#1890ff'; });
    this._nameInput.addEventListener('blur', function () { self._nameInput.style.borderColor = '#d9d9d9'; });
    div.appendChild(this._nameInput);

    // ── 内容区标题行（标签 + 上传按钮） ──
    var contentHeader = document.createElement('div');
    contentHeader.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;';

    var contentLabel = document.createElement('div');
    contentLabel.style.cssText = 'font-size:13px;font-weight:600;color:#333;';
    contentLabel.textContent = '面板数据';
    contentHeader.appendChild(contentLabel);

    // 上传文件按钮（与标签同行，右对齐）
    var uploadBtn = document.createElement('span');
    uploadBtn.style.cssText = 'cursor:pointer;font-size:12px;color:#1890ff;user-select:none;display:flex;align-items:center;gap:3px;';
    uploadBtn.innerHTML = '&#x1F4C2; 选择文件';
    uploadBtn.title = '从本地选择 .txt 文件导入';
    uploadBtn.addEventListener('click', function () {
        self._handleFileUpload();
    });
    // 悬浮效果
    uploadBtn.addEventListener('mouseenter', function () { uploadBtn.style.color = '#40a9ff'; });
    uploadBtn.addEventListener('mouseleave', function () { uploadBtn.style.color = '#1890ff'; });
    contentHeader.appendChild(uploadBtn);

    div.appendChild(contentHeader);

    // ── 文本域（支持粘贴内容） ──
    this._textarea = document.createElement('textarea');
    this._textarea.setAttribute('placeholder', '在此粘贴面板数据（JSON 或 XML 格式），\n或点击右上角「选择文件」上传 .txt 文件');
    this._textarea.style.cssText = 'width:100%;height:160px;padding:8px 10px;border:1px solid #d9d9d9;border-radius:4px;font-size:12px;font-family:Consolas,Monaco,monospace;box-sizing:border-box;resize:vertical;outline:none;line-height:1.5;color:#333;background:#fafafa;';
    this._textarea.addEventListener('focus', function () { self._textarea.style.borderColor = '#1890ff'; self._textarea.style.background = '#fff'; });
    this._textarea.addEventListener('blur', function () { self._textarea.style.borderColor = '#d9d9d9'; self._textarea.style.background = '#fafafa'; });
    div.appendChild(this._textarea);

    // ── 文件名提示 ──
    this._fileHint = document.createElement('div');
    this._fileHint.style.cssText = 'font-size:11px;color:#999;margin-top:4px;margin-bottom:8px;min-height:16px;';
    this._fileHint.textContent = '';
    div.appendChild(this._fileHint);

    // ── 存储位置选择 ──
    var storageLabel = document.createElement('div');
    storageLabel.style.cssText = 'font-size:13px;font-weight:600;margin-bottom:6px;color:#333;';
    storageLabel.textContent = '存储位置';
    div.appendChild(storageLabel);

    var storageRow = document.createElement('div');
    storageRow.style.cssText = 'display:flex;align-items:center;gap:6px;margin-bottom:16px;font-size:13px;';

    var lastStorageType = localStorage.getItem('rc_cp_storage_type');

    this._projectRadio = document.createElement('input');
    this._projectRadio.type = 'radio';
    this._projectRadio.name = 'cp_import_storage';
    this._projectRadio.value = 'project';
    this._projectRadio.id = 'cp_import_project';
    this._projectRadio.checked = (lastStorageType !== 'global');

    var projectLabel = document.createElement('label');
    projectLabel.setAttribute('for', 'cp_import_project');
    projectLabel.textContent = '本项目';
    projectLabel.style.cssText = 'margin-right:15px;cursor:pointer;';

    this._globalRadio = document.createElement('input');
    this._globalRadio.type = 'radio';
    this._globalRadio.name = 'cp_import_storage';
    this._globalRadio.value = 'global';
    this._globalRadio.id = 'cp_import_global';
    this._globalRadio.checked = (lastStorageType === 'global');

    var globalLabel = document.createElement('label');
    globalLabel.setAttribute('for', 'cp_import_global');
    globalLabel.textContent = '所有项目共享';
    globalLabel.style.cssText = 'cursor:pointer;';

    storageRow.appendChild(this._projectRadio);
    storageRow.appendChild(projectLabel);
    storageRow.appendChild(this._globalRadio);
    storageRow.appendChild(globalLabel);
    div.appendChild(storageRow);

    // ── 操作按钮行 ──
    var btnRow = document.createElement('div');
    btnRow.style.cssText = 'text-align:right;display:flex;justify-content:flex-end;gap:8px;';

    var cancelBtn = mxUtils.button('取消', function () {
        self.ui.hideDialog();
    });
    cancelBtn.className = 'geBtn';
    btnRow.appendChild(cancelBtn);

    var okBtn = mxUtils.button('确认导入', function () {
        self._onConfirm();
    });
    okBtn.className = 'geBtn gePrimaryBtn';
    this._okBtn = okBtn;
    btnRow.appendChild(okBtn);

    div.appendChild(btnRow);

    return div;
};

/**
 * 处理文件上传 —— 创建隐藏的 file input，读取文件内容填入文本域
 */
ControlPanelImportDialog.prototype._handleFileUpload = function () {
    var self = this;
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.txt,text/plain';
    fileInput.style.display = 'none';

    fileInput.addEventListener('change', function (evt) {
        var file = evt.target.files[0];
        if (!file) return;

        var reader = new FileReader();
        reader.onload = function (e) {
            var text = e.target.result || '';
            // 将文件内容填入文本域
            self._textarea.value = text;
            // 显示文件名提示
            self._fileHint.textContent = '✓ 已加载文件：' + file.name;
            self._fileHint.style.color = '#52c41a';

            // 尝试自动识别面板名称（从 JSON 中提取或用文件名）
            if (!self._nameInput.value.trim()) {
                try {
                    var parsed = JSON.parse(text);
                    if (parsed && parsed.name) {
                        self._nameInput.value = parsed.name;
                    } else {
                        self._nameInput.value = file.name.replace(/\.txt$/i, '');
                    }
                } catch (err) {
                    self._nameInput.value = file.name.replace(/\.txt$/i, '');
                }
            }
        };
        reader.onerror = function () {
            self._fileHint.textContent = '✗ 文件读取失败';
            self._fileHint.style.color = '#ff4d4f';
        };
        reader.readAsText(file, 'UTF-8');
    });

    document.body.appendChild(fileInput);
    fileInput.click();
    document.body.removeChild(fileInput);
};

/**
 * 确认导入 —— 解析文本域内容，提取面板数据并回调
 */
ControlPanelImportDialog.prototype._onConfirm = function () {
    var rawText = (this._textarea.value || '').trim();
    if (!rawText) {
        mxUtils.alert('请粘贴面板数据或上传文件');
        return;
    }

    var panelName = this._nameInput.value.trim();
    var panelContent = '';

    // 尝试解析 JSON 格式
    try {
        var parsed = JSON.parse(rawText);
        if (parsed && parsed._format === 'rc-scada-control-panel') {
            // 标准导出格式
            panelContent = parsed.content || '';
            if (!panelName) panelName = parsed.name || '';
        } else if (parsed && parsed.name && parsed.content) {
            // 兼容旧格式
            panelContent = parsed.content;
            if (!panelName) panelName = parsed.name;
        } else {
            // JSON 但不是面板格式，当作原始内容
            panelContent = rawText;
        }
    } catch (e) {
        // 非 JSON，直接当作面板 XML/文本内容
        panelContent = rawText;
    }

    if (!panelContent) {
        mxUtils.alert('无法从输入内容中提取面板数据');
        return;
    }

    if (!panelName) {
        panelName = '导入面板';
    }

    // 确定存储位置
    var storageType = this._projectRadio.checked ? 'project' : 'global';
    localStorage.setItem('rc_cp_storage_type', storageType);

    // 关闭对话框并回调
    this.ui.hideDialog();
    if (this.onImport) {
        this.onImport(panelName, panelContent, storageType);
    }
};
