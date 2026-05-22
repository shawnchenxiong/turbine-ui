/* eslint-disable */

import BaseFormatPanel from "../../BaseFormatPanel";
import {mxUtils} from "../../../../core/mxgraph";

export default CustomDynamicConditionCompareBody;

function CustomDynamicConditionCompareBody(format, prop) {
    BaseFormatPanel.call(this, format, format.editorUi, this.createTag('div', 'rcui-dynamic-data-panel-custom'));
    this.prop = prop;
    this.cotOptions = [
        {key: 0, title: '等于'},
        {key: 1, title: '不等于'},
        {key: 2, title: '小于等于'},
        {key: 3, title: '介于之间'},
        {key: 4, title: '大于等于'},
        {key: 5, title: '外包含'},
        {key: 6, title: '不外包含'},
        {key: 7, title: '内包含'},
        {key: 8, title: '不包含'},
    ];
    this.init();
}

mxUtils.extend(CustomDynamicConditionCompareBody, BaseFormatPanel);
//     cot:0, 比较类型 比较方是 【数据点的值】 和 【输入框的值（min, max）】进行比较
//        以下代号 dv 为数据点的值代号 minv为输入框的min的值 maxv为输入框的max的值 valv 为输入框val的值
//         0: 相等比较 dv == minv 此时 max输入框无效
//         1: 非相等比较 dv != minv 此时 max输入框无效
//         2: 做大小比较 dv <= minv 此时 max输入框无效
//         3: 做大小比较 minv <= dv <= maxv
//         4: 做大小比较 dv >= maxv 此时 min输入框无效
//         5: 外包含 dv中包含minv
//         6: 非外包含 dv中不包含minv
//         7: 内包含 minv中包含dv
//         8: 非内包含 minv中不包含dv"shape=mxgraph.rc.mxRc_stateSwitch;igDprop=commonStrokeColor;rcDprop=openCloseValues;rcSprop=openStateImg,closeStateImg;openStateImg=/rcscada/images/usr/switch/17.svg;closeStateImg=/rcscada/images/usr/switch/18.svg;html=1;shadow=0;dashed=0;strokeWidth=1;stateValue=0;title=控制开关10;opacity=100;fillColor=none;verticalLabelPosition=bottom;verticalAlign=top;"
//     min: null,
//     max: null,
//     val: null
CustomDynamicConditionCompareBody.prototype.init = function () {
    const prop = this.prop;
    this.container.innerHTML = `
    <table class="rcui-table" style="margin-top: 5px; width: 100%; border-collapse: separate; border-spacing: 0;">
    <tbody class="fnsBody">
    </tbody>
    ${prop.fixed ? '' : `<tfoot><tr><td colspan="6" style="text-align:center; padding-top: 10px; padding-bottom: 5px;">
        <div class="rcui-btn btnAddCons rcui-btn-primary rcui-btn-sm" style="width: 100%; box-sizing: border-box; justify-content: center; margin: 0;">
            <i class="rcui-icon rcui-icon-addition"></i> 新增控制条件
        </div>
    </td></tr></tfoot>`}
</table>`;
    this.tableBody = this.container.querySelector('tbody.fnsBody');
    this.refreshTableView();
    if(!prop.fixed){
        mxEvent.addListener(this.container.querySelector('div.rcui-btn.btnAddCons'), 'click', mxUtils.bind(this, function (evt) {
            this.prop.cons.push({min: null, max: null, val: null});
            this.refreshTableView();
            // 数据变化时自动保存
            if (this.format && this.format.autoSaveDynamicData) {
                this.format.autoSaveDynamicData(this.prop);
            }
        }));
    }
}

