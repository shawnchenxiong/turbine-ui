/* eslint-disable */

import axios from './axios';
import { ElMessage } from 'element-plus';

import { mxRemoteServerRoot } from '../../constant';

// SCADA 编辑器的请求不应触发主应用的全局登出。
// 显示错误提示，但不跳转登录页。
const handleTokenExpired = () => {
	console.warn('[SCADA request] 收到 401/403 响应，SCADA 编辑器不触发全局登出');
	// 在页面上显示醒目的错误提示
	const existing = document.getElementById('scada-auth-error-toast');
	if (existing) return; // 避免重复弹出
	const toast = document.createElement('div');
	toast.id = 'scada-auth-error-toast';
	toast.style.cssText = `
		position: fixed; top: 0; left: 0; right: 0; bottom: 0;
		background: rgba(0,0,0,0.6);
		display: flex; align-items: center; justify-content: center;
		z-index: 99999;
	`;
	const card = document.createElement('div');
	card.style.cssText = `
		background: linear-gradient(135deg, #2a2a3e 0%, #1a1a2e 100%);
		border: 1px solid rgba(255,107,107,0.4);
		border-radius: 12px;
		padding: 32px 40px;
		max-width: 400px;
		text-align: center;
		box-shadow: 0 8px 32px rgba(255,107,107,0.15), 0 4px 16px rgba(0,0,0,0.3);
	`;
	card.innerHTML = `
		<div style="width:56px;height:56px;border-radius:50%;background:linear-gradient(135deg,#ff6b6b,#ee5a24);display:flex;align-items:center;justify-content:center;font-size:28px;color:#fff;margin:0 auto 16px;">⚠</div>
		<div style="color:#ff8a80;font-size:16px;font-weight:600;margin-bottom:12px;">登录已失效</div>
		<div style="color:rgba(255,255,255,0.85);font-size:14px;line-height:1.6;margin-bottom:20px;">SCADA 组态页面认证失败（401），请刷新页面或重新登录。</div>
		<button style="background:linear-gradient(135deg,#4facfe,#00f2fe);color:#fff;border:none;padding:10px 28px;border-radius:8px;font-size:14px;cursor:pointer;font-weight:500;" onclick="document.getElementById('scada-auth-error-toast').remove();window.location.reload();">刷新页面</button>
	`;
	toast.appendChild(card);
	document.body.appendChild(toast);
};

// 创建axios实例
const service = axios.create({
	baseURL: mxRemoteServerRoot, // api的base_url
	timeout: 60000, // 请求超时时间
});

// request拦截器
service.interceptors.request.use(
	(config) => {
		removePending(config);
		!config.repeatRequest && addPending(config);
		// 打开loading
		if (config.loading) {
			LoadingInstance._count++;
			if (LoadingInstance._count === 1) {
				openLoading(config.loadingDom);
			}
		}

		// 所有请求统一附加 Token 和 tenant-id
		const searchParams = window.location.search ? new URLSearchParams(window.location.search) : new URLSearchParams();
		const hashParams = window.location.hash.split('?')[1] ? new URLSearchParams(window.location.hash.split('?')[1]) : new URLSearchParams();
		const urlParams = searchParams.toString() ? searchParams : hashParams;
		const token = localStorage.getItem('token') || localStorage.getItem('Access-Token') || urlParams.get('token') || urlParams.get('tt');
		if (token) {
			config.headers['X-Access-Token'] = token;
			config.headers['Authorization'] = `Bearer ${token}`;
		}
		const tenantId = localStorage.getItem('TENANT_ID') || localStorage.getItem('tenantId') || localStorage.getItem('tenant_id') || urlParams.get('tenantId') || '0';
		config.headers['tenant-id'] = tenantId;

		return config;
	},
	(error) => {
		console.log(error);
		Promise.reject(error);
	}
);

// respone拦截器
service.interceptors.response.use(
	(response) => {
		// 已完成请求的删除请求中数组
		removePending(response.config);
		// 关闭loading
		if (response.config.loading) {
			closeLoading();
		}

		const { data } = response;
		// 处理 token 失效
		if (data && (data.code === 401 || data.code === 403 || (data.message && (data.message.includes('token失效') || data.message.includes('未登录'))))) {
			handleTokenExpired();
			return Promise.reject(new Error(data.message || '登录失效'));
		}

		if (response.status != 200 || !response.data) {
			return Promise.reject(new Error('请求错误'));
		}
		return response.data;
	},
	(error) => {
		error.config && removePending(error.config);
		// 关闭loading
		if (error.config && error.config.loading) {
			closeLoading();
		}
		console.log('err' + error); // for debug

		if (error.response && (error.response.status === 401 || error.response.status === 403)) {
			handleTokenExpired();
		}

		return Promise.reject(error);
	}
);

// --------------------------------取消接口重复请求的函数-----------------------------------
// axios.js
const pendingMap = new Map();
/**
 * 生成每个请求唯一的键
 * @param {*} config
 * @returns string
 */
function getPendingKey(config) {
	let { url, method, params, data } = config;
	if (typeof data === 'string') data = JSON.parse(data); // response里面返回的config.data是个字符串对象
	return [url, method, JSON.stringify(params), JSON.stringify(data)].join('&');
}

/**
 * 储存每个请求唯一值, 也就是cancel()方法, 用于取消请求
 * @param {*} config
 */
function addPending(config) {
	const pendingKey = getPendingKey(config);
	config.cancelToken =
		config.cancelToken ||
		new axios.CancelToken((cancel) => {
			if (!pendingMap.has(pendingKey)) {
				pendingMap.set(pendingKey, cancel);
			}
		});
}
/**
 * 删除重复的请求
 * @param {*} config
 */
function removePending(config) {
	const pendingKey = getPendingKey(config);
	if (pendingMap.has(pendingKey)) {
		const cancelToken = pendingMap.get(pendingKey);
		cancelToken(pendingKey);
		pendingMap.delete(pendingKey);
	}
}
// ----------------------------------loading的函数-------------------------------
const LoadingInstance = {
	_target: null, // 保存Loading实例
	_count: 0,
};
function openLoading(loadingDom) {
	/* LoadingInstance._target = Loading.service({
	lock: true,
	text: '数据正在加载中',
	spinner: 'el-icon-loading',
	background: 'rgba(25, 32, 53, 1)',
	target: loadingDom || 'body',
  }) */
}
function closeLoading() {
	if (LoadingInstance._count > 0) LoadingInstance._count--;
	if (LoadingInstance._count === 0) {
		/* LoadingInstance._target.close()
	LoadingInstance._target = null */
	}
}

export default service;
