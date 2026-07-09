/* eslint-disable */


//consType: 6,
// 0 原样赋值 也就是 将dv 的值原样赋值给绑定属性key res ： dv
// 1 缩放赋值 也就是 将dv 的值缩放后赋值给绑定属性key res = val * dv(缩放dv) val的值是input的
// 2 前置连接赋值 也就是 将val + dv 的值 赋值给绑定属性key res = val + dv val的值是input的
// 3 后置连接赋值 也就是 将dv + val 的值 赋值给绑定属性key res = dv + val val的值是input的
// 4 前置 + dv + 后置连接赋值 也就是 将min + dv + val的值 赋值给绑定属性key res = min + dv + max min/max的值是input的

// 6 条件赋值 就是数据点的值满足cons的条件 min <= dv <= max, dv为数据点的值，
//   就设置val 的值给绑定属性key {label: '关', min: 0, max: 0, val: 0}, res = (min<=dv<=max ----- val)

// valType: 'image',// input 输入框 color 选择颜色 image 选择图片 select 下拉框
// key: 'stateValue',//对应style中的key
// fixed: false,// 条件数量固定 不可增加删除,
// hasLabelCol: true, 是否有第一列值名 cons 中label 高于此值 fixed == true时 cons 的 title优值则优先级大
// labelKeyword: '状态',值名关键值 生成后后面是 + index
// valDisable: 输入val的时候此值控制是否允许输入

// cons: 条件列表
//     cot:0, 比较类型 比较方是 【数据点的值】 和 【输入框的值（min, max）】进行比较
//        以下代号 dv 为数据点的值代号 minv为输入框的min的值 maxv为输入框的max的值 valv 为输入框val的值
//         0: 相等比较 dv == minv 此时 max输入框无效
//         1: 非相等比较 dv != minv 此时 max输入框无效
//         2: 做大小比较 dv <= minv 此时 max输入框无效
//         3: 做大小比较 minv <= dv <= maxv
//         4: 做大小比较 dv >= maxv 此时 min输入框无效
//         6: 外包含 dv中包含minv
//         7: 非外包含 dv中不包含minv
//         6: 内包含 minv中包含dv
//         7: 非内包含 minv中不包含dv
//     min: null,
//     max: null,
//     val: null

