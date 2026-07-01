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

// ==================== 运行态画布锁定：禁止滚轮平移画布 ====================
// 即便开启了 fit=contain（关闭了滚动条），编辑器的滚轮处理器仍会通过
// graph.view.setTranslate 平移画布（见 EditorUi.js:3438 的 !graph.scrollbars 分支）。
// 大屏运行态需彻底锁定裸滚轮，避免误触导致画面错位；保留 Ctrl+滚轮缩放以便偶尔细看数值。
const blockCanvasWheel = (e) => {
    if (e.ctrlKey) return; // 保留 Ctrl+滚轮缩放
    e.preventDefault();
    e.stopPropagation();
};
onMounted(() => {
    window.addEventListener('wheel', blockCanvasWheel, { capture: true, passive: false });
});
onBeforeUnmount(() => {
    window.removeEventListener('wheel', blockCanvasWheel, { capture: true });
});
</script>

<style>
@import "/static/rcscada/common.css";
@import "/static/rcscada/grapheditor.css";
@import "/static/rcscada/mystyle.css";
@import "/static/rcscada/animation.css";
@import "/static/rcscada/datav.css";

/* 抵消主应用全局样式对 SCADA 渲染的干扰，设置背景透明防止次像素缝隙产生白边 */
html,
body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background-color: transparent !important;
    overflow: hidden;
}

.scada-preview-root {
    padding: 0;
    margin: 0;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    background-color: transparent !important;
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

/* 抵消 mxGraph 图纸容器的默认白色背景，使边缘空余区域显示为底色 */
.scada-preview-root .geDiagramContainer {
    background-color: transparent !important;
}
</style>
