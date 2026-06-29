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
  return request.get('/api/ww/dashboard/inlet')
}

export async function getOutletData(): Promise<ApiResponse<FlowSection>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockOutletData() }
  }
  return request.get('/api/ww/dashboard/outlet')
}

export async function getChemicalConsumption(): Promise<ApiResponse<ChemicalConsumption>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockChemicalConsumption() }
  }
  return request.get('/api/ww/dashboard/chemical-consumption')
}

export async function getOutletQuality(): Promise<ApiResponse<OutletQualityItem[]>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockOutletQuality() }
  }
  return request.get('/api/ww/dashboard/outlet-quality')
}

export async function getRemovalRates(): Promise<ApiResponse<RemovalRateItem[]>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockRemovalRates() }
  }
  return request.get('/api/ww/dashboard/removal-rates')
}

export async function getMonthlyCompliance(): Promise<ApiResponse<MonthlyComplianceItem[]>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockMonthlyCompliance() }
  }
  return request.get('/api/ww/dashboard/monthly-compliance')
}

export async function getTrendData(_metric?: TrendMetric): Promise<ApiResponse<TrendDataPoint[]>> {
  if (import.meta.env.VITE_MOCK !== 'false') {
    await new Promise(resolve => setTimeout(resolve, 300))
    return { code: 200, message: 'success', data: mockTrendData() }
  }
  return request.get('/api/ww/dashboard/trend', { params: { metric: _metric } })
}
