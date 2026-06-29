<template>
  <div class="outlet-quality-card">
    <div class="section-header">
      <span class="header-label">出水水质</span>
      <span class="header-value">实测值</span>
    </div>
    <div class="divider"></div>

    <div v-for="item in displayQuality" :key="item.label" class="quality-row">
      <div class="q-label">{{ item.label }}</div>
      <div class="q-bar-wrap">
        <div class="q-bar-track">
          <div class="q-bar-fill" :style="{ width: (noData ? 0 : item.percentage) + '%' }"></div>
        </div>
      </div>
      <div class="q-value">{{ noData ? 'N/A' : item.value }}</div>
      <div class="q-unit">{{ noData ? '' : item.unit }}</div>
    </div>

    <div class="section-title">主要污染物去除率</div>
    <div class="divider"></div>

    <div class="removal-grid">
      <div v-for="item in displayRemovalFiltered" :key="item.pollutant" class="removal-item">
        <div class="removal-circle">
          <svg viewBox="0 0 100 100" width="80" height="80">
            <circle cx="50" cy="50" r="42" fill="none" stroke="#163460" stroke-width="5" />
            <circle
              v-if="!noData"
              cx="50" cy="50" r="42"
              fill="none"
              stroke="#53f8f5"
              stroke-width="5"
              stroke-linecap="round"
              :stroke-dasharray="item.rate * 2.64 + ' ' + 263.89"
              transform="rotate(-90 50 50)"
            />
          </svg>
          <div class="removal-pct">{{ noData ? 'N/A' : item.rate + '%' }}</div>
        </div>
        <div class="removal-name">{{ item.pollutant }}</div>
      </div>
    </div>

    <div class="compliance-row">
      <div v-for="item in displayRemovalFiltered" :key="'c'+item.pollutant" class="compliance-item">
        <img :src="'/images/icons/param-' + item.pollutant + '.png'" :alt="item.pollutant" class="param-img" />
        <span class="compliance-text">{{ item.pollutant }}</span>
        <span class="compliance-pct">{{ noData ? 'N/A' : item.compliance + '%' }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { OutletQualityItem, RemovalRateItem } from '@/api/types/ww-dashboard'
import { getOutletQuality, getRemovalRates } from '@/api/wwDashboardApi'

type QualityRow = { label: string; value: string | number; unit: string; percentage: number }
type RemovalRow = { pollutant: string; rate: string | number; compliance: string | number }

const qualityData = ref<OutletQualityItem[]>([])
const removalData = ref<RemovalRateItem[]>([])
const noData = ref(true)

/** 无数据时保留结构的标准出水指标行（值 N/A、进度 0） */
const FALLBACK_QUALITY: QualityRow[] = [
  { label: 'PH', value: 'N/A', unit: '', percentage: 0 },
  { label: 'SS', value: 'N/A', unit: 'mg/L', percentage: 0 },
  { label: 'COD', value: 'N/A', unit: 'mg/L', percentage: 0 },
  { label: 'NH3-N', value: 'N/A', unit: 'mg/L', percentage: 0 },
  { label: 'TP', value: 'N/A', unit: 'mg/L', percentage: 0 },
  { label: 'TN', value: 'N/A', unit: 'mg/L', percentage: 0 },
  { label: 'RCL', value: 'N/A', unit: 'mg/L', percentage: 0 },
]
/** 无数据时保留去除率环结构（NH3-N / TN） */
const FALLBACK_REMOVAL: RemovalRow[] = [
  { pollutant: 'NH3-N', rate: 'N/A', compliance: 'N/A' },
  { pollutant: 'TN', rate: 'N/A', compliance: 'N/A' },
]

const displayQuality = computed<QualityRow[]>(() =>
  noData.value ? FALLBACK_QUALITY : (qualityData.value as unknown as QualityRow[]),
)
const displayRemoval = computed<RemovalRow[]>(() =>
  noData.value ? FALLBACK_REMOVAL : (removalData.value as unknown as RemovalRow[]),
)
const displayRemovalFiltered = computed(() =>
  displayRemoval.value.filter(r => r.pollutant === 'NH3-N' || r.pollutant === 'TN'),
)

const loadData = async () => {
  try {
    const [qRes, rRes] = await Promise.all([getOutletQuality(), getRemovalRates()])
    const qOk = qRes.code === 200 && qRes.data && qRes.data.length
    const rOk = rRes.code === 200 && rRes.data && rRes.data.length
    if (qOk) qualityData.value = qRes.data
    if (rOk) removalData.value = rRes.data
    noData.value = !(qOk || rOk)
  } catch (e) {
    console.error('加载出水水质数据失败:', e)
    noData.value = true
  }
}

onMounted(loadData)
</script>

<style scoped lang="scss">
.outlet-quality-card {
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
  margin-top: 8px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  font-size: 16px;
  color: #00a0e9;
  margin-bottom: 4px;
}

.divider {
  height: 1px;
  background: linear-gradient(90deg, #163460, #00a0e9, #163460);
  margin-bottom: 6px;
}

.quality-row {
  display: flex;
  align-items: center;
  margin-bottom: 4px;
}

.q-label {
  color: #fff;
  font-size: 14px;
  width: 50px;
  flex-shrink: 0;
}

.q-bar-wrap {
  flex: 1;
  margin: 0 6px;
}

.q-bar-track {
  height: 5px;
  background: rgb(22, 52, 96);
  border-radius: 3px;
  overflow: hidden;
}

.q-bar-fill {
  height: 100%;
  background: #53f8f5;
  border-radius: 3px;
  transition: width 0.6s ease;
}

.q-value {
  color: #53f8f5;
  font-size: 16px;
  width: 60px;
  text-align: right;
  flex-shrink: 0;
}

.q-unit {
  color: #ccc;
  font-size: 13px;
  width: 36px;
  text-align: right;
  flex-shrink: 0;
}

.removal-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  margin-bottom: 6px;
}

.removal-item {
  text-align: center;
}

.removal-circle {
  position: relative;
  display: inline-block;
}

.removal-pct {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: #53f8f5;
  font-size: 14px;
  font-weight: 600;
}

.removal-name {
  color: #37c9ff;
  font-size: 14px;
  margin-top: 2px;
}

.compliance-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.compliance-item {
  display: flex;
  align-items: center;
  gap: 3px;
}

.param-img {
  width: 24px;
  height: 24px;
  object-fit: contain;
}

.compliance-text {
  color: #fff;
  font-size: 13px;
}

.compliance-pct {
  color: #53f8f5;
  font-size: 13px;
  font-weight: 600;
}
</style>
