<template>
  <div class="chemical-card">
    <div class="section-title">当前药耗</div>
    <div class="divider"></div>

    <div v-if="noData" class="no-data">无数据 N/A</div>
    <template v-else>
      <div class="chem-row">
        <div class="chem-icon">
          <img src="/images/icons/chemical-icon.png" alt="化学" />
        </div>
        <div class="chem-info">
          <div class="chem-label">碳原投加量 (当前)</div>
          <div class="chem-value">{{ data.carbonDosage }} <span class="chem-unit">{{ data.carbonDosageUnit }}</span></div>
        </div>
      </div>

      <div class="chem-row">
        <div class="chem-icon">
          <img src="/images/icons/chemical-icon.png" alt="化学" />
        </div>
        <div class="chem-info">
          <div class="chem-label">千吨水碳原消耗量</div>
          <div class="chem-value">{{ data.carbonPerThousandTon }} <span class="chem-unit">{{ data.carbonPerThousandTonUnit }}</span></div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import type { ChemicalConsumption } from '@/api/types/ww-dashboard'
import { getChemicalConsumption } from '@/api/wwDashboardApi'

const data = ref<ChemicalConsumption>({
  carbonDosage: 0,
  carbonDosageUnit: 'L',
  carbonPerThousandTon: 0,
  carbonPerThousandTonUnit: 'L/KT',
})
const noData = ref(true)

const loadData = async () => {
  try {
    const res = await getChemicalConsumption()
    if (res.code === 200 && res.data && (res.data.carbonDosage || res.data.carbonPerThousandTon)) {
      data.value = res.data
      noData.value = false
    } else {
      noData.value = true
    }
  } catch (e) {
    console.error('加载药耗数据失败:', e)
    noData.value = true
  }
}

onMounted(loadData)
</script>

<style scoped lang="scss">
.chemical-card {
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
  margin-bottom: 6px;
}

.chem-row {
  display: flex;
  align-items: center;
  margin-bottom: 8px;

  &:last-child {
    margin-bottom: 0;
  }
}

.chem-icon {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  margin-right: 10px;
  flex-shrink: 0;

  img {
    width: 36px;
    height: 36px;
    object-fit: contain;
  }
}

.chem-info {
  flex: 1;
}

.chem-label {
  color: #fff;
  font-size: 14px;
  margin-bottom: 1px;
}

.chem-value {
  color: #53f8f5;
  font-weight: 700;
  font-size: 20px;
}

.chem-unit {
  color: gray;
  font-size: 14px;
  margin-left: 4px;
  font-weight: 400;
}
</style>
