/* eslint-disable */
import { mxConstants, mxShape, mxUtils } from "../../core/mxgraph";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";

export default mxRc_3dSevenSegmentDisplay;

/**
 * 三维七段数码管组件
 * 加载 digit.glb 模型，根据 digitCount 复制多个并排显示
 * 通过动画时间帧控制每位显示的数字（time = 9 - digit）
 */
function mxRc_3dSevenSegmentDisplay(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = strokewidth || 0;
    this.threeContext = null;
    this._currentDivId = null;
    this._digits = [];       // wrapper Group 列表
    this._mixers = [];       // { mixer, action, model } 列表
    this._dotMeshes = [];    // 小数点 Mesh 列表
    this._originalGltf = null;
    this._lastValueStr = null;
    this._lastLayoutKey = null;
    this._builtDigitCount = 0;
}

mxUtils.extend(mxRc_3dSevenSegmentDisplay, mxShape);

mxRc_3dSevenSegmentDisplay.prototype.cst = {
    SHAPE_NAME: "mxgraph.rc.mxRc_3dSevenSegmentDisplay",
};

/**
 * 从 cell 的实时 style 字符串中读取当前配置
 * 
 * 关键设计：不使用 this.state.style（它是 paintVertexShape 时的快照，在动画轮询中可能过期），
 * 而是每次都从 cell 的原始 style 字符串中实时解析，确保数据面板修改能被立即检测到。
 */
mxRc_3dSevenSegmentDisplay.prototype.getConfig = function () {
    // 优先从 cell 的实时 style 字符串解析（确保轮询时拿到最新值）
    var style;
    var cell = this.state ? this.state.cell : null;
    if (cell && cell.getStyle) {
        try {
            style = mxUtils.getCellStyleWithStr(cell.getStyle());
        } catch (e) {
            style = this.state ? this.state.style : (this.style || {});
        }
    } else {
        style = this.state ? this.state.style : (this.style || {});
    }

    var config = {
        digitCount: parseInt(mxUtils.getValue(style, 'digitCount', 3)) || 3,
        decimalPrecision: parseInt(mxUtils.getValue(style, 'decimalPrecision', 1)) || 0,
        digitGap: parseFloat(mxUtils.getValue(style, 'digitGap', 0.2)) || 0.2,
        displayValue: parseFloat(mxUtils.getValue(style, 'displayValue', 0)),
        dotColor: mxUtils.getValue(style, 'dotOnColor', '#ff2200'),
        autoRotate: mxUtils.getValue(style, 'autoRotate', '0') === '1',
        cameraPosition: mxUtils.getValue(style, 'cameraPosition', ''),
        cameraTarget: mxUtils.getValue(style, 'cameraTarget', ''),
    };

    return config;
};

/**
 * 布局指纹：任何影响数码管排列的属性变化都会被检测到
 */
mxRc_3dSevenSegmentDisplay.prototype._getLayoutKey = function (config) {
    return config.digitCount + '|' + config.decimalPrecision + '|' +
           config.digitGap + '|' + config.dotColor;
};

mxRc_3dSevenSegmentDisplay.prototype.paintVertexShape = function (c, x, y, w, h) {
    this.foreground(c, x, y, w, h);
};

mxRc_3dSevenSegmentDisplay.prototype.foreground = function (c, x, y, w, h) {
    var cell = this.state.cell;
    var divId = 'three_3dseg_' + cell.id;
    cell.setAttribute('divId', divId);

    var htmlStr =
        '<div id="' + divId + '" ' +
        'style="width:' + w + 'px;height:' + h + 'px;' +
        'position:relative;overflow:hidden;user-select:none;background:transparent;">' +
        '<div class="three-loading" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);' +
        'padding:6px 12px;background:rgba(0,0,0,0.6);color:#fff;border-radius:4px;font-size:11px;' +
        'pointer-events:none;display:none;z-index:10;">Loading...</div>' +
        '<div class="three-error" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);' +
        'padding:6px 12px;background:rgba(255,0,0,0.8);color:#fff;border-radius:4px;font-size:11px;' +
        'pointer-events:none;display:none;z-index:10;">Load Error</div>' +
        '</div>';

    var savedCanvas = (this.threeContext && this.threeContext.renderer)
        ? this.threeContext.renderer.domElement
        : null;

    c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, "html", 0, 0, 0);

    var container = document.getElementById(divId);

    if (savedCanvas && container && !container.__threeInitialized) {
        container.__threeInitialized = true;
        container.insertBefore(savedCanvas, container.firstChild);
        this._handleResize(divId, w, h);
        return;
    }

    if (container && container.__threeInitialized) {
        this._handleResize(divId, w, h);
        return;
    }

    this.initThree(divId, w, h);
};

