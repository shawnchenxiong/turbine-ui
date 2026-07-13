import {
  ref,
  shallowRef,
  nextTick,
  onUnmounted,
  defineComponent,
  createVNode,
  render,
  h,
} from 'vue'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import {
  CSS2DRenderer,
  CSS2DObject,
} from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { isFunction } from 'lodash-es'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import TWEEN from 'three/examples/jsm/libs/tween.module.js'
import * as THREE from 'three'

//基础配置 用于快速的初始化参数修改
const CONFIG = {
  CAMERA_POSITION: [0.2, 2.8, 0.4],
  CONTROL_TARGET: [0, 2.65, 0],
  DECODER_PATH: '/turbine/draco/gltf/',
} as const

export function useThree() {
  const container = ref<HTMLElement>() //挂载的容器
  const scene = shallowRef<THREE.Scene>() //场景
  const camera = shallowRef<THREE.PerspectiveCamera>() //相机
  const renderer = shallowRef<THREE.WebGLRenderer>() //渲染器
  const cssRenderer = shallowRef<CSS2DRenderer>() //css2d渲染器
  const ocontrol = shallowRef<OrbitControls>() //轨道控制器
  const tcontrol = shallowRef<TransformControls>() //变换控制器
  const outlinePass = shallowRef<OutlinePass>() //outlinePass
  const hexPass = shallowRef()
  const composers = new Map() //后期处理
  const mixers: any = [] //动画混合器
  const timer = new THREE.Timer() // 时钟定时器
  const renderMixins = new Map() //渲染混合器
  const dracoLoader = new DRACOLoader() //draco加载器
  dracoLoader.setDecoderPath(CONFIG.DECODER_PATH)
  dracoLoader.setDecoderConfig({ type: 'js' })

  // 内部追踪的生命周期句柄，便于销毁清理，防内存泄漏
  let handleResize: (() => void) | null = null
  let animationFrameId: number | null = null

  /**
   * 释放 WebGL 与三维渲染资源，彻底解绑事件监听，防止内存泄漏
   */
  const destroy = () => {
    // 1. 停止 requestAnimationFrame 渲染循环
    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId)
      animationFrameId = null
    }

    // 2. 解绑窗口大小变更监听器
    if (handleResize) {
      window.removeEventListener('resize', handleResize)
      handleResize = null
    }

    // 3. 销毁轨道控制器与变换控制器
    if (ocontrol.value) {
      ocontrol.value.dispose()
      ocontrol.value = undefined
    }
    if (tcontrol.value) {
      tcontrol.value.dispose()
      tcontrol.value = undefined
    }

    // 4. 递归清理场景中所有 Mesh 的几何体与材质，释放 GPU 显存
    if (scene.value) {
      scene.value.traverse((object: any) => {
        if (object.isMesh) {
          if (object.geometry) {
            object.geometry.dispose()
          }
          if (object.material) {
            if (Array.isArray(object.material)) {
              object.material.forEach((mat) => mat.dispose && mat.dispose())
            } else {
              object.material.dispose && object.material.dispose()
            }
          }
        }
      })
      // 移除场景中的所有子节点
      while (scene.value.children.length > 0) {
        scene.value.remove(scene.value.children[0])
      }
      scene.value = undefined
    }

    // 5. 销毁渲染器，并从 DOM 树中移除 Canvas 元素，规避悬空节点
    if (renderer.value) {
      const dom = renderer.value.domElement
      if (dom && dom.parentNode) {
        dom.parentNode.removeChild(dom)
      }
      renderer.value.dispose()
      renderer.value = undefined
    }

    if (cssRenderer.value) {
      const dom = cssRenderer.value.domElement
      if (dom && dom.parentNode) {
        dom.parentNode.removeChild(dom)
      }
      cssRenderer.value = undefined
    }

    // 6. 清理后期处理 Composer 与其引用的通道
    composers.forEach((composer) => {
      if (composer.dispose) {
        composer.dispose()
      }
    })
    composers.clear()

    // 7. 清空混合器与帧更新钩子映射
    mixers.length = 0
    renderMixins.clear()

    // 8. 重置其余引用
    outlinePass.value = undefined
    hexPass.value = undefined
    camera.value = undefined
  }

  /**
   * 初始化并启动 Three.js 视图环境
   * 启动前会安全销毁之前的实例，规避 WebGL 上下文积累导致的闪退或卡顿
   */
  const boostrap = () => {
    // 安全防护：初始化前彻底销毁历史残留实例
    destroy()

    boostrapScene()
    boostrapCamera()
    boostrapRenderer()
    boostrapControls()
    boostrapLights()
    onAnimate()
    onWindowResize()
    addOutlineEffect()
    addHexEffect()
  }
  //Scene
  const boostrapScene = () => {
    scene.value = new THREE.Scene()
  }
  //Camera
  const boostrapCamera = () => {
    const { clientWidth, clientHeight } = container.value!

    camera.value = new THREE.PerspectiveCamera(
      45,
      clientWidth / clientHeight,
      0.1,
      10000
    )
    camera.value.position.set(...CONFIG.CAMERA_POSITION)
  }
  //Renderer
  const boostrapRenderer = () => {
    const { clientWidth, clientHeight } = container.value!
    //Renderer
    renderer.value = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.value.shadowMap.enabled = false
    renderer.value.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.value.setSize(clientWidth, clientHeight)
    renderer.value.localClippingEnabled = true
    renderer.value.setClearAlpha(0.5)
    renderer.value.domElement.className = 'webgl-renderer'
    container.value!.appendChild(renderer.value.domElement)
    //CssRenderer
    cssRenderer.value = new CSS2DRenderer()
    cssRenderer.value.setSize(clientWidth, clientHeight)
    cssRenderer.value.domElement.className = 'css2d-renderer'
    cssRenderer.value.domElement.style.position = 'absolute'
    cssRenderer.value.domElement.style.top = '0px'
    cssRenderer.value.domElement.style.pointerEvents = 'none'
    container.value!.appendChild(cssRenderer.value.domElement)
  }
  //Controls
  const boostrapControls = () => {
    ocontrol.value = new OrbitControls(
      camera.value!,
      renderer.value!.domElement
    )
    ocontrol.value.minPolarAngle = 0
    ocontrol.value.enableDamping = true
    ocontrol.value.dampingFactor = 0.1
    ocontrol.value.target.set(0, 2.65, 0)
    ocontrol.value.maxPolarAngle = THREE.MathUtils.degToRad(90) // 最大夹角 60 度
    ocontrol.value.minPolarAngle = THREE.MathUtils.degToRad(45) // 最小夹角 0 度
    ocontrol.value.minDistance = 0.5
    ocontrol.value.maxDistance = 2
    ocontrol.value.update()

    // ocontrol.value.addEventListener('change', animate)
    // tcontrol.value = new TransformControls(
    //   camera.value,
    //   renderer.value!.domElement
    // )
    // tcontrol.value.addEventListener('change', animate)
    // tcontrol.value.addEventListener('dragging-changed', (event: any) => {
    //   ocontrol.value.enabled = !event.value
    // })
  }
  //Lights
  const boostrapLights = () => {
    const ambientLight = new THREE.AmbientLight(0x999999, 10)
    scene.value!.add(ambientLight)
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5)
    directionalLight.position.set(20, 20, 20)
    directionalLight.position.multiplyScalar(1)
    directionalLight.castShadow = true
    directionalLight.shadow.mapSize = new THREE.Vector2(1024, 1024)
    // scene.value.add(new THREE.DirectionalLightHelper(directionalLight, 5))
    scene.value!.add(directionalLight)
  }
  //窗口大小变化时重新设置渲染器大小
  const onWindowResize = () => {
    handleResize = () => {
      if (!container.value || !camera.value || !renderer.value || !cssRenderer.value) {
        return
      }
      const { clientWidth, clientHeight } = container.value
      camera.value.aspect = clientWidth / clientHeight
      camera.value.updateProjectionMatrix()
      renderer.value.setSize(clientWidth, clientHeight)
      cssRenderer.value.setSize(clientWidth, clientHeight)
      composers.forEach((composer) => composer.setSize(clientWidth, clientHeight))
      if (ocontrol.value) {
        ocontrol.value.update()
      }
    }
    window.addEventListener('resize', handleResize)
  }

  //渲染循环
  const onAnimate = (timestamp?: number) => {
    // 安全卫语句：如果渲染器、场景或相机已被销毁置空，则立即退出渲染循环，防止空指针报错和内存/帧率异常
    if (!renderer.value || !scene.value || !camera.value) {
      return
    }

    timer.update(timestamp)
    const delta = timer.getDelta()
    
    // 更新自带动画混合器
    mixers.forEach((mixer: any) => mixer.update(delta))
    
    // 渲染后期特效或直接渲染场景
    if (composers.size > 0) {
      composers.forEach((composer) => composer.render(delta))
    } else {
      renderer.value.render(scene.value, camera.value)
    }

    // 运行注入的渲染钩子逻辑
    renderMixins.forEach((mixin) => isFunction(mixin) && mixin())

    // 渲染 CSS 2D 文本标签
    if (cssRenderer.value) {
      cssRenderer.value.render(scene.value, camera.value)
    }

    TWEEN.update()
    
    // 记录当前的 requestAnimationFrame 句柄，便于后续精准取消
    animationFrameId = requestAnimationFrame(onAnimate)
  }
  //加载 GLTF/GLB 模型
  const loadGltf = (url: string): Promise<GLTF> => {
    const loader = new GLTFLoader()
    loader.setDRACOLoader(dracoLoader)
    const onCompleted = (object: GLTF, resolve: any) => resolve(object)
    return new Promise<GLTF>((resolve) => {
      loader.load(url, (object: GLTF) => onCompleted(object, resolve))
    })
  }
  //加载动画混合器(用于启动模型自带的动画)
  const loadAnimationMixer = (
    mesh: THREE.Mesh | THREE.AnimationObjectGroup | THREE.Group,
    animations: Array<THREE.AnimationClip>,
    animationName: string
  ) => {
    const mixer = new THREE.AnimationMixer(mesh)
    const clip = THREE.AnimationClip.findByName(animations, animationName)
    if (!clip) return undefined
    const action = mixer.clipAction(clip)
    action.play()
    mixers.push(mixer)
    return undefined
  }
  //加载坐标轴
  const loadAxesHelper = () => {
    const axesHelper = new THREE.AxesHelper(5000)
    scene.value!.add(axesHelper)
  }
  //通过vue文件加载CSS2D
  const loadCSS2DByVue = (component: any, props: Record<string, any>) => {
    const crender = (component: any, props: Record<string, any>) => {
      const newComponent = defineComponent({
        render: () => h(component, props),
      })
      const instance = createVNode(newComponent)
      render(instance, document.createElement('div'))
      return instance.el
    }
    const element = crender(component, props) as HTMLElement
    const css2dObject = new CSS2DObject(element)
    return css2dObject
  }
  // 加载测试场景
  const loadTestScene = () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1)
    const material = new THREE.MeshBasicMaterial({ color: 0x00ff00 })
    const cube = new THREE.Mesh(geometry, material)
    scene.value!.add(cube)
  }
  //过渡动画
  const transitionAnimation = (props: {
    from: Record<string, any>
    to: Record<string, any>
    duration: number
    easing?: any
    onUpdate?: (params: Record<string, any>) => void
    onComplete?: (params: Record<string, any>) => void
  }) => {
    const {
      from,
      to,
      duration,
      easing = TWEEN.Easing.Quadratic.Out,
      onUpdate,
      onComplete,
    } = props
    return new TWEEN.Tween(from)
      .to(to, duration)
      .easing(easing)
      .onUpdate((object: any) => isFunction(onUpdate) && onUpdate(object))
      .onComplete((object: any) => isFunction(onComplete) && onComplete(object))
  }
  //平面削切动画
  const planeClippingAnimation = (config: {
    objects: Array<THREE.Object3D> // 被削切的对象
    from: number // 初始高度
    to: number // 目标高度
    during?: number // 动画时长
    easing?: any // 动画缓动函数
    onComplete?: () => void // 动画完成回调即达到target高度
  }) => {
    const { objects, during, easing, from, to, onComplete } = config

    const clippingPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), from)
    objects.forEach((object) => {
      object?.traverse((mesh: any) => {
        if (!(mesh instanceof THREE.Mesh)) return void 0
        mesh.material.clippingPlanes = [clippingPlane]
      })
    })
    return transitionAnimation({
      from: { constant: from },
      to: { constant: to },
      duration: during ?? 1000,
      easing: easing ?? TWEEN.Easing.Quadratic.Out,
      onUpdate: (object: any) => {
        clippingPlane.constant = object.constant
      },
      onComplete: () => {
        isFunction(onComplete) && onComplete()
      },
    })
  }
  //添加outline效果
  const addOutlineEffect = (config?: {
    edgeStrength?: number
    edgeGlow?: number
    edgeThickness?: number
    pulsePeriod?: number
    usePatternTexture?: boolean
    visibleEdgeColor?: string | number
    hiddenEdgeColor?: string | number
  }) => {
    const { clientWidth, clientHeight } = container.value!
    const pixelRatio = renderer.value!.getPixelRatio()
    const composer = new EffectComposer(renderer.value!, new THREE.WebGLRenderTarget(
      clientWidth * pixelRatio,
      clientHeight * pixelRatio,
      { type: THREE.HalfFloatType }
    ))
    const renderPass = new RenderPass(scene.value!, camera.value!)
    composer.addPass(renderPass)
    outlinePass.value = new OutlinePass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      scene.value!,
      camera.value!
    )
    const deafultConfig = {
      edgeStrength: 3,
      edgeGlow: 0,
      edgeThickness: 1,
      pulsePeriod: 0,
      usePatternTexture: false,
      visibleEdgeColor: '#fff',
      hiddenEdgeColor: '#fff',
    }
    const op = Object.assign({}, deafultConfig, config)

    outlinePass.value.edgeStrength = op.edgeStrength
    outlinePass.value.edgeGlow = op.edgeGlow
    outlinePass.value.edgeThickness = op.edgeThickness
    outlinePass.value.visibleEdgeColor.set(op.visibleEdgeColor)
    outlinePass.value.hiddenEdgeColor.set(op.hiddenEdgeColor)
    outlinePass.value.selectedObjects = []
    composer.addPass(outlinePass.value)
    const outputPass = new OutputPass()
    composer.addPass(outputPass)
    composers.set('outline', composer)
  }
  //添加outline效果
  const addHexEffect = (color?: number | string) => {
    let selected: any[] = []
    hexPass.value = {
      get selectedObjects() {
        return selected
      },
      set selectedObjects(val) {
        //先清空之前的
        selected.forEach((mesh) => {
          if (mesh.material) mesh.material.emissive.setHex(mesh.hex)
        })
        val.forEach((mesh) => {
          const oldMaterial = mesh.material
          mesh.material = mesh.material.clone()
          if (oldMaterial && oldMaterial !== mesh.material) oldMaterial.dispose()
          mesh.hex = mesh.material.emissive.getHex()
          mesh.material.emissive.setHex(color ?? 0x888888)
        })
        selected = [...val]
      },
    }
  }

  // 模型拾取
  const addModelPick = (
    object: THREE.Object3D,
    callback: (
      intersects:
        | THREE.Intersection<THREE.Object3D<THREE.Object3DEventMap>>[]
        | []
    ) => void
  ) => {
    const handler = (event: MouseEvent) => {
      const el = container.value as HTMLElement
      // 忽略发生在 3D 容器之外的点击（如点击右侧部件菜单），避免误清空选中
      if (!el || !el.contains(event.target as Node)) return
      const rect = el.getBoundingClientRect()
      const mouse = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      )
      const raycaster = new THREE.Raycaster()
      raycaster.setFromCamera(mouse, camera.value!)
      const intersects = raycaster.intersectObject(object, true)
      isFunction(callback) && callback(intersects)
      // if (intersects.length <= 0) return void 0
    }
    document.addEventListener('click', handler)
    onUnmounted(() => document.removeEventListener('click', handler))
  }

  // 模型悬浮拾取
  const addModelHoverPick = (
    object: THREE.Object3D,
    callback: (
      intersects:
        | THREE.Intersection<THREE.Object3D<THREE.Object3DEventMap>>[]
        | []
    ) => void
  ) => {
    const handler = (event: MouseEvent) => {
      const el = container.value as HTMLElement
      const rect = el.getBoundingClientRect()
      const mouse = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      )
      const raycaster = new THREE.Raycaster()
      raycaster.setFromCamera(mouse, camera.value!)
      const intersects = raycaster.intersectObject(object, true)
      isFunction(callback) && callback(intersects)
      // if (intersects.length <= 0) return void 0
    }
    document.addEventListener('mousemove', handler)
    onUnmounted(() => document.removeEventListener('mousemove', handler))
  }

  // 在组件销毁时，自动触发资源释放，防御内存泄漏
  onUnmounted(() => {
    destroy()
  })

  return {
    container,
    scene,
    camera,
    renderer,
    cssRenderer,
    ocontrol,
    tcontrol,
    mixers,
    renderMixins,
    composers,
    outlinePass,
    hexPass,
    boostrap,
    destroy,
    loadGltf,
    loadAnimationMixer,
    loadAxesHelper,
    loadCSS2DByVue,
    loadTestScene,
    transitionAnimation,
    planeClippingAnimation,
    addModelPick,
    addModelHoverPick,
    addOutlineEffect,
    addHexEffect,
  }
}

export default useThree
