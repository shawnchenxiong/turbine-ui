/* eslint-disable*/

import {mxUtils} from "../../core/mxgraph";
import BaseDialog from "./BaseDialog";
import api from "../utils/api.js";

export default ChooseVirvarDialog;

function ChooseVirvarDialog(editorUi, config = {}) {
    BaseDialog.call(this, editorUi);
    this.config = config;
    this.loadDevice();
    this.init();
}

mxUtils.extend(ChooseVirvarDialog, BaseDialog);

ChooseVirvarDialog.prototype.loadDevice = function () {
    // 下拉框 列表
    this.deviceNameList = [];
    // api接口
    api.getDeviceNameList().then(res => {
        if (res.code === 200) {
            this.deviceNameList = res.result;
            this.initDeviceDropDown();
        }
    });
}

ChooseVirvarDialog.prototype.initDeviceDropDown = function () {
    // 使用 DocumentFragment 减少 DOM 操作
    const fragment = document.createDocumentFragment();

    // 创建下拉框
    const deviceNameSelect = this.createLabelCellRowSelect('设备列表', {
        options: this.deviceNameList,
        disable: false,
    }, mxUtils.bind(this, function () {
        return this.selectValue;
    }), mxUtils.bind(this, function (option, evt) {
        console.log('option', option);
        this.selectValue = option;
    }));

    // 获取根元素并设置宽度
    const rootElement = deviceNameSelect.root;
    rootElement.style.cssText = 'width: 300px; margin-left: 20px;';

    // 将根元素添加到 DocumentFragment
    fragment.appendChild(rootElement);

    // 将 DocumentFragment 添加到设备下拉框容器
    this.deviceDropDown.appendChild(fragment);
}