export const StaticPointPropMap = {
    'scaleValValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'scaleValValues',
        virvarId: null,
        name: '刻度值',
        outputType: 0,
        key: 'style:scaleVal',
        consType: 4,
        prefix: null,
        suffix: null,
        // props: ['showScale', 'bgFillColor1', 'bgFillColor2', 'scaleValDuration', 'scaleTransX', 'scaleFontSize', 'scaleFontColor', 'scaleColor', 'minScale', 'maxScale', 'smallUnitScale', 'bigUnitScale'],
        props: [],
        category: 'data',
    },
    'chartValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'chartValues',
        virvarId: null,
        name: '图表数据',
        outputType: 0,
        key: 'style:chartConfig',
        consType: 4,
        prefix: null,
        suffix: null,
        props: [],
        category: 'data',
    },
    'troughLiquidProgressValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'troughLiquidProgressValues',
        virvarId: null,
        name: '液位/高度',
        outputType: 0,
        key: 'style:troughLiquidProgress',
        consType: 4,
        prefix: null,
        suffix: null,
        // props: ['troughMinScale','troughMaxScale','troughBorderWidth','troughBorderRadius','troughBorderColor','troughBackgroundColor','troughLiquidColor'],
        props: [],
        category: 'data',
    },
    'textOutputValues': {// 文本输出
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'textOutputValues',
        virvarId: null,
        name: '文本输出',
        outputType: 0,
        key: 'attr:value',
        consType: 4,
        prefix: null,
        suffix: null,
        props: null,
        category: 'style',
    },
    'commonTextValues': {// 状态文本 (条件文本内容)
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'commonTextValues',
        virvarId: null,
        name: '状态文本',
        remark: '条件列表',
        valType: 'input',
        key: 'attr:value',
        fixed: false,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: false,
        cons: [
            { cot: 3, min: null, max: null, val: null },
            { cot: 3, min: null, max: null, val: null },
        ],
        props: null,
        category: 'style',
    },
    'gaugeValues': { // 仪表盘数据绑定
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'gaugeValues',
        virvarId: null,
        name: '仪表盘数值',
        outputType: 0,
        key: 'style:gaugeValue',
        consType: 4,
        prefix: null,
        suffix: null,
        props: ['gaugeValueMode', 'gaugeTestValue', 'gaugeMin', 'gaugeMax', 'gaugeUnit', 'gaugeTitle', 'gaugeAlarmMode', 'lowWarningThreshold', 'lowDangerThreshold', 'highWarningThreshold', 'highDangerThreshold', 'dialColor', 'pointerColor', 'normalColor', 'warningColor', 'dangerColor'],
        category: 'data',
    },
    'openCloseValues': {// 开关值
        hasSaveClear: true,
        hasVirvar: true,
        hasReverseControl: true, // 开启下发控制开关
        dpropKey: 'openCloseValues',
        virvarId: null,
        name: '开关状态',
        remark: '条件列表',
        valType: 'input',
        hasImageCol: true, // 添加图片列
        key: 'style:stateValue',
        fixed: true,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: true,
        isControl: false, // 默认不开启下发控制
        controlOnValue: 1, // 打到ON时回写的值
        controlOffValue: 0, // 打到OFF时回写的值
        cons: [
            { cot: 3, label: '开', min: null, max: null, val: 1, img: null },
            { cot: 3, label: '关', min: null, max: null, val: 0, img: null },
        ],
        props: ['staticSwitchState', 'switchOpenLabel', 'switchCloseLabel'],
        category: 'data',
    },
    'stateImageValues': {// 状态值图片
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'stateImageValues',
        virvarId: null,
        name: '状态图片',
        remark: '条件列表',
        valType: 'image',
        key: 'style:stateImage',
        fixed: false,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: false,
        cons: [
            { cot: 0, min: 0, max: null, val: null },
            { cot: 1, min: 0, max: null, val: null },
        ],
        // props: ['defaultImg'],
        props: [],
        category: 'data',
    },
    'multiVarStateImageValues': {// 多变量状态图片 - 每个条件行可绑定不同变量
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'multiVarStateImageValues',
        virvarId: null,
        virvarIds: [],
        name: '多变量状态',
        remark: '多变量条件列表',
        valType: 'image',
        key: 'style:stateImage',
        fixed: false,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: false,
        logicMode: false,
        cons: [
            { virvarId: null, cot: 0, min: 0, max: null, val: null },
        ],
        props: [],
        category: 'data',
    },
    'multiVarWriteValues': {// 多变量下发组件 - 每个状态条件显示图片/文字，并可配置一组下发动作
        hasSaveClear: true,
        hasVirvar: false,                 // 每行条件独立绑定变量，与多变量组件一致
        dpropKey: 'multiVarWriteValues',
        virvarId: null,
        virvarIds: [],                    // 条件变量集合（显示评估用）
        name: '多变量下发',
        remark: '状态条件 + 下发动作',
        valType: 'image',                 // 每状态显示值类型：image | text
        key: 'style:stateImage',          // 运行态写入的样式键，与多变量组件一致
        fixed: false,
        consType: 5,                      // 条件列表
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: false,
        logicMode: false,                 // false=条件匹配, true=逻辑公式
        cons: [
            {
                virvarId: null, cot: 0, min: 0, max: null, label: '',
                val: null, valType: 'image', textStyle: { fontSize: 16, color: '#333333' },
                writes: [ { virvarId: null, value: '', outputType: 'numeric' } ], // 该状态下发动作
                writeConfirm: false
            },
        ],
        defaultWrites: [ { virvarId: null, value: '', outputType: 'numeric' } ], // 无匹配默认状态下发
        defaultWriteConfirm: false,
        props: [],
        category: 'data',
    },
    'stateTextValues': {// 状态值文字
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'stateTextValues',
        virvarId: null,
        name: '状态文字',
        remark: '条件列表',
        valType: 'input',
        key: 'attr:value',
        fixed: false,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: false,
        cons: [
            { cot: 3, min: null, max: null, val: null },
            { cot: 3, min: null, max: null, val: null },
        ],
        props: null,
        category: 'data',
    },
    'flowStateValues': {// 流动条
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'flowStateValues',
        virvarId: null,
        name: '流动动画',
        remark: '条件列表',
        valType: 'input',
        key: 'style:pipSpeed',
        fixed: true,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: true,
        logicMode: false,          // false=单变量条件（默认）, true=多变量逻辑公式
        variables: [],             // 逻辑模式变量表 [{ name:'X1', virvarId:null }, ...]
        defaultSpeed: 0,           // 无公式命中 / 全变量未上报时的默认档位（0=静止）
        cons: [
            { label: '静止', cot: 0, min: null, max: null, val: 0 },
            { label: '慢速', cot: 0, min: null, max: null, val: 1 },
            { label: '正常', cot: 0, min: null, max: null, val: 2 },
            { label: '快速', cot: 0, min: null, max: null, val: 3 },
        ],
        // props: ['flowFluidWidth','flowFluidColor','flowPipWidth','flowPipDashWidth','flowPipColor','flowDirection', 'pipRound', 'flowRound'],
        props: [],
        category: 'data',
    },
    'commonStrokeColor': {// 背景色
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'commonStrokeColor',
        virvarId: null,
        name: '背景颜色',
        remark: '条件列表',
        valType: 'color',
        key: 'style:strokeColor',
        fixed: false,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: false,
        cons: [
            { cot: 3, min: null, max: null, val: null },
            { cot: 3, min: null, max: null, val: null },
        ],
        props: null,
        category: 'style',
    },
    'commonFontColor': {// 字体颜色
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'commonFontColor',
        virvarId: null,
        name: '文字颜色',
        remark: '条件列表',
        valType: 'color',
        key: 'style:fontColor',
        fixed: false,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: false,
        cons: [
            { cot: 0, min: null, max: null, val: null },
            { cot: 1, min: null, max: null, val: null },
        ],
        props: null,
        category: 'style',
    },
    'commonValueFontColor': {// 数值颜色
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'commonValueFontColor',
        virvarId: null,
        name: '数值颜色',
        remark: '条件列表',
        valType: 'color',
        key: 'style:dataValueFontColor',
        fixed: false,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: false,
        cons: [
            { cot: 0, min: null, max: null, val: null },
            { cot: 1, min: null, max: null, val: null },
        ],
        props: null,
        category: 'style',
    },
    'commonVisible': {//显示隐藏
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'commonVisible',
        virvarId: null,
        name: '显示隐藏',
        remark: '条件列表',
        valType: 'input',
        key: 'attr:visible',
        fixed: true,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: true,
        cons: [
            { cot: 3, label: '显示', min: null, max: null, val: 1 },
            { cot: 3, label: '隐藏', min: null, max: null, val: 0 },
        ],
        props: null,
        category: 'style',
    },
    'commonRotateAnim': { // 旋转动画
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'commonRotateAnim',
        virvarId: null,
        name: '旋转动画',
        remark: '条件列表',
        valType: 'input',
        valSelectOption: [],
        key: 'style:rotateAnimState',
        fixed: true,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: true,
        cons: [
            { cot: 3, label: '开启', min: null, max: null, val: 1 },
            { cot: 3, label: '停止', min: null, max: null, val: 0 },
        ],
        props: ['rotateDirection', 'rotateSpeed', 'rotateCustomSpeed'],
        category: 'anim',
    },
    'commonTwinkleAnim': { // 闪烁动画
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'commonTwinkleAnim',
        virvarId: null,
        name: '闪烁动画',
        remark: '条件列表',
        valType: 'input',
        valSelectOption: [],
        key: 'style:twinkleAnimState',
        fixed: true,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '状态',
        valDisable: true,
        cons: [
            { cot: 3, label: '开启', min: null, max: null, val: 1 },
            { cot: 3, label: '停止', min: null, max: null, val: 0 },
        ],
        props: ['twinkleSpeed', 'twinkleCustomSpeed'],
        category: 'anim',
    },
    'hoverEvent': { // 悬停事件
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'hoverEvent',
        name: '悬停事件',
        consType: 3,
        category: 'event',
        clickType: null,
        ctrlType: null,
        pointKey: null,
        pointValueDirect: null,
        pointValueVirvarId: null,
        pointValueConsProp: {
            valType: 'input',
            fixed: false,
            hasLabelCol: false,
            valDisable: false,
            cons: [
                { cot: 0, min: null, max: null, val: null },
            ]
        },
        commandContent: null,
        changePageId: null,
        outerLink: null,
    },
    'singleClickEvent': { // 单击事件
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'singleClickEvent',
        name: '单击事件',
        consType: 3,
        category: 'event',
        clickType: null, // 点击反应类型
        ctrlType: null, // 反向控制点位 控制类型 0直接控制 1条件控制
        pointKey: null,// 反向控制点位 点位key
        pointValueDirect: null,// 反向控制点位 直接控制输入值
        pointValueVirvarId: null,// 反向控制点位 条件变量
        pointValueConsProp: {// 反向控制点位 条件变量条件列表
            valType: 'input',
            fixed: false,
            hasLabelCol: false,
            valDisable: false,
            cons: [
                { cot: 0, min: null, max: null, val: null },
            ]
        },
        commandContent: null,
        changePageId: null,
        outerLink: null,
        confirmBeforeSend: false, // 下发前弹出确认框
        changeScadaId: null, // 跳转组态ID
        scadaOpenType: 0, // 跳转组态打开方式：0表示页面跳转，1表示弹窗打开
        changeScadaName: null, // 跳转组态名称
        scadaWndWidth: null, // 弹窗初始宽度
        scadaWndHeight: null, // 弹窗初始高度
    },
    'doubleClickEvent': { // 双击事件
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'doubleClickEvent',
        name: '双击事件',
        consType: 3,
        category: 'event',
        clickType: null, // 点击反应类型
        ctrlType: null, // 反向控制点位 控制类型 0直接控制 1条件控制
        pointKey: null,// 反向控制点位 点位key
        pointValueDirect: null,// 反向控制点位 直接控制输入值
        pointValueVirvarId: null,// 反向控制点位 条件变量
        pointValueConsProp: {// 反向控制点位 条件变量条件列表
            valType: 'input',
            fixed: false,
            hasLabelCol: false,
            valDisable: false,
            cons: [
                { cot: 0, min: null, max: null, val: null },
            ]
        },
        commandContent: null,
        changePageId: null,
        outerLink: null,
        confirmBeforeSend: false, // 下发前弹出确认框
        changeScadaId: null, // 跳转组态ID
        scadaOpenType: 0, // 跳转组态打开方式：0表示页面跳转，1表示弹窗打开
        changeScadaName: null, // 跳转组态名称
        scadaWndWidth: null, // 弹窗初始宽度
        scadaWndHeight: null, // 弹窗初始高度
    },
    'globalScript': { // 全局脚本
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'globalScript',
        name: '脚本内容',
        consType: 7,
        category: 'script',
        key: 'script:globalScript',
        cellId: null,
        script: null, // 脚本内容
    },
    'commonScript': { // 组件脚本
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'commonScript',
        name: '脚本内容',
        consType: 7,
        category: 'script',
        key: 'script:chartScript',
        cellId: null,
        script: null, // 脚本内容
    },
    'shuziTimeValues': {
        hasSaveClear: false,
        hasVirvar: false,
        dpropKey: 'shuziTimeValues',
        name: '数字日期',
        consType: 6,
        props: ['timeFormat'],
        category: 'data',
    },
    'videoPlayerValues': {
        hasSaveClear: false,
        hasVirvar: false,
        dpropKey: 'videoPlayerValues',
        name: '点播/直播',
        consType: 6,
        props: ['playUrl', 'poster', 'hideUI'],
        category: 'data',
    },
    'iframeValues': {
        hasSaveClear: false,
        hasVirvar: false,
        dpropKey: 'iframeValues',
        name: '网页/播放配置',
        consType: 6,
        props: ['iframeUrl', 'iframeHtml', 'ctrlPanel'],
        category: 'data',
    },
    'htmlTextareaDefaultValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'htmlTextareaDefaultValues',
        virvarId: null,
        name: '默认文本',
        outputType: 0,
        key: 'attr:value',
        consType: 4,
        prefix: null,
        suffix: null,
        // props: ['placeholderText', 'textareaRows'],
        props: [],
        category: 'data',
    },
    'htmlTextInputDefaultValues': {
        hasSaveClear: true,
        hasVirvar: true,
        hasReverseControl: true, // 支持反向控制（下发模式）
        dpropKey: 'htmlTextInputDefaultValues',
        virvarId: null,
        name: '变量绑定',
        outputType: 0,
        key: 'attr:value',
        consType: 4,
        prefix: null,
        suffix: null,
        props: ['inputMode'],
        category: 'data',
    },
    'formulaCalculatorValues': {
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'formulaCalculatorValues',
        virvarId: null,
        name: '公式计算',
        outputType: 0,
        key: 'style:formulaResult',
        consType: 4,
        prefix: null,
        suffix: null,
        formula: '',
        variables: [],
        virvarIds: [],
        precision: 2,
        logicMode: false,
        props: [],
        category: 'data',
    },
    'tableViewListValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'tableViewListValues',
        virvarId: null,
        name: '表格数据',
        outputType: 0,
        key: 'style:listData',
        consType: 4,
        prefix: null,
        suffix: null,
        // props: ['placeholderText'],
        props: [],
        category: 'data',
    },
    'erchenchiValues': {
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'erchenchiValues',
        virvarId: null,
        name: '二沉池配置',
        outputType: 0,
        key: 'style:erchenchiConfig',
        consType: 0,
        prefix: null,
        suffix: null,
        props: ['erchenchiDeviceId'],
        category: 'erchenchi',
    },
    'erchenchiStatusValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'erchenchiStatusValues',
        virvarId: null,
        name: '默认文本',
        outputType: 0,
        key: 'attr:value',
        consType: 4,
        prefix: null,
        suffix: null,
        props: ['staticStatusValue', 'cellFontSize'],
        category: 'data',
    },
    'textMonitorValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'textMonitorValues',
        virvarId: null,
        name: '多变量配置',
        outputType: 0,
        // 将 key 改为 'attr:value'，使 runtime 能够直接写入 cell value 进行渲染
        key: 'attr:value',
        consType: 4,
        prefix: null,
        suffix: null,
        // 隐藏旧的 monitorVarList 手动文本域，改为在属性面板中多选与编辑别名
        props: [],
        category: 'data',
        // 样式与主题模式配置默认值
        themeMode: 'normal',
        nameFontSize: 12,
        nameColor: '',
        valueFontSize: 12,
        valueColor: '',
        unitFontSize: 10,
        unitColor: '',
        lineSpacing: 2,
    },
    'singleDataBindValues': {
        hasSaveClear: true,
        hasVirvar: true,
        hasReverseControl: true, // 新增：标识此绑定支持反向控制配置
        dpropKey: 'singleDataBindValues',
        virvarId: null,
        name: '变量绑定',
        outputType: 0,
        key: 'attr:value',
        consType: 4,
        prefix: null,
        suffix: null,
        props: [],
        category: 'data',
    },
    'erchenchiDataValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'erchenchiDataValues',
        virvarId: null,
        name: '数据显示',
        outputType: 0,
        key: 'attr:value',
        consType: 4,
        prefix: null,
        suffix: null,
        props: ['dataLabelHeader', 'dataTitle', 'dataTitleFontSize', 'dataTitleFontColor', 'dataTitleSpacing', 'dataTitleUnit', 'dataUnitFontSize', 'dataUnitFontColor', 'dataControlHeader', 'dataValueFontSize', 'dataValueFontColor', 'dataValueSpacing', 'ddpEnableCommand'],
        category: 'data',
    },
    // 数据详情面板 (dataDetailDisplay) 的弹窗绑定配置
    // 存储：实际值变量、单位、信息栏标签、高高/高/低/低低报警变量及可写标志
    'dataDetailPanelValues': {
        hasSaveClear: true,
        hasVirvar: true,   // 主变量展示在选择器中
        dpropKey: 'dataDetailPanelValues',
        virvarId: null,    // 实际值变量 ID
        name: '实际值',
        outputType: 0,
        key: 'style:dataDetailMainValue', // 傌名 key，弹窗直接读 cfg
        consType: 4,
        prefix: null,
        suffix: null,
        props: [
            'ddpHeader',
            'ddpUnit',
            'ddpInfoLabel',
            'ddpEnableCommand',
            'ddpHHVirvarId',
            'ddpHHWritable',
            'ddpHVirvarId',
            'ddpHWritable',
            'ddpLVirvarId',
            'ddpLWritable',
            'ddpLLVirvarId',
            'ddpLLWritable',
        ],
        category: 'data',
    },
    // 正则数据详情面板 (regexDataDetailDisplay) 的弹窗绑定配置
    // 存储：正则SN、主实际值变量、单位、信息栏标签、自定参数点位列表及可下发配置
    'regexDataDetailPanelValues': {
        hasSaveClear: false,
        hasVirvar: false,
        dpropKey: 'regexDataDetailPanelValues',
        virvarId: null,
        name: '正则数据详情',
        outputType: 0,
        key: 'attr:value', // 映射至 cell 绑定的实际值，从而使主画布能显示该数值
        consType: 4,
        prefix: null,
        suffix: null,
        props: [
            'rddHeader',
            'rddRegexSn',
        ],
        category: 'data',
    },
    // 可配置面板 (configurablePanelDisplay) 的弹窗绑定配置
    // 与数据详情面板风格一致，但参数行可自由配置（最多6行）
    'configurablePanelValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'configurablePanelValues',
        virvarId: null,
        name: '可配置面板',
        outputType: 0,
        key: 'style:configPanelMainValue',
        consType: 4,
        prefix: null,
        suffix: null,
        props: [
            'cpdHeader',
            'cpdUnit',
            'cpdInfoLabel',
            'cpdGaugeMin',
            'cpdGaugeMax',
            'cpdField1Header',
            'cpdField1Label',
            'cpdField1VirvarId',
            'cpdField1Writable',
            'cpdField2Label',
            'cpdField2VirvarId',
            'cpdField2Writable',
            'cpdField3Label',
            'cpdField3VirvarId',
            'cpdField3Writable',
            'cpdField4Label',
            'cpdField4VirvarId',
            'cpdField4Writable',
            'cpdField5Label',
            'cpdField5VirvarId',
            'cpdField5Writable',
            'cpdField6Label',
            'cpdField6VirvarId',
            'cpdField6Writable',
        ],
        category: 'data',
    },
    'progressSliderValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'progressSliderValues',
        virvarId: null,
        name: '进度滑块',
        outputType: 0, // 默认原值输出
        key: 'style:sliderValue',
        consType: 4,
        prefix: null,
        suffix: null,
        props: ['sliderMin', 'sliderMax', 'trackColor', 'sliderFillColor', 'sliderThumbColor', 'sliderFontColor', 'sliderFontSize', 'sliderSpacing', 'showThumb'],
        category: 'data',
    },
    'knobValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'knobValues',
        virvarId: null,
        name: '旋钮数值',
        outputType: 0,
        key: 'style:knobValue',
        consType: 4,
        prefix: null,
        suffix: null,
        props: ['knobMin', 'knobMax', 'knobUnit', 'knobLabel', 'knobBgColor', 'knobTrackColor', 'knobActiveColor', 'knobPointerColor', 'knobTextColor', 'knobBorderColor'],
        category: 'data',
    },
    'stepperValues': {
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'stepperValues',
        virvarId: null,
        name: '步进微调值',
        outputType: 0,
        key: 'style:stepperValue',
        consType: 4,
        prefix: null,
        suffix: null,
        props: ['stepperMin', 'stepperMax', 'stepperStep', 'stepperUnit', 'stepperLabel', 'stepperBgColor', 'stepperBorderColor', 'stepperButtonBgColor', 'stepperButtonTextColor', 'stepperValueBgColor', 'stepperValueTextColor'],
        category: 'data',
    },
    'sevenSegmentValues': { // 七段数码管数据绑定
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'sevenSegmentValues',
        virvarId: null,
        name: '数码管数值',
        outputType: 0,
        key: 'style:displayValue',
        consType: 4,
        prefix: null,
        suffix: null,
        props: ['digitCount', 'decimalPrecision'],
        category: 'data',
    },
    'trendChartValues': { // 趋势图配置
        hasSaveClear: true,
        hasVirvar: false, // 趋势图使用SN列表而非单个变量
        dpropKey: 'trendChartValues',
        virvarId: null,
        name: '趋势图配置',
        outputType: 0,
        key: 'style:trendConfig',
        consType: 6, // 使用简单属性配置
        prefix: null,
        suffix: null,
        props: [
            'trendChartHeader',
            'trendChartStyle',
            'trendTitle',
            'trendTimeMode',
            'trendTimePreset',
            'trendCustomDuration',
            'trendStartTime',
            'trendEndTime',
            'trendSnList',
            'trendShowLegend',
            'trendInterpolationMode',
            'trendScatterSize',
            'trendShowDataZoom',
            'trendEnablePlayback',
            'trendStyleHeader',
            'trendShowTitle',
            'trendShowTooltip',
            'trendShowArea',
            'trendBgColor',
            'trendBorderColor',
            'trendTitleColor',
            'trendTextColor',
            'trendGridColor'
        ],
        category: 'data',
    },
    'cardTrendChartValues': { // 卡片切换趋势图配置
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'cardTrendChartValues',
        virvarId: null,
        name: '卡片趋势图配置',
        outputType: 0,
        key: 'style:cardTrendConfig',
        consType: 6,
        prefix: null,
        suffix: null,
        props: [
            'cardTrendChartHeader',
            'cardTabCount',
            // 卡片 1
            'cardTab1Header', 'cardTab1Label', 'cardTab1Unit', 'cardTab1Sns',
            // 卡片 2
            'cardTab2Header', 'cardTab2Label', 'cardTab2Unit', 'cardTab2Sns',
            // 卡片 3
            'cardTab3Header', 'cardTab3Label', 'cardTab3Unit', 'cardTab3Sns',
            // 卡片 4
            'cardTab4Header', 'cardTab4Label', 'cardTab4Unit', 'cardTab4Sns',
            // 卡片 5
            'cardTab5Header', 'cardTab5Label', 'cardTab5Unit', 'cardTab5Sns',
            // 卡片 6
            'cardTab6Header', 'cardTab6Label', 'cardTab6Unit', 'cardTab6Sns',
            // 卡片 7
            'cardTab7Header', 'cardTab7Label', 'cardTab7Unit', 'cardTab7Sns',
            // 卡片 8
            'cardTab8Header', 'cardTab8Label', 'cardTab8Unit', 'cardTab8Sns',
            // 卡片 9
            'cardTab9Header', 'cardTab9Label', 'cardTab9Unit', 'cardTab9Sns',
            // 卡片 10
            'cardTab10Header', 'cardTab10Label', 'cardTab10Unit', 'cardTab10Sns',
            // 卡片 11
            'cardTab11Header', 'cardTab11Label', 'cardTab11Unit', 'cardTab11Sns',
            // 卡片 12
            'cardTab12Header', 'cardTab12Label', 'cardTab12Unit', 'cardTab12Sns',

            'trendTitle',
            'trendTimeMode',
            'trendTimePreset',
            'trendCustomDuration',
            'trendStartTime',
            'trendEndTime',
            'trendShowLegend',
            'trendStyleHeader',
            'trendShowTitle',
            'trendShowTooltip',
            'trendBgColor',
            'trendBorderColor',
            'trendYMin',
            'trendYMax',
            'trendTitleColor',
            'trendTextColor'
        ],
        category: 'data',
    },
    'demoTrendChartValues': { // 演示趋势图配置
        hasSaveClear: true,
        hasVirvar: false, // 演示趋势图使用MQTT topic而非变量
        dpropKey: 'demoTrendChartValues',
        virvarId: null,
        name: '演示趋势图配置',
        outputType: 0,
        key: 'style:demoTrendConfig',
        consType: 6, // 使用简单属性配置
        prefix: null,
        suffix: null,
        props: [
            'demoTrendChartHeader',
            'demoTitle',
            'demoTopicList',
            'demoTimePreset',
            'demoCustomDuration',
            'demoChartStyle',
            'demoInterpolationMode',
            'demoScatterSize',
            'demoAxisHeader',
            'demoYAxisMode',
            'demoYAxisMin',
            'demoYAxisMax',
            'demoStyleHeader',
            'demoShowTitle',
            'demoShowLegend',
            'demoShowTooltip',
            'demoShowArea',
            'demoBgColor',
            'demoBorderColor',
            'demoTitleColor',
            'demoTextColor',
            'demoGridColor'
        ],
        category: 'data',
    },
    'pulseControlValues': { // 脉冲控制组件配置
        hasSaveClear: true,
        hasVirvar: true, // 启用虚拟变量选择器
        dpropKey: 'pulseControlValues',
        virvarId: null,
        name: '目标点位',
        outputType: 0,
        key: 'style:pulseTargetKey', // 绑定到 pulseTargetKey 属性
        consType: 0, // 原样赋值，存储虚拟变量ID
        prefix: null,
        suffix: null,
        props: [
            'pulseControlHeader',
            'pulseHighValue',
            'pulseLowValue',
            'pulseDelay',
            'pulseOutputType'
        ],
        pulseConfirmEnabled: false,
        category: 'data',
    },
    'buttonControlValues': { // 按钮控制组件配置
        hasSaveClear: true,
        hasVirvar: true,
        dpropKey: 'buttonControlValues',
        virvarId: null,
        name: '目标点位',
        outputType: 0,
        key: 'style:btnTargetKey',
        consType: 0,
        prefix: null,
        suffix: null,
        props: [
            'buttonControlHeader',
            'btnCommandValue',
            'btnOutputType'
        ],
        btnConfirmEnabled: false,
        category: 'data',
    },
    'threeDataValues': { // 3D 模型数据绑定 — 动画条件控制（每行独立绑定变量）
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'threeDataValues',
        virvarId: null,
        virvarIds: [],
        name: '3D数据配置',
        outputType: 0,
        key: null,
        consType: 5,
        prefix: null,
        suffix: null,
        valType: 'select',
        fixed: false,
        hasLabelCol: true,
        labelKeyword: '动画',
        valDisable: false,
        valSelectOptions: [],
        cons: [
            { virvarId: null, cot: 0, min: null, max: null, val: null },
        ],
        props: [],
        category: 'data',
    },
    'threeAnimValues': { // 3D 动画/变形目标条件控制 — 每行独立绑定变量
        hasSaveClear: true,
        hasVirvar: false,
        dpropKey: 'threeAnimValues',
        virvarId: null,
        virvarIds: [],
        name: '动画条件控制',
        remark: '每行绑定独立变量',
        valType: 'select',
        key: null,
        fixed: false,
        consType: 5,
        hasLabelCol: true,
        labelKeyword: '动画',
        valDisable: false,
        valSelectOptions: [],
        cons: [
            { virvarId: null, cot: 0, min: null, max: null, val: null },
        ],
        props: [],
        category: 'data',
    },
    'buttonControlStyleValues': { // 按钮控制组件样式配置（显示在样式栏）
        hasSaveClear: false,
        hasVirvar: false,
        dpropKey: 'buttonControlStyleValues',
        virvarId: null,
        name: '按钮样式',
        outputType: 0,
        key: 'style:btnButtonStyle',
        consType: 6,
        prefix: null,
        suffix: null,
        props: [
            'btnStyleHeader',
            'btnText',
            'btnBgColor',
            'btnBgImage',
            'btnTextColor',
            'btnFontSize',
            'btnRadius'
        ],
        category: 'style',
    },
    'pulseControlStyleValues': { // 脉冲控制组件样式配置（显示在样式栏）
        hasSaveClear: false,
        hasVirvar: false,
        dpropKey: 'pulseControlStyleValues',
        virvarId: null,
        name: '按钮样式',
        outputType: 0,
        key: 'style:pulseButtonStyle',
        consType: 6, // 简单属性配置
        prefix: null,
        suffix: null,
        props: [
            'pulseStyleHeader',
            'pulseButtonText',
            'pulseButtonBgColor',
            'pulseBgImage',
            'pulseButtonTextColor',
            'pulseButtonFontSize',
            'pulseButtonRadius'
        ],
        category: 'style', // 放在样式栏
    },
};

