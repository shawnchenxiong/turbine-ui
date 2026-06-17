<template>
    <div class="scada-preview-root">
        <SJEditor :initOptions="initOptions" :previewMode="true"/>
    </div>
</template>

<script  setup name="PreviewPage">

import SJEditor from '@/components/editor/index.vue'

const { proxy } = getCurrentInstance();
const route = useRoute();

// 增加全局异常捕获与日志投递，确保 iframe 内的任何 JS 崩溃均能原样投递至父控制台
if (typeof window !== 'undefined') {
    window.onerror = function (message, source, lineno, colno, error) {
        console.error('[Iframe-SCADA-崩溃警告]', message, 'at', source, 'line', lineno, 'col', colno, error);
        return false;
    };
    window.addEventListener('unhandledrejection', function (event) {
        console.error('[Iframe-SCADA-Promise拒绝]', event.reason);
    });
}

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