mxRc_3dSevenSegmentDisplay.prototype.initThree = function (divId, w, h) {
    var self = this;
    requestAnimationFrame(function () {
        var container = document.getElementById(divId);
        if (!container || container.__threeInitialized) return;
        container.__threeInitialized = true;
        self._currentDivId = divId;
        self._setupScene(container, w, h);
    });
};

mxRc_3dSevenSegmentDisplay.prototype._updateCameraFit = function (w, h) {
    if (!this.threeContext || !this.threeContext.displayGroup) return;
    
    var group = this.threeContext.displayGroup;
    var fullBox = new THREE.Box3().setFromObject(group);
    if (fullBox.isEmpty()) return;

    var fullSize = fullBox.getSize(new THREE.Vector3());
    var camera = this.threeContext.camera;
    
    // Calculate the distance needed to fit the model exactly into the 2D bounding box
    var fov = THREE.MathUtils.degToRad(camera.fov);
    var aspect = w / h;
    
    var distY = fullSize.y / (2 * Math.tan(fov / 2));
    var distX = fullSize.x / (2 * Math.tan(fov / 2) * aspect);
    
    // Use the max distance to ensure the whole model is visible without being clipped
    var fitDist = Math.max(distY, distX);
    
    // Prevent camera from going completely inside if bounds are weird
    fitDist = Math.max(fitDist, 0.1);
    
    camera.position.set(0, 0, fitDist * 1.15); // Add a small margin
    if (this.threeContext.controls) {
        this.threeContext.controls.target.set(0, 0, 0);
        this.threeContext.controls.update();
    }
};

mxRc_3dSevenSegmentDisplay.prototype._handleResize = function (divId, w, h) {
    var container = document.getElementById(divId);
    if (!container || !this.threeContext) return;

    container.style.width = w + 'px';
    container.style.height = h + 'px';

    var renderer = this.threeContext.renderer;
    var camera = this.threeContext.camera;
    var controls = this.threeContext.controls;

    if (w > 0 && h > 0 && renderer && camera) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);

        // 只有在没有保存过相机状态时才自动适配
        if (!this.threeContext._hasSavedCamera) {
            this._updateCameraFit(w, h);
        }

        if (controls) controls.update();
    }
};

