/* eslint-disable */
import { mxUtils, mxResources } from '../../core/mxgraph';

export default function ControlPanelSaveDialog(ui, defaultName, title, fn, isUpdate, panelSource) {
    var div = document.createElement('div');
    // div.style.padding = '10px';  // Optional padding

    var table = document.createElement('table');
    var tbody = document.createElement('tbody');
    table.style.marginTop = '8px';
    // table.style.width = '100%'; // Make table take width

    var row = document.createElement('tr');
    var td = document.createElement('td');
    td.style.fontSize = '10pt';
    td.style.width = '100px';
    td.style.whiteSpace = 'nowrap';
    mxUtils.write(td, '面板名称:');
    row.appendChild(td);

    td = document.createElement('td');
    var nameInput = document.createElement('input');
    nameInput.setAttribute('value', defaultName || '');
    nameInput.style.width = '200px';
    td.appendChild(nameInput);
    row.appendChild(td);
    tbody.appendChild(row);

    // Spacer row
    var spacerRow = document.createElement('tr');
    var spacerTd = document.createElement('td');
    spacerTd.setAttribute('colspan', '2');
    spacerTd.style.height = '10px';
    spacerRow.appendChild(spacerTd);
    tbody.appendChild(spacerRow);


    row = document.createElement('tr');
    td = document.createElement('td');
    td.style.fontSize = '10pt';
    mxUtils.write(td, '存储位置:');
    row.appendChild(td);

    td = document.createElement('td');
    td.style.fontSize = '10pt';
    td.style.display = 'flex';           // Use flex for alignment
    td.style.alignItems = 'center';

    var lastStorageType = localStorage.getItem('rc_cp_storage_type');

    var remoteRadio = document.createElement('input');
    remoteRadio.setAttribute('type', 'radio');
    remoteRadio.setAttribute('name', 'storageType');
    remoteRadio.setAttribute('value', 'global');
    remoteRadio.setAttribute('id', 'cp_save_global');

    var localRadio = document.createElement('input');
    localRadio.setAttribute('type', 'radio');
    localRadio.setAttribute('name', 'storageType');
    localRadio.setAttribute('value', 'project');
    localRadio.setAttribute('id', 'cp_save_project');

    // 优先使用传递进来的 panelSource，如果是旧版的 'remote' 或 'local' 则映射
    var currentSource = panelSource;
    if (currentSource === 'remote') currentSource = 'global';
    if (currentSource === 'local') currentSource = 'project';
    
    // 如果没有现有的 source，则回退到 localStorage 记忆
    var targetSource = currentSource || lastStorageType;

    if (targetSource === 'global') {
        remoteRadio.checked = true;
    } else {
        localRadio.checked = true; // 默认保存到本项目
    }

    var localLabel = document.createElement('label');
    localLabel.setAttribute('for', 'cp_save_project');
    mxUtils.write(localLabel, '本项目');
    localLabel.style.marginRight = '15px';
    localLabel.style.marginLeft = '5px';

    var remoteLabel = document.createElement('label');
    remoteLabel.setAttribute('for', 'cp_save_global');
    mxUtils.write(remoteLabel, '所有项目共享');
    remoteLabel.style.marginLeft = '5px';

    td.appendChild(localRadio);
    td.appendChild(localLabel);
    td.appendChild(remoteRadio);
    td.appendChild(remoteLabel);
    row.appendChild(td);

    tbody.appendChild(row);
    table.appendChild(tbody);
    div.appendChild(table);

    // Buttons
    var btnContainer = document.createElement('div');
    btnContainer.style.marginTop = '20px';
    btnContainer.style.textAlign = 'right';

    var okBtn = mxUtils.button(isUpdate ? '覆盖保存' : mxResources.get('save'), function () {
        var name = nameInput.value;
        if (name == null || name.length === 0) {
            name = defaultName || '';
        }
        var type = localRadio.checked ? 'project' : 'global';
        localStorage.setItem('rc_cp_storage_type', type);

        // Hide dialog first
        ui.hideDialog();

        // Callback
        fn(name, type, 'overwrite');
    });
    okBtn.className = 'geBtn gePrimaryBtn';
    btnContainer.appendChild(okBtn);

    if (isUpdate) {
        var saveAsBtn = mxUtils.button('另存为...', function () {
            var name = nameInput.value;
            if (name == null || name.length === 0) {
                name = defaultName || '';
            }
            var type = localRadio.checked ? 'project' : 'global';
            localStorage.setItem('rc_cp_storage_type', type);
            ui.hideDialog();
            fn(name, type, 'saveAs');
        });
        saveAsBtn.className = 'geBtn gePrimaryBtn';
        saveAsBtn.style.marginLeft = '8px';
        btnContainer.appendChild(saveAsBtn);
    }

    var cancelBtn = mxUtils.button(mxResources.get('cancel'), function () {
        ui.hideDialog();
    });
    cancelBtn.className = 'geBtn';
    cancelBtn.style.marginLeft = '8px';

    btnContainer.appendChild(cancelBtn);
    div.appendChild(btnContainer);

    this.container = div; // Use div as container
};
