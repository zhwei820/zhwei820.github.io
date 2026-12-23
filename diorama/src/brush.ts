import * as THREE from 'three'

type Point = { x: number; z: number }

export interface BrushHandlers {
  canPaint(): boolean
  isInside(point: Point): boolean
  /** 岛上任何一次左键按下，不论当前是否有工具。 */
  tap(point: Point): void
  begin(point: Point): void
  move(point: Point): void
  end(): void
}

/** 左键涂画与地面光标圈。旋转缩放归 OrbitControls，两者按鼠标键分工。 */
export class Brush {
  private readonly raycaster = new THREE.Raycaster()
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private readonly cursor = createCursor()
  private pointer: { x: number; y: number } | null = null
  private isDrawing = false

  constructor(
    private canvas: HTMLCanvasElement,
    private camera: THREE.Camera,
    scene: THREE.Scene,
    private handlers: BrushHandlers,
  ) {
    scene.add(this.cursor)
    canvas.addEventListener('pointerdown', (event) => this.handleDown(event))
    canvas.addEventListener('pointermove', (event) => this.handleMove(event))
    canvas.addEventListener('pointerup', () => this.finish())
    canvas.addEventListener('pointercancel', () => this.finish())
    canvas.addEventListener('pointerleave', () => { this.pointer = null })
    canvas.addEventListener('contextmenu', (event) => event.preventDefault())
  }

  /** 每帧更新光标圈（镜头动时它也要跟着投影）。 */
  update(radius: number) {
    const point = this.pointer && this.handlers.canPaint() ? this.pointOnGround(this.pointer) : null
    const isVisible = point !== null && (this.isDrawing || this.handlers.isInside(point))
    this.cursor.visible = isVisible
    this.canvas.classList.toggle('is-painting-ready', isVisible)
    if (!isVisible) return
    this.cursor.position.set(point.x, 0.12, point.z)
    this.cursor.children[0].scale.setScalar(radius)
  }

  private handleDown(event: PointerEvent) {
    if (event.button !== 0) return
    this.pointer = { x: event.clientX, y: event.clientY }
    const point = this.pointOnGround(this.pointer)
    if (!point || !this.handlers.isInside(point)) return
    this.handlers.tap(point)
    if (!this.handlers.canPaint()) return
    this.canvas.setPointerCapture(event.pointerId)
    this.isDrawing = true
    this.handlers.begin(point)
  }

  private handleMove(event: PointerEvent) {
    this.pointer = { x: event.clientX, y: event.clientY }
    if (!this.isDrawing) return
    const point = this.pointOnGround(this.pointer)
    if (point) this.handlers.move(point)
  }

  private finish() {
    if (!this.isDrawing) return
    this.isDrawing = false
    this.handlers.end()
  }

  private pointOnGround({ x, y }: { x: number; y: number }) {
    const box = this.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2)
    this.raycaster.setFromCamera(ndc, this.camera)
    return this.raycaster.ray.intersectPlane(this.plane, new THREE.Vector3())
  }
}

function createCursor() {
  const material = new THREE.LineBasicMaterial({ color: '#fffbe8', transparent: true, opacity: 0.85, depthTest: false })
  const circle = Array.from({ length: 73 }, (_, i) => {
    const angle = (i / 72) * Math.PI * 2
    return new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
  })
  const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(circle), material)
  const arm = 0.16
  const cross = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-arm, 0, 0), new THREE.Vector3(arm, 0, 0),
    new THREE.Vector3(0, 0, -arm), new THREE.Vector3(0, 0, arm),
  ]), material)
  const cursor = new THREE.Group()
  cursor.add(ring, cross)
  cursor.traverse((node) => { node.renderOrder = 10 })
  cursor.visible = false
  return cursor
}
