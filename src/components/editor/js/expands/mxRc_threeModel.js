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
    this._clock = new THREE.Clock();
    this._mixer = null;
    this._animationNames = [];
    this._animationActions = {};
    this._currentAnimation = null;
    this._morphTargetInfo = {};
    this._activeAnimVal = null;
}

mxUtils.extend(mxRc_threeModel, mxShape);

mxRc_threeModel.prototype.cst = {
    SHAPE_NAME: "mxgraph.rc.mxRc_threeModel",
};

mxRc_threeModel.prototype.getConfig = function () {
    var style = this.style || {};
    return {
        modelUrl: style.modelUrl || '',
        modelScale: parseFloat(style.modelScale) || 1,
        autoRotate: style.autoRotate === '1',
        autoRotateSpeed: parseFloat(style.autoRotateSpeed) || 2,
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
    }
};

mxRc_threeModel.prototype.initThree = function (divId, w, h) {
    var self = this;
    requestAnimationFrame(function () {
        var container = document.getElementById(divId);
        if (!container || container.__threeInitialized) return;
        container.__threeInitialized = true;
        self._currentDivId = divId;
        self._setupScene(container, w, h);
    });
};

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

mxRc_threeModel.prototype._setupScene = function (container, w, h) {
    var self = this;
    var config = self.getConfig();

    if (this.threeContext) {
        this._destroyContext();
    }

    var scene = new THREE.Scene();

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.domElement.style.display = 'block';
    container.insertBefore(renderer.domElement, container.firstChild);

    var camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 2000);
    var camPos = (config.cameraPosition || '5,5,5').split(',').map(Number);
    camera.position.set(camPos[0] || 5, camPos[1] || 5, camPos[2] || 5);
    camera.lookAt(0, 0, 0);

    // OrbitControls: only respond to right-click drag (rotate) and wheel (zoom)
    // Left-click is reserved for mxGraph (select / move cell)
    var controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = config.autoRotate;
    controls.autoRotateSpeed = config.autoRotateSpeed;
    controls.enableZoom = true;
    controls.enablePan = false;
    controls.enableRotate = true;
    controls.mouseButtons = {
        LEFT: null,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.minDistance = 0.5;
    controls.maxDistance = 500;
    controls.update();

    // Canvas event strategy:
    // - Left-click: fully pass through to mxGraph (select / drag-move the cell)
    // - Right-click drag: stopPropagation so OrbitControls rotates model, mxGraph does not pan canvas
    // - Wheel: stopPropagation so OrbitControls zooms model, mxGraph does not scroll canvas
    renderer.domElement.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        e.stopPropagation();
    });
    // Use pointerdown/pointermove/pointerup to cover all mouse + touch uniformly.
    // Only block when right-button or wheel is involved.
    renderer.domElement.addEventListener('pointerdown', function (e) {
        if (e.button === 2) {
            e.stopPropagation();
        }
    });
    renderer.domElement.addEventListener('pointermove', function (e) {
        if (e.buttons === 2) {
            e.stopPropagation();
        }
    });
    renderer.domElement.addEventListener('pointerup', function (e) {
        if (e.button === 2) {
            e.stopPropagation();
        }
    });
    renderer.domElement.addEventListener('wheel', function (e) {
        e.stopPropagation();
    }, { passive: false });

    var defaultCameraPos = camera.position.clone();
    var defaultTarget = controls.target.clone();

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

    this.loadModel(scene, container, function () {
        var ctx = this.threeContext;
        var clock = this._clock;
        var mixer = this._mixer;
        var shape = this;
        var animate = function () {
            ctx.animationFrameId = requestAnimationFrame(animate);
            var delta = clock.getDelta();
            if (mixer) mixer.update(delta);
            shape._updateEffects(delta);
            ctx.controls.update();
            ctx.renderer.render(ctx.scene, ctx.camera);
        };
        animate();
    }.bind(this));
};

