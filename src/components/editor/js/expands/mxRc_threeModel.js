/* eslint-disable */
import { mxConstants, mxShape, mxUtils, mxCellRenderer } from "../../core/mxgraph";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";

export default mxRc_threeModel;

function mxRc_threeModel(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = strokewidth || 0;
    this.threeContext = null;
    this.model = null;
    this.modelParts = {};
    this._currentDivId = null;
}

mxUtils.extend(mxRc_threeModel, mxShape);

mxRc_threeModel.prototype.cst = {
    SHAPE_NAME: "mxgraph.rc.mxRc_threeModel",
};

// ── 从 style 中读取所有 3D 配置属性 ──
mxRc_threeModel.prototype.getConfig = function () {
    var style = this.style || {};
    return {
        modelUrl: style.modelUrl || '',
        modelScale: parseFloat(style.modelScale) || 1,
        autoRotate: style.autoRotate === '1',
        autoRotateSpeed: parseFloat(style.autoRotateSpeed) || 2,
        bgColor: style.threeBgColor || '#f0f0f0',
        ambientIntensity: parseFloat(style.ambientIntensity) || 0.6,
        directionalIntensity: parseFloat(style.directionalIntensity) || 0.8,
        cameraPosition: style.cameraPosition || '5,5,5',
        showGrid: style.showGrid === '1',
        wireframe: style.wireframe === '1',
        interactive: style.interactive !== '0',
    };
};

mxRc_threeModel.prototype.paintVertexShape = function (c, x, y, w, h) {
    this.foreground(c, x, y, w, h);
};

mxRc_threeModel.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        var cell = this.state.cell;
        var divId = 'three_' + cell.id;
        cell.setAttribute('divId', divId);

        var config = this.getConfig();
        var bgStyle = config.bgColor ? 'background:' + config.bgColor + ';' : '';

        // 编辑模式下容器不拦截鼠标事件，让 mxGraph 正常处理拖拽/选中
        var graph = this.state && this.state.view && this.state.view.graph;
        var isEditorMode = !!(graph && graph.isEnabled());
        var containerPE = isEditorMode ? 'none' : 'auto';

        var htmlStr =
            '<div id="' + divId + '" ' +
            'style="width:' + w + 'px;height:' + h + 'px;' +
            'position:relative;' + bgStyle +
            'overflow:hidden;pointer-events:' + containerPE + ';user-select:none;">' +
            // 加载状态
            '<div class="three-loading" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);' +
            'padding:8px 16px;background:rgba(0,0,0,0.7);color:#fff;border-radius:4px;font-size:12px;' +
            'pointer-events:none;display:none;z-index:10;">Loading...</div>' +
            // 错误状态
            '<div class="three-error" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);' +
            'padding:8px 16px;background:rgba(255,0,0,0.85);color:#fff;border-radius:4px;font-size:12px;' +
            'pointer-events:none;display:none;z-index:10;">Load Error!</div>' +
            // 工具栏
            '<div class="three-toolbar" style="position:absolute;top:6px;right:6px;z-index:20;display:flex;' +
            'flex-direction:column;gap:3px;pointer-events:auto;">' +
            '<button class="three-btn-zoomin" title="放大" style="width:28px;height:28px;border:1px solid #ccc;' +
            'border-radius:4px;background:rgba(255,255,255,0.9);cursor:pointer;font-size:16px;line-height:1;' +
            'display:flex;align-items:center;justify-content:center;color:#333;">+</button>' +
            '<button class="three-btn-zoomout" title="缩小" style="width:28px;height:28px;border:1px solid #ccc;' +
            'border-radius:4px;background:rgba(255,255,255,0.9);cursor:pointer;font-size:16px;line-height:1;' +
            'display:flex;align-items:center;justify-content:center;color:#333;">-</button>' +
            '<button class="three-btn-rotate" title="自动旋转" style="width:28px;height:28px;border:1px solid #ccc;' +
            'border-radius:4px;background:rgba(255,255,255,0.9);cursor:pointer;font-size:13px;line-height:1;' +
            'display:flex;align-items:center;justify-content:center;color:#333;">&#x21BB;</button>' +
            '<button class="three-btn-reset" title="重置视角" style="width:28px;height:28px;border:1px solid #ccc;' +
            'border-radius:4px;background:rgba(255,255,255,0.9);cursor:pointer;font-size:11px;line-height:1;' +
            'display:flex;align-items:center;justify-content:center;color:#333;">&#x2302;</button>' +
            '</div>' +
            // 操作提示
            '<div class="three-hint" style="position:absolute;bottom:6px;left:50%;transform:translateX(-50%);' +
            'padding:3px 10px;background:rgba(0,0,0,0.5);color:#ccc;border-radius:3px;font-size:10px;' +
            'pointer-events:none;white-space:nowrap;z-index:20;">' +
            '左键旋转 | 右键平移 | 滚轮缩放</div>' +
            '</div>';

        // c.text 会重建 DOM，提前保存 WebGL canvas 以便复用上下文（避免移动后丢失）
        var savedCanvas = (this.threeContext && this.threeContext.renderer)
            ? this.threeContext.renderer.domElement
            : null;

        c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, "html", 0, 0, 0);

        var container = document.getElementById(divId);
        console.log('[3D] foreground after c.text, container=', container, 'savedCanvas=', !!savedCanvas);

        // 已有 WebGL canvas：把它重新插回新容器，复用 WebGL 上下文，不重新加载模型
        if (savedCanvas && container && !container.__threeInitialized) {
            container.__threeInitialized = true;
            container.style.pointerEvents = containerPE;
            // 编辑模式下隐藏工具栏和提示，避免干扰编辑操作
            if (isEditorMode) {
                var toolbar = container.querySelector('.three-toolbar');
                var hint = container.querySelector('.three-hint');
                if (toolbar) toolbar.style.display = 'none';
                if (hint) hint.style.display = 'none';
                savedCanvas.style.pointerEvents = 'none';
            }
            var toolbarEl = container.querySelector('.three-toolbar');
            container.insertBefore(savedCanvas, toolbarEl || null);
            this._handleResize(divId, w, h);
            // DOM 重建后按钮是新元素，需要重新绑定事件
            if (!isEditorMode && this.threeContext) {
                var ctx = this.threeContext;
                this._bindToolbar(container, ctx.controls, ctx.camera, ctx.defaultCameraPos, ctx.defaultTarget);
            }
            return;
        }

        if (container && container.__threeInitialized) {
            this._handleResize(divId, w, h);
            return;
        }

        this.initThree(divId, w, h);
    }
};

