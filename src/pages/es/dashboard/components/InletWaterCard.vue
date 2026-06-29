<template>
  <div class="inlet-water-card">
    <div class="section-title">当前进水</div>
    <div class="divider"></div>

    <div v-if="noData" class="no-data">无数据 N/A</div>
    <template v-else>
      <div class="flow-row">
        <div class="flow-icon">
          <img src="/images/icons/进水流量.png" alt="进水流量" />
        </div>
        <div class="flow-info">
          <div class="flow-label">进水流量</div>
          <div class="flow-value">
            {{ inletData.flowRate }}
            <span class="flow-unit">{{ inletData.flowUnit }}</span>
          </div>
        </div>
      </div>

      <table class="quality-table">
        <thead>
          <tr>
            <th>进水水质</th>
            <th>实测值</th>
            <th>单位</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in inletData.metrics" :key="m.label">
            <td>{{ m.label }}</td>
            <td class="val">{{ m.value }}</td>
            <td>{{ m.unit }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import type { FlowSection } from '@/api/types/ww-dashboard'
import { getInletData } from '@/api/wwDashboardApi'

const inletData = ref<FlowSection>({
  flowRate: 0,
  flowUnit: 'm³/h',
  metrics: [],
})
const noData = ref(true)

const loadData = async () => {
  try {
    const res = await getInletData()
    if (res.code === 200 && res.data && (res.data.metrics?.length || res.data.flowRate)) {
      inletData.value = res.data
      noData.value = false
    } else {
      noData.value = true
    }
  } catch (e) {
    console.error('加载进水数据失败:', e)
    noData.value = true
  }
}

onMounted(loadData)
</script>

<style scoped lang="scss">
.inlet-water-card {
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
}

.divider {
  height: 1px;
  background: linear-gradient(90deg, #163460, #00a0e9, #163460);
  margin-bottom: 6px;
}

.flow-row {
  display: flex;
  align-items: center;
  margin-bottom: 6px;
}

.flow-icon {
  width: 96px;
  height: 96px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  margin-right: 12px;
  flex-shrink: 0;

  img {
    width: 96px;
    height: 96px;
    object-fit: contain;
  }
}

.flow-info {
  flex: 1;
}

.flow-label {
  color: #fff;
  font-size: 16px;
  margin-bottom: 1px;
}

.flow-value {
  color: #53f8f5;
  font-weight: 700;
  font-size: 26px;
  line-height: 1.2;
}

.flow-unit {
  color: gray;
  font-size: 15px;
  margin-left: 4px;
  font-weight: 400;
}

.quality-table {
  width: 100%;
  border-collapse: collapse;

  th {
    background: rgba(11, 45, 70, 0.5);
    color: #0a9aea;
    font-size: 14px;
    font-weight: 400;
    padding: 4px 6px;
    text-align: left;
    border-bottom: 1px solid #163460;
  }

  td {
    color: #fff;
    font-size: 14px;
    padding: 4px 6px;
    border-bottom: 1px solid #163460;
  }

  .val {
    color: #53f8f5;
    font-weight: 500;
  }
}
</style>
