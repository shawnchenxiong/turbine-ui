<template>
  <div class="pollutant-removal-card">
    <div class="section-title">当月日平均出水水质达标情况</div>
    <div class="divider"></div>

    <div class="compliance-grid">
      <div v-for="item in displayCompliance" :key="item.label" class="compliance-item">
        <img :src="'/images/icons/param-' + item.label + '.png'" :alt="item.label" class="param-img" />
        <div class="compliance-info">
          <div class="compliance-label">{{ item.label }}</div>
          <div class="compliance-pct">{{ noData ? 'N/A' : item.percentage + '%' }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { MonthlyComplianceItem } from '@/api/types/ww-dashboard'
import { getMonthlyCompliance } from '@/api/wwDashboardApi'

type ComplianceRow = { label: string; value?: string | number; unit?: string; percentage: string | number }

const complianceData = ref<MonthlyComplianceItem[]>([])
const noData = ref(true)

/** 无数据时保留达标情况结构的标准指标（百分比 N/A） */
const FALLBACK_COMPLIANCE: ComplianceRow[] = [
  { label: 'SS', percentage: 'N/A' },
  { label: 'COD', percentage: 'N/A' },
  { label: 'NH3-N', percentage: 'N/A' },
  { label: 'TP', percentage: 'N/A' },
  { label: 'TN', percentage: 'N/A' },
  { label: 'RCL', percentage: 'N/A' },
]

const displayCompliance = computed<ComplianceRow[]>(() =>
  noData.value ? FALLBACK_COMPLIANCE : (complianceData.value as unknown as ComplianceRow[]),
)

const loadData = async () => {
  try {
    const res = await getMonthlyCompliance()
    if (res.code === 200 && res.data && res.data.length) {
      complianceData.value = res.data
      noData.value = false
    } else {
      noData.value = true
    }
  } catch (e) {
    console.error('加载月均达标数据失败:', e)
    noData.value = true
  }
}

onMounted(loadData)
</script>

<style scoped lang="scss">
.pollutant-removal-card {
  background: rgba(5, 20, 40, 0.75);
  border: 1px solid #163460;
  border-radius: 4px;
  padding: 8px 10px;
  margin-bottom: 6px;
}

.section-title {
  color: #fff;
  font-size: 16px;
  margin-bottom: 4px;
}

.divider {
  height: 1px;
  background: linear-gradient(90deg, #163460, #00a0e9, #163460);
  margin-bottom: 8px;
}

.compliance-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 10px;
}

.compliance-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.param-img {
  width: 32px;
  height: 32px;
  object-fit: contain;
  flex-shrink: 0;
}

.compliance-info {
  display: flex;
  flex-direction: column;
}

.compliance-label {
  color: #fff;
  font-size: 14px;
}

.compliance-pct {
  color: #53f8f5;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.2;
}
</style>