// ── 延迟初始化，确保 DOM 已就绪 ──
mxRc_threeModel.prototype.initThree = function (divId, w, h) {
    var self = this;
    // 用 requestAnimationFrame 确保 DOM 写入完成
    requestAnimationFrame(function () {
        var container = document.getElementById(divId);
        if (!container || container.__threeInitialized) return;
        container.__threeInitialized = true;
        self._currentDivId = divId;
        self._setupScene(container, w, h);
    });
};

// ── 处理画布上组件尺寸变化 ──
mxRc_threeModel.prototype._handleResize = function (divId, w, h) {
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
        if (controls) controls.update();
    }
};

// ── 核心场景搭建 ──
mxRc_threeModel.prototype._setupScene = function (container, w, h) {
    var self = this;
    var config = self.getConfig();

    // 先清理旧的上下文
    if (this.threeContext) {
        this._destroyContext();
    }

    // 场景
    var scene = new THREE.Scene();

    // 渲染器
    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(new THREE.Color(config.bgColor), 1);
    renderer.shadowMap.enabled = true;
    renderer.domElement.style.display = 'block';
    // 把 canvas 插入到工具栏之前
    var toolbar = container.querySelector('.three-toolbar');
    container.insertBefore(renderer.domElement, toolbar);

    // 相机
    var camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 2000);
    var camPos = (config.cameraPosition || '5,5,5').split(',').map(Number);
    camera.position.set(camPos[0] || 5, camPos[1] || 5, camPos[2] || 5);
    camera.lookAt(0, 0, 0);

    // 轨道控制器 — 挂载在 renderer.domElement 上
    var controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = config.autoRotate;
    controls.autoRotateSpeed = config.autoRotateSpeed;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.enableRotate = true;
    controls.minDistance = 0.5;
    controls.maxDistance = 500;
    controls.update();

    // 阻止 3D canvas 上的所有指针/滚轮事件冒泡到外层，防止触发页面滚动
    ['wheel', 'mousedown', 'mousemove', 'touchstart', 'touchmove', 'pointerdown', 'pointermove'].forEach(function (evtName) {
        renderer.domElement.addEventListener(evtName, function (e) {
            e.stopPropagation();
        }, { passive: false });
    });
    // 禁用右键菜单及浏览器右键手势（OrbitControls 用右键拖拽平移）
    renderer.domElement.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        e.stopPropagation();
    });
    renderer.domElement.addEventListener('mousedown', function (e) {
        if (e.button === 2) e.preventDefault(); // 阻止浏览器识别右键手势
    }, { passive: false });

    // 编辑模式（graph.isEnabled()=true）：禁用 OrbitControls 并透传指针事件给 mxGraph
    // 预览模式（graph.isEnabled()=false）：正常开启交互
    var graph = self.state && self.state.view && self.state.view.graph;
    var isEditorMode = !!(graph && graph.isEnabled());
    if (isEditorMode) {
        controls.enabled = false;
        renderer.domElement.style.pointerEvents = 'none';
        // 编辑模式隐藏工具栏和操作提示
        var toolbarEl2 = container.querySelector('.three-toolbar');
        var hintEl = container.querySelector('.three-hint');
        if (toolbarEl2) toolbarEl2.style.display = 'none';
        if (hintEl) hintEl.style.display = 'none';
    }

    // 保存默认相机状态（用于重置）
    var defaultCameraPos = camera.position.clone();
    var defaultTarget = controls.target.clone();

    // 灯光
    scene.add(new THREE.AmbientLight(0xffffff, config.ambientIntensity));
    var dirLight = new THREE.DirectionalLight(0xffffff, config.directionalIntensity);
    dirLight.position.set(10, 15, 10);
    dirLight.castShadow = true;
    scene.add(dirLight);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.3));

    if (config.showGrid) {
        scene.add(new THREE.GridHelper(20, 20, 0x888888, 0xcccccc));
    }

    this.threeContext = {
        scene: scene,
        camera: camera,
        renderer: renderer,
        controls: controls,
        animationFrameId: null,
        defaultCameraPos: defaultCameraPos,
        defaultTarget: defaultTarget,
    };

    // 绑定工具栏按钮
    this._bindToolbar(container, controls, camera, defaultCameraPos, defaultTarget);

    // 加载模型
    this.loadModel(scene, container, function () {
        // 启动渲染循环
        var ctx = this.threeContext;
        var animate = function () {
            ctx.animationFrameId = requestAnimationFrame(animate);
            ctx.controls.update();
            ctx.renderer.render(ctx.scene, ctx.camera);
        };
        animate();
    }.bind(this));
};

