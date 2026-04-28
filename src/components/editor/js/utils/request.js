/* eslint-disable */

import axios from './axios';
import { ElMessage } from 'element-plus';

import { mxRemoteServerRoot } from '../../constant';

// 是否正在处理 token 失效跳转，防止多个请求同时失败导致多次弹窗
let isTokenExpired = false;

const handleTokenExpired = () => {
	if (isTokenExpired) return;
	isTokenExpired = true;
	ElMessage.error('登录已失效，请重新登录');
	localStorage.removeItem('token');
	localStorage.removeItem('Access-Token');
	localStorage.removeItem('isLoggedIn');

	setTimeout(() => {
		isTokenExpired = false;
		window.location.href = '#/login';
	}, 1500);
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

		/**
		 * 判断是否为绝对 URL 的静态资源请求（如 /profile/upload/ 下的 .txt 组态文件）。
		 *
		 * Jeecg-Boot 的 Shiro 配置中，/profile/** 被设置为 anon（匿名可访问），
		 * 但只要请求 Header 中携带了 X-Access-Token，JwtFilter 就会强制校验其有效性。
		 * 若 token 来自不同后端实例（如切换穿透地址后 token 已失效），就会触发 401。
		 *
		 * 因此：对绝对 URL 的资源下载请求，不附加鉴权 Header，让 Shiro anon 规则真正生效。
		 */
		const requestUrl = config.url || '';
		const isAbsoluteUrl = /^https?:\/\//i.test(requestUrl);
		const isStaticResource = requestUrl.includes('/profile/') || requestUrl.includes('/upload/');

		if (!isStaticResource) {
			// 非静态资源请求：附加 Token（优先从 localStorage 取，其次从 URL 参数取）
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
		} else {
			// 静态资源请求（/profile/upload/** 等匿名路径）：
			// 不附加任何鉴权 Header，让 Shiro 的 anon 规则直接放行，避免 JwtFilter 校验失效 token。
			console.log('[request.js] 静态资源请求，跳过 Token 附加:', requestUrl);
		}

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
			// 静态资源下载（组态文件等）的 401 不触发全局登出，
			// 仅 reject 让 SCADA 引擎自行处理错误
			const errUrl = (error.config && error.config.url) || '';
			const isFileDownload = errUrl.includes('/profile/') || errUrl.includes('/upload/');
			if (!isFileDownload) {
				handleTokenExpired();
			}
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
