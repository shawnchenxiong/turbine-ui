<template>
  <LayoutPanel>
    <div class="container">
      <div
        class="item"
        v-for="(item, index) in source"
        :key="index"
        :class="{ error: item.status }"
      >
        <div class="icon" :class="item.icon"></div>
        <div class="label">{{ item.label }}</div>
        <div class="key">
          <span class="value">{{ item.value }}</span>
          <span class="unit">{{ item.unit }}</span>
        </div>
        <i class="alert fa-solid fa-triangle-exclamation"></i>
      </div>
    </div>
  </LayoutPanel>
</template>
<script setup lang="ts">
import LayoutPanel from './TurbinePanel.vue'
import { Random } from 'mockjs'

const source = [
  {
    icon: 'fa-solid fa-temperature-three-quarters',
    label: '温度',
    value: '23',
    unit: '度',
    status: Random.pick([true, false]),
  },
  {
    icon: 'fa-solid fa-umbrella',
    label: '湿度',
    value: '70',
    unit: '%',
    status: Random.pick([true, false]),
  },
  {
    icon: 'fa-solid fa-fan',
    label: '气压',
    value: '23',
    unit: 'kPa',
    status: Random.pick([true, false]),
  },
  {
    icon: 'fa-solid fa-wind',
    label: '最大风速',
    value: '11',
    unit: 'm/s',
    status: Random.pick([true, false]),
  },
  {
    icon: 'fa-solid fa-temperature-arrow-up',
    label: '环境温度',
    value: '15',
    unit: '度',
    status: Random.pick([true, false]),
  },
  {
    icon: 'fa-solid fa-weight-scale',
    label: '负荷率',
    value: '23',
    unit: '%',
    status: Random.pick([true, false]),
  },
  {
    icon: 'fa-solid fa-plug',
    label: '总功率',
    value: '12',
    unit: 'kVa',
    status: Random.pick([true, false]),
  },
  {
    icon: 'fa-solid fa-plug',
    label: '有功功率',
    value: '12',
    unit: 'kVa',
    status: Random.pick([true, false]),
  },
  {
    icon: 'fa-solid fa-plug',
    label: '无功功率',
    value: '12',
    unit: 'kVa',
    status: Random.pick([true, false]),
  },
]
</script>

<style lang="scss" scoped>
$emphasize-color: #74f7fd;
.container {
  box-sizing: border-box;
  display: grid;
  grid-template-rows: repeat(3, 1fr);
  grid-template-columns: repeat(3, 1fr);
  grid-gap: 4px;
  height: 100%;
  padding-top: 4px;

  $icon-size: 24px;
  .item {
    position: relative;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    min-height: 0;
    padding: 4px 6px;
    overflow: hidden;
    background-color: rgba(93, 101, 122, 20%);
    &.error {
      .icon {
        color: $emphasize-color;
        border: 1px solid $emphasize-color;
        border-radius: 50%;
      }
      .alert {
        color: #74fab022;
      }
      .label,
      .key {
        color: $emphasize-color;
      }
    }
    .icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: $icon-size;
      height: $icon-size;
      font-size: 12px;
      border: 1px solid #fff;
      border-radius: 50%;
    }
    .label {
      font-size: 10px;
      color: #999;
      line-height: 1.2;
      margin-top: 2px;
    }
    .key {
      font-size: 12px;
      color: #fff;
      line-height: 1.2;
      .value {
        margin-right: 2px;
        font-size: 13px;
        font-weight: bold;
      }
      .unit {
        font-size: 10px;
      }
    }
    .alert {
      position: absolute;
      top: 4px;
      right: 4px;
      font-size: 40px;
      color: #ffffff09;
    }
  }
}
</style>
