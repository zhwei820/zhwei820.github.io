import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

const FOV = 26
const THUMBNAIL = { width: 256, height: 160 }

/** 只压高光、不动暗部：内置曲线会把夜景的紫灰压成死蓝。 */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 over = max(color - 0.55, 0.0);
    return min(color, vec3(0.55)) + 0.45 * over / (over + 0.45);
  }`,
)

/** 渲染器、镜头与后期。 */
export class Stage {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 200)
  private readonly renderer: THREE.WebGLRenderer
  private readonly composer: EffectComposer
  private readonly controls: OrbitControls
  private pixelRatio = Math.min(window.devicePixelRatio, 2)
  /** 参数为距镜头 1 单位处每世界单位的像素数，点精灵据此换算大小 */
  onResize: (pixelScale: number) => void = () => {}

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
    this.renderer.toneMapping = THREE.CustomToneMapping
    this.renderer.shadowMap.enabled = true
    // 阴影只在物件或光变化时重算，静止画面省下两张 2048 的阴影图
    this.renderer.shadowMap.autoUpdate = false
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(this.renderer, target)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.55, 1.05))
    this.composer.addPass(new OutputPass())
    this.controls = this.createControls(canvas)
    window.addEventListener('resize', () => this.resize())
  }

  render(shadowsDirty: boolean, delta: number) {
    this.controls.update()
    if (shadowsDirty) this.renderer.shadowMap.needsUpdate = true
    this.composer.render(delta)
  }

  /** 世界列表用的缩略图。必须紧跟渲染同步读取，否则画布缓冲已被清空。 */
  captureThumbnail() {
    this.composer.render(0)
    const { canvas } = this
    const { width, height } = THUMBNAIL
    const thumbnail = document.createElement('canvas')
    Object.assign(thumbnail, THUMBNAIL)
    const scale = Math.min(canvas.width / width, canvas.height / height)
    const [w, h] = [width * scale, height * scale]
    thumbnail.getContext('2d')!
      .drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, width, height)
    return thumbnail.toDataURL('image/jpeg', 0.8)
  }

  reduceResolution() {
    this.pixelRatio = Math.max(1, this.pixelRatio * 0.75)
    this.resize()
  }

  resize() {
    const { innerWidth: width, innerHeight: height } = window
    this.camera.aspect = width / height
    this.camera.fov = FOV
    // 窄屏按宽度适配，否则岛的两侧会被裁掉
    if (this.camera.aspect < 1.5) {
      this.camera.fov = Math.min(70, (2 * 180 / Math.PI) * Math.atan(Math.tan((FOV * Math.PI) / 360) * (1.5 / this.camera.aspect)))
    }
    // 画面中心下移一点，给底部工具栏让位
    this.camera.setViewOffset(width, height, 0, height * 0.035, width, height)
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setSize(width, height, false)
    this.composer.setPixelRatio(this.pixelRatio)
    this.composer.setSize(width, height)
    this.onResize((height * this.pixelRatio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)))
  }

  private createControls(canvas: HTMLCanvasElement) {
    this.camera.position.set(0, 23, 29.5)
    const controls = new OrbitControls(this.camera, canvas)
    controls.target.set(0, 0.6, 0)
    controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.minDistance = 11
    controls.maxDistance = 52
    controls.minPolarAngle = 0.35
    controls.maxPolarAngle = 1.45
    controls.zoomSpeed = 0.7
    return controls
  }
}
