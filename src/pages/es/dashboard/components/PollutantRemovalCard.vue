<template>
  <div class="pollutant-removal-card">
    <div class="section-title">当月日平均出水水质达标情况</div>
    <div class="divider"></div>

    <div v-if="noData" class="no-data">无数据 N/A</div>
    <template v-else>
      <div class="compliance-grid">
        <div v-for="item in complianceData" :key="item.label" class="compliance-item">
          <img :src="'/images/icons/param-' + item.label + '.png'" :alt="item.label" class="param-img" />
          <div class="compliance-info">
            <div class="compliance-label">{{ item.label }}</div>
            <div class="compliance-pct">{{ item.percentage }}%</div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { MonthlyComplianceItem } from '@/api/types/ww-dashboard'
import { getMonthlyCompliance } from '@/api/wwDashboardApi'

const complianceData = ref<MonthlyComplianceItem[]>([])
const noData = computed(() => complianceData.value.length === 0)

const loadData = async () => {
  try {
    const res = await getMonthlyCompliance()
    if (res.code === 200) complianceData.value = res.data
  } catch (e) {
    console.error('加载月均达标数据失败:', e)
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

.no-data {
  flex: 1;
  min-height: 90px;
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
