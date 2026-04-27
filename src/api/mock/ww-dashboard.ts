import type {
  FlowSection,
  ChemicalConsumption,
  OutletQualityItem,
  RemovalRateItem,
  MonthlyComplianceItem,
  TrendDataPoint,
} from '../types/ww-dashboard'

export function mockInletData(): FlowSection {
  return {
    flowRate: 3446.98,
    flowUnit: 'm³/h',
    metrics: [
      { label: 'PH', value: 7.2, unit: '' },
      { label: 'SS', value: 180, unit: 'mg/L' },
      { label: 'COD', value: 320, unit: 'mg/L' },
      { label: 'NH3-N', value: 35, unit: 'mg/L' },
      { label: 'TP', value: 3.8, unit: 'mg/L' },
      { label: 'TN', value: 42, unit: 'mg/L' },
    ],
  }
}

export function mockOutletData(): FlowSection {
  return {
    flowRate: 2982.24,
    flowUnit: 'm³/h',
    metrics: [],
  }
}

export function mockChemicalConsumption(): ChemicalConsumption {
  return {
    carbonDosage: +(Math.random() * 0.5 + 2.0).toFixed(2),
    carbonDosageUnit: 'L',
    carbonPerThousandTon: +(Math.random() * 0.3 + 0.6).toFixed(2),
    carbonPerThousandTonUnit: 'L/KT',
  }
}

export function mockOutletQuality(): OutletQualityItem[] {
  return [
    { label: 'PH', value: +(Math.random() * 0.5 + 7.0).toFixed(2), unit: '', percentage: +(Math.random() * 5 + 70).toFixed(1) },
    { label: 'SS', value: +(Math.random() * 3 + 4).toFixed(2), unit: 'mg/L', percentage: +(Math.random() * 10 + 50).toFixed(1) },
    { label: 'COD', value: +(Math.random() * 5 + 15).toFixed(2), unit: 'mg/L', percentage: +(Math.random() * 10 + 8).toFixed(1) },
    { label: 'NH3-N', value: +(Math.random() * 0.3 + 0.2).toFixed(3), unit: 'mg/L', percentage: +(Math.random() * 5 + 5).toFixed(1) },
    { label: 'TP', value: +(Math.random() * 0.1 + 0.3).toFixed(4), unit: 'mg/L', percentage: +(Math.random() * 10 + 70).toFixed(1) },
    { label: 'TN', value: +(Math.random() * 2 + 9).toFixed(3), unit: 'mg/L', percentage: +(Math.random() * 10 + 65).toFixed(1) },
    { label: 'RCL', value: +(Math.random() * 0.05 + 0.01).toFixed(3), unit: 'mg/L', percentage: +(Math.random() * 1).toFixed(2) },
  ]
}

export function mockRemovalRates(): RemovalRateItem[] {
  return [
    { pollutant: 'NH3-N', rate: +(Math.random() * 2 + 97).toFixed(2), compliance: 100 },
    { pollutant: 'TN', rate: +(Math.random() * 15 + 50).toFixed(2), compliance: 100 },
    { pollutant: 'COD', rate: +(Math.random() * 3 + 95).toFixed(2), compliance: 100 },
    { pollutant: 'TP', rate: +(Math.random() * 5 + 88).toFixed(2), compliance: 100 },
  ]
}

export function mockMonthlyCompliance(): MonthlyComplianceItem[] {
  return [
    { label: 'SS', value: +(Math.random() * 3 + 4).toFixed(2), unit: 'NTU', percentage: +(Math.random() * 10 + 50).toFixed(1) },
    { label: 'COD', value: +(Math.random() * 2 + 4).toFixed(2), unit: 'mg/L', percentage: +(Math.random() * 10 + 8).toFixed(1) },
    { label: 'NH3-N', value: +(Math.random() * 0.2 + 0.2).toFixed(3), unit: 'mg/L', percentage: +(Math.random() * 5 + 5).toFixed(1) },
    { label: 'TP', value: +(Math.random() * 0.1 + 0.3).toFixed(4), unit: 'mg/L', percentage: +(Math.random() * 10 + 70).toFixed(1) },
    { label: 'TN', value: +(Math.random() * 2 + 9).toFixed(3), unit: 'mg/L', percentage: +(Math.random() * 10 + 65).toFixed(1) },
    { label: 'RCL', value: +(Math.random() * 0.03 + 0.01).toFixed(3), unit: 'mg/L', percentage: +(Math.random() * 1).toFixed(2) },
  ]
}

export function mockTrendData(): TrendDataPoint[] {
  const data: TrendDataPoint[] = []
  for (let i = 0; i < 24; i++) {
    const h = String(i).padStart(2, '0')
    data.push({
      time: `${h}:00`,
      inlet: +(Math.random() * 500 + 3000).toFixed(1),
      outlet: +(Math.random() * 400 + 2600).toFixed(1),
    })
  }
  return data
}