mxRc_threeModel.prototype.loadModel = function (scene, container, onLoaded) {
    var loadingEl = container.querySelector('.three-loading');
    var errorEl = container.querySelector('.three-error');
    var config = this.getConfig();

    var modelUrl = mxUtils.fixImg(config.modelUrl) || config.modelUrl;
    if (!modelUrl) {
        if (loadingEl) { loadingEl.textContent = 'No model URL'; loadingEl.style.display = 'block'; }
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

            // Index and play GLTF embedded animations
            self._animationNames = [];
            self._animationActions = {};
            self._currentAnimation = null;
            if (gltf.animations && gltf.animations.length > 0) {
                var mixer = new THREE.AnimationMixer(model);
                for (var ai = 0; ai < gltf.animations.length; ai++) {
                    var clip = gltf.animations[ai];
                    var animName = clip.name || ('anim_' + ai);
                    self._animationNames.push(animName);
                    self._animationActions[animName] = mixer.clipAction(clip);
                }
                self._animationActions[self._animationNames[0]].play();
                self._currentAnimation = self._animationNames[0];
                self._mixer = mixer;
            }

            // Index morph targets
            self._morphTargetInfo = {};
            model.traverse(function (child) {
                if (child.isMesh && child.morphTargetDictionary) {
                    var meshName = child.name || ('mesh_' + Object.keys(self._morphTargetInfo).length);
                    self._morphTargetInfo[meshName] = Object.keys(child.morphTargetDictionary);
                }
            });

            // Auto-center model and fit camera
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

mxRc_threeModel.prototype.getAnimationNames = function () {
    return this._animationNames || [];
};

mxRc_threeModel.prototype.captureSnapshot = function () {
    if (!this.threeContext || !this.threeContext.renderer) return null;
    try {
        this.threeContext.renderer.render(this.threeContext.scene, this.threeContext.camera);
        return this.threeContext.renderer.domElement.toDataURL('image/png');
    } catch (e) {
        return null;
    }
};

mxRc_threeModel.prototype.getMorphTargetInfo = function () {
    return this._morphTargetInfo || {};
};

mxRc_threeModel.prototype.playAnimation = function (animName, speed) {
    if (!this._animationActions[animName]) return;
    if (this._currentAnimation === animName) {
        // same anim, just update speed
        this._animationActions[animName].setEffectiveTimeScale(typeof speed === 'number' ? speed : 1.0);
        return;
    }
    if (this._currentAnimation && this._animationActions[this._currentAnimation]) {
        this._animationActions[this._currentAnimation].fadeOut(0.3);
    }
    var action = this._animationActions[animName].reset().fadeIn(0.3).play();
    action.setEffectiveTimeScale(typeof speed === 'number' ? speed : 1.0);
    this._currentAnimation = animName;
};

mxRc_threeModel.prototype.stopAllEffects = function () {
    this._effectState = null;
    this._activeAnimVal = null;
    if (this.model) {
        this.model.position.set(0, 0, 0);
        this.model.rotation.set(0, 0, 0);
    }
    this._restoreOriginalMaterials();
};

mxRc_threeModel.prototype.setMorphTarget = function (meshName, targetName, weight) {
    if (!this.model) return;
    var w = typeof weight === 'number' ? weight : 1.0;
    this.model.traverse(function (child) {
        if (child.isMesh && child.morphTargetDictionary) {
            var name = child.name || '';
            if (meshName === '' || name === meshName) {
                if (child.morphTargetDictionary[targetName] !== undefined) {
                    var dict = child.morphTargetDictionary;
                    for (var key in dict) {
                        child.morphTargetInfluences[dict[key]] = (key === targetName) ? w : 0;
                    }
                }
            }
        }
    });
};

mxRc_threeModel.prototype.applyAnimControl = function (dataValue, animConfig) {
    if (!animConfig || !animConfig.cons) return;
    var v = parseFloat(dataValue);
    if (isNaN(v)) return;

    for (var i = 0; i < animConfig.cons.length; i++) {
        var con = animConfig.cons[i];
        if (con.val === null || con.val === undefined || con.val === '') continue;
        var minv = parseFloat(con.min);
        var maxv = parseFloat(con.max);
        var matched = false;
        switch (con.cot) {
            case 0: matched = (v == minv); break;
            case 1: matched = (v != minv); break;
            case 2: matched = (v <= minv); break;
            case 3: matched = (!isNaN(minv) && !isNaN(maxv) && v >= minv && v <= maxv); break;
            case 4: matched = (v >= minv); break;
            default: matched = false;
        }
        if (matched) {
            // Same condition already active — do not interrupt
            if (this._activeAnimVal === con.val) break;

            this._activeAnimVal = con.val;

            if (con.val === '__custom_rotate__') {
                this._effectState = {
                    type: 'customRotate',
                    axis: con.customRotateAxis || 'y',
                    speed: parseFloat(con.customRotateSpeed) || 2.0,
                    time: 0,
                };
            } else if (con.val === '__custom_glow__') {
                this._effectState = {
                    type: 'customGlow',
                    color: con.customGlowColor || '#00aaff',
                    intensity: parseFloat(con.customGlowIntensity) || 1.0,
                    mode: con.customGlowMode || 'constant',
                    frequency: parseFloat(con.customGlowFrequency) || 2.0,
                    time: 0,
                };
            } else {
                var speed = parseFloat(con.animSpeed);
                if (isNaN(speed) || speed <= 0) speed = 1.0;
                this.playAnimation(String(con.val), speed);
                this._effectState = {
                    type: con.animEffect || 'none',
                    intensity: parseFloat(con.animIntensity) || 1.0,
                    time: 0,
                };
            }
            break;
        }
    }
};

// Call from render loop to apply rotate/swing/shake/glow effects
mxRc_threeModel.prototype._updateEffects = function (delta) {
    var fx = this._effectState;
    if (!fx || !this.model) return;

    if (fx.type === 'none') {
        this.model.rotation.x = 0;
        this.model.rotation.z = 0;
        this._restoreOriginalMaterials();
        return;
    }

    fx.time += delta;
    var t = fx.time;

    switch (fx.type) {
        case 'rotate':
            this.model.rotation.y = t * 2.0 * (fx.intensity || 1.0);
            break;
        case 'swing':
            this.model.rotation.z = Math.sin(t * 3.0) * 0.3 * (fx.intensity || 1.0);
            this.model.rotation.x = Math.sin(t * 2.0) * 0.15 * (fx.intensity || 1.0);
            break;
        case 'shake':
            this.model.position.x = (Math.random() - 0.5) * 0.05 * (fx.intensity || 1.0);
            this.model.position.y = (Math.random() - 0.5) * 0.05 * (fx.intensity || 1.0);
            this.model.position.z = (Math.random() - 0.5) * 0.05 * (fx.intensity || 1.0);
            break;
        case 'customRotate':
            var axis = fx.axis || 'y';
            var rotSpeed = fx.speed || 2.0;
            var angle = t * rotSpeed;
            if (axis === 'x') this.model.rotation.x = angle;
            else if (axis === 'y') this.model.rotation.y = angle;
            else if (axis === 'z') this.model.rotation.z = angle;
            break;
        case 'customGlow':
            this._applyGlowEffect(fx, t);
            break;
    }
};

mxRc_threeModel.prototype._applyGlowEffect = function (fx, t) {
    if (!this.model) return;
    var self = this;
    var intensity = fx.intensity || 1.0;
    var color = new THREE.Color(fx.color || '#00aaff');
    var mode = fx.mode || 'constant';
    var freq = fx.frequency || 2.0;
    var emissiveIntensity = intensity;

    if (mode === 'pulse') {
        emissiveIntensity = intensity * (Math.sin(t * freq * Math.PI * 2) * 0.5 + 0.5);
    } else if (mode === 'breathing') {
        emissiveIntensity = intensity * (Math.sin(t * freq * Math.PI) * 0.5 + 0.5);
    }

    this.model.traverse(function (child) {
        if (child.isMesh && child.material) {
            var mat = child.material;
            if (!child.userData._originalEmissive) {
                child.userData._originalEmissive = mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000);
                child.userData._originalEmissiveIntensity = mat.emissiveIntensity || 0;
            }
            if (!mat.emissive) mat.emissive = new THREE.Color(0x000000);
            mat.emissive.copy(color);
            mat.emissiveIntensity = emissiveIntensity;
            mat.needsUpdate = true;
        }
    });
};

mxRc_threeModel.prototype._restoreOriginalMaterials = function () {
    if (!this.model) return;
    this.model.traverse(function (child) {
        if (child.isMesh && child.userData._originalEmissive) {
            if (child.material) {
                child.material.emissive = child.userData._originalEmissive;
                child.material.emissiveIntensity = child.userData._originalEmissiveIntensity;
                child.material.needsUpdate = true;
            }
            delete child.userData._originalEmissive;
            delete child.userData._originalEmissiveIntensity;
        }
    });
};

mxRc_threeModel.prototype.setupInteraction = function (model, scene, camera, renderer, container) {
    var raycaster = new THREE.Raycaster();
    var mouse = new THREE.Vector2();
    var self = this;
    var highlightedMesh = null;
    var originalMaterials = null;

    var mouseDownPos = { x: 0, y: 0 };

    renderer.domElement.addEventListener('pointerdown', function (event) {
        mouseDownPos.x = event.clientX;
        mouseDownPos.y = event.clientY;
    });

    renderer.domElement.addEventListener('pointerup', function (event) {
        var dx = event.clientX - mouseDownPos.x;
        var dy = event.clientY - mouseDownPos.y;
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

    renderer.domElement.addEventListener('pointermove', function (event) {
        var rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        var intersects = raycaster.intersectObject(model, true);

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

mxRc_threeModel.prototype.handleModelClick = function (intersect) {
    var mesh = intersect.object;
    var partName = mesh.userData.partName || 'unknown';
    var partIndex = mesh.userData.partIndex;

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

mxRc_threeModel.prototype._destroyContext = function () {
    var ctx = this.threeContext;
    if (!ctx) return;

    if (ctx.animationFrameId) cancelAnimationFrame(ctx.animationFrameId);
    if (this._mixer) { this._mixer.stopAllAction(); this._mixer = null; }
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
    this._animationNames = [];
    this._animationActions = {};
    this._currentAnimation = null;
    this._morphTargetInfo = {};

    if (this._currentDivId) {
        var oldContainer = document.getElementById(this._currentDivId);
        if (oldContainer) oldContainer.__threeInitialized = false;
        this._currentDivId = null;
    }
};

mxRc_threeModel.prototype.destroy = function () {
    var divId = this._currentDivId;
    this._destroyContext();
    if (divId) {
        var el = document.getElementById(divId);
        if (el && el.parentNode) el.parentNode.removeChild(el);
    }
    mxShape.prototype.destroy.apply(this, arguments);
};
