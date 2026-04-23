/**
 * 转化为vue
 */

// TODO 需要配置editor 的在静态资源根路径 也就是将 rcscada 文件夹放在 static 目录中
export const mxImageBasePath = '/static';
export const mxBasePath = '/static';

/**
 * 编辑器后端根地址
 *
 * 优先使用 VITE_API_BASE_URL（相对路径，如 /jeecg-boot），
 * 该路径与主应用 axios 实例共用同一个 Vite 代理，确保登录 token 有效。
 *
 * 若 VITE_API_BASE_URL 未配置（生产环境独立部署），则回退到
 * VITE_APP_API_URL（绝对地址）。
 *
 * 注意：不能直接用 VITE_APP_API_URL 作为 baseURL，因为开发时
 * 主应用走代理（/jeecg-boot）登录，而绝对地址可能指向不同的后端
 * 实例（如内网穿透地址），两者 JWT 密钥不同，会导致 token 校验失败。
 */
export const mxRemoteServerRoot =
    import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_APP_API_URL;
export const mxRemoteImageRoot =
    import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_APP_API_URL;

// === 备用直连配置（如需编辑器单独指向特定后端，取消下方注释并注释上方配置）===
// export const mxRemoteServerRoot = import.meta.env.VITE_APP_API_URL;
// export const mxRemoteImageRoot  = import.meta.env.VITE_APP_API_URL;

// RC-MQTT 组态数据通道配置（从 .env 读取 EMQX 地址）
export const rcMqttConfig = {
    url: import.meta.env.VITE_APP_RC_MQTT_URL || '',
    username: import.meta.env.VITE_APP_RC_MQTT_USERNAME || '',
    password: import.meta.env.VITE_APP_RC_MQTT_PASSWORD || '',
};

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
