<template>
    <div class="scada-preview-root">
        <SJEditor :initOptions="initOptions" :previewMode="true"/>
    </div>
</template>

<script  setup name="PreviewPage">

import SJEditor from '@/components/editor/index.vue'

const { proxy } = getCurrentInstance();
const route = useRoute();

const initOptions = ref({});

function createdInit(){
    initOptions.value = Object.assign({
        chromeless: true,
    }, route.query);
}
createdInit();
</script>

<style>
@import "/static/rcscada/common.css";
@import "/static/rcscada/grapheditor.css";
@import "/static/rcscada/mystyle.css";
@import "/static/rcscada/animation.css";
@import "/static/rcscada/datav.css";

/* 抵消主应用全局样式对 SCADA 渲染的干扰 */
.scada-preview-root {
    padding: 0;
    margin: 0;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
}

/* 恢复 SCADA 画布内 SVG/DOM 元素被全局 reset 影响的样式 */
.scada-preview-root svg {
    box-sizing: content-box;
}

.scada-preview-root svg * {
    box-sizing: content-box;
}

/* 抵消 UnoCSS/Tailwind reset 对 SVG 的 border-width 覆盖 */
.scada-preview-root svg,
.scada-preview-root svg * {
    border-width: initial;
    border-style: initial;
}

/* 抵消 global.css 中 * { margin:0; padding:0 } 对 SCADA 形状的影响 */
.scada-preview-root .geEditor {
    margin: 0;
    padding: 0;
}
</style>