// ── 工具栏按钮绑定 ──
mxRc_threeModel.prototype._bindToolbar = function (container, controls, camera, defaultPos, defaultTarget) {
    var self = this;

    // 放大
    var zoomInBtn = container.querySelector('.three-btn-zoomin');
    if (zoomInBtn) {
        zoomInBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            e.preventDefault();
            var dir = new THREE.Vector3();
            camera.getWorldDirection(dir);
            camera.position.addScaledVector(dir, 2);
        });
    }

    // 缩小
    var zoomOutBtn = container.querySelector('.three-btn-zoomout');
    if (zoomOutBtn) {
        zoomOutBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            e.preventDefault();
            var dir = new THREE.Vector3();
            camera.getWorldDirection(dir);
            camera.position.addScaledVector(dir, -2);
        });
    }

    // 自动旋转切换
    var rotateBtn = container.querySelector('.three-btn-rotate');
    if (rotateBtn) {
        rotateBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            e.preventDefault();
            controls.autoRotate = !controls.autoRotate;
            rotateBtn.style.background = controls.autoRotate ? 'rgba(24,144,255,0.9)' : 'rgba(255,255,255,0.9)';
            rotateBtn.style.color = controls.autoRotate ? '#fff' : '#333';
        });
        // 初始状态
        if (controls.autoRotate) {
            rotateBtn.style.background = 'rgba(24,144,255,0.9)';
            rotateBtn.style.color = '#fff';
        }
    }

    // 重置视角
    var resetBtn = container.querySelector('.three-btn-reset');
    if (resetBtn) {
        resetBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            e.preventDefault();
            camera.position.copy(defaultPos);
            controls.target.copy(defaultTarget);
            camera.lookAt(defaultTarget);
            controls.update();
        });
    }
};