ChooseVirvarDialog.prototype.init = function () {
    let div = this.createTag('div');
    div.style.cssText = `width: 100%; height:100%;`;
    let contentHeight = this.config.height - 50;
    div.innerHTML = `
    <div class="rcui-layer rcui-layer-dialog" style="display: flex;flex-direction: column;height:100%;">
        <div class="rcui-layer-title" >${this.config.title ? this.config.title : '提示'}</div>
        <div style="display: flex;flex-direction: column; height:${contentHeight}px" class="contentPanel">
            <div style="display: flex; flex-direction: row;">
                <div class="device-drop-down"></div>
                <div style="display: flex;flex-direction: row;">
                    <div class="rcui-transfer-search" style="width: 100%; border-bottom-width: 0;">
                        <i class="rcui-icon rcui-icon-search"></i>
                        <input type="text" value="" class="rcui-input leftSearchInput" placeholder="名称/地址搜索">
                    </div>
                </div>
                <div class="rcui-btn rcui-btn-sm queryBtn" style="margin-right: 20px; margin-left: 1%; margin-top: 5px; width: 50px;">查询</div>
            </div>
            <div class="epmtyPanel rcui-empty-node rcui-hide" style="padding: 50px 0px;" >
                <img src="${mxUtils.staticImg('/rcscada/icon_empty.svg')}">
                <div class="rcui-empty-node-text">未设置变量</div>
            </div>
            <div style="width:100%;height:100%;overflow:hidden;flex:1;display:flex;flex-direction:column;">
                <div style="padding: 0px 16px;box-sizing: border-box;background:#FFF;display:flex;align-items:center;height:40px;font-weight:bold;border-bottom:2px solid #e0e0e0;">
                    <span style="flex:1;">变量名称</span>
                    <span style="width:80px;text-align:center;">地址</span>
                    <span style="width:60px;margin-left:10px;visibility:hidden;">操作</span>
                </div>
                <div style="flex:1;overflow:scroll;">
                    <div class="virvarListPanel" style="display: flex;flex-direction: column;background:#F0f0f0;">
                    </div>
                </div>
            </div>
        </div>
        <div class="rcui-layer-setwin">
            <span class="rcui-icon rcui-icon-close rcui-layer-close rcui-layer-close1"></span>
        </div>
    </div>`;
    this.container.appendChild(div);
    this.deviceDropDown = div.querySelector('div.device-drop-down');
    const leftSearchInput = div.querySelector('input.leftSearchInput');
    const emptyPanel = div.querySelector('div.rcui-empty-node');
    const virvarListPanel = div.querySelector('div.virvarListPanel');
    const json = this.editorUi.GLOBAL_CONFIG.device.virvarJson;
    this.virvarList = json && json.length > 0 ? JSON.parse(json) : [];

    // 加载监控点位地址信息
    this.loadPointAddresses();

    // 设置两个查询条件的接参
    this.selectValue = '';
    this.inputValue = '';

    mxUtils.showOrHideElement(emptyPanel, this.virvarList.length <= 0);
    mxUtils.showOrHideElement(virvarListPanel, this.virvarList.length > 0);

    // 初始化渲染参数
    this.renderBatchSize = 50;
    this.currentRenderCount = 0;
    this.displayList = this.virvarList;

    // 初始加载
    this.loadVirvarListHtml(false);

    // 添加滚动监听实现懒加载
    mxEvent.addListener(virvarListPanel, 'scroll', mxUtils.bind(this, function (evt) {
        if (virvarListPanel.scrollTop + virvarListPanel.clientHeight >= virvarListPanel.scrollHeight - 20) {
            if (this.currentRenderCount < this.displayList.length) {
                this.loadVirvarListHtml(true); // true 表示追加模式
            }
        }
    }));

    // 事件委托：处理列表点击事件（选择按钮）
    mxEvent.addListener(virvarListPanel, 'click', mxUtils.bind(this, function (evt) {
        let target = mxEvent.getSource(evt);
        let selectBtn = target.closest('.selectBtn');
        if (selectBtn) {
            let row = selectBtn.closest('.rcui-line-row');
            if (row) {
                let id = row.getAttribute('data-id');
                let virvar = this.virvarList.find(v => v.id === id);
                if (virvar) {
                    this.editorUi.hideDialog(true, false);
                    if (this.config.sureFn) {
                        this.config.sureFn(evt, this, virvar);
                    }
                }
            }
        }
    }));
    mxEvent.addListener(div.querySelector('span.rcui-layer-close'), 'click', mxUtils.bind(this, function (evt) {
        this.editorUi.hideDialog(true, false);
        if (this.config.cancelFn) {
            this.config.cancelFn(evt, this);
        }
    }));

    let doQuery = mxUtils.bind(this, function () {
        mxUtils.alert("正在查询，请稍等~");
        // 使用内存过滤代替 DOM 操作
        this.displayList = this.virvarList.filter(item => {
            const title = item.name || '';
            const address = (item.address || '').toString();
            const remark = item.remark || '';

            if (this.selectValue.key === -1 || this.selectValue.key == null || this.selectValue === '') {
                if (this.inputValue == null || this.inputValue === '') return true;
                const searchValue = this.inputValue.toString();
                return title.toUpperCase().includes(searchValue.toUpperCase()) ||
                       address.includes(searchValue) ||
                       remark.toUpperCase().includes(searchValue.toUpperCase());
            } else {
                if (this.inputValue == null || this.inputValue === '') {
                    return title.includes(this.selectValue.title);
                } else {
                    const searchValue = this.inputValue.toString();
                    return (title.toUpperCase().includes(searchValue.toUpperCase()) ||
                            address.includes(searchValue) ||
                            remark.toUpperCase().includes(searchValue.toUpperCase())) &&
                           title.includes(this.selectValue.title);
                }
            }
        });

        // 重新渲染列表
        this.loadVirvarListHtml(false);
        console.log('过滤完成，共找到 ' + this.displayList.length + ' 条数据');
    });

    mxEvent.addListener(this.container.querySelector('div.queryBtn'), 'click', mxUtils.bind(this, function (evt) {
        doQuery();
    }));

    // mxEvent.addListener(this.cleanIcon, 'click', mxUtils.bind(this, function (evt) {
    //     leftSearchInput.value = '';
    //     this.inputValue = '';
    // }));

    mxEvent.addListener(leftSearchInput, 'input', mxUtils.bind(this, function (evt) {
        this.inputValue = evt.target.value;
    }));

    mxEvent.addListener(leftSearchInput, 'keyup', mxUtils.bind(this, function (evt) {
        if (evt.keyCode === 13) {
            doQuery();
        }
    }));
}

