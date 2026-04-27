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