CustomDynamicConditionCompareBody.prototype.refreshTableView = function () {
    this.tableBody.innerHTML = `${this.prop.cons.reduce((t, item, i) => {
        let cot = item.cot;
        let minLabel = '比较值';
        let maxLabel = 'max';
        let showMax = (cot === 3 || cot === 8);
        if (cot === 3) {
            minLabel = 'min';
            maxLabel = 'max';
        } else if (cot === 8) {
            minLabel = '不包含下值';
            maxLabel = '不包含上值';
        } else {
            let titleText = this.cotOptions.find(opt => opt.key === cot)?.title || '比较值';
            minLabel = titleText + '值';
        }

        let headerRow = `<tr class="fnsBody-header-row" style="background-color: #f7f7f7;">
            ${this.prop.hasLabelCol || (this.prop.fixed && item.label) ? `<th style="font-size: 10px;text-align: center;font-weight: bold;color:#666;padding:4px 2px;">状态</th>` : ''}
            <th title="等于： 点位值 与 min输入值 作相等比较 此时 max输入框无效\n不等于： 点位值 与 min输入值 作不相等比较 此时 max输入框无效\n小于等于： 点位值 与 min输入值 作大小比较 此时 max输入框无效\n介于之间： 点位值 与 min输入值 和 max输入框值 作大小比较\n大于等于： 点位值 与 min输入框值 作大小比较 此时 max输入框无效\n外包含： 点位值 是否 包含 min输入值\n非外包含： 点位值 是否 不包含 min输入值\n内包含： min输入值 是否 包含 点位值\n非内包含： min输入值 是否 不包含 点位值" style="font-size: 10px;text-align: center;font-weight: bold;color:#666;padding:4px 2px;cursor:help;">比较方式</th>
            <th style="font-size: 10px;text-align: center;font-weight: bold;color:#666;padding:4px 2px;" ${showMax ? '' : 'colspan="2"'}>${minLabel}</th>
            ${showMax ? `<th style="font-size: 10px;text-align: center;font-weight: bold;color:#666;padding:4px 2px;">${maxLabel}</th>` : ''}
            <th style="font-size: 10px;text-align: center;font-weight: bold;color:#666;padding:4px 2px;">设值</th>
            ${this.prop.hasImageCol ? `<th style="font-size: 10px;text-align: center;font-weight: bold;color:#666;padding:4px 2px;">图片</th>` : ''}
            ${this.prop.fixed ? '' : `<th style="font-size: 10px;text-align: center;font-weight: bold;color:#666;padding:4px 2px; width: 40px;"></th>`}
        </tr>`;

        let dataRow = `<tr class="fnsBody-row">
                ${this.prop.hasLabelCol || (this.prop.fixed && item.label) ? `
                <td title="" class="fnsBody-row-conname" style="text-align: center; font-size:12px; padding: 2px;">
                    ${this.prop.fixed ? (item.label || (this.prop.labelKeyword ? this.prop.labelKeyword : '状态') + `${i + 1}`) : ''}
                </td>` : ''}
                <td style="text-align: center; padding: 2px;" class="fnsBody-row-cot"></td>
                <td style="text-align: center; padding: 2px;" class="fnsBody-row-min" ${showMax ? '' : 'colspan="2"'}></td>
                ${showMax ? `<td style="text-align: center; padding: 2px;" class="fnsBody-row-max"></td>` : ''}
                <td style="text-align: center; padding: 2px;" class="fnsBody-row-val"></td>
                ${this.prop.hasImageCol ? `<td style="text-align: center; padding: 2px;" class="fnsBody-row-image"></td>` : ''}
                ${this.prop.fixed ? '' : `
                <td style="text-align: center; padding: 2px;" class="fnsBody-row-ctrl">
                    <div title="删除" class="rcui-btn rcui-btn-sm rcui-btn-primary btnDeleteItem" style="margin: 0 auto; width: 24px; height: 24px; padding: 0; display: flex; align-items: center; justify-content: center;">
                        <i class="rcui-icon rcui-icon-delete"></i>
                    </div>
                </td>`}
            </tr>`;
        return t + headerRow + dataRow;
    }, '')}`;
    let trRows = this.container.querySelectorAll('tr.fnsBody-row');
    for (let i = 0; i < trRows.length; i++) {
        if (!this.prop.fixed && this.prop.hasLabelCol) {
            let td_i_conname = trRows[i].querySelector('td.fnsBody-row-conname');
            if (td_i_conname) {
                let defaultLabel = (this.prop.labelKeyword ? this.prop.labelKeyword : '状态') + (i + 1);
                let nameInputCell = this.createOnlyInput({
                    type: 'text',
                    textAlign: 'center',
                    required: false,
                }, mxUtils.bind(this, function () {
                    return this.prop.cons[i].label || defaultLabel;
                }), mxUtils.bind(this, function (val) {
                    this.prop.cons[i].label = val;
                    if (this.format && this.format.autoSaveDynamicData) {
                        this.format.autoSaveDynamicData(this.prop);
                    }
                }));
                td_i_conname.appendChild(nameInputCell.root);
            }
        }
        let td_i_cot = trRows[i].querySelector('td.fnsBody-row-cot');
        let cotSelectCell = this.createOnlySelect({
            options: this.cotOptions,
        }, mxUtils.bind(this, function () {
            return this.prop.cons[i].cot;
        }), mxUtils.bind(this, function (val) {
            this.prop.cons[i].cot = val.key;
            this.refreshTableView();
            // 数据变化时自动保存
            if (this.format && this.format.autoSaveDynamicData) {
                this.format.autoSaveDynamicData(this.prop);
            }
        }));
        cotSelectCell.selectInput.style.cssText = `
        padding: 0px;
        text-align: left;
        font-size: 12px;
            height: 35px;
            line-height: 35px;
            border-width: 0px;`;
        cotSelectCell.selectInput.parentElement.parentElement.style.cssText = `
            height: 35px;
            line-height: 35px;
            border-width: 0px;`;

        td_i_cot.appendChild(cotSelectCell.root);
        let td_i_min = trRows[i].querySelector('td.fnsBody-row-min');
        let minInputCell = this.createOnlyInput({
            type: 'text',
            textAlign: 'center',
            required: false,
        }, mxUtils.bind(this, function () {
            return this.prop.cons[i].min;
        }), mxUtils.bind(this, function (val) {
            this.prop.cons[i].min = val;
            // 数据变化时自动保存
            if (this.format && this.format.autoSaveDynamicData) {
                this.format.autoSaveDynamicData(this.prop);
            }
        }));
        td_i_min.appendChild(minInputCell.root);
        let td_i_max = trRows[i].querySelector('td.fnsBody-row-max');
        if (td_i_max) {
            let maxInputCell = this.createOnlyInput({
                type: 'text',
                textAlign: 'center',
                required: false,
            }, mxUtils.bind(this, function () {
                return this.prop.cons[i].max;
            }), mxUtils.bind(this, function (val) {
                this.prop.cons[i].max = val;
                // 数据变化时自动保存
                if (this.format && this.format.autoSaveDynamicData) {
                    this.format.autoSaveDynamicData(this.prop);
                }
            }));
            td_i_max.appendChild(maxInputCell.root);
        }
        
        // 动态表头在构建HTML时已独立生成，无需重新更新全局表头
        // 动态更新表头文字
        // 移除全局表头文字更新逻辑
        let td_i_val = trRows[i].querySelector('td.fnsBody-row-val');
        let disable = mxUtils.isNotNullOrUndefined(this.prop.valDisable) && this.prop.valDisable === true;
        if(this.prop.valType === 'input'){
            let valInputCell = this.createOnlyInput({
                type: 'text',
                textAlign: 'center',
                disable: disable,
                required: false,
            }, mxUtils.bind(this, function () {
                return this.prop.cons[i].val;
            }), mxUtils.bind(this, function (val) {
                this.prop.cons[i].val = val;
                // 数据变化时自动保存
                if (this.format && this.format.autoSaveDynamicData) {
                    this.format.autoSaveDynamicData(this.prop);
                }
            }));
            td_i_val.appendChild(valInputCell.root);
        }else if(this.prop.valType === 'select'){
            let valInputCell = this.createOnlySelect({
                options:this.prop.valSelectOptions,
                textAlign: 'center',
                disable: disable,
                required: false,
            }, mxUtils.bind(this, function () {
                return this.prop.cons[i].val;
            }), mxUtils.bind(this, function (val) {
                this.prop.cons[i].val = val.key;
                // 数据变化时自动保存
                if (this.format && this.format.autoSaveDynamicData) {
                    this.format.autoSaveDynamicData(this.prop);
                }
            }));
            td_i_val.appendChild(valInputCell.root);
        }else if(this.prop.valType === 'color'){
            let valInputCell = this.createOnlyColor({
                hideInput: true,
                textAlign: 'center',
                disable: disable,
                required: false,
            }, mxUtils.bind(this, function () {
                return this.prop.cons[i].val;
            }), mxUtils.bind(this, function (val) {
                this.prop.cons[i].val = val;
                // 数据变化时自动保存
                if (this.format && this.format.autoSaveDynamicData) {
                    this.format.autoSaveDynamicData(this.prop);
                }
            }));
            td_i_val.appendChild(valInputCell.root);
        }else if(this.prop.valType === 'image'){
            let valInputCell = this.createOnlyPicture({
                width: 40,
                height: 40,
                small: true,
                disable: disable,
                required: false,
            }, mxUtils.bind(this, function () {
                return this.prop.cons[i].val;
            }), mxUtils.bind(this, function (val) {
                this.prop.cons[i].val = val;

                // 根据图片名称自动提取属性和比较条件进行预设定
                if (val && typeof val === 'string') {
                    let filename = decodeURIComponent(val.split('/').pop().split('\\').pop());
                    let hasMatch = false;
                    
                    // 系统图库匹配逻辑
                    if (val.includes('/rcscada/images/usr/')) {
                        const sysMap = {
                            'switch': { name: '电器开关', close: ['1','3','6','8','20','19','11','13','16','18','21'], open: ['2','4','5','7','9','10','12','14','15','17','22'] },
                            'light': { name: '指示灯', close: ['1','3','5','7','9','11','13','15','16','18','20','22','24','26','28','30','32','34','36','38'], open: ['2','4','6','8','10','12','14','17','19','21','23','25','27','29','31','33','35','37','39'] },
                            'fengji': { name: '风机', close: ['1','4','7'], open: ['2','3','5','6','8','9'] },
                            'jipaishui': { name: '水泵', close: ['250','253','256'], open: ['251','252','254','255','257','258'] }
                        };
                        
                        for (let key in sysMap) {
                            if (val.includes(`/usr/${key}/`)) {
                                let num = filename.split('.')[0];
                                let isClose = sysMap[key].close.includes(num);
                                let isOpen = sysMap[key].open.includes(num);
                                
                                // 用户特定要求：如果包含开关2，即使在常规逻辑中2是open，也按照用户示例覆盖（或者按常规走，用户只是举例）
                                // 这里我们兼容常规开关逻辑，如果用户选了图，自动分配状态
                                if (isClose) {
                                    this.prop.cons[i].label = sysMap[key].name + '关闭';
                                    this.prop.cons[i].cot = 0;
                                    this.prop.cons[i].min = 0;
                                    hasMatch = true;
                                } else if (isOpen) {
                                    this.prop.cons[i].label = sysMap[key].name + '开启';
                                    this.prop.cons[i].cot = 0;
                                    this.prop.cons[i].min = 1;
                                    hasMatch = true;
                                } else {
                                    // 默认处理
                                    this.prop.cons[i].label = sysMap[key].name + '状态';
                                    this.prop.cons[i].cot = 0;
                                    this.prop.cons[i].min = parseInt(num) % 2 === 0 ? 0 : 1;
                                    hasMatch = true;
                                }
                                
                                // 特殊处理用户提到的"电器开关2"
                                if (key === 'switch' && num === '2') {
                                    this.prop.cons[i].label = '电器开关关闭';
                                    this.prop.cons[i].cot = 0;
                                    this.prop.cons[i].min = 0;
                                    hasMatch = true;
                                }
                                break;
                            }
                        }
                    }

                    if (!hasMatch) {
                        const keywordMap = {
                            '停止': { cot: 0, min: 0 },
                            '关': { cot: 0, min: 0 },
                            '就绪': { cot: 0, min: 0 },
                            '运行': { cot: 0, min: 1 },
                            '开': { cot: 0, min: 1 },
                            '正转': { cot: 0, min: 1 },
                            '故障': { cot: 0, min: 2 },
                            '报警': { cot: 0, min: 2 },
                            '反转': { cot: 0, min: 2 },
                            '离线': { cot: 0, min: 3 },
                            '低速': { cot: 0, min: 1 },
                            '中速': { cot: 0, min: 2 },
                            '高速': { cot: 0, min: 3 }
                        };
                        for (let keyword in keywordMap) {
                            if (filename.includes(keyword)) {
                                hasMatch = true;
                                this.prop.cons[i].label = keyword;
                                this.prop.cons[i].cot = keywordMap[keyword].cot;
                                this.prop.cons[i].min = keywordMap[keyword].min;
                                break;
                            }
                        }
                    }
                    
                    if (hasMatch) {
                        // 如果有匹配，则立即刷新表格让其回显
                        setTimeout(mxUtils.bind(this, function() {
                            this.refreshTableView();
                        }), 50);
                    }
                }
                
                // 数据变化时自动保存
                if (this.format && this.format.autoSaveDynamicData) {
                    this.format.autoSaveDynamicData(this.prop);
                }
            }));
            td_i_val.appendChild(valInputCell.root);
        }

        // 处理图片列
        if (this.prop.hasImageCol) {
            let td_i_image = trRows[i].querySelector('td.fnsBody-row-image');
            if (td_i_image) {
                let imageInputCell = this.createOnlyPicture({
                    width: 40,
                    height: 40,
                    small: true,
                    disable: false,
                    required: false,
                }, mxUtils.bind(this, function () {
                    return this.prop.cons[i].img;
                }), mxUtils.bind(this, function (val) {
                    this.prop.cons[i].img = val;

                    // 如果是 openCloseValues，自动切换到图片模式
                    if (this.prop.dpropKey === 'openCloseValues' && val) {
                        const graph = this.editorUi.editor.graph;
                        const ss = this.editorUi.getSelectionState();
                        if (ss && ss.cells && ss.cells.length > 0) {
                            const cell = ss.cells[0];

                            graph.getModel().beginUpdate();
                            try {
                                // 先立即保存 openCloseValues 数据（包含 img），防止面板重新初始化时丢失
                                const dropValues = encodeURIComponent(JSON.stringify(this.prop));
                                graph.setCellStyles(this.prop.dpropKey, dropValues, [cell]);

                                // 删除所有子节点（滑块）
                                while (cell.getChildCount() > 0) {
                                    graph.getModel().remove(cell.getChildAt(0));
                                }

                                // 切换到图片 shape
                                graph.setCellStyles('shape', 'mxgraph.rc.mxRc_switchImage', [cell]);

                                // 清除原有的滑块样式
                                graph.setCellStyles('fillColor', 'none', [cell]);
                                graph.setCellStyles('strokeColor', 'none', [cell]);
                                graph.setCellStyles('rounded', '0', [cell]);

                                // 根据当前行设置对应的图片属性
                                if (i === 0) {
                                    graph.setCellStyles('openStateImg', val, [cell]);
                                } else if (i === 1) {
                                    graph.setCellStyles('closeStateImg', val, [cell]);
                                }

                                // 初始化 stateValue（如果没有绑定变量，默认为0）
                                let cellStyle = graph.getCellStyle(cell);
                                let stateValue = mxUtils.getValue(cellStyle, 'stateValue', '0');
                                graph.setCellStyles('stateValue', stateValue, [cell]);

                                // 清空文本内容
                                graph.getModel().setValue(cell, '');
                            } finally {
                                graph.getModel().endUpdate();
                            }

                            graph.refresh(cell);
                        }
                    }

                    // 数据变化时自动保存
                    if (this.format && this.format.autoSaveDynamicData) {
                        this.format.autoSaveDynamicData(this.prop);
                    }

                    // 刷新表格视图以显示缩略图
                    setTimeout(mxUtils.bind(this, function() {
                        this.refreshTableView();
                    }), 100);
                }));
                td_i_image.appendChild(imageInputCell.root);
            }
        }

        let td_i_ctrl = trRows[i].querySelector('td.fnsBody-row-ctrl');
        if(td_i_ctrl){
            mxEvent.addListener(td_i_ctrl.querySelector('div.rcui-btn.btnDeleteItem'), 'click', mxUtils.bind(this, function (evt) {
                this.editorUi.confirm("确定要删除吗？", mxUtils.bind(this, function (evt) {
                    this.prop.cons.splice(i, 1);
                    this.refreshTableView();
                    // 数据变化时自动保存
                    if (this.format && this.format.autoSaveDynamicData) {
                        this.format.autoSaveDynamicData(this.prop);
                    }
                }));
            }));
        }
    }
}