export const StaticStylePropMap = {
    // ── 数据详情面板 (dataDetailPanelValues) 子属性 ──────────────────────
    'ddpHeader': {
        name: '数据详情面板配置',
        type: 'header',
    },
    'ddpUnit': {
        name: '单位',
        type: 'input',
        key: 'ddpUnit',
        defVal: '',
        config: { type: 'text', placeholder: '如：m、℃、m³/h' }
    },
    'ddpInfoLabel': {
        name: '信息栏标签',
        type: 'input',
        key: 'ddpInfoLabel',
        defVal: '',
        config: { type: 'text', placeholder: '设备编号或标签（留空自动取变量名）' }
    },
    'ddpEnableCommand': {
        name: '是否下发命令',
        type: 'switch',
        key: 'ddpEnableCommand',
        config: { trueLabel: '开启', falseLabel: '关闭' }
    },
    'ddpHHVirvarId': {
        name: '高高报警变量',
        type: 'virvarSelect',
        key: 'ddpHHVirvarId',
        defVal: '',
        config: { placeholder: '选择高高报警绑定变量' }
    },
    'ddpHHWritable': {
        name: '高高报警可下发',
        type: 'switch',
        key: 'ddpHHWritable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    'ddpHVirvarId': {
        name: '高报警变量',
        type: 'virvarSelect',
        key: 'ddpHVirvarId',
        defVal: '',
        config: { placeholder: '选择高报警绑定变量' }
    },
    'ddpHWritable': {
        name: '高报警可下发',
        type: 'switch',
        key: 'ddpHWritable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    'ddpLVirvarId': {
        name: '低报警变量',
        type: 'virvarSelect',
        key: 'ddpLVirvarId',
        defVal: '',
        config: { placeholder: '选择低报警绑定变量' }
    },
    'ddpLWritable': {
        name: '低报警可下发',
        type: 'switch',
        key: 'ddpLWritable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    'ddpLLVirvarId': {
        name: '低低报警变量',
        type: 'virvarSelect',
        key: 'ddpLLVirvarId',
        defVal: '',
        config: { placeholder: '选择低低报警绑定变量' }
    },
    'ddpLLWritable': {
        name: '低低报警可下发',
        type: 'switch',
        key: 'ddpLLWritable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    // ── 正则数据详情面板 (regexDataDetailPanelValues) 子属性 ──────────────────────
    'rddHeader': {
        name: '正则数据详情面板配置',
        type: 'header',
    },
    'rddRegexSn': {
        name: '正则SN',
        type: 'input',
        key: 'rddRegexSn',
        defVal: '',
        config: { type: 'text', placeholder: '如：1号加药泵' }
    },
    'rddUnit': {
        name: '单位',
        type: 'input',
        key: 'rddUnit',
        defVal: '',
        config: { type: 'text', placeholder: '如：m、℃、m³/h' }
    },
    'rddInfoLabel': {
        name: '信息栏标签',
        type: 'input',
        key: 'rddInfoLabel',
        defVal: '',
        config: { type: 'text', placeholder: '设备编号或正则SN' }
    },
    'rddEnableCommand': {
        name: '是否下发命令',
        type: 'switch',
        key: 'rddEnableCommand',
        config: { trueLabel: '开启', falseLabel: '关闭' }
    },
    // ── 可配置面板 (configurablePanelValues) 子属性 ──────────────────────
    'cpdHeader': {
        name: '可配置面板设置',
        type: 'header',
    },
    'cpdUnit': {
        name: '单位',
        type: 'input',
        key: 'cpdUnit',
        defVal: '',
        config: { type: 'text', placeholder: '如：m、℃、m³/h' }
    },
    'cpdInfoLabel': {
        name: '信息栏标签',
        type: 'input',
        key: 'cpdInfoLabel',
        defVal: '',
        config: { type: 'text', placeholder: '留空自动取变量名' }
    },
    'cpdGaugeMin': {
        name: '仪表最小刻度',
        type: 'input',
        key: 'cpdGaugeMin',
        defVal: '0',
        config: { type: 'number' }
    },
    'cpdGaugeMax': {
        name: '仪表最大刻度',
        type: 'input',
        key: 'cpdGaugeMax',
        defVal: '100',
        config: { type: 'number' }
    },
    'cpdField1Header': {
        name: '参数行1',
        type: 'header',
    },
    'cpdField1Label': {
        name: '参数1名称',
        type: 'input',
        key: 'cpdField1Label',
        defVal: '',
        config: { type: 'text', placeholder: '留空则不显示此行' }
    },
    'cpdField1VirvarId': {
        name: '参数1变量',
        type: 'virvarSelect',
        key: 'cpdField1VirvarId',
        defVal: '',
        config: { placeholder: '选择绑定变量' }
    },
    'cpdField1Writable': {
        name: '参数1可下发',
        type: 'switch',
        key: 'cpdField1Writable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    'cpdField2Label': {
        name: '参数2名称',
        type: 'input',
        key: 'cpdField2Label',
        defVal: '',
        config: { type: 'text', placeholder: '留空则不显示此行' }
    },
    'cpdField2VirvarId': {
        name: '参数2变量',
        type: 'virvarSelect',
        key: 'cpdField2VirvarId',
        defVal: '',
        config: { placeholder: '选择绑定变量' }
    },
    'cpdField2Writable': {
        name: '参数2可下发',
        type: 'switch',
        key: 'cpdField2Writable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    'cpdField3Label': {
        name: '参数3名称',
        type: 'input',
        key: 'cpdField3Label',
        defVal: '',
        config: { type: 'text', placeholder: '留空则不显示此行' }
    },
    'cpdField3VirvarId': {
        name: '参数3变量',
        type: 'virvarSelect',
        key: 'cpdField3VirvarId',
        defVal: '',
        config: { placeholder: '选择绑定变量' }
    },
    'cpdField3Writable': {
        name: '参数3可下发',
        type: 'switch',
        key: 'cpdField3Writable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    'cpdField4Label': {
        name: '参数4名称',
        type: 'input',
        key: 'cpdField4Label',
        defVal: '',
        config: { type: 'text', placeholder: '留空则不显示此行' }
    },
    'cpdField4VirvarId': {
        name: '参数4变量',
        type: 'virvarSelect',
        key: 'cpdField4VirvarId',
        defVal: '',
        config: { placeholder: '选择绑定变量' }
    },
    'cpdField4Writable': {
        name: '参数4可下发',
        type: 'switch',
        key: 'cpdField4Writable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    'cpdField5Label': {
        name: '参数5名称',
        type: 'input',
        key: 'cpdField5Label',
        defVal: '',
        config: { type: 'text', placeholder: '留空则不显示此行' }
    },
    'cpdField5VirvarId': {
        name: '参数5变量',
        type: 'virvarSelect',
        key: 'cpdField5VirvarId',
        defVal: '',
        config: { placeholder: '选择绑定变量' }
    },
    'cpdField5Writable': {
        name: '参数5可下发',
        type: 'switch',
        key: 'cpdField5Writable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    'cpdField6Label': {
        name: '参数6名称',
        type: 'input',
        key: 'cpdField6Label',
        defVal: '',
        config: { type: 'text', placeholder: '留空则不显示此行' }
    },
    'cpdField6VirvarId': {
        name: '参数6变量',
        type: 'virvarSelect',
        key: 'cpdField6VirvarId',
        defVal: '',
        config: { placeholder: '选择绑定变量' }
    },
    'cpdField6Writable': {
        name: '参数6可下发',
        type: 'switch',
        key: 'cpdField6Writable',
        config: { trueLabel: '可下发', falseLabel: '只读' }
    },
    // ─────────────────────────────────────────────────────────────────────
    'sliderMin': {
        name: '最小值',
        type: 'input',
        key: 'sliderMin',
        defVal: '0',
        config: { type: 'number' }
    },
    'sliderMax': {
        name: '最大值',
        type: 'input',
        key: 'sliderMax',
        defVal: '100',
        config: { type: 'number' }
    },
    'trackColor': {
        name: '轨道颜色',
        type: 'color',
        key: 'trackColor',
        defVal: '#EEEEEE',
        config: {}
    },
    'inputMode': { // Renamed from inputModeConfig to inputMode to match key
        name: '输入模式',
        type: 'select',
        key: 'inputMode',
        defVal: 'display',
        config: {
            options: [
                { key: 'display', title: '回显模式（只读）' },
                { key: 'control', title: '下发模式（可输入）' }
            ]
        }
    },
    'sliderFillColor': {
        name: '填充颜色',
        type: 'color',
        key: 'fillColor',
        defVal: '#FF8800',
        config: {}
    },
    'sliderThumbColor': {
        name: '滑块颜色',
        type: 'color',
        key: 'thumbColor',
        defVal: '#FF8800',
        config: {}
    },
    'sliderFontColor': {
        name: '数值颜色',
        type: 'color',
        key: 'fontColor',
        defVal: '#FFFFFF',
        config: {}
    },
    'showThumb': {
        name: '显示滑块',
        type: 'switch',
        key: 'showThumb',
        config: { trueLabel: '显示', falseLabel: '隐藏' }
    },
    'sliderTextMode': {
        name: '数值显示',
        type: 'select',
        key: 'sliderTextMode',
        defVal: 'value',
        config: {
            options: [
                { key: 'value', title: '原值输出' },
                { key: 'percent', title: '百分比输出' }
            ]
        }
    },
    'sliderFontSize': {
        name: '字体大小',
        type: 'input',
        key: 'sliderFontSize',
        defVal: '12',
        config: { type: 'number' }
    },
    'sliderSpacing': {
        name: '文字间距',
        type: 'input',
        key: 'sliderSpacing',
        defVal: '5',
        config: { type: 'number' }
    },
    'knobMin': {
        name: '最小值',
        type: 'input',
        key: 'knobMin',
        defVal: '0',
        config: { type: 'number' }
    },
    'knobMax': {
        name: '最大值',
        type: 'input',
        key: 'knobMax',
        defVal: '100',
        config: { type: 'number' }
    },
    'knobUnit': {
        name: '单位',
        type: 'input',
        key: 'knobUnit',
        defVal: '',
        config: { type: 'text' }
    },
    'knobLabel': {
        name: '标题',
        type: 'input',
        key: 'knobLabel',
        defVal: '旋钮',
        config: { type: 'text' }
    },
    'knobBgColor': {
        name: '背景颜色',
        type: 'color',
        key: 'knobBgColor',
        defVal: '#17345c',
        config: {}
    },
    'knobTrackColor': {
        name: '环形底色',
        type: 'color',
        key: 'knobTrackColor',
        defVal: '#35567a',
        config: {}
    },
    'knobActiveColor': {
        name: '环形高亮',
        type: 'color',
        key: 'knobActiveColor',
        defVal: '#409eff',
        config: {}
    },
    'knobPointerColor': {
        name: '指针颜色',
        type: 'color',
        key: 'knobPointerColor',
        defVal: '#ffffff',
        config: {}
    },
    'knobTextColor': {
        name: '文字颜色',
        type: 'color',
        key: 'knobTextColor',
        defVal: '#ffffff',
        config: {}
    },
    'knobBorderColor': {
        name: '边框颜色',
        type: 'color',
        key: 'knobBorderColor',
        defVal: '#6c93bf',
        config: {}
    },
    'stepperMin': {
        name: '最小值',
        type: 'input',
        key: 'stepperMin',
        defVal: '0',
        config: { type: 'number' }
    },
    'stepperMax': {
        name: '最大值',
        type: 'input',
        key: 'stepperMax',
        defVal: '100',
        config: { type: 'number' }
    },
    'stepperStep': {
        name: '步长',
        type: 'input',
        key: 'stepperStep',
        defVal: '1',
        config: { type: 'number' }
    },
    'stepperUnit': {
        name: '单位',
        type: 'input',
        key: 'stepperUnit',
        defVal: '',
        config: { type: 'text' }
    },
    'stepperLabel': {
        name: '标题',
        type: 'input',
        key: 'stepperLabel',
        defVal: '步进微调',
        config: { type: 'text' }
    },
    'stepperBgColor': {
        name: '背景颜色',
        type: 'color',
        key: 'stepperBgColor',
        defVal: '#0f2b5b',
        config: {}
    },
    'stepperBorderColor': {
        name: '边框颜色',
        type: 'color',
        key: 'stepperBorderColor',
        defVal: '#409eff',
        config: {}
    },
    'stepperButtonBgColor': {
        name: '按钮背景',
        type: 'color',
        key: 'stepperButtonBgColor',
        defVal: '#1890ff',
        config: {}
    },
    'stepperButtonTextColor': {
        name: '按钮文字',
        type: 'color',
        key: 'stepperButtonTextColor',
        defVal: '#ffffff',
        config: {}
    },
    'stepperValueBgColor': {
        name: '数值背景',
        type: 'color',
        key: 'stepperValueBgColor',
        defVal: '#102c61',
        config: {}
    },
    'stepperValueTextColor': {
        name: '数值文字',
        type: 'color',
        key: 'stepperValueTextColor',
        defVal: '#ffffff',
        config: {}
    },
    'dataLabelHeader': {
        name: '显示标签',
        type: 'header',
    },
    'dataTitle': {
        name: '标签内容',
        type: 'input',
        key: 'dataTitle',
        config: {
            type: 'text',
            placeholder: '输入名称（如：频率）'
        },
    },
    'dataTitleFontSize': {
        name: '标签字体大小',
        type: 'input',
        key: 'dataTitleFontSize',
        defVal: '12',
        config: {
            type: 'number',
            min: 8,
            max: 100,
            step: 1,
            unit: 'px',
        },
    },
    'dataTitleFontColor': {
        name: '标签字体颜色',
        type: 'color',
        key: 'dataTitleFontColor',
        defVal: '#ffffff',
        config: {},
    },
    'dataTitleSpacing': {
        name: '标签间距',
        type: 'input',
        key: 'dataTitleSpacing',
        defVal: '0',
        config: {
            type: 'number',
            min: 0,
            max: 100,
            step: 1,
            unit: 'px',
        },
    },
    /**
     * 单位文字：显示在数值后面的单位字符串（如 m、℃、m³/h）
     * 直接写入组件 style 属性 dataTitleUnit，Graph.getLabel 读取并追加渲染
     */
    'dataTitleUnit': {
        name: '单位',
        type: 'input',
        key: 'dataTitleUnit',
        defVal: '',
        config: {
            type: 'text',
            placeholder: '如：m、℃、m³/h（留空不显示）',
        },
    },
    'dataUnitFontSize': {
        name: '单位字体大小',
        type: 'input',
        key: 'dataUnitFontSize',
        defVal: '10',
        config: {
            type: 'number',
            min: 8,
            max: 100,
            step: 1,
            unit: 'px',
        },
    },
    'dataUnitFontColor': {
        name: '单位字体颜色',
        type: 'color',
        key: 'dataUnitFontColor',
        defVal: '#aaaaaa',
        config: {},
    },
    'dataControlHeader': {
        name: '显示控制',
        type: 'header',
    },
    'dataValueFontSize': {
        name: '数值字体大小',
        type: 'input',
        key: 'dataValueFontSize',
        defVal: '13',
        config: {
            type: 'number',
            min: 8,
            max: 100,
            step: 1,
            unit: 'px',
        },
    },
    'dataValueFontColor': {
        name: '数值字体颜色',
        type: 'color',
        key: 'dataValueFontColor',
        defVal: '#00ddff',
        config: {},
    },
    'dataValueSpacing': {
        name: '数值左右间距',
        type: 'input',
        key: 'dataValueSpacing',
        defVal: '8',
        config: {
            type: 'number',
            min: 0,
            max: 100,
            step: 1,
            unit: 'px',
        },
    },
    'staticStatusValue': {
        name: '输入数值',
        type: 'input',
        key: 'staticStatusValue',
        config: {
            type: 'text',
            placeholder: '输入 0, 1 或 2 控制状态'
        },
    },
    'staticSwitchState': {
        name: '手动开关',
        type: 'input',
        key: 'staticSwitchState',
        config: {
            type: 'text',
            placeholder: '输入 0/1 测试'
        },
    },
    'switchOpenLabel': {
        name: '开启标签',
        type: 'input',
        key: 'switchOpenLabel',
        defVal: 'ON',
        config: { type: 'text', placeholder: 'ON' },
        onValueSet: function(value, cells, graph) {
            var cell = cells[0];
            var cellStyle = graph.getCellStyle(cell);
            var stateValue = mxUtils.getValue(cellStyle, 'stateValue', null);
            // 滑块模式：更新 cell value 显示新标签
            if (stateValue === '1' && cell.value !== undefined && cell.value !== null && cell.value !== '') {
                graph.getModel().setValue(cell, value || 'ON');
            }
            graph.refresh(cell);
        }
    },
    'switchCloseLabel': {
        name: '关闭标签',
        type: 'input',
        key: 'switchCloseLabel',
        defVal: 'OFF',
        config: { type: 'text', placeholder: 'OFF' },
        onValueSet: function(value, cells, graph) {
            var cell = cells[0];
            var cellStyle = graph.getCellStyle(cell);
            var stateValue = mxUtils.getValue(cellStyle, 'stateValue', null);
            // 滑块模式：更新 cell value 显示新标签
            if (stateValue === '0' && cell.value !== undefined && cell.value !== null && cell.value !== '') {
                graph.getModel().setValue(cell, value || 'OFF');
            }
            graph.refresh(cell);
        }
    },
    'cellFontSize': {
        name: '文字大小',
        type: 'input',
        key: 'fontSize',
        defVal: '12',
        config: {
            type: 'number',
            min: 1,
            max: 100,
            step: 1,
            unit: 'px',
        },
    },
    'monitorVarList': {
        name: '变量列表',
        type: 'textarea',
        key: 'monitorVarList',
        config: {
            rows: 6,
            placeholder: '请输入变量名称，每行一个'
        },
    },
    'erchenchiDeviceId': {
        name: '设备选择',
        type: 'deviceSelect',
        key: 'erchenchiDeviceId',
        config: {
            placeholder: '请选择设备'
        },
    },
    'openStateImg': {
        name: '状态开图',
        type: 'image',
        key: 'openStateImg',
        config: {},
        onValueSet: function(value, cells, graph) {
            // 当上传图片时，自动切换到图片模式
            if (value) {
                graph.setCellStyles('shape', 'mxgraph.rc.mxRc_switchImage', cells);
                let cellStyle = graph.getCellStyle(cells[0]);
                let stateValue = mxUtils.getValue(cellStyle, 'stateValue', '0');
                graph.setCellStyles('stateValue', stateValue, cells);
                graph.refresh();
            }
        }
    },
    'closeStateImg': {
        name: '状态关图',
        type: 'image',
        key: 'closeStateImg',
        config: {},
        onValueSet: function(value, cells, graph) {
            // 当上传图片时，自动切换到图片模式
            if (value) {
                graph.setCellStyles('shape', 'mxgraph.rc.mxRc_switchImage', cells);
                let cellStyle = graph.getCellStyle(cells[0]);
                let stateValue = mxUtils.getValue(cellStyle, 'stateValue', '0');
                graph.setCellStyles('stateValue', stateValue, cells);
                graph.refresh();
            }
        }
    },
    'defaultImg': {
        name: '默认图片',
        type: 'image',
        key: 'defaultImg',
        config: {},
    },
    'rotateDirection': {
        name: '旋转动画方向',
        type: 'select',
        key: 'rotateDirection',
        config: {
            options: [{ key: null, title: '请选择' }, { key: 0, title: '顺时针' }, { key: 1, title: '逆时针' }]
        },
    },
    'rotateSpeed': {
        name: '旋转动画速度',
        type: 'select',
        key: 'rotateSpeed',
        config: {
            options: [{ key: null, title: '请选择' }, { key: '6', title: '慢速' }, { key: '3', title: '正常' }, {
                key: '1',
                title: '快速'
            }, { key: 'custom', title: '自定义' }]
        },
    },
    'rotateCustomSpeed': {
        name: '自定义速度',
        type: 'input',
        key: 'rotateCustomSpeed',
        config: { placeholder: '秒/圈' },
        defVal: '3',
    },
    'twinkleSpeed': {
        name: '闪烁动画速度',
        type: 'select',
        key: 'twinkleSpeed',
        config: {
            options: [{ key: null, title: '请选择' }, { key: '1', title: '慢速' }, { key: '2', title: '正常' }, {
                key: '3',
                title: '快速'
            }, { key: 'custom', title: '自定义' }]
        },
    },
    'twinkleCustomSpeed': {
        name: '自定义速度',
        type: 'input',
        key: 'twinkleCustomSpeed',
        config: { placeholder: '秒/次' },
        defVal: '2.5',
    },
    'flowFluidWidth': {
        name: '流体宽度',
        type: 'input',
        key: 'strokeWidth',
        config: {
            type: 'number',
            min: 1,
            max: 100,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
    },
    'flowFluidColor': {
        name: '流体颜色',
        type: 'color',
        key: 'strokeColor',
        config: {},
    },
    'flowPipWidth': {
        name: '管道宽度',
        type: 'input',
        key: 'pipWidth',
        dependsOn: 'flowType',
        dependsNot: ['arrow', 'light'],
        config: {
            type: 'number',
            min: 1,
            max: 100,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
    },
    'flowPipDashWidth': {
        name: '流体间距',
        type: 'input',
        key: 'pipDash',
        config: {
            type: 'number',
            min: 1,
            max: 9999,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
        onValueSet: function (value, cells, graph) {
            if (value !== undefined && value !== null && value !== '') {
                // 根据当前流动条类型分别记忆间距数值到对应的自定义字段中，符合 Google 编程规范，自带详细中文注释
                for (var i = 0; i < cells.length; i++) {
                    var cell = cells[i];
                    var cellStyle = graph.getCellStyle(cell);
                    var flowType = mxUtils.getValue(cellStyle, 'flowType', 'normal');
                    if (flowType === 'arrow' || flowType === 'light') {
                        graph.setCellStyles('savedArrowDash', String(value), [cell]);
                    } else {
                        graph.setCellStyles('savedNormalDash', String(value), [cell]);
                    }
                }
            }
        }
    },
    'flowPipColor': {
        name: '管道颜色',
        type: 'color',
        key: 'strokeBgColor',
        dependsOn: 'flowType',
        dependsNot: ['arrow', 'light'],
        config: {},
    },
    'flowDirection': {
        name: '流动方向',
        type: 'select',
        key: 'flowDirection',
        config: {
            options: [{ key: null, title: '请选择' }, { key: 0, title: '正向' }, { key: 1, title: '反向' }, { key: 2, title: '停止' }]
        },
    },
    'flowSpeed': {
        name: '流动速度',
        type: 'select',
        key: 'pipSpeed',
        config: {
            options: [{ key: null, title: '请选择' }, { key: 1, title: '慢速' }, { key: 2, title: '正常' }, {
                key: 3,
                title: '快速'
            }]
        },
    },
    'flowRound': {
        name: '流体圆角',
        type: 'switch',
        key: 'flowRound',
        config: {
            trueLabel: '开启',
            falseLabel: '关闭'
        },
    },
    'pipRound': {
        name: '管道圆角',
        type: 'switch',
        key: 'pipRound',
        config: {
            trueLabel: '开启',
            falseLabel: '关闭'
        },
    },
    // 流动条动画表现类型选择：normal(普通虚线流动), glow(发光亮闪流动), arrow(箭头流向流动), light(高亮光点穿梭)
    'flowType': {
        name: '流动条类型',
        type: 'select',
        key: 'flowType',
        defVal: 'normal',
        config: {
            options: [
                { key: 'normal', title: '普通' },
                { key: 'glow', title: '发光' },
                { key: 'arrow', title: '箭头' },
                { key: 'light', title: '粒子穿梭' }
            ]
        },
        onValueSet: function (value, cells, graph, editorUi) {
            if (value) {
                // 主动让当前聚焦的下拉菜单控件失去焦点
                // 这样可以绕过 Format.js 内的 isEditingInput 保护过滤，使其在 model 更新后自动刷新属性面板
                if (document.activeElement && typeof document.activeElement.blur === 'function') {
                    document.activeElement.blur();
                }
                var flowTypeKey = value.key;
                for (var i = 0; i < cells.length; i++) {
                    var cell = cells[i];
                    var cellStyle = graph.getCellStyle(cell);
                    if (flowTypeKey === 'arrow' || flowTypeKey === 'light') {
                        // 尝试从记忆字段中恢复间距，如果不存在则使用默认值 150 并初始化记忆值
                        var savedArrow = mxUtils.getValue(cellStyle, 'savedArrowDash', null);
                        if (savedArrow !== null && savedArrow !== undefined && savedArrow !== '') {
                            graph.setCellStyles('pipDash', String(savedArrow), [cell]);
                        } else {
                            graph.setCellStyles('pipDash', '150', [cell]);
                            graph.setCellStyles('savedArrowDash', '150', [cell]);
                        }
                    } else {
                        // 尝试从记忆字段中恢复间距，如果不存在则使用默认值 20 并初始化记忆值
                        var savedNormal = mxUtils.getValue(cellStyle, 'savedNormalDash', null);
                        if (savedNormal !== null && savedNormal !== undefined && savedNormal !== '') {
                            graph.setCellStyles('pipDash', String(savedNormal), [cell]);
                        } else {
                            graph.setCellStyles('pipDash', '20', [cell]);
                            graph.setCellStyles('savedNormalDash', '20', [cell]);
                        }
                    }
                }
                // 延迟手动触发一次属性面板重绘，作为双重保障，确保在事务 endUpdate 结束后值能同步展示在输入框中
                if (editorUi && editorUi.format && typeof editorUi.format.refresh === 'function') {
                    setTimeout(function() {
                        editorUi.format.refresh();
                    }, 50);
                }
            }
        }
    },
    // 发光频率输入框，仅在流动条类型为“发光”(glow)时展示
    'glowSpeed': {
        name: '发光频率',
        type: 'input',
        key: 'glowSpeed',
        dependsOn: 'flowType',
        dependsValue: 'glow',
        config: {
            type: 'number',
            min: 0.1,
            max: 10,
            step: 0.1,
            hideStep: false,
            decimal: true,
            required: false,
            unit: '次/秒',
        },
    },
    // ── 箭头模式专属属性（仅当 flowType=arrow 时显示）──
    'arrowTrailWidth': {
        name: '轨迹宽度',
        type: 'input',
        key: 'arrowTrailWidth',
        dependsOn: 'flowType',
        dependsValue: 'arrow',
        config: {
            type: 'number',
            min: 1,
            max: 50,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
    },
    'arrowTrailColor': {
        name: '轨迹颜色',
        type: 'color',
        key: 'arrowTrailColor',
        dependsOn: 'flowType',
        dependsValue: 'arrow',
        config: {
            required: false,
        },
    },
    'arrowWidth': {
        name: '箭头宽度',
        type: 'input',
        key: 'arrowWidth',
        dependsOn: 'flowType',
        dependsValue: 'arrow',
        config: {
            type: 'number',
            min: 2,
            max: 80,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
    },
    'arrowLength': {
        name: '箭头长度',
        type: 'input',
        key: 'arrowLength',
        dependsOn: 'flowType',
        dependsValue: 'arrow',
        config: {
            type: 'number',
            min: 10,
            max: 500,
            step: 5,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
    },
    'arrowColor': {
        name: '箭头颜色',
        type: 'color',
        key: 'arrowColor',
        dependsOn: 'flowType',
        dependsValue: 'arrow',
        config: {
            required: false,
        },
    },
    // ── 粒子穿梭模式专属属性（仅当 flowType=light 时显示）──
    'particleTrailWidth': {
        name: '轨迹宽度',
        type: 'input',
        key: 'particleTrailWidth',
        dependsOn: 'flowType',
        dependsValue: 'light',
        config: {
            type: 'number',
            min: 1,
            max: 50,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
    },
    'particleTrailColor': {
        name: '轨迹颜色',
        type: 'color',
        key: 'particleTrailColor',
        dependsOn: 'flowType',
        dependsValue: 'light',
        config: {
            required: false,
        },
    },
    'particleTrailOpacity': {
        name: '轨迹透明度',
        type: 'input',
        key: 'particleTrailOpacity',
        dependsOn: 'flowType',
        dependsValue: 'light',
        defVal: '100',
        config: {
            type: 'number',
            min: 0,
            max: 100,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: '%',
        },
    },
    'particleSize': {
        name: '粒子大小',
        type: 'input',
        key: 'particleSize',
        dependsOn: 'flowType',
        dependsValue: 'light',
        config: {
            type: 'number',
            min: 2,
            max: 50,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
    },
    'troughBubbles': {
        name: '气泡状态',
        type: 'select',
        key: 'troughBubbles',
        config: {
            options: [
                { key: 1, title: '显示' },
                { key: 0, title: '隐藏' },
            ]
        },
    },
    'troughBorderWidth': {
        name: '槽体宽度',
        type: 'input',
        key: 'troughBorderWidth',
        config: {
            type: 'number',
            min: 1,
            max: 100,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
    },
    'troughBorderRadius': {
        name: '槽体圆角',
        type: 'input',
        key: 'troughBorderRadius',
        config: {
            type: 'number',
            min: 1,
            max: 100,
            step: 1,
            hideStep: false,
            decimal: false,
            required: false,
            unit: 'px',
        },
    },
    'troughBorderColor': {
        name: '槽体颜色',
        type: 'color',
        key: 'troughBorderColor',
        config: {},
    },
    'troughBackgroundColor': {
        name: '槽体背景',
        type: 'color',
        key: 'troughBackgroundColor',
        config: {},
    },
    'troughLiquidColor': {
        name: '液体颜色',
        type: 'color',
        key: 'troughLiquidColor',
        config: {},
    },
    'troughMinScale': {
        name: '液位最小值',
        type: 'input',
        key: 'troughMinScale',
        config: {
            type: 'number',
            min: 0,
            max: 9999,
            step: 1,
            hideStep: false,
            decimal: true,
            required: false,
            unit: 'L',
        },
    },
    'troughMaxScale': {
        name: '液位最大值',
        type: 'input',
        key: 'troughMaxScale',
        config: {
            type: 'number',
            min: 0,
            max: 9999,
            step: 1,
            hideStep: false,
            decimal: true,
            required: false,
            unit: 'L',
        },
    },
    'timeFormat': {
        name: '日期格式',
        type: 'select',
        key: 'timeFormat',
        config: {
            options: [
                { key: 0, title: 'YYYY-MM-DD HH:mm:ss' },
                { key: 1, title: 'YYYY-MM-DD' },
                { key: 2, title: 'YYYY-MM' },
                { key: 3, title: 'MM-DD' },
                { key: 4, title: 'HH:mm:ss' },
                { key: 5, title: 'HH:mm' },
                { key: 6, title: 'mm:ss' },
                { key: 7, title: 'YYYY年MM月DD日 HH:mm:ss' },
                { key: 8, title: 'YYYY年MM月DD日' },
                { key: 9, title: 'YYYY年MM月' },
                { key: 10, title: 'MM月DD日' },
            ]
        },
    },
    'playUrl': {
        name: '播放地址',
        type: 'input',
        key: 'playUrl',
        config: {
            type: 'text',
            required: false,
        },
    },
    'poster': {
        name: '封面',
        type: 'input',
        key: 'poster',
        config: {
            type: 'text',
            required: false,
        },
    },
    'hideUI': {
        name: '隐藏UI控件',
        type: 'switch',
        key: 'hideUI',
        config: {
            trueLabel: '隐藏',
            falseLabel: '显示'
        },
    },
    'iframeUrl': {
        name: '播放地址 (URL)',
        type: 'input',
        key: 'iframeUrl',
        config: {
            type: 'text',
            required: false,
            placeholder: '例如 192.168.100.181:8083 或 http://...'
        },
    },
    'iframeHtml': {
        name: '页面内容 (HTML)',
        type: 'textarea',
        key: 'iframeHtml',
        config: {
            rows: 6,
            placeholder: '从头编写的 HTML 页面代码'
        },
    },
    'ctrlPanel': {
        name: '放入控制面板',
        type: 'switch',
        key: 'ctrlPanel',
        defVal: '0',
        config: {
            trueLabel: '是',
            falseLabel: '否'
        }
    },
    'showScale': {
        name: '显示刻度',
        type: 'switch',
        key: 'showScale',
        config: {
            trueLabel: '显示',
            falseLabel: '隐藏'
        },
    },
    'bgFillColor1': {
        name: '背景1',
        type: 'color',
        key: 'bgFillColor1',
        config: {},
    },
    'bgFillColor2': {
        name: '背景2',
        type: 'color',
        key: 'bgFillColor2',
        config: {},
    },
    'minScale': {
        name: '最小刻度值',
        type: 'input',
        key: 'minScale',
        config: {
            type: 'number',
            min: -9999,
            max: 9999,
            step: 1,
            hideStep: false,
            decimal: true,
            required: true,
            unit: '',
        },
    },
    'scaleValDuration': {
        name: '动画时长',
        type: 'input',
        key: 'scaleValDuration',
        config: {
            type: 'number',
            min: 0,
            max: 999,
            step: 0.1,
            hideStep: false,
            decimal: true,
            required: true,
            unit: '秒',
        },
    },
    'scaleTransX': {
        name: '刻度偏移',
        type: 'input',
        key: 'scaleTransX',
        config: {
            type: 'number',
            min: -100,
            max: 100,
            step: 0.1,
            hideStep: false,
            decimal: true,
            required: true,
            unit: 'px',
        },
    },
    'scaleFontSize': {
        name: '刻度字体大小',
        type: 'input',
        key: 'fontSize',
        config: {
            type: 'number',
            min: 0,
            max: 100,
            step: 0.1,
            hideStep: false,
            decimal: true,
            required: true,
            unit: 'px',
        },
    },

    'scaleFontColor': {
        name: '刻度文字颜色',
        type: 'color',
        key: 'fontColor',
        config: {},
    },
    'alarmFontColor': {
        name: '数据/分页颜色',
        type: 'color',
        key: 'fontColor',
        config: {},
    },
    'scaleColor': {
        name: '刻度颜色',
        type: 'color',
        key: 'scaleColor',
        config: {},
    },
    'scaleBgColor': {
        name: '背景颜色',
        type: 'color',
        key: 'fillColor',
        config: {},
    },
    'scaleStrokeColor': {
        name: '边框颜色',
        type: 'color',
        key: 'strokeColor',
        config: {},
    },
    'maxScale': {
        name: '最大刻度值',
        type: 'input',
        key: 'maxScale',
        config: {
            type: 'number',
            min: -9999,
            max: 9999,
            step: 1,
            hideStep: false,
            decimal: true,
            required: true,
            unit: '',
        },
    },
    'smallUnitScale': {
        name: '小刻度间隔',
        type: 'input',
        key: 'smallUnitScale',
        config: {
            type: 'number',
            min: 0,
            max: 9999,
            step: 1,
            hideStep: false,
            decimal: true,
            required: true,
            unit: '',
        },
    },
    'bigUnitScale': {
        name: '大刻度间隔',
        type: 'input',
        key: 'bigUnitScale',
        config: {
            type: 'number',
            min: 0,
            max: 9999,
            step: 1,
            hideStep: false,
            decimal: true,
            required: true,
            unit: '',
        },
    },
    'textareaRows': {
        name: '文字行数',
        type: 'input',
        key: 'textareaRows',
        config: {
            type: 'number',
            min: 0,
            max: 50,
            step: 1,
            hideStep: false,
            decimal: false,
            required: true,
            unit: '',
        },
    },
    'placeholderText': {
        name: 'placeholder',
        type: 'input',
        key: 'placeholderText',
        config: {
            type: 'text',
        },
    },
    'tableBoderColor': {
        name: '表格边框颜色',
        key: 'borderColor',
        type: 'color',
        config: {},
    },
    'tableHeaderBgColor': {
        name: '表头背景颜色',
        key: 'tableHeaderBgColor',
        type: 'color',
        config: {},
    },
    'tableHeaderFontColor': {
        name: '表头字体颜色',
        key: 'tableHeaderFontColor',
        type: 'color',
        config: {},
    },
    'tableHeaderFontSize': {
        name: '表头字体大小',
        type: 'input',
        key: 'tableHeaderFontSize',
        config: {
            type: 'number',
            min: 8,
            max: 50,
            step: 1,
            hideStep: false,
            decimal: false,
            required: true,
            unit: 'px',
        },
    },
    'tableHeaderFontStyle': {
        name: '表头字体样式',
        type: 'select',
        key: 'tableHeaderFontStyle',
        config: {
            options: [
                { key: 'normal', title: '正常' },
                { key: 'italic', title: '斜体' },
            ]
        },
    },
    'tableHeaderFontWeight': {
        name: '表头字体权重',
        type: 'select',
        key: 'tableHeaderFontWeight',
        config: {
            options: [
                { key: 'normal', title: '正常' },
                { key: 'bold', title: '粗体' },
            ]
        },
    },
    'blazeColor': {
        name: '气泡颜色',
        key: 'blazeColor',
        type: 'color',
        config: {},
    },
    'blazeSize': {
        name: '气泡大小',
        type: 'input',
        key: 'blazeSize',
        config: {
            type: 'number',
            min: 5,
            max: 500,
            step: 1,
            hideStep: false,
            decimal: false,
            required: true,
            unit: 'px',
        },
    },
    'blazeLevel': {
        name: '沸腾程度',
        type: 'select',
        key: 'blazeLevel',
        config: {
            options: [
                { key: 0, title: ' 不沸腾' },
                { key: 1, title: '微微冒泡' },
                { key: 2, title: '正常冒泡' },
                { key: 3, title: '快速冒泡' },
            ]
        },
    },
    'erchenchiDeviceId': {
        name: '设备选择',
        type: 'deviceSelect',
        key: 'erchenchiDeviceId',
        config: {
            placeholder: '请选择设备'
        },
    },
    // === 仪表盘属性配置 ===
    'gaugeValueMode': {
        name: '数值模式',
        type: 'select',
        key: 'gaugeValueMode',
        defVal: 'percent',
        config: {
            options: [
                { key: 'raw', title: '原值' },
                { key: 'percent', title: '百分比' },
            ]
        },
    },
    'gaugeTestValue': {
        name: '测试数值',
        type: 'input',
        key: 'gaugeValue',
        config: {
            type: 'number',
            min: -99999,
            max: 99999,
            step: 1,
            decimal: true,
            placeholder: '输入测试值',
        },
    },
    'gaugeMin': {
        name: '最小值',
        type: 'input',
        key: 'gaugeMin',
        config: {
            type: 'number',
            min: -9999,
            max: 9999,
            step: 1,
            decimal: true,
            required: true,
        },
    },
    'gaugeMax': {
        name: '最大值',
        type: 'input',
        key: 'gaugeMax',
        config: {
            type: 'number',
            min: -9999,
            max: 99999,
            step: 1,
            decimal: true,
            required: true,
        },
    },
    'gaugeUnit': {
        name: '数值单位',
        type: 'input',
        key: 'gaugeUnit',
        config: {
            placeholder: '原值模式单位(百分比时忽略)',
        },
    },
    'gaugeTitle': {
        name: '标题文字',
        type: 'input',
        key: 'gaugeTitle',
        config: {
            placeholder: '底部标题',
        },
    },
    'gaugeAlarmMode': {
        name: '警告模式',
        type: 'select',
        key: 'gaugeAlarmMode',
        config: {
            options: [
                { key: 'high', title: '高值警告' },
                { key: 'low', title: '低值警告' },
                { key: 'both', title: '双向警告' },
            ]
        },
    },
    'warningThreshold': {
        name: '警告阈值',
        type: 'input',
        key: 'warningThreshold',
        config: {
            type: 'number',
            min: -99999,
            max: 99999,
            step: 1,
            decimal: true,
        },
    },
    'dangerThreshold': {
        name: '危险阈值',
        type: 'input',
        key: 'dangerThreshold',
        config: {
            type: 'number',
            min: 0,
            max: 99999,
            step: 1,
            decimal: true,
        },
    },
    'lowWarningThreshold': {
        name: '低值警告阈值',
        type: 'input',
        key: 'lowWarningThreshold',
        config: {
            type: 'number',
            min: -99999,
            max: 99999,
            step: 1,
            decimal: true,
            placeholder: '双向模式使用',
        },
    },
    'lowDangerThreshold': {
        name: '低值危险阈值',
        type: 'input',
        key: 'lowDangerThreshold',
        config: {
            type: 'number',
            min: -99999,
            max: 99999,
            step: 1,
            decimal: true,
            placeholder: '双向模式使用',
        },
    },
    'highWarningThreshold': {
        name: '高值警告阈值',
        type: 'input',
        key: 'highWarningThreshold',
        config: {
            type: 'number',
            min: -99999,
            max: 99999,
            step: 1,
            decimal: true,
            placeholder: '双向模式使用',
        },
    },
    'highDangerThreshold': {
        name: '高值危险阈值',
        type: 'input',
        key: 'highDangerThreshold',
        config: {
            type: 'number',
            min: -99999,
            max: 99999,
            step: 1,
            decimal: true,
            placeholder: '双向模式使用',
        },
    },
    'dialColor': {
        name: '表盘颜色',
        key: 'dialColor',
        type: 'color',
        config: {},
    },
    'pointerColor': {
        name: '指针颜色',
        key: 'pointerColor',
        type: 'color',
        config: {},
    },
    'normalColor': {
        name: '正常区颜色',
        key: 'normalColor',
        type: 'color',
        config: {},
    },
    'warningColor': {
        name: '警告区颜色',
        key: 'warningColor',
        type: 'color',
        config: {},
    },
    'dangerColor': {
        name: '危险区颜色',
        key: 'dangerColor',
        type: 'color',
        config: {},
    },
    // ============================================
    // 趋势图样式属性
    // ============================================
    'trendChartHeader': {
        name: '数据配置',
        type: 'header',
    },
    'trendTitle': {
        name: '图表标题',
        type: 'input',
        key: 'trendTitle',
        defVal: '趋势图',
        config: {
            type: 'text',
            placeholder: '输入图表标题'
        },
    },
    'trendChartStyle': {
        name: '图表样式',
        type: 'select',
        key: 'trendChartStyle',
        defVal: 'dark',
        config: {
            options: [
                { key: 'dark', title: '深色模式' },
                { key: 'transparent', title: '透明折线图' },
                { key: 'bar', title: '直方图' },
                { key: 'scatter', title: '离散点状图' },
                { key: 'stacked_area', title: '渐变堆叠面积图' }
            ]
        }
    },
    'trendTimeMode': {
        name: '数据模式',
        type: 'select',
        key: 'trendTimeMode',
        defVal: 'realtime',
        config: {
            options: [
                { key: 'realtime', title: '实时数据' },
                { key: 'history', title: '历史数据' }
            ]
        },
    },
    'trendTimePreset': {
        name: '时间范围',
        type: 'select',
        key: 'trendTimePreset',
        defVal: 'hour_1',
        config: {
            options: [
                { key: 'second_10', title: '最近10秒' },
                { key: 'second_30', title: '最近30秒' },
                { key: 'minute_1', title: '最近1分钟' },
                { key: 'minute_5', title: '最近5分钟' },
                { key: 'minute_30', title: '最近半小时' },
                { key: 'hour_1', title: '最近1小时' },
                { key: 'hour_3', title: '最近3小时' },
                { key: 'day_1', title: '最近一天' },
                { key: 'day_7', title: '最近7天' },
                { key: 'day_30', title: '最近30天' },
                { key: 'custom', title: '自定义' }
            ]
        },
    },
    'trendCustomDuration': {
        name: '自定义时长(秒)',
        type: 'input',
        key: 'trendCustomDuration',
        defVal: '3600',
        config: { type: 'number', min: 10, max: 9999999 }
    },
    'trendStartTime': {
        name: '开始时间',
        type: 'datetime',
        key: 'trendStartTime',
        defVal: '0',
        config: { step: 60 }
    },
    'trendEndTime': {
        name: '结束时间',
        type: 'datetime',
        key: 'trendEndTime',
        defVal: '0',
        config: { step: 60 }
    },
    'trendSnList': {
        name: '监控变量',
        type: 'varselect',
        key: 'trendSnList',
        config: {
            placeholder: '点击选择监控变量'
        },
    },
    'trendInterpolationMode': {
        name: '数据插值',
        type: 'select',
        key: 'trendInterpolationMode',
        defVal: 'linear',
        config: {
            options: [
                { key: 'linear', title: '折线(断线连接)' },
                { key: 'step', title: '阶梯线(保持上一值)' },
                { key: 'smooth', title: '曲线(平滑过渡)' },
                { key: 'none', title: '不连线(中间断开)' }
            ]
        },
    },
    'trendScatterSize': {
        name: '散点大小',
        type: 'number',
        key: 'trendScatterSize',
        defVal: '10',
        config: {
            min: 1,
            max: 50,
            step: 1,
            placeholder: '散点图点的大小'
        },
    },
    'trendShowDataZoom': {
        name: '时间缩放',
        type: 'switch',
        key: 'trendShowDataZoom',
        defVal: '0',
        config: { trueLabel: '开启', falseLabel: '关闭' },
    },
    'trendEnablePlayback': {
        name: '时间回放',
        type: 'switch',
        key: 'trendEnablePlayback',
        defVal: '0',
        config: { trueLabel: '开启', falseLabel: '关闭' },
    },
    // ============================================
    // 卡片切换趋势图属性
    // ============================================
    'cardTrendChartHeader': {
        name: '卡片趋势图数据配置',
        type: 'header',
    },
    'cardTabCount': {
        name: '卡片数量',
        type: 'cardCountStepper',
        key: 'cardTabCount',
        defVal: '3',
        config: {
            options: [
                { key: '1', title: '1' },
                { key: '2', title: '2' },
                { key: '3', title: '3' },
                { key: '4', title: '4' },
                { key: '5', title: '5' },
                { key: '6', title: '6' },
                { key: '7', title: '7' },
                { key: '8', title: '8' },
                { key: '9', title: '9' },
                { key: '10', title: '10' },
                { key: '11', title: '11' },
                { key: '12', title: '12' }
            ]
        }
    },
    // ============================================
    // 卡片 1 配置
    // ============================================
    'cardTab1Header': { name: '=== 卡片 1 配置 ===', type: 'header' },
    'cardTab1Label': { name: '卡片1-标签头', type: 'input', key: 'cardTab1Label', defVal: '实时流量', config: { type: 'text', placeholder: '如：实时流量' } },
    'cardTab1Unit': { name: '卡片1-单位', type: 'input', key: 'cardTab1Unit', defVal: 'm³/h', config: { type: 'text', placeholder: '如：m³/h' } },
    'cardTab1Sns': { name: '卡片1-监控变量', type: 'varselect', key: 'cardTab1Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 2 配置
    // ============================================
    'cardTab2Header': { name: '=== 卡片 2 配置 ===', type: 'header' },
    'cardTab2Label': { name: '卡片2-标签头', type: 'input', key: 'cardTab2Label', defVal: 'NH3-N', config: { type: 'text', placeholder: '如：NH3-N' } },
    'cardTab2Unit': { name: '卡片2-单位', type: 'input', key: 'cardTab2Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab2Sns': { name: '卡片2-监控变量', type: 'varselect', key: 'cardTab2Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 3 配置
    // ============================================
    'cardTab3Header': { name: '=== 卡片 3 配置 ===', type: 'header' },
    'cardTab3Label': { name: '卡片3-标签头', type: 'input', key: 'cardTab3Label', defVal: 'TN', config: { type: 'text', placeholder: '如：TN' } },
    'cardTab3Unit': { name: '卡片3-单位', type: 'input', key: 'cardTab3Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab3Sns': { name: '卡片3-监控变量', type: 'varselect', key: 'cardTab3Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 4 配置
    // ============================================
    'cardTab4Header': { name: '=== 卡片 4 配置 ===', type: 'header' },
    'cardTab4Label': { name: '卡片4-标签头', type: 'input', key: 'cardTab4Label', defVal: 'COD', config: { type: 'text', placeholder: '如：COD' } },
    'cardTab4Unit': { name: '卡片4-单位', type: 'input', key: 'cardTab4Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab4Sns': { name: '卡片4-监控变量', type: 'varselect', key: 'cardTab4Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 5 配置
    // ============================================
    'cardTab5Header': { name: '=== 卡片 5 配置 ===', type: 'header' },
    'cardTab5Label': { name: '卡片5-标签头', type: 'input', key: 'cardTab5Label', defVal: 'TP', config: { type: 'text', placeholder: '如：TP' } },
    'cardTab5Unit': { name: '卡片5-单位', type: 'input', key: 'cardTab5Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab5Sns': { name: '卡片5-监控变量', type: 'varselect', key: 'cardTab5Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 6 配置
    // ============================================
    'cardTab6Header': { name: '=== 卡片 6 配置 ===', type: 'header' },
    'cardTab6Label': { name: '卡片6-标签头', type: 'input', key: 'cardTab6Label', defVal: 'SS', config: { type: 'text', placeholder: '如：SS' } },
    'cardTab6Unit': { name: '卡片6-单位', type: 'input', key: 'cardTab6Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab6Sns': { name: '卡片6-监控变量', type: 'varselect', key: 'cardTab6Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 7 配置
    // ============================================
    'cardTab7Header': { name: '=== 卡片 7 配置 ===', type: 'header' },
    'cardTab7Label': { name: '卡片7-标签头', type: 'input', key: 'cardTab7Label', defVal: '卡片7', config: { type: 'text', placeholder: '如：卡片7' } },
    'cardTab7Unit': { name: '卡片7-单位', type: 'input', key: 'cardTab7Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab7Sns': { name: '卡片7-监控变量', type: 'varselect', key: 'cardTab7Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 8 配置
    // ============================================
    'cardTab8Header': { name: '=== 卡片 8 配置 ===', type: 'header' },
    'cardTab8Label': { name: '卡片8-标签头', type: 'input', key: 'cardTab8Label', defVal: '卡片8', config: { type: 'text', placeholder: '如：卡片8' } },
    'cardTab8Unit': { name: '卡片8-单位', type: 'input', key: 'cardTab8Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab8Sns': { name: '卡片8-监控变量', type: 'varselect', key: 'cardTab8Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 9 配置
    // ============================================
    'cardTab9Header': { name: '=== 卡片 9 配置 ===', type: 'header' },
    'cardTab9Label': { name: '卡片9-标签头', type: 'input', key: 'cardTab9Label', defVal: '卡片9', config: { type: 'text', placeholder: '如：卡片9' } },
    'cardTab9Unit': { name: '卡片9-单位', type: 'input', key: 'cardTab9Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab9Sns': { name: '卡片9-监控变量', type: 'varselect', key: 'cardTab9Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 10 配置
    // ============================================
    'cardTab10Header': { name: '=== 卡片 10 配置 ===', type: 'header' },
    'cardTab10Label': { name: '卡片10-标签头', type: 'input', key: 'cardTab10Label', defVal: '卡片10', config: { type: 'text', placeholder: '如：卡片10' } },
    'cardTab10Unit': { name: '卡片10-单位', type: 'input', key: 'cardTab10Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab10Sns': { name: '卡片10-监控变量', type: 'varselect', key: 'cardTab10Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 11 配置
    // ============================================
    'cardTab11Header': { name: '=== 卡片 11 配置 ===', type: 'header' },
    'cardTab11Label': { name: '卡片11-标签头', type: 'input', key: 'cardTab11Label', defVal: '卡片11', config: { type: 'text', placeholder: '如：卡片11' } },
    'cardTab11Unit': { name: '卡片11-单位', type: 'input', key: 'cardTab11Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab11Sns': { name: '卡片11-监控变量', type: 'varselect', key: 'cardTab11Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },

    // ============================================
    // 卡片 12 配置
    // ============================================
    'cardTab12Header': { name: '=== 卡片 12 配置 ===', type: 'header' },
    'cardTab12Label': { name: '卡片12-标签头', type: 'input', key: 'cardTab12Label', defVal: '卡片12', config: { type: 'text', placeholder: '如：卡片12' } },
    'cardTab12Unit': { name: '卡片12-单位', type: 'input', key: 'cardTab12Unit', defVal: 'mg/L', config: { type: 'text', placeholder: '如：mg/L' } },
    'cardTab12Sns': { name: '卡片12-监控变量', type: 'varselect', key: 'cardTab12Sns', defVal: '', config: { placeholder: '点击选择监控变量' } },
    'trendStyleHeader': {
        name: '外观设置',
        type: 'header',
    },
    'trendShowTitle': {
        name: '显示标题',
        type: 'switch',
        key: 'trendShowTitle',
        defVal: '1',
        config: { trueLabel: '显示', falseLabel: '隐藏' },
    },
    'trendShowLegend': {
        name: '显示图例',
        type: 'switch',
        key: 'trendShowLegend',
        defVal: '1',
        config: { trueLabel: '显示', falseLabel: '隐藏' },
    },
    'trendShowTooltip': {
        name: '显示提示',
        type: 'switch',
        key: 'trendShowTooltip',
        defVal: '1',
        config: { trueLabel: '显示', falseLabel: '隐藏' },
    },
    'trendShowArea': {
        name: '区域填充',
        type: 'switch',
        key: 'trendShowArea',
        defVal: '1',
        config: { trueLabel: '显示', falseLabel: '隐藏' },
    },
    'trendBgColor': {
        name: '背景颜色',
        type: 'color',
        key: 'trendBgColor',
        defVal: '#1a1a2e',
        config: {},
    },
    'trendBorderColor': {
        name: '边框颜色',
        type: 'color',
        key: 'trendBorderColor',
        defVal: '#16213e',
        config: {},
    },
    'trendYMin': {
        name: 'Y轴最小值',
        type: 'input',
        key: 'trendYMin',
        defVal: '',
        config: { type: 'text', placeholder: '自适应 (可输入数字，如：0)' },
    },
    'trendYMax': {
        name: 'Y轴最大值',
        type: 'input',
        key: 'trendYMax',
        defVal: '',
        config: { type: 'text', placeholder: '自适应 (可输入数字，如：3500)' },
    },
    'trendTitleColor': {
        name: '标题颜色',
        type: 'color',
        key: 'trendTitleColor',
        defVal: '#ffffff',
        config: {},
    },
    'trendTextColor': {
        name: '文字颜色',
        type: 'color',
        key: 'trendTextColor',
        defVal: '#aaaaaa',
        config: {},
    },
    'trendGridColor': {
        name: '网格颜色',
        type: 'color',
        key: 'trendGridColor',
        defVal: '#2a2a4a',
        config: {},
    },
    // ============================================
    // 演示趋势图样式属性
    // ============================================
    'demoTrendChartHeader': {
        name: '数据配置',
        type: 'header',
    },
    'demoTitle': {
        name: '图表标题',
        type: 'input',
        key: 'demoTitle',
        defVal: '演示趋势图',
        config: {
            type: 'text',
            placeholder: '输入图表标题'
        },
    },
    'demoTopicList': {
        name: '订阅主题',
        type: 'input',
        key: 'demoTopicList',
        defVal: '',
        config: {
            type: 'text',
            placeholder: '输入MQTT topic，多个用逗号分隔，如: demo/scada/out'
        },
    },
    'demoTimePreset': {
        name: '时间范围',
        type: 'select',
        key: 'trendTimePreset',
        defVal: 'minute_5',
        config: {
            options: [
                { key: 'second_10', title: '最近10秒' },
                { key: 'second_30', title: '最近30秒' },
                { key: 'minute_1', title: '最近1分钟' },
                { key: 'minute_5', title: '最近5分钟' },
                { key: 'minute_30', title: '最近半小时' },
                { key: 'hour_1', title: '最近1小时' },
                { key: 'hour_3', title: '最近3小时' },
                { key: 'day_1', title: '最近一天' },
                { key: 'custom', title: '自定义' }
            ]
        },
    },
    'demoCustomDuration': {
        name: '自定义时长(秒)',
        type: 'input',
        key: 'trendCustomDuration',
        defVal: '300',
        config: { type: 'number', min: 10, max: 9999999 }
    },
    'demoChartStyle': {
        name: '图表样式',
        type: 'select',
        key: 'trendChartStyle',
        defVal: 'dark',
        config: {
            options: [
                { key: 'dark', title: '深色折线图' },
                { key: 'transparent', title: '透明折线图' },
                { key: 'bar', title: '柱状图' },
                { key: 'scatter', title: '深色离散点图' },
                { key: 'stacked_area', title: '堆叠面积图' }
            ]
        }
    },
    'demoInterpolationMode': {
        name: '数据插值',
        type: 'select',
        key: 'demoInterpolationMode',
        defVal: 'linear',
        config: {
            options: [
                { key: 'linear', title: '折线(断线连接)' },
                { key: 'step', title: '阶梯线(保持上一值)' },
                { key: 'smooth', title: '曲线(平滑过渡)' },
                { key: 'none', title: '离散点状图' }
            ]
        },
    },
    'demoScatterSize': {
        name: '散点大小',
        type: 'number',
        key: 'demoScatterSize',
        defVal: '4',
        config: {
            min: 1,
            max: 50,
            step: 1,
            placeholder: '散点图点的大小'
        },
    },
    'demoAxisHeader': {
        name: 'Y轴设置',
        type: 'header',
    },
    'demoYAxisMode': {
        name: 'Y轴模式',
        type: 'select',
        key: 'demoYAxisMode',
        defVal: 'auto',
        config: {
            options: [
                { key: 'auto', title: '自动调整' },
                { key: 'fixed', title: '固定范围' }
            ]
        },
    },
    'demoYAxisMin': {
        name: 'Y轴最小值',
        type: 'input',
        key: 'demoYAxisMin',
        defVal: '0',
        dependsOn: 'demoYAxisMode',
        dependsValue: 'fixed',
        config: {
            type: 'number',
            decimal: true,
            accuracy: 4,
            min: -999999,
            max: 999999,
            placeholder: '固定模式下的Y轴起始值'
        },
    },
    'demoYAxisMax': {
        name: 'Y轴最大值',
        type: 'input',
        key: 'demoYAxisMax',
        defVal: '100',
        dependsOn: 'demoYAxisMode',
        dependsValue: 'fixed',
        config: {
            type: 'number',
            decimal: true,
            accuracy: 4,
            min: -999999,
            max: 999999,
            placeholder: '固定模式下的Y轴顶端值'
        },
    },
    'demoStyleHeader': {
        name: '外观设置',
        type: 'header',
    },
    'demoShowTitle': {
        name: '显示标题',
        type: 'switch',
        key: 'trendShowTitle',
        defVal: '1',
        config: { trueLabel: '显示', falseLabel: '隐藏' },
    },
    'demoShowLegend': {
        name: '显示图例',
        type: 'switch',
        key: 'trendShowLegend',
        defVal: '1',
        config: { trueLabel: '显示', falseLabel: '隐藏' },
    },
    'demoShowTooltip': {
        name: '显示提示',
        type: 'switch',
        key: 'trendShowTooltip',
        defVal: '1',
        config: { trueLabel: '显示', falseLabel: '隐藏' },
    },
    'demoShowArea': {
        name: '区域填充',
        type: 'switch',
        key: 'trendShowArea',
        defVal: '1',
        config: { trueLabel: '显示', falseLabel: '隐藏' },
    },
    'demoBgColor': {
        name: '背景颜色',
        type: 'color',
        key: 'trendBgColor',
        defVal: '#1a1a2e',
        config: {},
    },
    'demoBorderColor': {
        name: '边框颜色',
        type: 'color',
        key: 'trendBorderColor',
        defVal: '#16213e',
        config: {},
    },
    'demoTitleColor': {
        name: '标题颜色',
        type: 'color',
        key: 'trendTitleColor',
        defVal: '#ffffff',
        config: {},
    },
    'demoTextColor': {
        name: '文字颜色',
        type: 'color',
        key: 'trendTextColor',
        defVal: '#aaaaaa',
        config: {},
    },
    'demoGridColor': {
        name: '网格颜色',
        type: 'color',
        key: 'trendGridColor',
        defVal: '#2a2a4a',
        config: {},
    },
    // =============== 脉冲控制组件样式配置 ===============
    'pulseControlHeader': {
        name: '脉冲设置',
        type: 'header',
    },
    'pulseTargetKey': {
        name: '目标点位',
        type: 'virvar', // 使用变量选择器
        key: 'pulseTargetKey',
        config: {
            placeholder: '选择要控制的点位'
        },
    },
    'pulseHighValue': {
        name: '激活电平值',
        type: 'input',
        key: 'pulseHighValue',
        defVal: '1',
        config: {
            type: 'text',
            placeholder: '输入激活时发送的值（默认1）'
        },
    },
    'pulseLowValue': {
        name: '复位电平值',
        type: 'input',
        key: 'pulseLowValue',
        defVal: '0',
        config: {
            type: 'text',
            placeholder: '输入复位时发送的值（默认0）'
        },
    },
    'pulseDelay': {
        name: '脉冲延迟',
        type: 'input',
        key: 'pulseDelay',
        defVal: '2000',
        config: {
            type: 'number',
            min: 100,
            max: 60000,
            step: 100,
            unit: 'ms',
        },
    },
    'pulseOutputType': {
        name: '输出类型',
        type: 'select',
        key: 'pulseOutputType',
        defVal: 'numeric',
        config: {
            options: [
                { key: 'numeric', title: '数值输出（1/0）' },
                { key: 'boolean', title: '布尔输出（true/false）' }
            ]
        },
    },
    'pulseStyleHeader': {
        name: '按钮样式',
        type: 'header',
    },
    'pulseButtonText': {
        name: '按钮文字',
        type: 'input',
        key: 'pulseButtonText',
        defVal: '脉冲触发',
        config: {
            type: 'text',
            placeholder: '输入按钮显示文字'
        },
    },
    'pulseButtonBgColor': {
        name: '按钮背景',
        type: 'color',
        key: 'pulseButtonBgColor',
        defVal: '#409eff',
        config: {},
    },
    'pulseBgImage': {
        name: '导入样式',
        type: 'image',
        key: 'pulseBgImage',
        config: {
            placeholder: '选择图片自定义按钮外观'
        },
    },
    'pulseButtonTextColor': {
        name: '文字颜色',
        type: 'color',
        key: 'pulseButtonTextColor',
        defVal: '#ffffff',
        config: {},
    },
    'pulseButtonFontSize': {
        name: '字体大小',
        type: 'input',
        key: 'pulseButtonFontSize',
        defVal: '14',
        config: {
            type: 'number',
            min: 10,
            max: 50,
            step: 1,
            unit: 'px',
        },
    },
    'pulseButtonRadius': {
        name: '圆角大小',
        type: 'input',
        key: 'pulseButtonRadius',
        defVal: '4',
        config: {
            type: 'number',
            min: 0,
            max: 50,
            step: 1,
            unit: 'px',
        },
    },
    // =============== 按钮控制组件样式配置 ===============
    'buttonControlHeader': {
        name: '命令设置',
        type: 'header',
    },
    'btnTargetKey': {
        name: '目标点位',
        type: 'virvar',
        key: 'btnTargetKey',
        config: {
            placeholder: '选择要控制的点位'
        },
    },
    'btnCommandValue': {
        name: '下发值',
        type: 'input',
        key: 'btnCommandValue',
        defVal: '1',
        config: {
            type: 'text',
            placeholder: '输入点击时下发的值（默认1）'
        },
    },
    'btnOutputType': {
        name: '输出类型',
        type: 'select',
        key: 'btnOutputType',
        defVal: 'numeric',
        config: {
            options: [
                { key: 'numeric', title: '数值输出' },
                { key: 'boolean', title: '布尔输出（true/false）' },
                { key: 'string', title: '字符串输出' }
            ]
        },
    },
    'btnStyleHeader': {
        name: '按钮样式',
        type: 'header',
    },
    'btnText': {
        name: '按钮文字',
        type: 'input',
        key: 'btnText',
        defVal: '操作按钮',
        config: {
            type: 'text',
            placeholder: '输入按钮显示文字'
        },
    },
    'btnBgColor': {
        name: '按钮背景',
        type: 'color',
        key: 'btnBgColor',
        defVal: '#007bff',
        config: {},
    },
    'btnBgImage': {
        name: '导入样式',
        type: 'image',
        key: 'btnBgImage',
        config: {
            placeholder: '选择图片自定义按钮外观'
        },
    },
    'btnTextColor': {
        name: '文字颜色',
        type: 'color',
        key: 'btnTextColor',
        defVal: '#ffffff',
        config: {},
    },
    'btnFontSize': {
        name: '字体大小',
        type: 'input',
        key: 'btnFontSize',
        defVal: '12',
        config: {
            type: 'number',
            min: 8,
            max: 72,
            step: 1,
            unit: 'px',
        },
    },
    'btnRadius': {
        name: '圆角大小',
        type: 'input',
        key: 'btnRadius',
        defVal: '10',
        config: {
            type: 'number',
            min: 0,
            max: 50,
            step: 1,
            unit: 'px',
        },
    },

    'fillColor': {
        name: '填充颜色',
        type: 'color',
        key: 'fillColor',
        config: {}
    },
    'fillOpacity': {
        name: '填充透明度',
        type: 'input',
        key: 'fillOpacity',
        defVal: '100',
        config: {
            type: 'number',
            min: 0,
            max: 100,
            step: 1,
            unit: '%',
        },
    },
    'commonOpacity': {
        name: '透明度',
        type: 'input',
        key: 'opacity',
        defVal: '100',
        config: {
            type: 'number',
            min: 0,
            max: 100,
            step: 1,
            unit: '%',
        },
    },
    'imageScaleMode': {
        name: '缩放模式',
        type: 'select',
        key: 'imageScaleMode',
        defVal: 'fill',
        config: {
            options: [
                { key: 'fill', title: '填充缩放' },
                { key: 'regular', title: '规则缩放' },
                { key: 'nineSlice', title: '九宫格缩放' },
                { key: 'crop', title: '裁剪缩放' },
                { key: 'stretch', title: '非均匀拉伸' },
            ]
        },
        onValueSet: function(value, cells, graph) {
            if (value.key === 'crop') {
                var geo = graph.getModel().getGeometry(cells[0]);
                if (geo) {
                    graph.setCellStyles('imageCropBase', Math.round(geo.width) + ',' + Math.round(geo.height), cells);
                    graph.setCellStyles('imageCropBaseX', String(Math.round(geo.x)), cells);
                    graph.setCellStyles('imageCropBaseY', String(Math.round(geo.y)), cells);
                }
            } else if (value.key === 'nineSlice') {
                var geo = graph.getModel().getGeometry(cells[0]);
                if (geo) {
                    graph.setCellStyles('imageSliceBaseW', String(Math.round(geo.width)), cells);
                    graph.setCellStyles('imageSliceBaseH', String(Math.round(geo.height)), cells);
                }
            }
        },
    },
    'imageSliceH': {
        name: '水平切片(px)',
        type: 'input',
        key: 'imageSliceH',
        defVal: '10',
        dependsOn: 'imageScaleMode',
        dependsValue: 'nineSlice',
        config: {
            type: 'number',
            min: 1,
            max: 500,
            step: 1,
            unit: 'px',
        },
    },
    'imageSliceV': {
        name: '垂直切片(px)',
        type: 'input',
        key: 'imageSliceV',
        defVal: '10',
        dependsOn: 'imageScaleMode',
        dependsValue: 'nineSlice',
        config: {
            type: 'number',
            min: 1,
            max: 500,
            step: 1,
            unit: 'px',
        },
    },
    // =============== 3D 模型组件样式配置 ===============
    'threeDataHeader': {
        name: '3D数据配置',
        type: 'header',
    },
    'modelUrl': {
        name: '模型路径',
        type: 'text',
        key: 'modelUrl',
        defVal: '',
        config: {
            placeholder: '输入 GLB/GLTF 模型文件 URL',
        },
    },
    'modelScale': {
        name: '模型缩放',
        type: 'number',
        key: 'modelScale',
        defVal: '1',
        config: {
            min: 0.01,
            max: 100,
            step: 0.1,
        },
    },
    'autoRotate': {
        name: '自动旋转',
        type: 'select',
        key: 'autoRotate',
        defVal: '0',
        config: {
            options: [
                { value: '0', label: '关闭' },
                { value: '1', label: '开启' },
            ],
        },
    },
    'autoRotateSpeed': {
        name: '旋转速度',
        type: 'number',
        key: 'autoRotateSpeed',
        defVal: '2',
        config: {
            min: 0.1,
            max: 20,
            step: 0.1,
        },
    },
    'threeBgColor': {
        name: '背景颜色',
        type: 'color',
        key: 'threeBgColor',
        defVal: '#f0f0f0',
        config: {},
    },
    'cameraPosition': {
        name: '相机位置',
        type: 'text',
        key: 'cameraPosition',
        defVal: '5,5,5',
        config: {
            placeholder: 'x,y,z 例如 5,5,5',
        },
    },
    'showGrid': {
        name: '显示网格',
        type: 'select',
        key: 'showGrid',
        defVal: '0',
        config: {
            options: [
                { value: '0', label: '隐藏' },
                { value: '1', label: '显示' },
            ],
        },
    },
    'wireframe': {
        name: '线框模式',
        type: 'select',
        key: 'wireframe',
        defVal: '0',
        config: {
            options: [
                { value: '0', label: '关闭' },
                { value: '1', label: '开启' },
            ],
        },
    },
    'interactive': {
        name: '交互模式',
        type: 'select',
        key: 'interactive',
        defVal: '1',
        config: {
            options: [
                { value: '0', label: '关闭' },
                { value: '1', label: '开启' },
            ],
        },
    },
    // ── 七段数码管 (sevenSegmentValues) 子属性 ──────────────────────
    'digitCount': {
        name: '数码管位数',
        type: 'input',
        key: 'digitCount',
        defVal: '6',
        config: { type: 'number', placeholder: '总位数（含小数位）', min: 1, max: 20 }
    },
    'decimalPrecision': {
        name: '小数位数',
        type: 'input',
        key: 'decimalPrecision',
        defVal: '2',
        config: { type: 'number', placeholder: '小数点后位数', min: 0, max: 10 }
    },
    'showLeadingZeros': {
        name: '显示前导零',
        type: 'select',
        key: 'showLeadingZeros',
        defVal: '0',
        config: {
            options: [
                { value: '0', label: '不显示(空白)' },
                { value: '1', label: '显示零(0)' },
            ],
        },
    },
    'digitOnColor': {
        name: '点亮颜色',
        type: 'color',
        key: 'digitOnColor',
        defVal: '#ff2200',
    },
    'digitOffColor': {
        name: '熄灭颜色',
        type: 'color',
        key: 'digitOffColor',
        defVal: '#330500',
    },
    'dotOnColor': {
        name: '小数点颜色',
        type: 'color',
        key: 'dotOnColor',
        defVal: '#ff2200',
    },
    'digitBgColor': {
        name: '数字背景色',
        type: 'color',
        key: 'digitBgColor',
        defVal: '#1a1a1a',
    },
    'displayBgColor': {
        name: '面板背景色',
        type: 'color',
        key: 'displayBgColor',
        defVal: '#0c0c0c',
    },
    'borderColor': {
        name: '边框颜色',
        type: 'color',
        key: 'borderColor',
        defVal: '#333333',
    },
    'digitGap': {
        name: '数字间距',
        type: 'input',
        key: 'digitGap',
        defVal: '4',
        config: { type: 'number', placeholder: '像素', min: 0, max: 20 }
    },
    'segmentWidth': {
        name: '段线宽度',
        type: 'input',
        key: 'segmentWidth',
        defVal: '0.15',
        config: { type: 'number', placeholder: '比例 0.05~0.3', step: 0.01, min: 0.05, max: 0.3 }
    },
    // ── SVG热区层样式属性 ──────────────────────
    'hotzoneFillColor': {
        name: '填充颜色',
        type: 'color',
        key: 'hotzoneFillColor',
        defVal: '#0078FF',
        config: {}
    },
    'hotzoneHoverFillColor': {
        name: '高亮填充颜色',
        type: 'color',
        key: 'hotzoneHoverFillColor',
        defVal: '#0078FF',
        config: {}
    },
    'hotzoneStrokeColor': {
        name: '边框颜色',
        type: 'color',
        key: 'hotzoneStrokeColor',
        defVal: '#0078FF',
        config: {}
    },
    'hotzoneStrokeWidth': {
        name: '边框宽度',
        type: 'input',
        key: 'hotzoneStrokeWidth',
        defVal: '2',
        config: { type: 'number', min: 0, max: 20, placeholder: '边框宽度' }
    },
    'hotzoneOpacity': {
        name: '默认透明度',
        type: 'input',
        key: 'hotzoneOpacity',
        defVal: '30',
        config: { type: 'number', min: 0, max: 100, placeholder: '0-100' }
    },
    'hotzoneHoverOpacity': {
        name: '悬停透明度',
        type: 'input',
        key: 'hotzoneHoverOpacity',
        defVal: '70',
        config: { type: 'number', min: 0, max: 100, placeholder: '0-100' }
    },
    'hotzoneEditBtn': {
        name: '自由手绘',
        type: 'button',
        key: 'hotzoneEditBtn',
        defVal: '',
        config: {},
        onClick: function(cell, graph, editorUi) {
            window.__hotzoneStartDraw(cell, 'freehand');
        }
    },
    'hotzonePolyEditBtn': {
        name: '多边形绘制',
        type: 'button',
        key: 'hotzonePolyEditBtn',
        defVal: '',
        config: {},
        onClick: function(cell, graph, editorUi) {
            window.__hotzoneStartDraw(cell, 'polygon');
        }
    },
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
    },

    // ── 轮播窗口组件 (mxRc_carouselWindow) 属性 ──────────────────────
    'carouselPages': {
        name: '编辑轮播页',
        type: 'button',
        key: 'carouselPages',
        defVal: '',
        config: {},
        onClick: function(cell, graph, editorUi) {
            if (window.__carouselWindowEditPages) {
                window.__carouselWindowEditPages(cell, graph, editorUi);
            }
        }
    },
    'carouselInterval': {
        name: '播放间隔(ms)',
        type: 'input',
        key: 'carouselInterval',
        defVal: '5000',
        config: { type: 'number', min: 1000, max: 60000, step: 1000 }
    },
    'carouselAutoPlay': {
        name: '自动播放',
        type: 'select',
        key: 'carouselAutoPlay',
        defVal: '1',
        config: {
            options: [
                { key: '1', title: '开启' },
                { key: '0', title: '关闭' }
            ]
        }
    },
    'carouselShowArrows': {
        name: '显示箭头',
        type: 'select',
        key: 'carouselShowArrows',
        defVal: '1',
        config: {
            options: [
                { key: '1', title: '显示' },
                { key: '0', title: '隐藏' }
            ]
        }
    },
    'carouselShowDots': {
        name: '显示圆点',
        type: 'select',
        key: 'carouselShowDots',
        defVal: '1',
        config: {
            options: [
                { key: '1', title: '显示' },
                { key: '0', title: '隐藏' }
            ]
        }
    }
};

StaticStylePropMap['mxgraph.rc.mxRc_3dSevenSegmentDisplay'] = {
    'digitCount': {
        name: '数码管位数',
        type: 'input',
        key: 'digitCount',
        defVal: '3',
        config: { type: 'number', placeholder: '1~20', min: 1, max: 20 }
    },
    'decimalPrecision': {
        name: '小数位数',
        type: 'input',
        key: 'decimalPrecision',
        defVal: '1',
        config: { type: 'number', placeholder: '0~10', min: 0, max: 10 }
    },
    'dotOnColor': {
        name: '小数点发光色',
        type: 'color',
        key: 'dotOnColor',
        defVal: '#ff2200',
    },
    'digitGap': {
        name: '数字间距',
        type: 'input',
        key: 'digitGap',
        defVal: '0.2',
        config: { type: 'number', placeholder: '3D间距 (如0.2)', step: 0.1, min: 0, max: 5 }
    },
};
