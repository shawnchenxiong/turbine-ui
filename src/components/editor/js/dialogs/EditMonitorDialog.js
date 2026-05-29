import {mxUtils, mxEvent} from "../../core/mxgraph";
import BaseDialog from "./BaseDialog";
import api from "../utils/api.js";

export default EditMonitorDialog;

/**
 * 修改节点信息对话框
 * @param {Object} editorUi
 * @param {Object} monitorInfo - 节点的原始数据
 * @param {Function} successCallback - 保存成功后的回调
 */
function EditMonitorDialog(editorUi, monitorInfo, successCallback) {
    BaseDialog.call(this, editorUi);
    this.editorUi = editorUi;
    // 拷贝一份数据，避免直接修改原始数据
    this.monitorInfo = Object.assign({}, monitorInfo || {});
    this.successCallback = successCallback;
    this.init();
}

mxUtils.extend(EditMonitorDialog, BaseDialog);

EditMonitorDialog.prototype.init = function () {
    const title = '修改节点';

    let div = this.createTag('div');
    div.style.cssText = `width:100%;height:100%;font-family:'Microsoft YaHei',sans-serif;font-size:13px;display:flex;flex-direction:column;`;

    // 默认数据处理
    const m = this.monitorInfo;
    const readAndWriteStr = (m.readAndWrite === 0 || m.readAndWrite === '0') ? '0' : (m.readAndWrite === 2 || m.readAndWrite === '2' ? '2' : '1');

    div.innerHTML = `
    <div class="rcui-layer rcui-layer-dialog" style="display:flex;flex-direction:column;height:100%;overflow:hidden;background:#fff;border-radius:4px;">
        <div class="rcui-layer-title" style="font-size:15px;font-weight:600;padding:15px 20px;border-bottom:1px solid #ebeef5;display:flex;justify-content:space-between;align-items:center;">
            <span>${title}</span>
            <span class="cv-close-btn" style="cursor:pointer;color:#909399;font-size:20px;line-height:1;">&times;</span>
        </div>
        <div class="cv-form-body" style="flex:1;overflow-y:auto;padding:20px 40px;display:flex;flex-direction:column;gap:15px;">
            
            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;"><span style="color:#ff4d4f;margin-right:4px;">*</span>节点名称:</div>
                <div style="flex:1;"><input type="text" id="em-name" value="${m.name || ''}" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;" /></div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;">逻辑名称:</div>
                <div style="flex:1;"><input type="text" id="em-dataType" value="${m.dataType || ''}" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;" /></div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;">地址:</div>
                <div style="flex:1;"><input type="text" id="em-address" value="${m.address || ''}" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;" /></div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;">数据类型:</div>
                <div style="flex:1;">
                    <select id="em-modDataType" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;background:#fff;">
                        <option value="1" ${m.modDataType == '1' ? 'selected' : ''}>Int16</option>
                        <option value="2" ${m.modDataType == '2' ? 'selected' : ''}>Int32</option>
                        <option value="3" ${m.modDataType == '3' ? 'selected' : ''}>Float32</option>
                        <option value="4" ${m.modDataType == '4' ? 'selected' : ''}>Float64</option>
                        <option value="5" ${m.modDataType == '5' ? 'selected' : ''}>Boolean</option>
                        <option value="6" ${m.modDataType == '6' ? 'selected' : ''}>String</option>
                        <option value="7" ${m.modDataType == '7' ? 'selected' : ''}>UInt16</option>
                        <option value="8" ${m.modDataType == '8' ? 'selected' : ''}>UInt32</option>
                    </select>
                </div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;"><span style="color:#ff4d4f;margin-right:4px;">*</span>读/写:</div>
                <div style="flex:1;">
                    <select id="em-readAndWrite" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;background:#fff;">
                        <option value="0" ${readAndWriteStr === '0' ? 'selected' : ''}>读&写</option>
                        <option value="1" ${readAndWriteStr === '1' ? 'selected' : ''}>只读</option>
                        <option value="2" ${readAndWriteStr === '2' ? 'selected' : ''}>只写</option>
                    </select>
                </div>
            </div>

            <div style="display:flex;align-items:flex-start;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;margin-top:6px;">数据备注:</div>
                <div style="flex:1;"><textarea id="em-remark" style="width:100%;height:60px;border:1px solid #dcdfe6;border-radius:4px;padding:8px 10px;outline:none;resize:vertical;">${m.remark || ''}</textarea></div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;">变比:</div>
                <div style="flex:1;"><input type="text" id="em-ratio" value="${m.ratio || ''}" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;" /></div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;">单位:</div>
                <div style="flex:1;"><input type="text" id="em-unit" value="${m.unit || ''}" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;" /></div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;">下限:</div>
                <div style="flex:1;"><input type="text" id="em-lower" value="${m.lower || ''}" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;" /></div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;">上限:</div>
                <div style="flex:1;"><input type="text" id="em-upper" value="${m.upper || ''}" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;" /></div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;">正则SN:</div>
                <div style="flex:1;"><input type="text" id="em-regexSn" value="${m.regexSn || ''}" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;" /></div>
            </div>

            <div style="display:flex;align-items:center;">
                <div style="width:100px;text-align:right;padding-right:15px;color:#606266;">正则功能:</div>
                <div style="flex:1;"><input type="text" id="em-regexFunction" value="${m.regexFunction || ''}" style="width:100%;height:32px;border:1px solid #dcdfe6;border-radius:4px;padding:0 10px;outline:none;" /></div>
            </div>
            
        </div>
        <div style="display:flex;justify-content:center;gap:15px;padding:15px 20px;border-top:1px solid #ebeef5;flex-shrink:0;">
            <div class="cv-cancel-btn rcui-btn" style="background:#fff;color:#606266;border:1px solid #dcdfe6;padding:0 20px;height:32px;line-height:30px;border-radius:4px;cursor:pointer;">关闭</div>
            <div class="cv-save-btn rcui-btn" style="background:#1890ff;color:#fff;border:none;padding:0 20px;height:32px;line-height:32px;border-radius:4px;cursor:pointer;">确定</div>
        </div>
    </div>`;

    this.container.appendChild(div);

    // Bind events
    const closeBtn = div.querySelector('.cv-close-btn');
    const cancelBtn = div.querySelector('.cv-cancel-btn');
    const saveBtn = div.querySelector('.cv-save-btn');

    mxEvent.addListener(closeBtn, 'click', mxUtils.bind(this, this.close));
    mxEvent.addListener(cancelBtn, 'click', mxUtils.bind(this, this.close));
    mxEvent.addListener(saveBtn, 'click', mxUtils.bind(this, this.save));
};