mxRc_threeModel.prototype.loadModel = function (scene, container, onLoaded) {
    var loadingEl = container.querySelector('.three-loading');
    var errorEl = container.querySelector('.three-error');
    var config = this.getConfig();

    var modelUrl = config.modelUrl;
    console.log('[3D] loadModel called, modelUrl=', modelUrl);
    if (!modelUrl) {
        console.warn('[3D] modelUrl is empty, skip loading');
        if (loadingEl) loadingEl.textContent = 'No model URL';
        if (loadingEl) loadingEl.style.display = 'block';
        if (onLoaded) onLoaded();
        return;
    }

    if (loadingEl) loadingEl.style.display = 'block';
    if (errorEl) errorEl.style.display = 'none';

    var loader = new GLTFLoader();
    var self = this;

    loader.load(
        modelUrl,
        function (gltf) {
            console.log('[3D] GLTFLoader success, gltf=', gltf);
            if (loadingEl) loadingEl.style.display = 'none';
            var model = gltf.scene;
            var s = config.modelScale;
            model.scale.set(s, s, s);

            if (config.wireframe) {
                model.traverse(function (child) {
                    if (child.isMesh) {
                        child.material.wireframe = true;
                    }
                });
            }

            scene.add(model);
            self.model = model;

            // 自动居中模型并调整相机
            var box = new THREE.Box3().setFromObject(model);
            var center = box.getCenter(new THREE.Vector3());
            var size = box.getSize(new THREE.Vector3());
            var maxDim = Math.max(size.x, size.y, size.z);
            if (maxDim > 0) {
                model.position.sub(center);
                var fitDist = maxDim / (2 * Math.tan(THREE.MathUtils.degToRad(30)));
                var cam = self.threeContext.camera;
                var ctrl = self.threeContext.controls;
                cam.position.set(fitDist, fitDist * 0.7, fitDist);
                ctrl.target.set(0, 0, 0);
                cam.lookAt(0, 0, 0);
                ctrl.update();
                // 更新默认相机状态
                self.threeContext.defaultCameraPos = cam.position.clone();
                self.threeContext.defaultTarget = ctrl.target.clone();
            }

            self.indexModelParts(model);

            if (config.interactive) {
                self.setupInteraction(model, scene, self.threeContext.camera, self.threeContext.renderer, container);
            }

            if (onLoaded) onLoaded();
        },
        function (xhr) {
            if (xhr.total > 0 && loadingEl) {
                loadingEl.textContent = 'Loading ' + (xhr.loaded / xhr.total * 100).toFixed(0) + '%';
            }
        },
        function (err) {
            console.error('[3D] GLTFLoader error:', err, 'url=', modelUrl);
            if (loadingEl) loadingEl.style.display = 'none';
            if (errorEl) errorEl.style.display = 'block';
            if (onLoaded) onLoaded();
        }
    );
};

// ── 索引模型中所有可交互的 Mesh 部件 ──
mxRc_threeModel.prototype.indexModelParts = function (model) {
    this.modelParts = {};
    var idx = 0;
    model.traverse(function (child) {
        if (child.isMesh) {
            var name = child.name || ('part_' + idx);
            child.userData.partName = name;
            child.userData.partIndex = idx;
            this.modelParts[name] = child;
            idx++;
        }
    }.bind(this));
};

