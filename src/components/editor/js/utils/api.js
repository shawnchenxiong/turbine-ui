/* eslint-disable */

import request from './request';

// ============================================
// 初始化 API 对象
// ============================================
const api = {};

// 获取 token 和 tenant-id
const token = localStorage.getItem('Access-Token');
const tenantId = localStorage.getItem('TENANT_ID');

// 设置 headers
const headers = {
    'Content-Type': 'application/json'
};
if (token) {
    headers['X-Access-Token'] = token; // 根据实际情况添加 token
}
if (tenantId) {
    headers['tenant-id'] = tenantId;
}

// ============================================
// API 方法定义
// ============================================

// 规范化路径：处理后端可能返回的绝对文件路径
api.normalizePath = function (path) {
    if (!path || typeof path !== 'string') return path;
    // 如果是绝对路径（包含 /data/rcscada/），尝试转换为相对路径或处理掉前缀
    if (path.indexOf('/data/rcscada/') !== -1) {
        console.warn('[API] Detected absolute server path, normalizing:', path);
        // 通常我们只需要相对路径部分，或者 stripping 掉服务器根路径
        // 尝试找到 'upload/' 并保留其后的部分
        const uploadIdx = path.indexOf('upload/');
        if (uploadIdx !== -1) {
            return '/' + path.substring(uploadIdx);
        }
        // 回导：直接去掉前缀
        return path.replace('/data/rcscada/', '/');
    }
    return path;
};

api.saveConfigurationInfo = function (params) {
    return request({
        url: '/app/none/configuration/save',
        method: 'post',
        data: { ...params },
    });
};

api.getConfigurationList = function () {
    return request({
        url: '/app/none/configuration/list',
        method: 'get',
        params: {},
    });
};

api.getConfigurationDeviceList = function (params) {
    return request({
        url: '/configuration/device/list',
        method: 'get',
        repeatRequest: true,
        params: Object.assign({ column: 'createTime', order: 'desc', pageNo: 1, pageSize: 1000 }, params || {}),
    });
};

api.getCollectList = function () {
    return request({
        url: '/app/none/configuration/collect/list',
        method: 'get',
        params: {},
    });
};
api.saveCollect = function (params) {
    return request({
        url: '/app/none/configuration/collect/save',
        method: 'post',
        data: { ...params },
    });
};

/**
 * 获取组态的基本配置信息
 * @param {Object} option - 配置项，必须包含 deviceId 属性
 * @param {Object} [extraConfig] - 可选的额外 Axios 配置，例如自定义超时时间 timeout 等
 * @returns {Promise} Axios 请求 Promise 对象
 */
api.getConfigurationInfo = function (option, extraConfig = {}) {
    return request({
        url: `/app/none/configuration/${option.deviceId}`,
        method: 'get',
        params: {},
        ...extraConfig,
    });
};

api.getDeviceDataByKey = function (key) {
    return request({
        url: `/app/none/configuration/deviceData/${key}`,
        method: 'get',
        params: {},
    });
};

api.getHistoryDataBySn = function (params) {
    if (params.sn && Array.isArray(params.sn)) {
        params.sn = params.sn.join(',');
    }
    return request({
        url: `/app/none/configuration/getHistoryDataBySn`,
        method: 'get',
        params: params,
        timeout: 15000, // 历史数据查询使用较短超时，避免阻塞实时数据渲染
    });
};


api.getDeviceNameList = function () {
    return request({
        url: '/device/getNameList',
        method: 'get',
        params: {},
    })
}

api.getDeviceList = function (params) {
    return request({
        url: '/device/list',
        method: 'get',
        params: params,
    });
};

api.findDeviceById = function (params) {
    return request({
        url: '/device/findDeviceById',
        method: 'get',
        params: params,
    });
};

api.editMonitor = function (params) {
    return request({
        url: '/device/editMonitor',
        method: 'put',
        data: params,
    });
};

api.uploadFile = function (file, options = {}) {
    const formData = new FormData();
    formData.append('file', file);
    return request.post(`/app/none/upload/file`, formData, {
        headers: {
            'Content-Type': 'multipart/form-data'
        },
        timeout: options.timeout || 180000,
        repeatRequest: true,
        onUploadProgress: options.onUploadProgress
    });
};
api.uploadContent = function (deviceId, file) {
    const formData = new FormData();
    formData.append('file', file);
    return request.post(`/app/none/upload/content/${deviceId}`, formData, {
        headers: {
            'Content-Type': 'multipart/form-data'
        }
    });
};
api.downloadFile = function (path, progressCallBack) {
    // 确保下载路径是规范化的
    const normalizedPath = api.normalizePath(path);
    return request({
        'method': 'get',
        'url': normalizedPath,
        'responseType': 'text',
        onDownloadProgress: function (progressEvent) {
            if (progressCallBack) {
                progressCallBack(progressEvent);
            }
        }
    });
};

api.getModuleInfo = function () {
    return request({
        url: '/app/none/configuration/getModuleInfo',
        method: 'get',
        params: {},
    });
};

