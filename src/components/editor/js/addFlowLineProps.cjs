const fs = require('fs');

// 1. Update StaticPropMap.js to add flowLineEditBtn
let propMap = fs.readFileSync('src/components/editor/js/panels/datas/StaticPropMap.js', 'utf8');
if (!propMap.includes("'flowLineEditBtn':")) {
    const search = /'hotzoneEditBtn':\s*\{[\s\S]*?\},/;
    const replacement = `$&

    'flowLineEditBtn': {
        name: '编辑轨迹',
        type: 'button',
        key: 'flowLineEditBtn',
        defVal: '',
        config: {},
        onClick: function(cell, graph, editorUi) {
            if (window.__svgFlowLineStartDraw) {
                window.__svgFlowLineStartDraw(cell);
            }
        }
    },`;
    propMap = propMap.replace(search, replacement);
    fs.writeFileSync('src/components/editor/js/panels/datas/StaticPropMap.js', propMap);
    console.log('Added flowLineEditBtn to StaticPropMap.js');
}

// 2. Update CustomExpands.js to add 手绘流动条 (mxRcSvgFlowLine)
let expands = fs.readFileSync('src/components/editor/js/sidebar/CustomExpands.js', 'utf8');
if (!expands.includes('mxgraph.rc.mxRcSvgFlowLine')) {
    // Find the place where flow line or hotzone is added and insert it there.
    // Let's insert it right after the normal flow line
    const search = /fns\.push\(this\.createEdgeTemplateEntry\([\s\S]*?'流动条'[\s\S]*?\)\);/;
    const replacement = `$&

        defaultImg = \`/rcscada/menu/ic_menu_pip_flow.gif\`;
        s = \`shape=mxgraph.rc.mxRcSvgFlowLine;enableFlow=1;igStroke=1;igRound=1;igSprop=opacity;rcSprop=flowLineEditBtn,strokeBgColor,strokeColor,pipWidth,pipDash,flowDirection,pipRound,flowRound,pipSpeed,enableGlow,flowType;igDprop=doubleClickEvent;html=1;shadow=0;dashed=0;strokeWidth=10;strokeColor=#409eff;strokeBgColor=#d3d3d3;pipWidth=10;pipDash=20;flowDirection=1;pipRound=0;flowRound=0;pipSpeed=1;enableGlow=0;flowType=normal;title=手绘流动条;opacity=100;fillColor=none;\${mxConstants.STYLE_VERTICAL_LABEL_POSITION}=bottom;\${mxConstants.STYLE_VERTICAL_ALIGN}=top;\`;
        fns.push(this.createVertexTemplateEntry(s, 200, 200, '', '手绘流动条', true, '', '', mxUtils.staticImg(defaultImg), ''));`;
    expands = expands.replace(search, replacement);
    fs.writeFileSync('src/components/editor/js/sidebar/CustomExpands.js', expands);
    console.log('Added 手绘流动条 to CustomExpands.js');
}
