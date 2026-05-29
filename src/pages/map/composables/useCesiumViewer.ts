import { ref, shallowRef, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useMapData } from './useMapData'
import type { FacilityConfig, PipelineConfig, WaterBodyConfig } from './useMapData'

/**
 * @fileoverview Cesium 3D 全景数字孪生场景控制 Composable
 *
 * 功能特性：
 * - 渲染完整污水处理体系：污水厂、泵站、阀门井、调蓄池、截流设施等 25+ 个节点
 * - 渲染 30+ 条发光管线连接，带流动粒子动画
 * - 渲染 6 条河流/湖泊水体多边形
 * - 所有设施支持点击交互，弹出 SCADA 控制面板
 * - 动态高亮选定设施的脉冲光圈
 * - 相机自动飞行聚焦
 *
 * 遵循 Google 编程规范，代码自带详细中文注释。
 */

export function useCesiumViewer() {
  const router = useRouter()
  const loading = ref(true)
  const loadingText = ref('正在初始化三维地图...')

  // 导入共享状态
  const {
    facilities,
    stationData,
    activeStationId,
    stationControls,
    isScadaDrawerOpen,
    revealedStationIds,
    pipelines,
    waterBodies,
    FACTORY_LON,
    FACTORY_LAT,
  } = useMapData()

  let viewer: any = null
  let clickHandler: any = null
  let CesiumLib: any = null  // 在 init() 中赋值，供 watch 等闭包使用
  const viewerRef = shallowRef<any>(null)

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
   * 绘制带 3D 柱面渐变质感与流向箭头的立体管道 Canvas 纹理
   * 采用双 Canvas 轮流切换策略，通过改变返回的 Canvas 引用，强制 WebGL 在 preUpdate 阶段更新材质纹理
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

    // 每一帧在当前未展示（非活动）的 Canvas 上绘制，随后进行切换，达到强制触发 WebGL 上载的目的
    const targetCtx = texture.activeCanvas === 'A' ? texture.ctxB : texture.ctxA
    targetCtx.clearRect(0, 0, 256, 32)

    // 1. 绘制具有 3D 柱面反光脊线质感（两边暗、中间高亮）的橙黄色管身背景
    const bgGrad = targetCtx.createLinearGradient(0, 0, 0, 32)
    bgGrad.addColorStop(0, 'rgba(255, 60, 0, 0.25)')
    bgGrad.addColorStop(0.3, 'rgba(255, 120, 0, 0.7)')
    bgGrad.addColorStop(0.5, 'rgba(255, 200, 0, 0.98)') // 顶部圆润脊线反光
    bgGrad.addColorStop(0.7, 'rgba(255, 120, 0, 0.7)')
    bgGrad.addColorStop(1, 'rgba(255, 60, 0, 0.25)')
    targetCtx.fillStyle = bgGrad
    targetCtx.fillRect(0, 0, 256, 32)

    // 2. 绘制高清晰、指向明确且流淌运行的绿色发光 V 形箭头
    const drawArrow = (xOffset: number) => {
      targetCtx.beginPath()
      targetCtx.moveTo(xOffset, 5)
      targetCtx.lineTo(xOffset + 24, 5)
      targetCtx.lineTo(xOffset + 42, 16) // 尖角位置
      targetCtx.lineTo(xOffset + 24, 27)
      targetCtx.lineTo(xOffset, 27)
      targetCtx.lineTo(xOffset + 18, 16) // V形尾部向内收缩
      targetCtx.closePath()

      // 箭身填充流动的绿色霓虹发光渐变
      const arrowGrad = targetCtx.createLinearGradient(xOffset, 0, xOffset + 42, 0)
      arrowGrad.addColorStop(0, 'rgba(0, 160, 60, 0.85)')
      arrowGrad.addColorStop(1, 'rgba(0, 255, 110, 0.98)')
      targetCtx.fillStyle = arrowGrad
      targetCtx.fill()

      // 亮黄色高亮霓虹边线，增强空间反差和流线清晰感
      targetCtx.strokeStyle = 'rgba(255, 255, 0, 0.95)'
      targetCtx.lineWidth = 1.8
      targetCtx.stroke()
    }

    // 重复铺设三个周期的箭头以形成无限滚动流淌效果
    const arrowSpacing = 128
    const shift = texture.offset % arrowSpacing
    drawArrow(-arrowSpacing + shift)
    drawArrow(shift)
    drawArrow(arrowSpacing + shift)

    // 绘制完成后，切换活动 Canvas 状态
    texture.activeCanvas = texture.activeCanvas === 'A' ? 'B' : 'A'
  }

  // ============================================================
  // 设施类型对应的视觉配置
  // ============================================================
  const facilityStyleMap: Record<string, {
    rectSize: number       // 矩形半径（经纬度偏移）
    labelFont: string      // 标注字体，已调整为清晰大字号以利于低空阅读
    labelColor: string     // 标注颜色
    pointSize?: number     // 如果使用点实体时的像素大小
    pointColor?: string    // 点实体颜色
  }> = {
    treatment_plant:  { rectSize: 0.0014, labelFont: 'bold 20px sans-serif', labelColor: '#00f0ff' },
    pump_station:     { rectSize: 0.0010, labelFont: 'bold 17px sans-serif', labelColor: '#00d4ff' },
    valve_well:       { rectSize: 0,      labelFont: '14px sans-serif',      labelColor: '#ff6e40', pointSize: 10, pointColor: '#ff4444' },
    gate_well:        { rectSize: 0,      labelFont: '14px sans-serif',      labelColor: '#69f0ae', pointSize: 10, pointColor: '#00ff88' },
    storage_tank:     { rectSize: 0.0008, labelFont: 'bold 15px sans-serif', labelColor: '#ab47bc' },
    interceptor:      { rectSize: 0,      labelFont: '14px sans-serif',      labelColor: '#fdd835', pointSize: 9,  pointColor: '#ffaa00' },
    integrated_pump:  { rectSize: 0.0008, labelFont: 'bold 15px sans-serif', labelColor: '#4fc3f7' },
    inspection_well:  { rectSize: 0,      labelFont: '12px sans-serif',      labelColor: '#90a4ae', pointSize: 7,  pointColor: '#78909c' },
    other:            { rectSize: 0,      labelFont: '12px sans-serif',      labelColor: '#b0bec5', pointSize: 8,  pointColor: '#78909c' },
  }

  /**
   * 主初始化方法 — 创建 Cesium Viewer 并渲染全部实体
   */
  const init = async () => {
    const mod: any = await import('cesium')
    CesiumLib = (window as any).Cesium || mod.default || mod

    // === Cesium Ion 认证 ===
    const cesiumToken = import.meta.env.VITE_CESIUM_TOKEN
    if (cesiumToken) {
      CesiumLib.Ion.defaultAccessToken = cesiumToken
    } else {
      console.warn('[Map] VITE_CESIUM_TOKEN 未配置')
    }

    loadingText.value = '正在创建三维场景...'

    // === 创建 Viewer ===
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
    }

    viewer = new CesiumLib.Viewer('cesiumContainer', viewerOptions)
    viewerRef.value = viewer

    // 限制高 DPI 屏幕的分辨率倍率最高为 1.5，避免高分屏下的渲染面积雪崩
    viewer.resolutionScale = Math.min(window.devicePixelRatio, 1.5)

    viewer.scene.globe.depthTestAgainstTerrain = true

    // === 废弃国外 Ion 地形加载服务，采用纯本地椭球体高帧数平原模式，消灭数据断流假死 ===

    // === 影像图层 ===
    const arcgisProvider = new CesiumLib.UrlTemplateImageryProvider({
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      maximumLevel: 19,
    })
    viewer.imageryLayers.addImageryProvider(arcgisProvider)

    // === 影像中文标注图层（免密钥、WGS84无偏移、高清晰） ===
    try {
      const labelsProvider = new CesiumLib.UrlTemplateImageryProvider({
        url: 'https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png',
        subdomains: ['a', 'b', 'c', 'd'],
        maximumLevel: 20,
      })
      viewer.imageryLayers.addImageryProvider(labelsProvider)
    } catch (e) {
      console.warn('[Map] 影像中文标注图层加载失败:', e)
    }

    // === 场景风格（深色科技风格） ===
    viewer.scene.backgroundColor = new CesiumLib.Color(0.04, 0.08, 0.16, 1.0)
    viewer.scene.verticalExaggeration = 1.2
    viewer.scene.fog.enabled = true
    viewer.scene.fog.density = 0.00015
    viewer.scene.skyAtmosphere.show = true
    viewer.scene.skyAtmosphere.hueShift = -0.01
    viewer.scene.skyAtmosphere.saturationShift = 0.05
    viewer.scene.globe.showGroundAtmosphere = true
    viewer.scene.globe.baseColor = new CesiumLib.Color(0.04, 0.10, 0.18, 1.0)

    // 影像图层调亮
    const layers = viewer.imageryLayers
    for (let i = 0; i < layers.length; i++) {
      layers.get(i).brightness = 1.3
      layers.get(i).saturation = 1.15
      layers.get(i).contrast = 1.1
    }

    // === 异步背景加载 OSM 3D 建筑 ===
    CesiumLib.createOsmBuildingsAsync().then((osmBuildingsTileset: any) => {
      if (viewer && !viewer.isDestroyed()) {
        osmBuildingsTileset.style = new CesiumLib.Cesium3DTileStyle({
          color: {
            conditions: [
              ["${feature['cesium#estimatedHeight']} >= 80", "color('rgba(100,200,255,0.7)')"],
              ["${feature['cesium#estimatedHeight']} >= 50", "color('rgba(80,190,250,0.6)')"],
              ["${feature['cesium#estimatedHeight']} >= 30", "color('rgba(60,180,245,0.55)')"],
              ["${feature['cesium#estimatedHeight']} >= 20", "color('rgba(50,170,240,0.5)')"],
              ["${feature['cesium#estimatedHeight']} >= 10", "color('rgba(40,160,235,0.45)')"],
              ["true", "color('rgba(30,150,230,0.4)')"],
            ],
          },
          show: true,
        })
        viewer.scene.primitives.add(osmBuildingsTileset)
      }
    }).catch((e: any) => {
      console.warn('[Map] OSM 建筑异步加载失败:', e)
    })

    // === 仅加载九江市本地行政边界，避免大范围省界线贴地重算造成的卡顿 ===

    CesiumLib.GeoJsonDataSource.load('/city/360400.json', {
      stroke: new CesiumLib.Color(0, 0.83, 1, 0.7),
      strokeWidth: 3,
      fill: new CesiumLib.Color(0, 0.5, 0.7, 0.15),
      clampToGround: true,
    }).then((cityData: any) => {
      if (viewer && !viewer.isDestroyed()) {
        viewer.dataSources.add(cityData)
      }
    }).catch((e: any) => {
      console.warn('[Map] 加载九江市边界失败:', e)
    })

    // ============================================================
    // === 渲染水体（河流/湖泊） ===
    // ============================================================
    loadingText.value = '正在渲染水体...'
    renderWaterBodies(CesiumLib)

    // ============================================================
    // === 渲染全部设施实体 ===
    // ============================================================
    loadingText.value = '正在部署设施...'
    renderFacilities(CesiumLib)

    // ============================================================
    // === 渲染管线连接 ===
    // ============================================================
    loadingText.value = '正在铺设管线...'
    renderPipelines(CesiumLib)

    // ============================================================
    // === 流动粒子动画 ===
    // ============================================================
    loadingText.value = '正在启动流动动画...'
    setupFlowAnimation(CesiumLib)

    // ============================================================
    // === 选定设施动态高亮光圈 ===
    // ============================================================
    setupHighlightEllipse(CesiumLib)

    // ============================================================
    // === 初始相机飞行定位（场站视角低空平视） ===
    // ============================================================
    viewer.camera.flyTo({
      destination: CesiumLib.Cartesian3.fromDegrees(FACTORY_LON + 0.002, FACTORY_LAT - 0.015, 950),
      orientation: {
        heading: CesiumLib.Math.toRadians(0),
        pitch: CesiumLib.Math.toRadians(-22),
        roll: 0,
      },
      duration: 3.0,
    })

    // ============================================================
    // === 点击事件拦截 ===
    // ============================================================
    setupClickHandler(CesiumLib)

    loading.value = false
  }

  // ============================================================
  // 渲染水体多边形
  // ============================================================
  const renderWaterBodies = (Cesium: any) => {
    waterBodies.forEach((wb: WaterBodyConfig) => {
      // 解析颜色
      const fillColor = parseCssRgba(Cesium, wb.color)
      const outlineColor = parseCssRgba(Cesium, wb.outlineColor)

      // 创建多边形实体（只填充，不在此渲染 outline 以免触发 Cesium 地形贴地大片区警告）
      viewer.entities.add({
        name: wb.name,
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(wb.coordinates),
          material: fillColor,
          height: 0,
        },
      })

      // 独立绘制闭合的边界轮廓线
      const boundaryCoordinates = [...wb.coordinates]
      if (boundaryCoordinates.length >= 2) {
        boundaryCoordinates.push(boundaryCoordinates[0], boundaryCoordinates[1])
      }
      viewer.entities.add({
        name: `${wb.name}_boundary_line`,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArray(boundaryCoordinates),
          width: wb.type === 'lake' ? 3.0 : 2.0,
          material: outlineColor,
        },
      })

      // 水体名称标注（居中位置）
      const centerLon = wb.coordinates.filter((_: number, i: number) => i % 2 === 0)
        .reduce((a: number, b: number) => a + b, 0) / (wb.coordinates.length / 2)
      const centerLat = wb.coordinates.filter((_: number, i: number) => i % 2 === 1)
        .reduce((a: number, b: number) => a + b, 0) / (wb.coordinates.length / 2)

      viewer.entities.add({
        name: `${wb.name}_label`,
        position: Cesium.Cartesian3.fromDegrees(centerLon, centerLat, 5),
        label: {
          text: wb.name,
          font: wb.type === 'river' ? 'bold 15px sans-serif' : 'bold 16px sans-serif',
          fillColor: Cesium.Color.fromCssColorString('#4dd0e1'),
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new Cesium.NearFarScalar(500, 1.2, 25000, 0.4),
        },
      })
    })
  }

  /**
   * 解析 CSS rgba() 字符串为 Cesium.Color
   */
  const parseCssRgba = (Cesium: any, cssColor: string): any => {
    const match = cssColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+),?\s*([\d.]*)\)/)
    if (match) {
      return new Cesium.Color(
        parseInt(match[1]) / 255,
        parseInt(match[2]) / 255,
        parseInt(match[3]) / 255,
        match[4] ? parseFloat(match[4]) : 1.0
      )
    }
    return Cesium.Color.fromCssColorString(cssColor)
  }

  // ============================================================
  // 渲染设施实体（根据类型使用不同样式）
  // ============================================================
  const renderFacilities = (Cesium: any) => {
    facilities.forEach((facility: FacilityConfig) => {
      const style = facilityStyleMap[facility.type] || facilityStyleMap['other']

      if (style.rectSize > 0) {
        // 根据设施类型设定高低错落的高耸立体底座高度，增强画面纵深与立体存在感
        let boxHeight = 45.0
        let isCylinder = false

        if (facility.type === 'treatment_plant') {
          boxHeight = 100.0
        } else if (facility.type === 'pump_station') {
          boxHeight = 70.0
        } else if (facility.type === 'storage_tank') {
          boxHeight = 55.0
          isCylinder = true // 调蓄池渲染为立体圆柱体
        } else if (facility.type === 'integrated_pump') {
          boxHeight = 45.0
        }

        // 将经纬度跨度换算为以米为单位的实际尺寸 (1度经纬度约为 111000 米)
        const sizeMeters = style.rectSize * 111000.0

        // 基础半透明填充材质与高亮科技蓝霓虹轮廓线颜色
        const baseColor = Cesium.Color.fromCssColorString(style.labelColor).withAlpha(0.18)
        const outlineColor = Cesium.Color.fromCssColorString(style.labelColor).withAlpha(0.85)

        // 顶面中心位置，作为实体基准坐标点
        const topPosition = Cesium.Cartesian3.fromDegrees(facility.lon, facility.lat, boxHeight)

        // 图标像素大小配置（大厂 72px，其余 54px）
        const iconSize = facility.type === 'treatment_plant' ? 72.0 : 54.0
        // 文字纵向偏移，保证悬浮于直立图标的正上方
        const labelYOffset = facility.type === 'treatment_plant' ? -85 : -65

        // 组装核心控制实体配置（含立体底座、顶面直立图标、顶面上方悬浮标注）
        const entityConfig: any = {
          name: facility.name,
          position: topPosition,
          // 直立的图标化建模 (Billboard)，垂直矗立于底座顶部，支持倾斜旋转视角直视
          billboard: {
            image: facility.icon,
            width: iconSize,
            height: iconSize,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scaleByDistance: new Cesium.NearFarScalar(500, 1.0, 15000, 0.45),
          },
          label: {
            text: facility.name,
            font: style.labelFont,
            fillColor: Cesium.Color.fromCssColorString(style.labelColor),
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 4.5, // 描边加粗，防背景融色，极大幅度增加对比度与清晰度
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            pixelOffset: new Cesium.Cartesian2(0, labelYOffset),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scaleByDistance: new Cesium.NearFarScalar(600, 1.2, 15000, 0.65), // 调优缩放系数，远处保留65%字号，近景放大1.2倍
          }
        }

        // 添加 3D 拉伸体底座
        if (isCylinder) {
          // 调蓄池：立体圆柱体
          entityConfig.ellipse = {
            semiMajorAxis: sizeMeters,
            semiMinorAxis: sizeMeters,
            height: 0,
            extrudedHeight: boxHeight,
            material: baseColor,
            outline: true,
            outlineColor: outlineColor,
            outlineWidth: 2.0,
          }
        } else {
          // 污水厂和泵站等：立体长方体
          entityConfig.polygon = {
            hierarchy: Cesium.Cartesian3.fromDegreesArray([
              facility.lon - style.rectSize, facility.lat - style.rectSize * 0.65,
              facility.lon + style.rectSize, facility.lat - style.rectSize * 0.65,
              facility.lon + style.rectSize, facility.lat + style.rectSize * 0.65,
              facility.lon - style.rectSize, facility.lat + style.rectSize * 0.65,
            ]),
            height: 0,
            extrudedHeight: boxHeight,
            material: baseColor,
            outline: true,
            outlineColor: outlineColor,
            outlineWidth: 2.0,
          }
        }

        viewer.entities.add(entityConfig)

        // ── 绘制 3D 棱线与边框线，以发光光索勾勒赛博朋克线框模型 ──
        if (isCylinder) {
          // 1. 圆柱体侧面：均匀绘制 4 条垂直全息棱线
          const dLon = style.rectSize
          const dLat = style.rectSize * 0.65
          const cylinderCorners = [
            [facility.lon + dLon, facility.lat],
            [facility.lon - dLon, facility.lat],
            [facility.lon, facility.lat + dLat],
            [facility.lon, facility.lat - dLat],
          ]
          cylinderCorners.forEach(([cLon, cLat]) => {
            viewer.entities.add({
              polyline: {
                positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                  cLon, cLat, 0,
                  cLon, cLat, boxHeight
                ]),
                width: 3.5,
                material: new Cesium.PolylineGlowMaterialProperty({
                  glowPower: 0.15,
                  color: Cesium.Color.fromCssColorString(style.labelColor)
                }),
              }
            })
          })

          // 2. 顶面发光环圈
          viewer.entities.add({
            position: topPosition,
            ellipse: {
              semiMajorAxis: sizeMeters,
              semiMinorAxis: sizeMeters,
              height: boxHeight,
              fill: false,
              outline: true,
              outlineColor: outlineColor,
              outlineWidth: 3.5,
            }
          })
        } else {
          // 1. 矩形底座侧面：在 4 个拐角点，绘制从地面直上云端的 4 条垂直全息发光棱线
          const corners = [
            [facility.lon - style.rectSize, facility.lat - style.rectSize * 0.65],
            [facility.lon + style.rectSize, facility.lat - style.rectSize * 0.65],
            [facility.lon + style.rectSize, facility.lat + style.rectSize * 0.65],
            [facility.lon - style.rectSize, facility.lat + style.rectSize * 0.65],
          ]
          corners.forEach(([cLon, cLat]) => {
            viewer.entities.add({
              polyline: {
                positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                  cLon, cLat, 0,
                  cLon, cLat, boxHeight
                ]),
                width: 3.5,
                material: new Cesium.PolylineGlowMaterialProperty({
                  glowPower: 0.15,
                  color: Cesium.Color.fromCssColorString(style.labelColor)
                }),
              }
            })
          })

          // 2. 顶面闭合发光边框
          viewer.entities.add({
            polyline: {
              positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                corners[0][0], corners[0][1], boxHeight,
                corners[1][0], corners[1][1], boxHeight,
                corners[2][0], corners[2][1], boxHeight,
                corners[3][0], corners[3][1], boxHeight,
                corners[0][0], corners[0][1], boxHeight,
              ]),
              width: 3.5,
              material: new Cesium.PolylineGlowMaterialProperty({
                glowPower: 0.15,
                color: Cesium.Color.fromCssColorString(style.labelColor)
              }),
            }
          })
        }
      } else {
        // ── 使用点实体（阀门井、闸门井、截流设施等小型设施）──
        viewer.entities.add({
          name: facility.name,
          position: Cesium.Cartesian3.fromDegrees(facility.lon, facility.lat),
          point: {
            pixelSize: style.pointSize || 8,
            color: Cesium.Color.fromCssColorString(style.pointColor || '#78909c'),
            outlineColor: Cesium.Color.WHITE.withAlpha(0.6),
            outlineWidth: 2,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scaleByDistance: new Cesium.NearFarScalar(500, 1.5, 20000, 0.5),
          },
          label: {
            text: facility.name,
            font: style.labelFont,
            fillColor: Cesium.Color.fromCssColorString(style.labelColor),
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 4.0, // 描边加粗
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            pixelOffset: new Cesium.Cartesian2(0, -12),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scaleByDistance: new Cesium.NearFarScalar(500, 1.2, 12000, 0.6), // 调优缩放
          },
        })
      }
    })
  }

  // ============================================================
  // 渲染管线连接（发光 Polyline）
  // ============================================================
  const renderPipelines = (Cesium: any) => {
    /** 按设施 ID 快速查找坐标的映射 */
    const facilityMap = new Map<string, FacilityConfig>()
    facilities.forEach(f => facilityMap.set(f.id, f))

    pipelines.forEach((pipe: PipelineConfig) => {
      const fromFacility = facilityMap.get(pipe.from)
      const toFacility = facilityMap.get(pipe.to)
      if (!fromFacility || !toFacility) return

      if (pipe.flowLinked) {
        // ── 3D 立体流光法光管道（15米高空架设，宽 16px，管壁内带流动的“V”形箭头）──
        viewer.entities.add({
          name: `流动管道 ${fromFacility.name} -> ${toFacility.name}`,
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights([
              fromFacility.lon, fromFacility.lat, 15,
              toFacility.lon, toFacility.lat, 15,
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
        // ── 静态辅助发光管线（统一抬高到 15米，宽度拓宽 2.5 倍以呼应立体效果）──
        viewer.entities.add({
          name: `静态辅助管线 ${fromFacility.name} -> ${toFacility.name}`,
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights([
              fromFacility.lon, fromFacility.lat, 15,
              toFacility.lon, toFacility.lat, 15,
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

  // ============================================================
  // 流动粒子动画系统
  // ============================================================
  const setupFlowAnimation = (Cesium: any) => {
    // 仅为 flowLinked 的联动管道创建流动动画
    const flowPipes = pipelines.filter(p => p.flowLinked)

    // 初始化所有联动管道的 Canvas 动态纹理底图
    flowPipes.forEach(pipe => {
      const station = pipe.linkedStation
      const isRunning = station ? (stationControls[station]?.isRunning ?? true) : true
      const flowRate = station ? (stationControls[station]?.targetFlowRate ?? 914) : 914
      updatePipeCanvas(pipe.id, isRunning, flowRate)
    })

    let lastTime = performance.now()
    let lastUpdateTime = 0
    const updateInterval = 50 // 限制重绘和 WebGL 纹理上传速率为 20 FPS，极大减少渲染卡顿

    // ── 每帧在 preUpdate 阶段更新 Canvas 偏移值并完成绘制 ──
    const preUpdateListener = () => {
      const now = performance.now()
      const dt = (now - lastTime) / 1000
      lastTime = now

      // 无论是否重画 Canvas，每一帧都必须平稳累加运动偏移量 (offset)，保证流动动画没有跳变
      flowPipes.forEach(pipe => {
        const texture = pipeTextures[pipe.id]
        if (!texture) return

        const station = pipe.linkedStation
        const isRunning = station ? (stationControls[station]?.isRunning ?? true) : true
        const flowRate = station ? (stationControls[station]?.targetFlowRate ?? 914) : 914

        if (isRunning) {
          // 滚动速度与泵站实际监测的流量成正比，保证数字孪生互动真实度 (滚动像素值 dt * speed)
          const speed = (flowRate / 1000.0) * 80.0 // 每秒滚动约 80 像素
          texture.offset += dt * speed
        }
      })

      // 节流判断：如果未到达更新时间间隔，则跳过重绘和 WebGL 贴图上传，节省 CPU/GPU 开销
      if (now - lastUpdateTime < updateInterval) {
        return
      }
      lastUpdateTime = now

      flowPipes.forEach(pipe => {
        const texture = pipeTextures[pipe.id]
        if (!texture) return

        const station = pipe.linkedStation
        const isRunning = station ? (stationControls[station]?.isRunning ?? true) : true
        const flowRate = station ? (stationControls[station]?.targetFlowRate ?? 914) : 914

        // 仅在节流到达时进行重绘，触发 ImageMaterialProperty 的刷新
        updatePipeCanvas(pipe.id, isRunning, flowRate)
      })
    }

    viewer.scene.preUpdate.addEventListener(preUpdateListener)

    // 保存注销监听回调，防止组件卸载后内存泄露
    removeFlowListener = () => {
      if (viewer && viewer.scene && preUpdateListener) {
        viewer.scene.preUpdate.removeEventListener(preUpdateListener)
      }
    }
  }

  // ============================================================
  // 选定设施动态高亮光圈
  // ============================================================
  const setupHighlightEllipse = (Cesium: any) => {
    const startTime = Date.now()

    // 动态计算带呼吸透明度的颜色，避开销毁和构网几何顶点的性能大坑
    const breatheColorProperty = new Cesium.CallbackProperty(() => {
      const elapsed = (Date.now() - startTime) / 1000
      // 内部面透明度在 0.08 到 0.22 之间呼吸变化
      const alpha = 0.15 + 0.07 * Math.sin(elapsed * 4.0)
      return Cesium.Color.fromCssColorString('#00ffff').withAlpha(alpha)
    }, false)

    const breatheOutlineColorProperty = new Cesium.CallbackProperty(() => {
      const elapsed = (Date.now() - startTime) / 1000
      // 轮廓线透明度在 0.4 到 1.0 之间呼吸变化
      const alpha = 0.7 + 0.3 * Math.sin(elapsed * 4.0)
      return Cesium.Color.fromCssColorString('#00ffff').withAlpha(alpha)
    }, false)

    viewer.entities.add({
      name: '选定设施光圈',
      position: new Cesium.CallbackProperty(() => {
        const id = activeStationId.value
        const facility = facilities.find(f => f.id === id)
        if (facility) {
          return Cesium.Cartesian3.fromDegrees(facility.lon, facility.lat, 1)
        }
        return Cesium.Cartesian3.fromDegrees(FACTORY_LON, FACTORY_LAT, 0)
      }, false),
      ellipse: {
        semiMajorAxis: 150.0, // 固定半径大小，避免几何重建
        semiMinorAxis: 150.0, // 固定半径大小，避免几何重建
        material: new Cesium.ColorMaterialProperty(breatheColorProperty),
        outline: true,
        outlineColor: breatheOutlineColorProperty,
        outlineWidth: 3.0,
        height: 2,
        heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
      },
    })
  }

  // ============================================================
  // 点击事件拦截
  // ============================================================
  const setupClickHandler = (Cesium: any) => {
    console.log('[Map Click Handler] Registering ScreenSpaceEventHandler on canvas.');
    clickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas)
    clickHandler.setInputAction((click: any) => {
      console.log('[Map Click] Click captured at screen position:', click.position);
      // 使用 drillPick 代替 pick，可穿透粒子和高亮光圈，精准选中下方的设施实体
      const pickedObjects = viewer.scene.drillPick(click.position)
      console.log('[Map Click] Picked objects count under cursor:', pickedObjects ? pickedObjects.length : 0);
      
      if (Cesium.defined(pickedObjects) && pickedObjects.length > 0) {
        for (let i = 0; i < pickedObjects.length; i++) {
          const pickedObj = pickedObjects[i]
          const entity = pickedObj.id
          console.log(`[Map Click] Checking object [${i}]:`, pickedObj, 'Entity:', entity);
          
          if (entity) {
            // 兼容 entity 或者是原始 string ID 的情况
            const entityName = typeof entity === 'string' ? entity : (entity.name || entity.id)
            console.log(`[Map Click] Object [${i}] resolved name: "${entityName}"`);
            
            if (entityName) {
              // 查找匹配的设施
              const matchedFacility = facilities.find(f => f.name === entityName || f.id === entityName)
              if (matchedFacility) {
                console.log('[Map Click] Match found in facilities list:', matchedFacility.name, 'ID:', matchedFacility.id);
                activeStationId.value = matchedFacility.id
                isScadaDrawerOpen.value = true
                console.log('[Map Click] Set isScadaDrawerOpen = true, activeStationId =', activeStationId.value);
                
                // 点击场站实体时，如果其有数据卡片且尚未展示，则加入展示列表
                if (matchedFacility.showDataCard && !revealedStationIds.value.includes(matchedFacility.id)) {
                  revealedStationIds.value.push(matchedFacility.id)
                  console.log('[Map Click] Appended to revealedStationIds. Current list:', revealedStationIds.value);
                }
                break // 成功选中场站实体后，终止穿透查找
              }
              
              // 工厂建筑点击跳转
              if (entityName === '工厂建筑') {
                console.log('[Map Click] Matched "工厂建筑", routing to dashboard.');
                router.push('/pv/dashboard')
                break
              }
            }
          }
        }
      } else {
        console.log('[Map Click] No pickable objects under cursor.');
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK)
  }

  // ============================================================
  // 监听选定 ID 改变，自动飞行相机聚焦
  // ============================================================
  watch(activeStationId, (newId) => {
    if (!viewer || !CesiumLib) return
    const facility = facilities.find(f => f.id === newId)
    if (facility) {
      // 经过三角函数几何计算：朝向正北(0°)，倾角 -26° 下，高度为 600米 时，向南偏移 0.011 度刚好能让视点中心直射站点中心，杜绝镜头偏心
      viewer.camera.flyTo({
        destination: CesiumLib.Cartesian3.fromDegrees(facility.lon, facility.lat - 0.011, 600),
        orientation: {
          heading: CesiumLib.Math.toRadians(0),
          pitch: CesiumLib.Math.toRadians(-26),
          roll: 0,
        },
        duration: 2.0,
      })
    }
  })

  // 将初始化移入 onMounted 钩子中
  onMounted(() => {
    init()
  })

  onUnmounted(() => {
    if (removeFlowListener) {
      removeFlowListener()
      removeFlowListener = null
    }
    if (clickHandler) {
      clickHandler.destroy()
      clickHandler = null
    }
    if (viewer) {
      viewer.destroy()
      viewer = null
    }
  })

  return { loading, loadingText, viewer: viewerRef }
}
