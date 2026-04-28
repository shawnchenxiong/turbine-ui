import { request } from '@/utils/request'

// 角色管理 API
export const getRoleListApi = async (params: any) => {
  return request.get('/sys/role/list', { params })
}

export const addRoleApi = async (data: any) => {
  return request.post('/sys/role/add', data)
}

export const editRoleApi = async (data: any) => {
  return request.put('/sys/role/edit', data)
}

export const deleteRoleApi = async (id: string) => {
  return request.delete('/sys/role/delete', { params: { id } })
}

export const queryAllRolesApi = async () => {
  return request.get('/sys/role/queryall')
}

export const getRoleUserListApi = async (params: { roleId: string, pageNo?: number, pageSize?: number, username?: string }) => {
  return request.get('/sys/user/userRoleList', { params })
}

// 用户管理 API
export const getUserListApi = async (params: any) => {
  return request.get('/sys/user/list', { params })
}

export const addUserApi = async (data: any) => {
  return request.post('/sys/user/add', data)
}

export const editUserApi = async (data: any) => {
  return request.put('/sys/user/edit', data)
}

export const deleteUserApi = async (id: string) => {
  return request.delete('/sys/user/delete', { params: { id } })
}

export const freezeUserApi = async (data: { ids: string; status: number }) => {
  return request.put('/sys/user/frozenBatch', data)
}

export const checkOnlyUserApi = async (params: any) => {
  return request.get('/sys/user/checkOnlyUser', { params })
}

export const checkRoleCodeApi = async (params: any) => {
  return request.get('/sys/role/checkRoleCode', { params })
}

export const duplicateCheckApi = async (params: any) => {
  return request.get('/sys/duplicate/check', { params })
}

export const queryUserRoleApi = async (params: { userid: string }) => {
  return request.get('/sys/user/queryUserRole', { params })
}

// 部门管理 API
export const queryDepartTreeListApi = async () => {
  return request.get('/sys/sysDepart/queryTreeList')
}

export const getUserDepartListApi = async (params: { userId: string }) => {
  return request.get('/sys/user/userDepartList', { params })
}

// 角色用户关联 API
export const addSysUserRoleApi = async (data: { roleId: string; userIdList: string[] }) => {
  return request.post('/sys/user/addSysUserRole', data)
}

export const deleteUserRoleApi = async (params: { roleId: string; userId: string }) => {
  return request.delete('/sys/user/deleteUserRole', { params })
}

export const deleteUserRoleBatchApi = async (data: { roleId: string; userIds: string }) => {
  return request.delete('/sys/user/deleteUserRoleBatch', { data })
}

// 获取所有用户列表（用于添加到角色）
export const getAllUserListApi = async (params: any) => {
  return request.get('/sys/user/list', { params })
}

// ==================== SCADA 组件权限管理 API ====================

// 获取用户的组件权限列表
export const getUserComponentPermissionsApi = async (params: { userId: string }) => {
  return request.get('/sys/user/componentPermissions', { params })
}

// 保存用户的组件权限
export const saveUserComponentPermissionsApi = async (data: {
  userId: string
  roleId: string
  permissions: Array<{
    componentId: string
    canView: boolean
    canOperate: boolean
  }>
}) => {
  return request.post('/sys/user/saveComponentPermissions', data)
}

// 删除用户的组件权限
export const deleteUserComponentPermissionsApi = async (params: { userId: string; roleId: string }) => {
  return request.delete('/sys/user/deleteComponentPermissions', { params })
}

// 获取组态面板的所有组件
export const getPanelComponentsApi = async (params: { deviceId: string }) => {
  return request.get('/rcscada/rcCell/getPanelComponents', { params })
}
