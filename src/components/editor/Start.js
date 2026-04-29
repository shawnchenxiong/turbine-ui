/* eslint-disable */

import { mxConstants, mxEvent, mxUtils, mxPerimeter } from './core/mxgraph';
import { Spinner } from './js/utils/spin';
import App from './App';
import api from './js/utils/api';

import localforage from './js/utils/localforage';

function Start() {
}

export default Start;

Start.home = function (root, option) {
    if (!option || !option.deviceId) {
        Start.showError(root, '参数异常');
        return;
    }
    const spinner = new Spinner({
        lines: 12, // The number of lines to draw
        length: 24, // The length of each line
        width: 10, // The line thickness
        radius: 30, // The radius of the inner circle
        scale: 0.5, // Scales overall size of the spinner
        corners: 1, // Corner roundness (0..1)
        speed: 1, // Rounds per second
        rotate: 0, // The rotation offset
        animation: 'spinner-line-fade-quick', // The CSS animation name for the lines
        direction: 1, // 1: clockwise, -1: counterclockwise
        color: '#000', // CSS color or array of colors
        fadeColor: 'transparent', // CSS color or array of colors
        top: '50%', // Top position relative to parent
        left: '50%', // Left position relative to parent
        shadow: '0 0 1px transparent', // Box-shadow for the lines
        zIndex: 2000000000, // The z-index (defaults to 2e9)
        className: 'spinner', // The CSS class to assign to the spinner
        position: 'absolute', // Element positioning
    }).spin(root);
    const deviceStore = localforage.createInstance({
        name: `${option.deviceId}_${option.chromeless ? 'preview' : 'editor'}`
    });
    api.getConfigurationInfo(option)
        .then(async (res) => {
            console.log('[SCADA Start] getConfigurationInfo 响应:', JSON.stringify(res));
            if (res.code !== 200) {
                throw new Error(res.msg || res.message || ('请求失败 code=' + res.code));
            }
            if (!res.data || !res.data.device || !res.data.device.id) {
                throw new Error('数据异常');
            }
            if (res.data.device.content) {
                let edversion = null;
                try {
                    edversion = await deviceStore.getItem('edversion');
                } catch (e) {
                    console.log(`await deviceStore.getItem('edversion')`, e);
                } finally {
                    if (mxUtils.isNullOrUndefined(edversion)) edversion = '0';
                    edversion = parseInt(edversion);
                }
                console.log('检测本地 edversion：', edversion);
                console.log('远程版本 edversion：', res.data.device.edversion);
                let remote = parseInt(res.data.device.edversion);
                console.log('版本比较：', edversion < remote || (edversion + '').length !== (remote + '').length);
                if (option.chromeless || edversion < remote || (edversion + '').length !== (remote + '').length) {
                    return new Promise((resolve, reject) => {
                        console.log('开始从远程下载组态文件:', res.data.device.content);
                        api.downloadFile(res.data.device.content, function (event) {
                            // 可选：显示下载进度
                        }).then(res2 => {
                            if (res2 && typeof res2 === 'string' && (res2.startsWith('{"code":') || res2.startsWith('{"success":'))) {
                                try {
                                    const jsonErr = JSON.parse(res2);
                                    if (jsonErr.code !== 200 && !jsonErr.success) {
                                        throw new Error(jsonErr.msg || '下载文件内容格式错误(API报错)');
                                    }
                                } catch (e) {
                                    if (e.message.includes('JSON')) { /* ignore non-json errors */ }
                                    else throw e;
                                }
                            }

                            deviceStore.setItem('content', res2).then(function () {
                                return deviceStore.setItem('edversion', res.data.device.edversion)
                            }).then(() => {
                                console.log('组态文件下载完成并存入本地仓储:', res.data.device.edversion);
                                resolve(res);
                            }).catch(function (err) {
                                console.error('本地仓储写入失败 (deviceStore):', err);
                                reject(new Error('本地仓储写入失败: ' + err.message));
                            });
                        }).catch(e => {
                            console.error('下载组态文件失败 (downloadFile):', e);
                            reject(new Error('下载组态文件失败: ' + (e.message || e)));
                        })
                    })
                }
            }
            console.log('版本比较：未加载远程content');
            return new Promise(resolve => resolve(res));
        })
        .then(async (res) => {
            option['device'] = res.data.device;
            option['templete'] = res.data.templete;
            option['templeteId'] = res.data.device.templeteId;
            spinner.stop();
            App.main(root, option, function (ui) {
                ui.loadTemplate();
            });
        })
        .catch((e) => {
            console.log('api.getConfigurationInfo--error', e)
            spinner.stop();
            Start.showError(root, e.message);
        });
    api.getDeviceDataByKey('t_' + 'test004' + '_' + 'ATTR1').then(async (res) => {
        console.log('getDeviceDataByKey', JSON.stringify(res.data));
    })
};

Start.showError = function (container, text) {
    // 全屏半透明遮罩
    var overlay = document.createElement('div');
    overlay.style.cssText = `
        position: absolute;
        top: 0; left: 0; right: 0; bottom: 0;
        background: rgba(0, 0, 0, 0.6);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 9999;
    `;

    // 错误卡片
    var card = document.createElement('div');
    card.style.cssText = `
        background: linear-gradient(135deg, #2a2a3e 0%, #1a1a2e 100%);
        border: 1px solid rgba(255, 107, 107, 0.4);
        border-radius: 12px;
        padding: 32px 40px;
        max-width: 420px;
        min-width: 280px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 16px;
        box-shadow: 0 8px 32px rgba(255, 107, 107, 0.15), 0 4px 16px rgba(0, 0, 0, 0.3);
    `;

    // 错误图标
    var icon = document.createElement('div');
    icon.style.cssText = `
        width: 56px;
        height: 56px;
        border-radius: 50%;
        background: linear-gradient(135deg, #ff6b6b 0%, #ee5a24 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 28px;
        color: #fff;
        flex-shrink: 0;
    `;
    icon.textContent = '⚠';

    // 错误标题
    var title = document.createElement('div');
    title.style.cssText = `
        color: #ff8a80;
        font-size: 16px;
        font-weight: 600;
        letter-spacing: 1px;
    `;
    title.textContent = '组态加载失败';

    // 错误详情
    var detail = document.createElement('div');
    detail.style.cssText = `
        color: rgba(255, 255, 255, 0.85);
        font-size: 14px;
        line-height: 1.6;
        text-align: center;
        word-break: break-all;
    `;
    mxUtils.write(detail, text);

    card.appendChild(icon);
    card.appendChild(title);
    card.appendChild(detail);
    overlay.appendChild(card);
    container.innerHTML = '';
    container.appendChild(overlay);
};