// ── 鼠标交互（悬浮高亮 + 点击选取）──
mxRc_threeModel.prototype.setupInteraction = function (model, scene, camera, renderer, container) {
    var raycaster = new THREE.Raycaster();
    var mouse = new THREE.Vector2();
    var self = this;
    var highlightedMesh = null;
    var originalMaterials = null;

    // 记录 mousedown 位置区分拖拽和点击
    var mouseDownPos = { x: 0, y: 0 };

    renderer.domElement.addEventListener('pointerdown', function (event) {
        mouseDownPos.x = event.clientX;
        mouseDownPos.y = event.clientY;
    });

    renderer.domElement.addEventListener('pointerup', function (event) {
        var dx = event.clientX - mouseDownPos.x;
        var dy = event.clientY - mouseDownPos.y;
        // 移动超过 5px 视为拖拽操作（旋转/平移），不算点击
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) return;

        var rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        var intersects = raycaster.intersectObject(model, true);

        if (intersects.length > 0) {
            self.handleModelClick(intersects[0]);
        }
    });

    // 悬浮高亮
    renderer.domElement.addEventListener('pointermove', function (event) {
        var rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        var intersects = raycaster.intersectObject(model, true);

        // 恢复高亮
        if (highlightedMesh && originalMaterials) {
            highlightedMesh.material = originalMaterials;
            highlightedMesh = null;
            originalMaterials = null;
        }

        if (intersects.length > 0) {
            var mesh = intersects[0].object;
            if (mesh.isMesh) {
                originalMaterials = mesh.material;
                highlightedMesh = mesh;
                var cloned = mesh.material.clone();
                cloned.emissive = new THREE.Color(0x00aaff);
                cloned.emissiveIntensity = 0.3;
                mesh.material = cloned;
            }
        }
    });
};

// ── 点击模型部件回调 ──
mxRc_threeModel.prototype.handleModelClick = function (intersect) {
    var mesh = intersect.object;
    var partName = mesh.userData.partName || 'unknown';
    var partIndex = mesh.userData.partIndex;

    console.log('[3D Model] Clicked part:', partName, 'index:', partIndex);

    var cell = this.state ? this.state.cell : null;
    if (cell) {
        var graph = this.state.view.graph;
        var app = null;
        var el = graph.container;
        while (el && !app) {
            app = el.__app;
            el = el.parentElement;
        }
        if (!app && graph.editor && graph.editor.graph) {
            var editorEl = graph.editor.container || (graph.editor.graph.container ? graph.editor.graph.container.parentElement : null);
            while (editorEl && !app) {
                app = editorEl.__app;
                editorEl = editorEl.parentElement;
            }
        }
        if (app && typeof app.firePreviewMouseEvent === 'function') {
            app.firePreviewMouseEvent('click', cell);
        }
    }
};

// ── 接收实时数据更新（由 App.mappingCellDprop 调用）──
mxRc_threeModel.prototype.updateFromData = function (dataKey, dataValue) {
    if (!this.model) return;

    var bindingsStr = mxUtils.getValue(this.style, 'threePartBindings', null);
    if (!bindingsStr) return;

    try {
        var bindings = JSON.parse(decodeURIComponent(bindingsStr));
        if (!Array.isArray(bindings)) return;

        for (var i = 0; i < bindings.length; i++) {
            var binding = bindings[i];
            if (binding.dataKey === dataKey && binding.partName) {
                var part = this.modelParts[binding.partName];
                if (!part || !part.isMesh) continue;

                switch (binding.action) {
                    case 'color':
                        this.applyColorThreshold(part, dataValue, binding);
                        break;
                    case 'visibility':
                        part.visible = this.evaluateCondition(dataValue, binding.condition, binding.threshold);
                        break;
                    case 'position':
                        if (binding.axis && binding.scale) {
                            var offset = parseFloat(dataValue) * parseFloat(binding.scale);
                            if (binding.axis === 'x') part.position.x = offset;
                            else if (binding.axis === 'y') part.position.y = offset;
                            else if (binding.axis === 'z') part.position.z = offset;
                        }
                        break;
                    case 'rotation':
                        if (binding.axis && binding.scale) {
                            var angle = parseFloat(dataValue) * parseFloat(binding.scale);
                            if (binding.axis === 'x') part.rotation.x = angle;
                            else if (binding.axis === 'y') part.rotation.y = angle;
                            else if (binding.axis === 'z') part.rotation.z = angle;
                        }
                        break;
                    case 'scale':
                        if (binding.axis && binding.scale) {
                            var val = parseFloat(dataValue) * parseFloat(binding.scale);
                            if (binding.axis === 'x') part.scale.x = val;
                            else if (binding.axis === 'y') part.scale.y = val;
                            else if (binding.axis === 'z') part.scale.z = val;
                        }
                        break;
                    case 'emissive':
                        var emissiveColor = this.evaluateColorRange(dataValue, binding);
                        if (emissiveColor) {
                            part.material.emissive = new THREE.Color(emissiveColor);
                            part.material.emissiveIntensity = 0.5;
                        }
                        break;
                }
            }
        }
    } catch (e) {
        console.warn('[3D Model] updateFromData error:', e);
    }
};