mxRc_3dSevenSegmentDisplay.prototype._setupScene = function (container, w, h) {
    var self = this;
    var config = self.getConfig();

    // 检测是否在预览/运行模式
    var isPreview = false;
    var cell = this.state ? this.state.cell : null;
    if (cell) {
        var graph = this.state.view.graph;
        isPreview = graph.isChromeless;
    }

    if (this.threeContext) {
        this._destroyContext();
    }

    var scene = new THREE.Scene();

    var renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        logarithmicDepthBuffer: true
    });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    container.insertBefore(renderer.domElement, container.firstChild);

    var camera = new THREE.PerspectiveCamera(50, w / h, 0.01, 5000);
    // 如果有保存的相机位置，先恢复；否则用默认值
    if (config.cameraPosition) {
        var cp = config.cameraPosition.split(',').map(Number);
        if (cp.length === 3 && cp.every(function (v) { return !isNaN(v); })) {
            camera.position.set(cp[0], cp[1], cp[2]);
        } else {
            camera.position.set(0, 0, 15);
        }
    } else {
        camera.position.set(0, 0, 15);
    }
    camera.lookAt(0, 0, 0);

    // OrbitControls
    var controls = new OrbitControls(camera, renderer.domElement);
    if (config.cameraTarget) {
        var ct = config.cameraTarget.split(',').map(Number);
        if (ct.length === 3 && ct.every(function (v) { return !isNaN(v); })) {
            controls.target.set(ct[0], ct[1], ct[2]);
        } else {
            controls.target.set(0, 0, 0);
        }
    } else {
        controls.target.set(0, 0, 0);
    }
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = config.autoRotate;
    controls.autoRotateSpeed = 2.0;
    controls.enablePan = false;

    // 预览/运行模式：禁用旋转和缩放
    if (isPreview) {
        controls.enableZoom = false;
        controls.enableRotate = false;
    } else {
        controls.enableZoom = true;
        controls.enableRotate = true;
    }

    controls.mouseButtons = {
        LEFT: null,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.minDistance = 0.5;
    controls.maxDistance = 500;
    controls.update();

    // 事件拦截：右键旋转、滚轮缩放由 OrbitControls 处理
    renderer.domElement.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        e.stopPropagation();
    });
    renderer.domElement.addEventListener('pointerdown', function (e) {
        if (e.button === 2) e.stopPropagation();
    });
    renderer.domElement.addEventListener('pointermove', function (e) {
        if (e.buttons === 2) e.stopPropagation();
    });
    renderer.domElement.addEventListener('pointerup', function (e) {
        if (e.button === 2) e.stopPropagation();
    });
    renderer.domElement.addEventListener('wheel', function (e) {
        e.stopPropagation();
    }, { passive: false });

    // 编辑模式下：用户操作结束后保存相机状态到 cell style
    if (!isPreview && cell) {
        controls.addEventListener('end', function () {
            self._saveCameraState();
        });
    }

    // 灯光：环境光均匀照明 + 方向光只照亮背面（产生背面反光）
    scene.add(new THREE.AmbientLight(0xffffff, 1.0));
    // 方向光放在模型后方（-Z），只照亮背面，正面显示数字那面不受方向光影响
    var backLight = new THREE.DirectionalLight(0xffffff, 1.2);
    backLight.position.set(0, 2, -8);
    backLight.target.position.set(0, 0, 0);
    scene.add(backLight);
    scene.add(backLight.target);
    scene.add(camera);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.4));

    var displayGroup = new THREE.Group();
    scene.add(displayGroup);

    this.threeContext = {
        scene: scene,
        camera: camera,
        renderer: renderer,
        controls: controls,
        displayGroup: displayGroup,
        animationFrameId: null,
        _hasSavedCamera: !!config.cameraPosition,
    };

    this.loadModel(container, function () {
        var ctx = self.threeContext;
        var frameCount = 0;
        var animate = function () {
            ctx.animationFrameId = requestAnimationFrame(animate);

            // ★ 每 20 帧轮询一次 style 配置，检测面板属性变化
            frameCount++;
            if (frameCount % 20 === 0) {
                self._pollConfigChange();
            }

            ctx.controls.update();
            ctx.renderer.render(ctx.scene, ctx.camera);
        };
        animate();
    });
};

/**
 * 将当前相机位置和目标保存到 cell style 中
 */
mxRc_3dSevenSegmentDisplay.prototype._saveCameraState = function () {
    if (!this.threeContext) return;
    var cell = this.state ? this.state.cell : null;
    if (!cell) return;

    var graph = this.state.view.graph;
    var cam = this.threeContext.camera;
    var ctrl = this.threeContext.controls;

    var posStr = cam.position.x.toFixed(4) + ',' + cam.position.y.toFixed(4) + ',' + cam.position.z.toFixed(4);
    var tgtStr = ctrl.target.x.toFixed(4) + ',' + ctrl.target.y.toFixed(4) + ',' + ctrl.target.z.toFixed(4);

    graph.setCellStyles('cameraPosition', posStr, [cell]);
    graph.setCellStyles('cameraTarget', tgtStr, [cell]);
    this.threeContext._hasSavedCamera = true;
};

/**
 * 在渲染循环中轮询配置变化（解决面板修改属性后 paintVertexShape 未被调用的问题）
 */
mxRc_3dSevenSegmentDisplay.prototype._pollConfigChange = function () {
    if (!this._originalGltf || !this.threeContext) return;

    var config = this.getConfig();
    var layoutKey = this._getLayoutKey(config);

    // 布局属性变化 → 重建
    if (this._lastLayoutKey !== layoutKey) {
        this._rebuildDigits();
        return;
    }

    // 仅数值变化 → 更新显示
    this._updateDisplay(false);
};

mxRc_3dSevenSegmentDisplay.prototype.loadModel = function (container, onLoaded) {
    var loadingEl = container.querySelector('.three-loading');
    var errorEl = container.querySelector('.three-error');
    var modelUrl = '/assets/models/digit.glb';

    if (loadingEl) loadingEl.style.display = 'block';

    var loader = new GLTFLoader();
    var self = this;

    loader.load(
        modelUrl,
        function (gltf) {
            if (loadingEl) loadingEl.style.display = 'none';
            self._originalGltf = gltf;
            self._rebuildDigits();
            if (onLoaded) onLoaded();
        },
        undefined,
        function (err) {
            console.error('[3D SevenSegment] load error:', err);
            if (loadingEl) loadingEl.style.display = 'none';
            if (errorEl) errorEl.style.display = 'block';
            if (onLoaded) onLoaded();
        }
    );
};

