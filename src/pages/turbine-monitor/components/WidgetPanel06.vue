<template>
  <LayoutPanel>
    <div class="wrap">
      <div class="item-list" ref="container">
        <div
          class="item"
          v-for="{ name, time } in list"
          :class="{
            error: warningPart === name,
            active: currentEquipment === name,
          }"
          @click="handleSelect(name)"
        >
          <div class="item-circle"></div>
          <div class="item-name">{{ name }}</div>
          <div class="item-type">{{ warningPart === name ? '部件异常' : '正常' }}</div>
          <div class="item-time">{{ time }}</div>
        </div>
      </div>
    </div>
  </LayoutPanel>
</template>
<script setup lang="ts">
import LayoutPanel from './TurbinePanel.vue'
import { ref, inject, onMounted, onBeforeUnmount } from 'vue'

// 当前告警部件名称（由底部"设备告警"驱动，3D 模型高亮与右侧菜单联动）
const warningPart = inject('warningPart', ref(''))
// 当前选中部件名称（与 3D 模型 outline 高亮联动）
const currentEquipment = inject('currentEquipment', ref(''))
// 选中部件能力（高亮 3D 模型对应部件）
const selectEquipment = inject<(name: string) => void>('selectEquipment', () => {})

const handleSelect = (name: string) => {
  // 再次点击当前已选中部件则取消选中
  selectEquipment(currentEquipment.value === name ? '' : name)
}

// 风发电机部件列表（与 3D 模型 equipment 子节点名称保持一致）
const equipments = [
  '变桨系统',
  '转子',
  '主轴',
  '齿轮箱',
  '发电机',
  '偏航电机',
  '油冷装置',
  '风冷装置',
  '控制柜',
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
 * 组装部件列表数据，按时间倒序排列（最新事件排在最上方）
 */
const generateList = () => {
  const data = equipments.map((eq) => {
    const { timeStr, timestamp } = getRandomDate2026()
    return {
      name: eq,
      time: timeStr,
      timestamp,
    }
  })
  // 降序排序，保证最新的数据在顶部
  return data.sort((a, b) => b.timestamp - a.timestamp)
}

const list = ref<any[]>(generateList())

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
    cursor: pointer;
    transition: background 0.2s;
    &:hover {
      background: linear-gradient(90deg, #5bc7fa33, transparent);
    }
    &.active {
      background: linear-gradient(90deg, #5bc7fa44, transparent);
      .item-circle {
        background-color: #5bc7fa;
        box-shadow: 0 0 8px #5bc7fa;
      }
      .item-name {
        color: #5bc7fa;
      }
    }
    &.error {
      background: linear-gradient(90deg, #ff000044, transparent);
      .item-circle {
        background-color: #ff3b3b;
        box-shadow: 0 0 8px #ff3b3b;
      }
      .item-type {
        color: #ff3b3b;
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