api.getRcScript = function (params) {
    return request({
        url: '/rcscada/rcCellScript/getRcScript',
        method: 'get',
        params: params,
    });
};
api.saveCellScript = function (params) {
    return request({
        url: '/app/none/configuration/cellScript/save',
        method: 'post',
        data: params,
        headers: {
            'Content-Type': 'application/json' // 确保 Content-Type 设置为 application/json
        }
    });
};

// 获取全局脚本
api.getGlobalScriptByDeviceId = function (params) {
    return request({
        url: '/rcscada/rcCellScript/getGlobalScriptByDeviceId',
        method: 'get',
        params: params,
        headers: headers
    });
};
// 保存全局脚本
api.saveGlobalScriptByDeviceId = function (params) {
    return request({
        url: '/rcscada/rcCellScript/saveGlobalScriptByDeviceId',
        method: 'post',
        data: params,
        headers: headers
    });
};

api.getDataByMysqlStatement = function (sql) {
    return request({
        url: '/executeSql/getDataByMysqlStatement',
        method: 'get',
        params: { sql: sql },
        headers: headers
    });
};
api.getDataByTdStatement = function (sql) {
    return request({
        url: '/executeSql/getDataByTdStatement',
        method: 'get',
        params: { sql: sql },
        headers: headers
    });
};


api.getFolderList = function () {
    return request({
        url: '/iconManagement/findRcFolder',
        method: 'get',
        params: {},
    });
};

api.addDataDistribution = function (params) {
    return request({
        url: '/dataDistribution/add',
        method: 'post',
        data: params,
        headers: headers
    });
};

api.upData = function (params) {
    return request({
        url: '/configuration/device/upData',
        method: 'get',
        params: params,
    });
};

api.sendMqtt = function (params) {
    return request({
        url: '/configuration/device/sendMqtt',
        method: 'post',
        data: params,
        headers: headers
    });
};

api.getAllAlarm = function (params) {
    return request({
        url: '/log/getAllAlarm',
        method: 'get',
        params: params,
    });
};

// 获取模板库分组和模板数据
api.getGroupsWithTemplates = function () {
    return request({
        url: '/configuration/device/getGroupsWithTemplates',
        method: 'get',
        params: {},
        headers: headers
    });
};

// Control Panel Mock API
api.saveControlPanel = function (params) {
    return new Promise((resolve) => {
        let panels = JSON.parse(localStorage.getItem('rc_control_panels') || '[]');

        if (params.id) {
            // 检查是否存在以进行更新
            const index = panels.findIndex(p => p.id == params.id);
            if (index !== -1) {
                panels[index] = params;
            } else {
                panels.push(params);
            }
        } else {
            params.id = Date.now().toString();
            panels.push(params);
        }

        localStorage.setItem('rc_control_panels', JSON.stringify(panels));
        resolve({ data: { code: 200, msg: 'success', data: params } });
    });
};

api.getControlPanelList = function () {
    return new Promise((resolve) => {
        let panels = JSON.parse(localStorage.getItem('rc_control_panels') || '[]');
        // Add a default sample if empty for testing
        if (panels.length === 0) {
            panels.push({ id: 'sample_1', name: '示例控制面板', content: '' });
        }
        resolve({ data: { code: 200, msg: 'success', data: panels } });
    });
};


api.deleteControlPanel = function (id) {
    return new Promise((resolve) => {
        let panels = JSON.parse(localStorage.getItem('rc_control_panels') || '[]');
        panels = panels.filter(p => p.id != id);
        localStorage.setItem('rc_control_panels', JSON.stringify(panels));
        resolve({ data: { code: 200, msg: 'success' } });
    });
};

// === Remote Control Panel API ===

api.saveControlPanelRemote = function (params) {
    return request({
        url: '/sxScadaPanelInfo/save',
        method: 'post',
        data: params,
    });
};

api.getControlPanelListRemote = function (params) {
    return request({
        url: '/sxScadaPanelInfo/list',
        method: 'get',
        params: params,
    });
};

api.getControlPanelByIdRemote = function (params) {
    return request({
        url: '/sxScadaPanelInfo/queryById',
        method: 'get',
        params: params,
    });
};

api.deleteControlPanelRemote = function (params) {
    return request({
        url: '/sxScadaPanelInfo/delete',
        method: 'delete',
        params: params,
    });
};

api.getMonitorList = function (params) {
    return request({
        url: '/device/getMonitorList',
        method: 'get',
        params: params,
    });
};

api.findMonitorById = function (params) {
    return request({
        url: '/device/findMonitorById',
        method: 'get',
        params: params,
    });
};

// 根据正则规则查询匹配的监控点位
// 替代原来的全量设备遍历 + 客户端过滤方案，由服务端直接返回匹配结果
// @param {Object} params - { regexSn: string, regexFunction: string }
api.findMonitorByRegex = function (params) {
    return request({
        url: '/device/findMonitorByRegex',
        method: 'get',
        params: params,
    });
};

api.getWarnList = function (params) {
    return request({
        url: '/warn/list',
        method: 'get',
        params: params,
    });
};

api.editWarn = function (data) {
    return request({
        url: '/warn/edit',
        method: 'put',
        data: data,
    });
};

api.addWarn = function (data) {
    return request({
        url: '/warn/add',
        method: 'post',
        data: data,
    });
};

// ============================================
// 导出 API 对象
// ============================================
export default api;
