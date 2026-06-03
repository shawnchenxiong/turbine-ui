/**
 * 转化为vue
 */

// TODO 需要配置editor 的在静态资源根路径 也就是将 rcscada 文件夹放在 static 目录中
export const mxImageBasePath = '/static';
export const mxBasePath = '/static';

// 开发环境优先使用主应用的 Vite 代理路径（VITE_API_BASE_URL，如 /jeecg-boot），
// 若未定义则降级使用 VITE_APP_BASE_API，避免直接请求外部服务器导致 CORS。
// 生产环境则直接使用直连的 API 根路径 VITE_APP_API_URL。
export const mxRemoteServerRoot = import.meta.env.DEV
    ? (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_APP_BASE_API)
    : import.meta.env.VITE_APP_API_URL;
export const mxRemoteImageRoot = import.meta.env.DEV
    ? (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_APP_BASE_API)
    : import.meta.env.VITE_APP_API_URL;

// RC-MQTT 组态数据通道配置（从 .env 读取）
export const rcMqttConfig = {
    url: import.meta.env.VITE_APP_RC_MQTT_URL || '',
    username: import.meta.env.VITE_APP_RC_MQTT_USERNAME || '',
    password: import.meta.env.VITE_APP_RC_MQTT_PASSWORD || '',
};

export const wsApiUrl = import.meta.env.VITE_APP_WS_API_URL || '';

// 监控点位跳转的第三方/后端页面地址（可通过配置文件配置）
export const rcDeviceJumpUrl = import.meta.env.VITE_APP_DEVICE_JUMP_URL || '';

// todo syz
// export const mxRemoteServerRoot = `${window.location.protocol}//${window.location.hostname}:8088/jeecg-boot`;
// export const mxRemoteImageRoot = `${window.location.protocol}//${window.location.hostname}:8088/jeecg-boot`;

// export const mxRemoteServerRoot = `${window.location.protocol}//${window.location.hostname}:8090`;
// export const mxRemoteImageRoot = `${window.location.protocol}//${window.location.hostname}:8090`;

export const PRESENT_COLORS = [
    "E6D0DE",
    "CDA2BE",
    "B5739D",
    "E1D5E7",
    "C3ABD0",
    "A680B8",
    "D4E1F5",
    "A9C4EB",
    "7EA6E0",
    "D5E8D4",
    "9AC7BF",
    "67AB9F",
    "D5E8D4",
    "B9E0A5",
    "97D077",
    "FFF2CC",
    "FFE599",
    "FFD966",
    "FFF4C3",
    "FFCE9F",
    "FFB570",
    "F8CECC",
    "F19C99",
    "EA6B66",
];

export const DEFAULT_COLORS = [
    "FFFFFF",
    "E6E6E6",
    "CCCCCC",
    "B3B3B3",
    "999999",
    "808080",
    "666666",
    "4D4D4D",
    "333333",
    "1A1A1A",
    "000000",
    "FFCCCC",
    "FFE6CC",
    "FFFFCC",
    "E6FFCC",
    "CCFFCC",
    "CCFFE6",
    "CCFFFF",
    "CCE5FF",
    "CCCCFF",
    "E5CCFF",
    "FFCCFF",
    "FFCCE6",
    "FF9999",
    "FFCC99",
    "FFFF99",
    "CCFF99",
    "99FF99",
    "99FFCC",
    "99FFFF",
    "99CCFF",
    "9999FF",
    "CC99FF",
    "FF99FF",
    "FF99CC",
    "FF6666",
    "FFB366",
    "FFFF66",
    "B3FF66",
    "66FF66",
    "66FFB3",
    "66FFFF",
    "66B2FF",
    "6666FF",
    "B266FF",
    "FF66FF",
    "FF66B3",
    "FF3333",
    "FF9933",
    "FFFF33",
    "99FF33",
    "33FF33",
    "33FF99",
    "33FFFF",
    "3399FF",
    "3333FF",
    "9933FF",
    "FF33FF",
    "FF3399",
    "FF0000",
    "FF8000",
    "FFFF00",
    "80FF00",
    "00FF00",
    "00FF80",
    "00FFFF",
    "007FFF",
    "0000FF",
    "7F00FF",
    "FF00FF",
    "FF0080",
    "CC0000",
    "CC6600",
    "CCCC00",
    "66CC00",
    "00CC00",
    "00CC66",
    "00CCCC",
    "0066CC",
    "0000CC",
    "6600CC",
    "CC00CC",
    "CC0066",
    "990000",
    "994C00",
    "999900",
    "4D9900",
    "009900",
    "00994D",
    "009999",
    "004C99",
    "000099",
    "4C0099",
    "990099",
    "99004D",
    "660000",
    "663300",
    "666600",
    "336600",
    "006600",
    "006633",
    "006666",
    "003366",
    "000066",
    "330066",
    "660066",
    "660033",
    "330000",
    "331A00",
    "333300",
    "1A3300",
    "003300",
    "00331A",
    "003333",
    "001933",
    "000033",
    "190033",
    "330033",
    "33001A",
];