EditMonitorDialog.prototype.close = function () {
    this.editorUi.hideDialog(true, false);
};

EditMonitorDialog.prototype.save = function () {
    const nameInput = document.getElementById('em-name').value.trim();
    if (!nameInput) {
        alert('节点名称不能为空！');
        return;
    }

    const readAndWriteVal = document.getElementById('em-readAndWrite').value;

    const params = Object.assign({}, this.monitorInfo, {
        name: nameInput,
        dataType: document.getElementById('em-dataType').value.trim(),
        address: document.getElementById('em-address').value.trim(),
        modDataType: document.getElementById('em-modDataType').value,
        readAndWrite: parseInt(readAndWriteVal),
        remark: document.getElementById('em-remark').value.trim(),
        ratio: document.getElementById('em-ratio').value.trim(),
        unit: document.getElementById('em-unit').value.trim(),
        lower: document.getElementById('em-lower').value.trim(),
        upper: document.getElementById('em-upper').value.trim(),
        regexSn: document.getElementById('em-regexSn').value.trim(),
        regexFunction: document.getElementById('em-regexFunction').value.trim()
    });

    if (api && api.editMonitor) {
        // Show saving state (basic)
        const saveBtn = this.container.querySelector('.cv-save-btn');
        if (saveBtn) {
            saveBtn.textContent = '保存中...';
            saveBtn.style.opacity = '0.7';
            saveBtn.style.pointerEvents = 'none';
        }

        api.editMonitor(params).then(res => {
            if (res && (res.success || res.code === 200)) {
                // rc-scada custom toast/message could be used, but standard alert works for now.
                // We'll try to use editorUi.alert if it exists, otherwise standard alert.
                if (this.editorUi.alert) this.editorUi.alert('修改成功');
                else alert('修改成功！');
                
                this.close();
                if (typeof this.successCallback === 'function') {
                    this.successCallback(params);
                }
            } else {
                alert('修改失败: ' + (res.message || '未知错误'));
                if (saveBtn) {
                    saveBtn.textContent = '确定';
                    saveBtn.style.opacity = '1';
                    saveBtn.style.pointerEvents = 'auto';
                }
            }
        }).catch(err => {
            alert('请求异常: ' + (err.message || '网络错误'));
            if (saveBtn) {
                saveBtn.textContent = '确定';
                saveBtn.style.opacity = '1';
                saveBtn.style.pointerEvents = 'auto';
            }
        });
    } else {
        alert('接口未定义：api.editMonitor');
    }
};
