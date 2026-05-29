import { ref, shallowRef, onMounted, onUnmounted } from 'vue'
import { useMapData } from '@/pages/map/composables/useMapData'
import type { FacilityConfig } from '@/pages/map/composables/useMapData'

/**
 * @fileoverview /map2 页面专用 — 真实数据与精细三维模型数字底座控制（写实真彩底图 + 精细泵站大模型与流光连线）
 *
 * 遵循 Google 编程规范，包含详尽 of 中文注释。
 */
export function useCesiumBlueViewer() {
  const {
    facilities,
    stationControls,
    pipelines,
    activeStationId,
    isScadaDrawerOpen,
    revealedStationIds,
    modelBlobUrls,
    getModelUrl,
    FACTORY_LON,
    FACTORY_LAT,
  } = useMapData()

  const loading = ref(true)
  const loadingText = ref('正在初始化三维数字地图...')
  const loadingProgress = ref(0)

  /** 当前高亮的建筑 ID */
  const highlightedBuildingId = ref<string | null>(null)
  /** 高亮的建筑名称 */
  const highlightedBuildingName = ref<string>('')
  /** 高亮的建筑高度（米） */
  const highlightedBuildingHeight = ref<number>(0)
  /** 当前选中的设施/污水厂 3D 模型 URL */
  const selectedPlantModelUrl = ref<string | null>(null)

  let viewer: any = null
  let clickHandler: any = null
  let CesiumLib: any = null
  const viewerRef = shallowRef<any>(null)

  // 记录当前被选中的实体引用，用于恢复颜色
  let selectedEntity: any = null
  // 记录当前被鼠标悬停的实体引用，用于恢复颜色
  let hoveredEntity: any = null

  // ── 3D 流光管道 双 Canvas 动态纹理缓存结构 ──
  interface FlowPipelineTexture {
    canvasA: HTMLCanvasElement
    canvasB: HTMLCanvasElement
    ctxA: CanvasRenderingContext2D
    ctxB: CanvasRenderingContext2D
    activeCanvas: 'A' | 'B'
    offset: number
  }
  const pipeTextures: Record<string, FlowPipelineTexture> = {}
  let removeFlowListener: (() => void) | null = null

  /**
   * 根据高度获取建筑的默认科技蓝底色
   * @param height 建筑高度
   */
  const getBuildingColor = (height: number): string => {
    if (height >= 100) return '#7ad2ff' // 超高层：极亮淡蓝（发光感）
    if (height >= 60) return '#3aa9ff'  // 高层：亮天蓝
    if (height >= 30) return '#2589f5'  // 中高层：亮科技蓝
    if (height >= 15) return '#1d6fe0'  // 多层：亮深蓝
    return '#1559c2'                    // 矮层：中蓝
  }

  /**
   * 加载四大污水厂、所有精细泵站模型及辅助设施点
   * 对应地表真实定位，并在地图上保持物理固定大小。
   * @param Cesium Cesium 命名空间
   * @param cesiumViewer Cesium 视图实例
   */
  const loadSewagePlantModels = (Cesium: any, cesiumViewer: any) => {
    facilities.forEach((facility: FacilityConfig) => {
      // 1. 判断是否为污水处理厂
      const isTreatmentPlant = facility.type === 'treatment_plant'
      // 2. 判断是否为泵站（包含普通泵站与一体化泵站）
      const isPumpStation = facility.type === 'pump_station' || facility.type === 'integrated_pump'

      // 所有污水处理厂和泵站都加载 3D 模型
      if (isTreatmentPlant || isPumpStation) {
        let modelUrl = ''
        let scale = 1.0
        let pixelOffsetHeight = -60 // 对应的 Label 悬浮偏移高度

        if (isTreatmentPlant) {
          // 四大污水处理厂各归各位，载入对应的 3D 模型并为每个模型独立设定最适 scale 以确保视觉大小相近
          if (facility.id === 'plant_hewenhu') {
            modelUrl = '/models/plant5.glb' // 鹤问湖二期污水厂改用圆形池 plant5.glb 模型
            scale = 2.0
          } else if (facility.id === 'plant_lianghe') {
            modelUrl = '/models/plant2.glb'
            scale = 7.0 // 两河污水厂原始跨度小，设为 7.0 以显现大小相近
          } else if (facility.id === 'plant_baishui') {
            modelUrl = '/models/plant3.glb'
            scale = 2.0
          } else if (facility.id === 'plant_jiaotan') {
            modelUrl = '/models/plant6.glb'
            scale = 0.09 // 蛟滩污水厂原始跨度两千多米，设为 0.09 防止占满屏幕
          } else {
            modelUrl = '/models/plant1.glb'
            scale = 2.0
          }
          pixelOffsetHeight = -60
        } else {
          // 所有泵站均加载泵站 pump_station.glb 模型，scale 统一重设为 25.0 (视觉大小约为污水厂的一半)
          modelUrl = '/models/pump_station.glb'
          scale = 25.0
          pixelOffsetHeight = -65
        }

        const position = Cesium.Cartesian3.fromDegrees(facility.lon, facility.lat, 0)
        const heading = Cesium.Math.toRadians(0)
        const pitch = 0
        const roll = 0
        const hpr = new Cesium.HeadingPitchRoll(heading, pitch, roll)
        const orientation = Cesium.Transforms.headingPitchRollQuaternion(position, hpr)

        cesiumViewer.entities.add({
          name: facility.name,
          position: position,
          orientation: orientation,
          model: {
            uri: getModelUrl(modelUrl),
            scale: scale,
          },
          label: {
            text: facility.name,
            // 污水厂和泵站字体做出明显区别：污水厂大号直体粗体，泵站中号斜体粗体且颜色为亮绿青色
            font: isTreatmentPlant ? 'bold 24px "Microsoft YaHei", sans-serif' : 'bold italic 18px "Microsoft YaHei", sans-serif',
            fillColor: Cesium.Color.fromCssColorString(isTreatmentPlant ? '#00f0ff' : '#73fcd6'),
            outlineColor: Cesium.Color.fromCssColorString(isTreatmentPlant ? '#000000' : '#002211'),
            outlineWidth: isTreatmentPlant ? 4.5 : 3.0,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            pixelOffset: new Cesium.Cartesian2(0, pixelOffsetHeight),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scale: 1.0, // 固定文字字号，防缩放漂移
          },
          properties: {
            isSewagePlantModel: true, // 核心标记：兼容 Hover 交互、左键选中及右侧 3D 自转线框解构
            id: facility.id,
            name: facility.name,
            modelUrl: modelUrl,
            baseColorHex: isTreatmentPlant ? '#00d4ff' : '#00ff88',
          },
        })
        console.log(`[Map2] Loaded 3D model entity for: ${facility.name} at scale ${scale}`);
      } else {
        // 3. 其它小型辅助节点（阀门井、闸门井、小型截流设施、检查井等），采用轻量点实体绘制，绝对高度 Z=0
        let pointColor = '#78909c'
        let labelColor = '#b0bec5'
        let pixelSize = 8
        let isShowLabel = true

        if (facility.type === 'valve_well') {
          pointColor = '#ff4444'
          labelColor = '#ff6e40'
          pixelSize = 10
        } else if (facility.type === 'gate_well') {
          pointColor = '#00ff88'
          labelColor = '#69f0ae'
          pixelSize = 10
        } else if (facility.type === 'storage_tank') {
          pointColor = '#ab47bc'
          labelColor = '#ab47bc'
          pixelSize = 9
        } else if (facility.type === 'interceptor') {
          pointColor = '#ffaa00'
          labelColor = '#fdd835'
          pixelSize = 9
        } else {
          // 其他未知或过滤类型点实体不显示文字
          isShowLabel = false
        }

        cesiumViewer.entities.add({
          name: facility.name,
          position: Cesium.Cartesian3.fromDegrees(facility.lon, facility.lat, 0),
          point: {
            pixelSize: pixelSize,
            color: Cesium.Color.fromCssColorString(pointColor),
            outlineColor: Cesium.Color.WHITE.withAlpha(0.6),
            outlineWidth: 2,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scaleByDistance: new Cesium.NearFarScalar(500, 1.5, 20000, 0.5),
          },
          label: isShowLabel ? {
            text: facility.name,
            font: '13px sans-serif',
            fillColor: Cesium.Color.fromCssColorString(labelColor),
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 3.5,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            pixelOffset: new Cesium.Cartesian2(0, -12),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scaleByDistance: new Cesium.NearFarScalar(500, 1.2, 12000, 0.6),
          } : undefined,
        })
      }
    })
  }

  /**
   * 从 OpenStreetMap 实时拉取并渲染真实城市建筑要素
   */
  const fetchAndRenderRealBuildings = async (Cesium: any, cesiumViewer: any) => {
    const minLat = 29.680
    const minLon = 115.890
    const maxLat = 29.735
    const maxLon = 115.980

    const rawQuery = `[out:json][timeout:25];(way["building"](${minLat},${minLon},${maxLat},${maxLon}););out geom;`
    const url = 'https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(rawQuery)

    try {
      loadingText.value = '正在从 OpenStreetMap 获取真实建筑群要素...'
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        }
      })

      if (!response.ok) {
        throw new Error(`Overpass API 响应异常: ${response.status}`)
      }

      const data = await response.json()
      const elements = data.elements || []

      // === 建筑物双重过滤与高度剪枝，只保留前 400 栋中高层核心建筑 ===
      const filteredBuildings = elements
        .filter((el: any) => el.type === 'way' && el.geometry && el.geometry.length >= 3)
        .map((el: any) => {
          const tags = el.tags || {}
          let height = 0
          if (tags.height) {
            height = parseFloat(tags.height)
          } else if (tags['building:levels']) {
            const levels = parseInt(tags['building:levels'], 10)
            if (!isNaN(levels)) {
              height = levels * 3.5
            }
          }
          if (height <= 0 || isNaN(height)) {
            const seed = el.id % 5
            height = 15 + seed * 8
          }
          return { el, height }
        })
        // 过滤掉高度低于 20 米的低矮小平层，消除密集无用实体带来的贴地碰撞开销
        .filter((item: any) => item.height >= 20)
        // 降序排序，确保视觉效果最宏伟的高层大楼被优先保留展示
        .sort((a: any, b: any) => b.height - a.height)
        // 限制最大实体负载为 400，防止 Cesium 在拖动或旋转地图时由于实体过载而引起严重卡顿
        .slice(0, 400)

      loadingText.value = `正在渲染 ${filteredBuildings.length} 栋真实建筑...`
      let renderedCount = 0

      filteredBuildings.forEach((item: any) => {
        const { el, height } = item
        const coords: number[] = []
        el.geometry.forEach((pt: any) => {
          coords.push(pt.lon, pt.lat)
        })

        const tags = el.tags || {}
        const buildingName = tags.name || `要素建筑 #${el.id}`
        const baseColorHex = getBuildingColor(height)
        const baseColor = Cesium.Color.fromCssColorString(baseColorHex).withAlpha(0.45) // 半透明全息发光楼体
        const outlineColor = Cesium.Color.fromCssColorString(baseColorHex).withAlpha(0.85)

        cesiumViewer.entities.add({
          name: buildingName,
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(coords),
            extrudedHeight: height,
            material: baseColor,
            outline: false, // 禁用默认 outline 绘制，极大减少 Draw Call 与几何生成开销！
            outlineColor: outlineColor,
            outlineWidth: 1.5,
          },
          properties: {
            isRealBuilding: true,
            id: String(el.id),
            name: buildingName,
            height: height,
            baseColorHex: baseColorHex
          }
        })
        renderedCount++
      })

      console.log(`[Map2] Successfully rendered ${renderedCount} real buildings.`);
    } catch (error) {
      console.error('[Map2] 真实建筑要素获取失败:', error)
      loadingText.value = '数据获取超时，请检查网络或刷新页面'
    }
  }

  /**
   * 绘制 3D 渐变管道及流动绿色箭头的 Canvas 纹理
   */
  const updatePipeCanvas = (pipeId: string, isRunning: boolean, flowRate: number) => {
    let texture = pipeTextures[pipeId]
    if (!texture) {
      const canvasA = document.createElement('canvas')
      canvasA.width = 256
      canvasA.height = 32
      const ctxA = canvasA.getContext('2d')

      const canvasB = document.createElement('canvas')
      canvasB.width = 256
      canvasB.height = 32
      const ctxB = canvasB.getContext('2d')

      if (!ctxA || !ctxB) return
      texture = { canvasA, canvasB, ctxA, ctxB, activeCanvas: 'A', offset: 0 }
      pipeTextures[pipeId] = texture
    }

    const targetCtx = texture.activeCanvas === 'A' ? texture.ctxB : texture.ctxA
    targetCtx.clearRect(0, 0, 256, 32)

    // 1. 绘制柱面渐变发光管身
    const bgGrad = targetCtx.createLinearGradient(0, 0, 0, 32)
    bgGrad.addColorStop(0, 'rgba(255, 60, 0, 0.25)')
    bgGrad.addColorStop(0.3, 'rgba(255, 120, 0, 0.7)')
    bgGrad.addColorStop(0.5, 'rgba(255, 200, 0, 0.98)')
    bgGrad.addColorStop(0.7, 'rgba(255, 120, 0, 0.7)')
    bgGrad.addColorStop(1, 'rgba(255, 60, 0, 0.25)')
    targetCtx.fillStyle = bgGrad
    targetCtx.fillRect(0, 0, 256, 32)

    // 2. 绘制流动绿色箭头
    const drawArrow = (xOffset: number) => {
      targetCtx.beginPath()
      targetCtx.moveTo(xOffset, 5)
      targetCtx.lineTo(xOffset + 24, 5)
      targetCtx.lineTo(xOffset + 42, 16)
      targetCtx.lineTo(xOffset + 24, 27)
      targetCtx.lineTo(xOffset, 27)
      targetCtx.lineTo(xOffset + 18, 16)
      targetCtx.closePath()

      const arrowGrad = targetCtx.createLinearGradient(xOffset, 0, xOffset + 42, 0)
      arrowGrad.addColorStop(0, 'rgba(0, 160, 60, 0.85)')
      arrowGrad.addColorStop(1, 'rgba(0, 255, 110, 0.98)')
      targetCtx.fillStyle = arrowGrad
      targetCtx.fill()

      targetCtx.strokeStyle = 'rgba(255, 255, 0, 0.95)'
      targetCtx.lineWidth = 1.8
      targetCtx.stroke()
    }

    const arrowSpacing = 128
    const shift = texture.offset % arrowSpacing
    drawArrow(-arrowSpacing + shift)
    drawArrow(shift)
    drawArrow(arrowSpacing + shift)

    texture.activeCanvas = texture.activeCanvas === 'A' ? 'B' : 'A'
  }

  // ── /map2 页面专用管网拓扑结构，彻底对齐设计图 ──
  const map2Pipelines: any[] = pipelines.map((pipe: any) => {
    // 将八里湖泵站 ➔ 鹤问湖二期污水厂（pipe_bh_p1）设为流动发光管线，增加流动感
    if (pipe.id === 'pipe_bh_p1') {
      return {
        ...pipe,
        flowLinked: true,
        linkedStation: 'station_balihu',
        width: 3.0,
      }
    }
    return pipe
  })

  /**
   * 根据 pipelines 拓扑关系渲染全部发光管道
   */
  const renderPipelines = (Cesium: any) => {
    const facilityMap = new Map<string, FacilityConfig>()
    facilities.forEach(f => facilityMap.set(f.id, f))

    // 辅助获取坐标
    const getFacilityPos = (id: string) => {
      const f = facilityMap.get(id)
      if (!f) return null
      return { lon: f.lon, lat: f.lat }
    }

    map2Pipelines.forEach((pipe: any) => {
      const fromPos = getFacilityPos(pipe.from)
      const toPos = getFacilityPos(pipe.to)
      if (!fromPos || !toPos) return

      if (pipe.flowLinked) {
        // 流动流光管道，统一高空 15米，直接使用椭球绝对高度
        viewer.entities.add({
          name: `流动管道 ${pipe.from} -> ${pipe.to}`,
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights([
              fromPos.lon, fromPos.lat, 15,
              toPos.lon, toPos.lat, 15,
            ]),
            width: 16.0,
            material: new Cesium.ImageMaterialProperty({
              image: new Cesium.CallbackProperty(() => {
                const texture = pipeTextures[pipe.id]
                if (!texture) return document.createElement('canvas')
                return texture.activeCanvas === 'A' ? texture.canvasA : texture.canvasB
              }, false),
              transparent: true,
              repeat: new Cesium.Cartesian2(4.0, 1.0)
            })
          }
        })
      } else {
        // 静态发光辅助管道
        viewer.entities.add({
          name: `静态管线 ${pipe.from} -> ${pipe.to}`,
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights([
              fromPos.lon, fromPos.lat, 15,
              toPos.lon, toPos.lat, 15,
            ]),
            width: pipe.width * 2.5,
            material: new Cesium.PolylineGlowMaterialProperty({
              glowPower: 0.25,
              taperPower: 0.05,
              color: Cesium.Color.fromCssColorString(pipe.color).withAlpha(0.65),
            }),
          },
        })
      }
    })
  }

  /**
   * 启动管道流动粒子与 Canvas 刷新（带 20FPS 节流控制）
   */
  const setupFlowAnimation = (Cesium: any) => {
    const flowPipes = map2Pipelines.filter((p: any) => p.flowLinked)

    flowPipes.forEach((pipe: any) => {
      const station = pipe.linkedStation
      const isRunning = station ? (stationControls[station]?.isRunning ?? true) : true
      const flowRate = station ? (stationControls[station]?.targetFlowRate ?? 914) : 914
      updatePipeCanvas(pipe.id, isRunning, flowRate)
    })

    let lastTime = performance.now()
    let lastUpdateTime = 0
    const updateInterval = 50 // 20 FPS 节流，消除贴图频传卡顿

    const preUpdateListener = () => {
      const now = performance.now()
      const dt = (now - lastTime) / 1000
      lastTime = now

      flowPipes.forEach((pipe: any) => {
        const texture = pipeTextures[pipe.id]
        if (!texture) return

        const station = pipe.linkedStation
        const isRunning = station ? (stationControls[station]?.isRunning ?? true) : true
        const flowRate = station ? (stationControls[station]?.targetFlowRate ?? 914) : 914

        if (isRunning) {
          const speed = (flowRate / 1000.0) * 80.0
          texture.offset += dt * speed
        }
      })

      if (now - lastUpdateTime < updateInterval) {
        return
      }
      lastUpdateTime = now

      flowPipes.forEach((pipe: any) => {
        const texture = pipeTextures[pipe.id]
        if (!texture) return

        const station = pipe.linkedStation
        const isRunning = station ? (stationControls[station]?.isRunning ?? true) : true
        const flowRate = station ? (stationControls[station]?.targetFlowRate ?? 914) : 914

        updatePipeCanvas(pipe.id, isRunning, flowRate)
      })
    }

    viewer.scene.preUpdate.addEventListener(preUpdateListener)

    removeFlowListener = () => {
      if (viewer && viewer.scene && preUpdateListener) {
        viewer.scene.preUpdate.removeEventListener(preUpdateListener)
      }
    }
  }

  /**
   * 预加载所有需要用到的 3D 模型，反馈百分比进度，并缓存为 Blob URL
   */
  const preloadModels = async () => {
    // 预加载模型列表（包含污水厂、泵站模型及控制台水泵模型，共 6 个 GLB，总重约 261MB）
    const modelsToLoad = [
      { id: 'plant5', url: '/models/plant5.glb', size: 29980380 },
      { id: 'plant2', url: '/models/plant2.glb', size: 59904020 },
      { id: 'plant3', url: '/models/plant3.glb', size: 71452112 },
      { id: 'plant6', url: '/models/plant6.glb', size: 59374836 },
      { id: 'pump_station', url: '/models/pump_station.glb', size: 45580080 },
      { id: 'water_pump', url: '/models/water_pump.glb', size: 7068208 },
    ]

    // 检查缓存状态：如果已经全部缓存，则跳过下载直接完成
    const allCached = modelsToLoad.every(m => modelBlobUrls[m.url])
    if (allCached) {
      console.log('[Pre-load] All models already cached. Skipping download.')
      loadingProgress.value = 100
      return
    }

    loadingProgress.value = 0
    loadingText.value = '正在预载三维精细模型资源 (共 261MB)...'

    const totalBytes = modelsToLoad.reduce((acc, m) => acc + m.size, 0)
    const loadedBytesMap: Record<string, number> = {}
    modelsToLoad.forEach(m => {
      loadedBytesMap[m.id] = modelBlobUrls[m.url] ? m.size : 0
    })

    const downloadModel = (m: typeof modelsToLoad[0]): Promise<void> => {
      if (modelBlobUrls[m.url]) {
        return Promise.resolve()
      }

      return new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('GET', m.url)
        xhr.responseType = 'blob'

        xhr.onprogress = (event) => {
          let loaded = event.loaded
          if (!event.lengthComputable && loaded > m.size) {
            loaded = m.size
          }
          loadedBytesMap[m.id] = loaded

          // 重新计算总进度
          const totalLoaded = Object.values(loadedBytesMap).reduce((acc, val) => acc + val, 0)
          const percent = (totalLoaded / totalBytes) * 100
          loadingProgress.value = Math.min(99, percent)
          loadingText.value = `正在下载三维模型资源: ${Math.round(loadingProgress.value)}% (${(totalLoaded / 1024 / 1024).toFixed(1)}MB / 261.2MB)`
        }

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            const blob = xhr.response
            const blobUrl = URL.createObjectURL(blob)
            modelBlobUrls[m.url] = blobUrl
            loadedBytesMap[m.id] = m.size
            console.log(`[Pre-load] Loaded ${m.url} -> ${blobUrl}`)
            resolve()
          } else {
            reject(new Error(`Http status ${xhr.status} for ${m.url}`))
          }
        }

        xhr.onerror = () => {
          reject(new Error(`Network error for ${m.url}`))
        }

        xhr.send()
      })
    }

    try {
      await Promise.all(modelsToLoad.map(m => downloadModel(m)))
      loadingProgress.value = 100
      loadingText.value = '模型下载完成，正在解析并构建三维地球...'
    } catch (e) {
      console.warn('[Pre-load] 部分或全部模型预载失败，降级为流式加载:', e)
      loadingText.value = '网络较慢，降级为边下边播模式，正在加载地图...'
      loadingProgress.value = 100
    }
  }

  /**
   * 初始化三维场景与写实真彩底图
   */
  const init = async () => {
    try {
      // 1. 并行预加载所有 3D 模型
      await preloadModels()

      // 2. 异步导入并初始化 Cesium
      const mod: any = await import('cesium')
      CesiumLib = (window as any).Cesium || mod.default || mod

      // === Cesium Ion Token 配置 ===
      const cesiumToken = import.meta.env.VITE_CESIUM_TOKEN
      if (cesiumToken) {
        CesiumLib.Ion.defaultAccessToken = cesiumToken
      } else {
        console.warn('[Map2] VITE_CESIUM_TOKEN 未配置')
      }

      loadingText.value = '正在创建三维场景...'

      // === 初始化 Viewer 容器 ===
      const viewerOptions: any = {
        animation: false,
        timeline: false,
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        fullscreenButton: false,
        infoBox: false,
        selectionIndicator: false,
        creditContainer: document.createElement('div'),
        baseLayer: false,
        skyBox: false, // 禁用默认的白昼星空天空盒，防止倾斜视角露出白天蓝天
      }

      viewer = new CesiumLib.Viewer('cesiumContainer2', viewerOptions)
      viewerRef.value = viewer

      // 彻底关闭太阳与月亮的渲染，防止背景出现白昼地平线漏光或天空盒杂色
      if (viewer.scene.sun) {
        viewer.scene.sun.show = false
      }
      if (viewer.scene.moon) {
        viewer.scene.moon.show = false
      }

      // 限制高 DPI 屏幕的分辨率倍率最高为 1.5，避免高分屏下的渲染面积雪崩
      viewer.resolutionScale = Math.min(window.devicePixelRatio, 1.5)
      
      // 关闭阴影映射，避免模型表面产生斑驳阴暗的阴影
      viewer.shadows = false
      
      // === 配置光源与环境光，使三维模型初始渲染更加明亮清晰 ===
      viewer.scene.light = new CesiumLib.DirectionalLight({
        direction: new CesiumLib.Cartesian3(0.5, 0.5, -1.5), // 斜向下照射的强定向光
        color: new CesiumLib.Color(2.5, 2.5, 2.5, 1.0)      // 将光的能量乘以2.5倍提亮
      })
      
      // 调整基于图像的光照 (IBL)
      if (viewer.scene.imageBasedLighting) {
        viewer.scene.imageBasedLighting.ambientColor = new CesiumLib.Color(0.85, 0.85, 0.85, 1.0)
        viewer.scene.imageBasedLighting.luminanceAtZenith = 2.5
      }

      viewer.scene.globe.depthTestAgainstTerrain = true

      // === 加载 ArcGIS 卫星瓦片，配置为高亮度、高饱和度真彩写实风格 ===
      const arcgisProvider = new CesiumLib.UrlTemplateImageryProvider({
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        maximumLevel: 19,
      })
      const baseLayer = viewer.imageryLayers.addImageryProvider(arcgisProvider)
      baseLayer.alpha = 1.0        // 完全不透明，显现真实彩色卫星底图
      baseLayer.brightness = 1.3   // 调亮
      baseLayer.saturation = 1.15  // 提升饱和度，使草木更绿、水体真实黄褐呈现
      baseLayer.contrast = 1.1     // 适度对比度

      // === 加载 CartoDB 暗色风格文字标注层 ===
      try {
        const labelsProvider = new CesiumLib.UrlTemplateImageryProvider({
          url: 'https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png',
          subdomains: ['a', 'b', 'c', 'd'],
          maximumLevel: 20,
        })
        const labelLayer = viewer.imageryLayers.addImageryProvider(labelsProvider)
        labelLayer.brightness = 1.6
      } catch (e) {
        console.warn('[Map2] 标注图层加载失败:', e)
      }

      // === 配置三维场景天空与雾化效果，与明亮底图自然融合 ===
      viewer.scene.backgroundColor = new CesiumLib.Color(0.015, 0.05, 0.16, 1.0)
      viewer.scene.fog.enabled = true
      viewer.scene.fog.density = 0.00015
      viewer.scene.fog.minimumBrightness = 0.18
      viewer.scene.skyAtmosphere.show = true
      viewer.scene.skyAtmosphere.hueShift = -0.01          // 恢复自然偏色
      viewer.scene.skyAtmosphere.saturationShift = 0.05
      viewer.scene.skyAtmosphere.brightnessShift = 0.0
      viewer.scene.globe.showGroundAtmosphere = true
      viewer.scene.globe.atmosphereHueShift = -0.01        // 恢复自然偏色
      viewer.scene.globe.atmosphereSaturationShift = 0.05
      viewer.scene.globe.atmosphereBrightnessShift = 0.0
      viewer.scene.globe.baseColor = new CesiumLib.Color(0.015, 0.05, 0.16, 1.0)

      // === 后台非阻塞加载真实 3D 建筑物，确保数字底座地球及厂区模型秒开 ===
      fetchAndRenderRealBuildings(CesiumLib, viewer)

      loadingText.value = '正在加载设施与泵站模型...'

      // === 导入并部署 3D 精细污水厂与精细泵站模型 ===
      loadSewagePlantModels(CesiumLib, viewer)

      // === 导入管线拓扑连线 ===
      renderPipelines(CesiumLib)

      // === 启动管网流光动画控制 ===
      setupFlowAnimation(CesiumLib)

      loadingText.value = '正在加载行政边界...'

      // === 仅加载九江市本地行政边界，废弃大范围江西省边界加载，减免多余折线顶点贴地计算负担 ===

      CesiumLib.GeoJsonDataSource.load('/city/360400.json', {
        stroke: new CesiumLib.Color(0.0, 0.9, 1.0, 0.85),
        strokeWidth: 3.5,
        fill: new CesiumLib.Color(0.03, 0.30, 0.6, 0.12),
        clampToGround: true,
      }).then((cityData: any) => {
        if (viewer && !viewer.isDestroyed()) {
          viewer.dataSources.add(cityData)
        }
      }).catch((e: any) => {
        console.warn('[Map2] 九江市边界加载失败:', e)
      })

      viewer.camera.flyTo({
        destination: CesiumLib.Cartesian3.fromDegrees(FACTORY_LON + 0.003, FACTORY_LAT - 0.012, 850),
        orientation: {
          heading: CesiumLib.Math.toRadians(0),
          pitch: CesiumLib.Math.toRadians(-22),
          roll: 0,
        },
        duration: 2.5,
      })

      setupClickHandler(CesiumLib)
    } catch (error) {
      console.error('[Map2] 三维数字底座初始化发生致命异常:', error)
      loadingText.value = '三维地球底座加载异常，请在控制台查看报错'
    } finally {
      loading.value = false
    }
  }

  /**
   * 统一应用高亮效果
   * @param entity Cesium 实体对象
   * @param colorStyle 高亮样式：'click'（金黄） | 'hover'（青蓝科技感高亮）
   */
  const applyHighlight = (entity: any, colorStyle: 'click' | 'hover') => {
    if (!CesiumLib) return
    const isPlantModel = entity.properties && entity.properties.isSewagePlantModel ? entity.properties.isSewagePlantModel.getValue() : false
    const highlightColor = colorStyle === 'click' ? '#ffd54a' : '#00f0ff'
    
    if (isPlantModel) {
      if (entity.model) {
        entity.model.color = CesiumLib.Color.fromCssColorString(highlightColor).withAlpha(colorStyle === 'click' ? 0.7 : 0.5)
        entity.model.colorBlendMode = CesiumLib.ColorBlendMode.MIX
        entity.model.colorBlendAmount = colorStyle === 'click' ? 0.7 : 0.5
      }
    } else {
      if (entity.polygon) {
        const alpha = colorStyle === 'click' ? 0.95 : 0.85
        entity.polygon.material = CesiumLib.Color.fromCssColorString(highlightColor).withAlpha(alpha)
        entity.polygon.outline = true // 动态开启高亮边框，节约平时的渲染性能开销
        entity.polygon.outlineColor = CesiumLib.Color.fromCssColorString(colorStyle === 'click' ? '#ffffff' : '#00f0ff').withAlpha(0.95)
      }
    }
  }

  /**
   * 统一恢复实体的原始贴图材质与底色
   * @param entity Cesium 实体对象
   */
  const applyRestore = (entity: any) => {
    if (!CesiumLib) return
    const isPlantModel = entity.properties && entity.properties.isSewagePlantModel ? entity.properties.isSewagePlantModel.getValue() : false
    
    if (isPlantModel) {
      if (entity.model) {
        entity.model.color = CesiumLib.Color.WHITE
        entity.model.colorBlendMode = CesiumLib.ColorBlendMode.HIGHLIGHT
        entity.model.colorBlendAmount = undefined
      }
    } else {
      if (entity.polygon && entity.properties && entity.properties.baseColorHex) {
        const prevColor = entity.properties.baseColorHex.getValue()
        entity.polygon.material = CesiumLib.Color.fromCssColorString(prevColor).withAlpha(0.45) // 与初始半透明状态对齐
        entity.polygon.outline = false // 动态关闭普通状态下的边框，释放 Draw Call 压力
        entity.polygon.outlineColor = CesiumLib.Color.fromCssColorString(prevColor).withAlpha(0.85)
      }
    }
  }

  /**
   * 注册屏幕空间事件处理器，捕获点击并动态变换 Entity 材质高亮
   * @param Cesium Cesium 命名空间对象
   */
  const setupClickHandler = (Cesium: any) => {
    clickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas)
    let lastActiveTime = 0
    const hoverThrottleInterval = 100 // 100ms 硬件节流，限制每秒最多 pick 10 次

    // 1. 鼠标左键点击事件控制
    clickHandler.setInputAction((click: any) => {
      const picked = viewer.scene.pick(click.position)

      if (picked && picked.id && picked.id instanceof Cesium.Entity && picked.id.properties) {
        const entity = picked.id
        const isReal = entity.properties.isRealBuilding
        const isPlantModel = entity.properties.isSewagePlantModel

        if (isReal || isPlantModel) {
          const id = entity.properties.id.getValue()
          const name = entity.properties.name.getValue()
          const height = entity.properties.height ? entity.properties.height.getValue() : 35

          // 若重复点击当前已高亮的实体，则取消高亮并恢复原貌
          if (highlightedBuildingId.value === id) {
            applyRestore(entity)
            selectedPlantModelUrl.value = null
            highlightedBuildingId.value = null
            highlightedBuildingName.value = ''
            highlightedBuildingHeight.value = 0
            selectedEntity = null
            // 关闭底部 SCADA 交互面板
            isScadaDrawerOpen.value = false
          } else {
            // 若之前存在选中的实体，先恢复旧选中实体的原貌
            if (selectedEntity) {
              applyRestore(selectedEntity)
            }

            // 将新选中的实体置为高亮金黄色
            applyHighlight(entity, 'click')

            // 触发右侧面板全息自转模型载入，记录对应的模型静态资源 URL
            if (isPlantModel) {
              selectedPlantModelUrl.value = entity.properties.modelUrl ? entity.properties.modelUrl.getValue() : null
              // 绑定激活场站 ID 并开启底部的 SCADA 控制面板
              activeStationId.value = id
              isScadaDrawerOpen.value = true
            } else {
              selectedPlantModelUrl.value = null
              // 点击普通建筑要素时，关闭 SCADA 交互面板
              isScadaDrawerOpen.value = false
            }

            highlightedBuildingId.value = id
            highlightedBuildingName.value = name
            highlightedBuildingHeight.value = height
            selectedEntity = entity

            // 如果当前左键选中的正好是当前悬浮的，移出悬浮记录以免冲突
            if (hoveredEntity === entity) {
              hoveredEntity = null
            }
          }
          return
        }
      }

      // 若点击了没有建筑物或污水厂的空白区域，则清除当前的选中高亮
      if (selectedEntity) {
        applyRestore(selectedEntity)
        highlightedBuildingId.value = null
        highlightedBuildingName.value = ''
        highlightedBuildingHeight.value = 0
        selectedPlantModelUrl.value = null
        selectedEntity = null
        // 点击空白区域时关闭底部 SCADA 交互面板
        isScadaDrawerOpen.value = false
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK)

    // 2. 鼠标移动悬浮高亮效果控制 (Hover Highlight)
    clickHandler.setInputAction((movement: any) => {
      const now = Date.now()
      if (now - lastActiveTime < hoverThrottleInterval) {
        return // 节流拦截，防止鼠标拖动或高速移动时阻塞 GPU 管道
      }
      lastActiveTime = now

      const picked = viewer.scene.pick(movement.endPosition)

      if (picked && picked.id && picked.id instanceof Cesium.Entity && picked.id.properties) {
        const entity = picked.id
        const isReal = entity.properties.isRealBuilding
        const isPlantModel = entity.properties.isSewagePlantModel

        if (isReal || isPlantModel) {
          // 修改鼠标光标为小手形状
          viewer.scene.canvas.style.cursor = 'pointer'

          // 若鼠标划入的是一个新实体
          if (hoveredEntity !== entity) {
            // 恢复上一个悬停实体的默认外观（若它未被点击选中）
            if (hoveredEntity && hoveredEntity !== selectedEntity) {
              applyRestore(hoveredEntity)
            }

            hoveredEntity = entity

            // 只要悬停实体不是被左键点击选中的实体，就添加淡蓝色科技感悬停高亮
            if (hoveredEntity !== selectedEntity) {
              applyHighlight(hoveredEntity, 'hover')
            }
          }
          return
        }
      }

      // 若鼠标从实体移出到空白区域，恢复默认光标手势，并还原悬浮实体颜色
      viewer.scene.canvas.style.cursor = 'default'
      if (hoveredEntity) {
        if (hoveredEntity !== selectedEntity) {
          applyRestore(hoveredEntity)
        }
        hoveredEntity = null
      }
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE)
  }

  /**
   * 暴露给外部组件：手动清除高亮
   */
  const clearHighlight = () => {
    if (selectedEntity) {
      applyRestore(selectedEntity)
    }
    if (hoveredEntity) {
      applyRestore(hoveredEntity)
      hoveredEntity = null
    }

    highlightedBuildingId.value = null
    highlightedBuildingName.value = ''
    highlightedBuildingHeight.value = 0
    selectedPlantModelUrl.value = null
    selectedEntity = null
    // 关闭底部 SCADA 交互面板
    isScadaDrawerOpen.value = false
  }

  /**
   * 暴露给外部组件：复位视角
   */
  const flyToHome = () => {
    if (!viewer || !CesiumLib) return
    viewer.camera.flyTo({
      destination: CesiumLib.Cartesian3.fromDegrees(FACTORY_LON + 0.003, FACTORY_LAT - 0.012, 850),
      orientation: {
        heading: CesiumLib.Math.toRadians(0),
        pitch: CesiumLib.Math.toRadians(-22),
        roll: 0,
      },
      duration: 1.5,
    })
  }

  onMounted(() => {
    init()
  })

  onUnmounted(() => {
    if (removeFlowListener) {
      try { removeFlowListener() } catch (e) { /* noop */ }
      removeFlowListener = null
    }
    if (clickHandler) {
      try { clickHandler.destroy() } catch (e) { /* noop */ }
      clickHandler = null
    }
    if (viewer) {
      try { viewer.destroy() } catch (e) { /* noop */ }
      viewer = null
    }
    hoveredEntity = null
    selectedEntity = null
  })

  return {
    loading,
    loadingText,
    loadingProgress,
    viewer: viewerRef,
    highlightedBuildingId,
    highlightedBuildingName,
    highlightedBuildingHeight,
    selectedPlantModelUrl, // 暴露给 Vue 页面
    clearHighlight,
    flyToHome,
  }
}
