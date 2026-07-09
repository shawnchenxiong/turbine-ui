import axios from 'axios';

// 使用配置中的真实后端获取组态列表
const baseURL = import.meta.env.VITE_APP_API_URL;

const scadaHttp = axios.create({
    baseURL,
    timeout: 10000,
});

// 请求拦截器 —— 统一注入 Token 和 tenant-id
scadaHttp.interceptors.request.use((config) => {
    const token = localStorage.getItem('token') || localStorage.getItem('Access-Token');
    const tenantId = localStorage.getItem('tenant_id') || '0';

    if (token) {
        config.headers['X-Access-Token'] = token;
        config.headers['Authorization'] = `Bearer ${token}`;
    }
    config.headers['tenant-id'] = tenantId;

    return config;
}, (error) => {
    return Promise.reject(error);
});

// 响应拦截器 —— 处理 token 失效，但不触发全局重定向（由主应用统一处理）
scadaHttp.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && (error.response.status === 401 || error.response.status === 403)) {
            console.warn('[scadaApi] 收到 401/403 响应，token 可能已失效');
        }
        return Promise.reject(error);
    }
);

export const getScadaList = () => {
    return scadaHttp.get('/app/none/configuration/list');
};

export const getScadaConfigInfo = (deviceId: string) => {
    return scadaHttp.get(`/app/none/configuration/${deviceId}`);
};

export const downloadScadaFile = (path: string) => {
    return scadaHttp.get(path, { responseType: 'text' });
};

export const updateScadaSort = (data: Record<string, { sort: number; menuState: number; display: number; period: number }>) => {
    return scadaHttp.post('/configuration/device/updateSort', data);
};


