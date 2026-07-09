/* eslint-disable */
// 会话级权限状态单例。整个编辑器/预览页生命周期共享一份。
export const permissionState = {
  chromeless: false,            // true=预览/运行态；false=编辑态
  roleCodes: null,              // 当前用户角色码数组；null=身份未知（fail open）
  rolesCatalog: [],             // [{id, roleCode, roleName}]（来自 queryall，供面板下拉）
  zonePolicy: { version: 1, components: {} }, // 组件级策略 {<cellId>: {see/operate/edit:[roleCode]}}，未配置的组件=开放；保存时序列化进 XML
  zonesFetched: false,
};