/**
 * 完全重建数码管阵列
 * 每个克隆体被包裹在 wrapper Group 内，动画位置关键帧只影响内层 model
 */
mxRc_3dSevenSegmentDisplay.prototype._rebuildDigits = function () {
    if (!this._originalGltf || !this.threeContext) return;

    var config = this.getConfig();
    var group = this.threeContext.displayGroup;
    var gltf = this._originalGltf;

    // 记录布局指纹
    this._lastLayoutKey = this._getLayoutKey(config);
    this._lastValueStr = null;

    // 清理
    while (group.children.length > 0) {
        group.remove(group.children[0]);
    }
    this._digits = [];
    this._mixers = [];
    this._dotMeshes = [];

    var digitCount = Math.max(1, Math.min(20, config.digitCount));
    this._builtDigitCount = digitCount;

    // 单个模型包围盒
    var tempModel = gltf.scene.clone(true);
    var box = new THREE.Box3().setFromObject(tempModel);
    var size = box.getSize(new THREE.Vector3());
    var digitW = size.x || 1;
    var gap = config.digitGap || 0.2;
    var totalW = digitCount * digitW + (digitCount - 1) * gap;
    var startX = -(totalW / 2) + (digitW / 2);

    for (var i = 0; i < digitCount; i++) {
        // wrapper 控制排列位置
        var wrapper = new THREE.Group();
        wrapper.position.x = startX + i * (digitW + gap);
        group.add(wrapper);

        // model 接受动画控制（只影响本地变换）
        var model = gltf.scene.clone(true);
        wrapper.add(model);
        this._digits.push(wrapper);

        // 独立 mixer + clip 副本
        if (gltf.animations && gltf.animations.length > 0) {
            var clip = gltf.animations[0].clone();
            var mixer = new THREE.AnimationMixer(model);
            var action = mixer.clipAction(clip);
            action.play();
            action.paused = true;
            this._mixers.push({ mixer: mixer, action: action, model: model });
        } else {
            this._mixers.push(null);
        }

        // 小数点
        var dotSize = digitW * 0.12;
        // 使用球体作为 LED 指示灯，看起来更加圆润且与原模型融合更好
        var dotGeo = new THREE.SphereGeometry(dotSize * 0.6, 16, 16);
        var dotMat = new THREE.MeshStandardMaterial({
            color: config.dotColor,
            emissive: config.dotColor,
            emissiveIntensity: 0.8,
            roughness: 0.2,
            metalness: 0.1
        });
        var dotMesh = new THREE.Mesh(dotGeo, dotMat);
        // 位置调整：微调小数点，原先太靠右，上个版本太靠左（与底部笔画交叠），现在取中间值
        dotMesh.position.x = box.max.x - dotSize * 0.05;
        dotMesh.position.y = box.min.y + dotSize * 1.0;
        // 稍微嵌入原模型，避免悬浮产生渲染交叠/割裂感
        dotMesh.position.z = box.max.z - dotSize * 0.2;
        dotMesh.visible = false;
        wrapper.add(dotMesh);
        this._dotMeshes.push(dotMesh);
    }

    // 居中
    group.position.set(0, 0, 0);
    var fullBox = new THREE.Box3().setFromObject(group);
    var fullSize = fullBox.getSize(new THREE.Vector3());
    var center = fullBox.getCenter(new THREE.Vector3());
    group.position.sub(center);

    // 相机自适应 (依赖于当前的 w 和 h)
    var container = document.getElementById(this._currentDivId);
    if (container) {
        var w = container.clientWidth || (this.bounds ? this.bounds.width : 100);
        var h = container.clientHeight || (this.bounds ? this.bounds.height : 100);
        // 只有在没有保存过相机状态时才自动适配，否则保持用户调整后的视角
        if (!this.threeContext._hasSavedCamera) {
            this._updateCameraFit(w, h);
        }
    }

    this._updateDisplay(true);
};

/**
 * 更新每位数码管显示的数字（不改变布局）
 * 前导零始终显示为 '0'
 */
