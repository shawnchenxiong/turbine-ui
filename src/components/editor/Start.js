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
    // 增加首屏 API 快速超时与自动重试机制，防止因内网穿透（如花生壳）冷启动导致首屏挂死
    // 首次获取信息的超时阈值设定为 15 秒（放宽以兼容冷启动），若遇到因网络异常或其他偶发抖动导致的挂起，15 秒内立即超时并自动发起重试，重试时将使用全新的网络通道
    const loadConfigWithRetry = (retriesLeft = 2, timeoutMs = 15000) => {
        return api.getConfigurationInfo(option, { timeout: timeoutMs })
            .catch((e) => {
                if (retriesLeft > 0) {
                    console.warn(`[Start] 获取组态基本信息超时或失败，正在尝试重试唤醒网络通道... 剩余重试次数: ${retriesLeft}`, e);
                    return new Promise((resolve) => setTimeout(resolve, 1500))
                        .then(() => loadConfigWithRetry(retriesLeft - 1, timeoutMs));
                }
                throw e;
            });
    };

    return loadConfigWithRetry()
        .then(async (res) => {
            if (res.code !== 200) {
                throw new Error(res.msg);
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
                        // 增加下载自动重试机制，应对由于文件刚刚写入未完成或处于锁定状态（常见于 Windows 服务器文件共享冲突）产生的短暂 500 错误
                        // 每次重试间隔 1.5 秒，最多重试 3 次
                        const downloadWithRetry = (retries = 3, delayMs = 1500) => {
                            return api.downloadFile(res.data.device.content, function (event) {
                                // 可选：显示下载进度
                            }).catch((err) => {
                                if (retries > 0) {
                                    console.warn(`[Start] 下载组态文件失败，可能文件仍被写锁占用，将在 ${delayMs / 1000} 秒后重试... 剩余次数: ${retries}`, err);
                                    return new Promise((resolve) => setTimeout(resolve, delayMs))
                                        .then(() => downloadWithRetry(retries - 1, delayMs));
                                }
                                throw err;
                            });
                        };

                        downloadWithRetry().then(res2 => {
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
            console.error('api.getConfigurationInfo--error', e);
            spinner.stop();
            var errMsg = e && e.message ? e.message : (e ? String(e) : '未知错误');
            if (errMsg === 'null' || errMsg === 'undefined') {
                errMsg = '接口请求失败，请检查后端服务是否正常';
            }
            Start.showError(root, errMsg);
            throw e;
        });
        // api.getHistoryDataBySn({
        //     startTime: 1769213901000,
        //     endTime: 1769217501000,
        //     sn: ['t_device001_MX0', 't_device001_MX1']
        // }).then(async (res) => {
        //     console.log('getDeviceDataByKey', JSON.stringify(res));
        // })
};

Start.showError = function (container, text) {
    var node = document.createElement('div');
    node.style.cssText = `
        width:200px;
        height:200px;
        display: flex;
        flex-direction: column;
        align-items: center;
        position: absolute;
        top: calc(50% - 100px);
        left: calc(50% - 100px);
    `;
    var lable = document.createElement('div');
    mxUtils.write(lable, text);
    node.appendChild(lable);
    container.innerHTML = '';
    container.appendChild(node);
};
