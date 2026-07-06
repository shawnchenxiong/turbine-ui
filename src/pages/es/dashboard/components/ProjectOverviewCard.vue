<template>
  <div class="project-overview-card">
    <div class="overview-header">
      <div class="overview-title">项目概况</div>
    </div>
    <div class="overview-desc">
      {{ projectOverview }}
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 项目概况展示组件
 *
 * @description 从环境变量 VITE_APP_PROJECT_OVERVIEW 读取项目概况描述内容。
 * 若未在 .env 中配置，则回退到预设的默认概况描述文本。
 */
const projectOverview =
  import.meta.env.VITE_APP_PROJECT_OVERVIEW ||
  '九江市鹤问湖污水处理厂，坐落于江西九江市，设计处理能力为日处理污水10.00 万立方米。厂区内部污水处理采用"改良 A/A/O +A/0 生物处理+磁混凝高效沉淀池+过滤+消毒处理"工艺，污泥处理采用"污泥浓缩+离心浓缩脱水"工艺，污泥含水率小于80%。经处理后的污水水质排放标准达到一级 A 排放标准.。'
</script>

<style scoped lang="scss">
.project-overview-card {
  background: rgba(5, 20, 40, 0.75);
  border: 1px solid #163460;
  border-radius: 4px;
  padding: 8px 10px;
  margin-bottom: 6px;
}

.overview-header {
  text-align: center;
  margin-bottom: 6px;
}

.overview-title {
  font-size: 16px;
  color: #00a0e9;
  font-weight: 500;
  padding: 2px 16px;
  background: linear-gradient(90deg, transparent, rgba(0, 160, 233, 0.2), transparent);
  border-bottom: 1px solid rgba(0, 160, 233, 0.3);
  display: inline-block;
}

.overview-desc {
  color: #bfdfff;
  font-size: 14px;
  line-height: 22px;
  text-indent: 2em;
}
</style>