mxRc_3dSevenSegmentDisplay.prototype._updateDisplay = function (force) {
    if (!this._originalGltf || !this._digits.length) return;

    var config = this.getConfig();
    var digitCount = this._builtDigitCount;

    var chars = this._formatValue(config.displayValue, digitCount, config.decimalPrecision);
    var valStr = chars.digits.join('') + '|' + chars.dotPositions.join(',');

    if (!force && this._lastValueStr === valStr) return;
    this._lastValueStr = valStr;

    for (var i = 0; i < this._digits.length; i++) {
        var ch = chars.digits[i] || '0';
        var hasDot = chars.dotPositions.indexOf(i) >= 0;

        var mObj = this._mixers[i];
        if (mObj) {
            var innerModel = mObj.model;
            if (ch >= '0' && ch <= '9') {
                var num = parseInt(ch);
                // +0.5 避开动画帧边界（step 插值在整数秒处可能取到前一帧）
                mObj.action.time = (9 - num) + 0.5;
                mObj.mixer.update(0);
                this._digits[i].visible = true;
                innerModel.traverse(function (child) {
                    if (child.isMesh) child.visible = true;
                });
            } else if (ch === '-') {
                mObj.action.time = 10.5;
                mObj.mixer.update(0);
                this._digits[i].visible = true;
                innerModel.traverse(function (child) {
                    if (child.isMesh) child.visible = true;
                });
            } else {
                // 默认显示 0
                mObj.action.time = 9.5;
                mObj.mixer.update(0);
                this._digits[i].visible = true;
                innerModel.traverse(function (child) {
                    if (child.isMesh) child.visible = true;
                });
            }
        }

        if (this._dotMeshes[i]) {
            this._dotMeshes[i].visible = hasDot;
        }
    }
};

/**
 * 格式化数值：前导零始终显示为 '0'
 */
mxRc_3dSevenSegmentDisplay.prototype._formatValue = function (value, digitCount, precision) {
    var result = { digits: [], dotPositions: [] };
    if (isNaN(value) || !isFinite(value)) {
        for (var i = 0; i < digitCount; i++) result.digits.push('-');
        return result;
    }

    var isNegative = value < 0;
    var absValue = Math.abs(value);
    var formatted = absValue.toFixed(precision);
    var parts = formatted.split('.');
    var intPart = parts[0];
    var decPart = parts[1] || '';

    var intDigits = digitCount - precision;
    var signOffset = 0;
    if (isNegative) { signOffset = 1; intDigits -= 1; }

    var allDigits = [];
    if (isNegative) allDigits.push('-');

    // 前导零始终显示为 '0'
    if (intPart.length > intDigits) {
        for (var i = 0; i < intDigits; i++) allDigits.push('9');
    } else {
        var padCount = intDigits - intPart.length;
        for (var i = 0; i < padCount; i++) {
            allDigits.push('0');
        }
        for (var i = 0; i < intPart.length; i++) allDigits.push(intPart[i]);
    }

    for (var i = 0; i < precision; i++) {
        allDigits.push(i < decPart.length ? decPart[i] : '0');
    }

    if (precision > 0) {
        result.dotPositions.push(signOffset + intDigits - 1);
    }

    result.digits = allDigits;
    return result;
};

mxRc_3dSevenSegmentDisplay.prototype._destroyContext = function () {
    var ctx = this.threeContext;
    if (!ctx) return;
    if (ctx.animationFrameId) cancelAnimationFrame(ctx.animationFrameId);
    if (ctx.renderer) ctx.renderer.dispose();
    if (ctx.controls) ctx.controls.dispose();
    if (ctx.scene) {
        ctx.scene.traverse(function (obj) {
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                if (Array.isArray(obj.material)) obj.material.forEach(function (m) { m.dispose(); });
                else obj.material.dispose();
            }
        });
    }
    this.threeContext = null;
    this._digits = [];
    this._dotMeshes = [];
    this._mixers = [];
    this._originalGltf = null;
    this._lastLayoutKey = null;
    this._lastValueStr = null;
    this._builtDigitCount = 0;
    if (this._currentDivId) {
        var oldContainer = document.getElementById(this._currentDivId);
        if (oldContainer) oldContainer.__threeInitialized = false;
        this._currentDivId = null;
    }
};

mxRc_3dSevenSegmentDisplay.prototype.destroy = function () {
    var divId = this._currentDivId;
    this._destroyContext();
    if (divId) {
        var el = document.getElementById(divId);
        if (el && el.parentNode) el.parentNode.removeChild(el);
    }
    mxShape.prototype.destroy.apply(this, arguments);
};
