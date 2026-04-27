import type { WaterQualityData } from './water-treatment'

export interface WaterQualityMetric {
  label: string
  value: number
  unit: string
}

export interface FlowSection {
  flowRate: number
  flowUnit: string
  metrics: WaterQualityMetric[]
}

export interface ChemicalConsumption {
  carbonDosage: number
  carbonDosageUnit: string
  carbonPerThousandTon: number
  carbonPerThousandTonUnit: string
}

export interface OutletQualityItem {
  label: string
  value: number
  unit: string
  percentage: number
}

export interface RemovalRateItem {
  pollutant: string
  rate: number
  compliance: number
}

export interface MonthlyComplianceItem {
  label: string
  value: number
  unit: string
  percentage: number
}

export type TrendMetric = 'flow' | 'nh3n' | 'tn' | 'cod' | 'tp' | 'ss'

export interface TrendDataPoint {
  time: string
  inlet: number
  outlet: number
}