// ── 根据阈值设置颜色 ──
mxRc_threeModel.prototype.applyColorThreshold = function (mesh, value, binding) {
    var v = parseFloat(value);
    if (isNaN(v)) return;

    var color;
    if (binding.thresholds && binding.thresholds.length > 0) {
        color = binding.defaultColor || '#cccccc';
        for (var i = 0; i < binding.thresholds.length; i++) {
            var t = binding.thresholds[i];
            var threshold = parseFloat(t.value);
            var op = t.operator || '>=';
            var match = false;
            switch (op) {
                case '>=': match = v >= threshold; break;
                case '>': match = v > threshold; break;
                case '<=': match = v <= threshold; break;
                case '<': match = v < threshold; break;
                case '==': match = v == threshold; break;
                default: match = v >= threshold;
            }
            if (match) { color = t.color; break; }
        }
    } else if (binding.colorMap) {
        color = binding.colorMap[value] || binding.defaultColor || '#cccccc';
    } else {
        color = binding.defaultColor || '#cccccc';
    }
    if (color) mesh.material.color.set(color);
};

mxRc_threeModel.prototype.evaluateCondition = function (value, condition, threshold) {
    var v = parseFloat(value);
    var t = parseFloat(threshold);
    if (isNaN(v) || isNaN(t)) return true;
    switch (condition) {
        case '>=': return v >= t;
        case '>': return v > t;
        case '<=': return v <= t;
        case '<': return v < t;
        case '==': return v == t;
        default: return v >= t;
    }
};

mxRc_threeModel.prototype.evaluateColorRange = function (value, binding) {
    var v = parseFloat(value);
    if (isNaN(v)) return null;
    if (binding.colorLow && binding.colorHigh && binding.valueLow !== undefined && binding.valueHigh !== undefined) {
        var ratio = (v - parseFloat(binding.valueLow)) / (parseFloat(binding.valueHigh) - parseFloat(binding.valueLow));
        ratio = Math.max(0, Math.min(1, ratio));
        var cLow = new THREE.Color(binding.colorLow);
        var cHigh = new THREE.Color(binding.colorHigh);
        return cLow.lerp(cHigh, ratio);
    }
    return null;
};

// ── 销毁 Three.js 资源（内部） ──
mxRc_threeModel.prototype._destroyContext = function () {
    var ctx = this.threeContext;
    if (!ctx) return;

    if (ctx.animationFrameId) cancelAnimationFrame(ctx.animationFrameId);
    if (ctx.renderer) ctx.renderer.dispose();
    if (ctx.controls) ctx.controls.dispose();
    if (ctx.scene) {
        ctx.scene.traverse(function (obj) {
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                if (Array.isArray(obj.material)) {
                    obj.material.forEach(function (m) { m.dispose(); });
                } else {
                    obj.material.dispose();
                }
            }
        });
    }
    this.threeContext = null;
    this.model = null;
    this.modelParts = {};

    // 清除容器标记，允许重新初始化
    if (this._currentDivId) {
        var oldContainer = document.getElementById(this._currentDivId);
        if (oldContainer) oldContainer.__threeInitialized = false;
        this._currentDivId = null;
    }
};

// ── 外部调用的销毁 ──
mxRc_threeModel.prototype.destroy = function () {
    // 先取 divId，_destroyContext 会把它置 null
    var divId = this._currentDivId;
    this._destroyContext();
    // 主动移除 DOM 容器，防止删除 cell 后 Three.js 内容残留在页面上
    if (divId) {
        var el = document.getElementById(divId);
        if (el && el.parentNode) el.parentNode.removeChild(el);
    }
    // 调用父类 destroy，让 mxGraph 完成自身节点清理
    mxShape.prototype.destroy.apply(this, arguments);
};
