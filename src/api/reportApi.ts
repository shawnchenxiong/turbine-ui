import axios from 'axios';

const baseURL = import.meta.env.VITE_APP_API_URL;

const reportHttp = axios.create({
    baseURL,
    timeout: 10000,
});

reportHttp.interceptors.request.use((config) => {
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

export const getReportOptions = () => {
    return reportHttp.get('/statements/statements/options');
};

export const getReportById = (id: string) => {
    return reportHttp.get('/statements/statements/queryById', { params: { id } });
};
