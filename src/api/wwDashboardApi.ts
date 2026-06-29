/**
 * 鹤问湖二期综合信息大屏 API
 */

import { request } from '@/utils/request'
import type { ApiResponse } from '@/api/types/es-dashboard'
import type {
  FlowSection,
  ChemicalConsumption,
  OutletQualityItem,
  RemovalRateItem,
  MonthlyComplianceItem,
  TrendDataPoint,
  TrendMetric,
} from '@/api/types/ww-dashboard'
import {
  mockInletData,
  mockOutletData,
  mockChemicalConsumption,
  mockOutletQuality,
  mockRemovalRates,
  mockMonthlyCompliance,
  mockTrendData,
} from '@/api/mock/ww-dashboard'

export async function getInletData(): Promise<ApiResponse<FlowSection>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockInletData() }
  }
  // 【架构与安全审计】不使用 mock 且后端未提供真实接口时，直接返回空数据，防止产生 404 错误
  return { code: 200, message: 'no-request', data: null as any }
}

export async function getOutletData(): Promise<ApiResponse<FlowSection>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockOutletData() }
  }
  // 【架构与安全审计】不使用 mock 且后端未提供真实接口时，直接返回空数据，防止产生 404 错误
  return { code: 200, message: 'no-request', data: null as any }
}

export async function getChemicalConsumption(): Promise<ApiResponse<ChemicalConsumption>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockChemicalConsumption() }
  }
  // 【架构与安全审计】不使用 mock 且后端未提供真实接口时，直接返回空数据，防止产生 404 错误
  return { code: 200, message: 'no-request', data: null as any }
}

export async function getOutletQuality(): Promise<ApiResponse<OutletQualityItem[]>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockOutletQuality() }
  }
  // 【架构与安全审计】不使用 mock 且后端未提供真实接口时，直接返回空数组，防止产生 404 错误
  return { code: 200, message: 'no-request', data: [] }
}

export async function getRemovalRates(): Promise<ApiResponse<RemovalRateItem[]>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockRemovalRates() }
  }
  // 【架构与安全审计】不使用 mock 且后端未提供真实接口时，直接返回空数组，防止产生 404 错误
  return { code: 200, message: 'no-request', data: [] }
}

export async function getMonthlyCompliance(): Promise<ApiResponse<MonthlyComplianceItem[]>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockMonthlyCompliance() }
  }
  // 【架构与安全审计】不使用 mock 且后端未提供真实接口时，直接返回空数组，防止产生 404 错误
  return { code: 200, message: 'no-request', data: [] }
}

export async function getTrendData(_metric?: TrendMetric): Promise<ApiResponse<TrendDataPoint[]>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockTrendData() }
  }
  // 【架构与安全审计】不使用 mock 且后端未提供真实接口时，直接返回空数组，防止产生 404 错误
  return { code: 200, message: 'no-request', data: [] }
}
