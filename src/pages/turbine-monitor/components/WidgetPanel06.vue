<template>
  <LayoutPanel>
    <div class="wrap">
      <div class="item-list" ref="container">
        <div
          class="item"
          v-for="{ name, status, time } in list"
          :class="{ error: status === 0 }"
        >
          <div class="item-circle"></div>
          <div class="item-name">{{ name }}</div>
          <div class="item-type">{{ status ? '正常' : '部件异常' }}</div>
          <div class="item-time">{{ time }}</div>
        </div>
      </div>
    </div>
  </LayoutPanel>
</template>
<script setup lang="ts">
import LayoutPanel from './TurbinePanel.vue'
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { Random } from 'mockjs'

// 风发电机部件列表
const equipments = [
  '发动机',
  '叶片',
  '轮毂',
  '主轴',
  '发电机',
  '塔架',
  '变流器',
  '变桨系统',
  '齿轮箱',
]

/**
 * 生成 2026 年内的随机时间戳与格式化字符串
 */
const getRandomDate2026 = () => {
  const start = new Date('2026-01-01T00:00:00').getTime()
  const end = new Date('2026-12-31T23:59:59').getTime()
  const randomTime = new Date(start + Math.random() * (end - start))
  
  const year = randomTime.getFullYear()
  const month = String(randomTime.getMonth() + 1).padStart(2, '0')
  const date = String(randomTime.getDate()).padStart(2, '0')
  const hours = String(randomTime.getHours()).padStart(2, '0')
  const minutes = String(randomTime.getMinutes()).padStart(2, '0')
  const seconds = String(randomTime.getSeconds()).padStart(2, '0')
  
  return {
    timeStr: `${year}-${month}-${date} ${hours}:${minutes}:${seconds}`,
    timestamp: randomTime.getTime(),
  }
}

/**
 * 组装并生成故障历史数据，按时间倒序排列（最新事件排在最上方）
 */
const generateFaultList = () => {
  const data = equipments.map((eq) => {
    const { timeStr, timestamp } = getRandomDate2026()
    return {
      name: eq,
      status: Random.pick([0, 1]), // 0: 部件异常, 1: 正常
      time: timeStr,
      timestamp,
    }
  })
  // 降序排序，保证最新的数据在顶部
  return data.sort((a, b) => b.timestamp - a.timestamp)
}

const list = ref<any[]>(generateFaultList())

const container = ref()

let timer: any
onMounted(() => {
  if (timer) window.clearInterval(timer)
  timer = setInterval(() => {
    if (!container.value) return
    container.value.classList.add('scroll')
    setTimeout(() => {
      if (!timer || !container.value) return
      container.value.classList.remove('scroll')
      list.value.push(list.value.shift())
    }, 2000)
  }, 3000)
})

onBeforeUnmount(() => {
  if (timer) {
    window.clearInterval(timer)
    timer = null
  }
})
</script>

<style lang="scss" scoped>
@keyframes row-out {
  from {
    top: 0;
  }
  to {
    top: -36px;
  }
}
.wrap {
  height: 100%;
  overflow: hidden;
}
.item-list {
  display: flex;
  flex-direction: column;
  grid-gap: 8px;
  height: 100%;

  // overflow: hidden;
  &.scroll {
    position: relative;
    animation: row-out 1s linear forwards;
    .row:first-child {
      opacity: 0;
      transition: opacity 1s;
    }
  }
  .item {
    position: relative;
    display: flex;
    align-items: center;
    padding: 6px 8px;
    min-height: 38px;
    background: linear-gradient(90deg, #74fabd22, transparent);
    &.error {
      background: linear-gradient(90deg, #e38d7022, transparent);
      .item-circle {
        background-color: #e38d70;
      }
    }
    .item-circle {
      position: absolute;
      left: 8px;
      width: 5px;
      height: 10px;
      background-color: #74fabd;
    }
    .item-name {
      padding-left: 12px;
      font-size: 12.5px;
      flex-shrink: 0;
      white-space: nowrap;
      font-family: SarasaMonoSC, monospace;
    }
    .item-type {
      margin-left: 10px;
      font-size: 12.5px;
      flex-shrink: 0;
      white-space: nowrap;
      font-family: SarasaMonoSC, monospace;
    }
    .item-time {
      margin-left: auto;
      text-align: end;
      font-size: 11.5px;
      font-family: SarasaMonoSC, monospace;
      color: #e2e8f0;
      flex-shrink: 0;
      white-space: nowrap;
    }
  }
}
</style>
