<template>
  <div class="outlet-quality-card">
    <div class="section-header">
      <span class="header-label">出水水质</span>
      <span class="header-value">实测值</span>
    </div>
    <div class="divider"></div>

    <div v-if="noData" class="no-data">无数据 N/A</div>
    <template v-else>
    <div v-for="item in qualityData" :key="item.label" class="quality-row">
      <div class="q-label">{{ item.label }}</div>
      <div class="q-bar-wrap">
        <div class="q-bar-track">
          <div class="q-bar-fill" :style="{ width: item.percentage + '%' }"></div>
        </div>
      </div>
      <div class="q-value">{{ item.value }}</div>
      <div class="q-unit">{{ item.unit }}</div>
    </div>

    <div class="section-title">主要污染物去除率</div>
    <div class="divider"></div>

    <div class="removal-grid">
      <div v-for="item in removalFiltered" :key="item.pollutant" class="removal-item">
        <div class="removal-circle">
          <svg viewBox="0 0 100 100" width="80" height="80">
            <circle cx="50" cy="50" r="42" fill="none" stroke="#163460" stroke-width="5" />
            <circle
              cx="50" cy="50" r="42"
              fill="none"
              stroke="#53f8f5"
              stroke-width="5"
              stroke-linecap="round"
              :stroke-dasharray="item.rate * 2.64 + ' ' + 263.89"
              transform="rotate(-90 50 50)"
            />
          </svg>
          <div class="removal-pct">{{ item.rate }}%</div>
        </div>
        <div class="removal-name">{{ item.pollutant }}</div>
      </div>
    </div>

    <div class="compliance-row">
      <div v-for="item in removalFiltered" :key="'c'+item.pollutant" class="compliance-item">
        <img :src="'/images/icons/param-' + item.pollutant + '.png'" :alt="item.pollutant" class="param-img" />
        <span class="compliance-text">{{ item.pollutant }}</span>
        <span class="compliance-pct">{{ item.compliance }}%</span>
      </div>
    </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { OutletQualityItem, RemovalRateItem } from '@/api/types/ww-dashboard'
import { getOutletQuality, getRemovalRates } from '@/api/wwDashboardApi'

const qualityData = ref<OutletQualityItem[]>([])
const removalData = ref<RemovalRateItem[]>([])
const removalFiltered = computed(() => removalData.value.filter(r => r.pollutant === 'NH3-N' || r.pollutant === 'TN'))
const noData = computed(() => qualityData.value.length === 0 && removalData.value.length === 0)

const loadData = async () => {
  try {
    const [qRes, rRes] = await Promise.all([getOutletQuality(), getRemovalRates()])
    if (qRes.code === 200) qualityData.value = qRes.data
    if (rRes.code === 200) removalData.value = rRes.data
  } catch (e) {
    console.error('加载出水水质数据失败:', e)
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

.no-data {
  flex: 1;
  min-height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.45);
  font-size: 14px;
  letter-spacing: 1px;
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