ChooseVirvarDialog.prototype.loadVirvarListHtml = function (isAppend) {
    const virvarListPanel = this.container.querySelector('div.virvarListPanel');
    if (!virvarListPanel) return;

    if (!isAppend) {
        virvarListPanel.innerHTML = '';
        this.currentRenderCount = 0;

        // 【新增自动寻址】如果存在已绑定的变量，提前扩大渲染批次确保该元素能够被一次性渲染出来
        if (this.config.currentValue && this.displayList.length > 0 && this.renderBatchSize === 50) {
            let idx = this.displayList.findIndex(v => v.id === this.config.currentValue);
            if (idx >= 50) {
                this.renderBatchSize = (Math.floor(idx / 50) + 1) * 50;
            }
        }
    }

    // 如果没有数据
    const emptyPanel = this.container.querySelector('div.rcui-empty-node');
    mxUtils.showOrHideElement(emptyPanel, this.displayList.length <= 0);
    mxUtils.showOrHideElement(virvarListPanel, this.displayList.length > 0);

    const start = this.currentRenderCount;
    // 每次渲染 renderBatchSize 条
    const end = Math.min(start + this.renderBatchSize, this.displayList.length);

    if (start >= end) return;

    const fragment = document.createDocumentFragment();

    for (let i = start; i < end; i++) {
        const virvar = this.displayList[i];
        const isSelected = this.config.currentValue && virvar.id === this.config.currentValue;

        const itemDiv = document.createElement('div');
        itemDiv.className = 'rcui-line-row';
        // 【新增框选样式】选中的变量赋予明显的高亮背景和浅蓝色边框
        if (isSelected) {
            itemDiv.style.cssText = 'padding: 0px 16px;box-sizing: border-box;margin-bottom:1px;background:#e6f7ff;display:flex;align-items:center;height:40px;border: 1px solid #91d5ff;';
        } else {
            itemDiv.style.cssText = 'padding: 0px 16px;box-sizing: border-box;margin-bottom:1px;background:#FFF;display:flex;align-items:center;height:40px;';
        }
        itemDiv.setAttribute('data-id', virvar.id);

        const nameSpan = document.createElement('span');
        nameSpan.textContent = virvar.name;
        nameSpan.title = virvar.name; // <--- add tooltip
        nameSpan.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        if (isSelected) nameSpan.style.fontWeight = 'bold'; // 加粗突出展示

        const addressSpan = document.createElement('span');
        addressSpan.textContent = virvar.address || '-';
        addressSpan.style.cssText = 'width:80px;text-align:center;color:#666;';

        const btnDiv = document.createElement('div');
        btnDiv.className = 'rcui-btn rcui-btn-sm rcui-bg-blue selectBtn';
        btnDiv.textContent = isSelected ? '已绑定' : '选择';
        if (isSelected) {
            btnDiv.style.cssText = 'margin-left:10px;background-color:#52c41a;border-color:#52c41a;';
        } else {
            btnDiv.style.cssText = 'margin-left:10px;';
        }

        itemDiv.appendChild(nameSpan);
        itemDiv.appendChild(addressSpan);
        itemDiv.appendChild(btnDiv);

        fragment.appendChild(itemDiv);
    }
    virvarListPanel.appendChild(fragment);
    this.currentRenderCount = end;

    // 【新增自动滚动】渲染完成后将已绑定的变量滚动到可视区域中央
    if (!isAppend && this.config.currentValue) {
        setTimeout(() => {
            let selectedRow = virvarListPanel.querySelector('.rcui-line-row[data-id="' + this.config.currentValue + '"]');
            if (selectedRow) {
                selectedRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            // 恢复批次大小，避免拉取完全部数据导致卡顿
            if (this.renderBatchSize > 50) {
                this.renderBatchSize = 50;
            }
        }, 100);
    }
};

ChooseVirvarDialog.prototype.loadPointAddresses = async function () {
    this.pointAddressMap = {};
    const deviceIds = [...new Set(this.virvarList.map(v => v.sxDeviceId).filter(id => id))];
    console.log('[加载地址] 设备ID列表:', deviceIds);

    for (let deviceId of deviceIds) {
        try {
            const res = await api.getMonitorList({
                deviceId: deviceId,
                page: 1,
                pageSize: 9999,
                readAndWrite: '',
                monitorName: ''
            });
            console.log('[加载地址] 接口返回:', res);
            const points = res.result?.records || res.result || res.data?.records || res.data || [];
            console.log('[加载地址] 设备', deviceId, '点位数量:', points.length);
            points.forEach(point => {
                if (point.id && point.address) {
                    this.pointAddressMap[point.id] = point.address;
                }
            });
        } catch (err) {
            console.error('[加载地址] 设备', deviceId, '失败:', err);
        }
    }

    console.log('[加载地址] 地址映射表:', this.pointAddressMap);

    this.virvarList.forEach(virvar => {
        if (virvar.pointId && this.pointAddressMap[virvar.pointId]) {
            virvar.address = this.pointAddressMap[virvar.pointId];
            console.log('[加载地址] 变量', virvar.name, '地址:', virvar.address);
        }
    });

    this.displayList = this.virvarList;
    this.loadVirvarListHtml(false);
};
