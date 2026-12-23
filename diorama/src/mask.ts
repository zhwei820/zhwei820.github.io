import * as THREE from 'three'
import { type IslandShape, toMaskUnit, WORLD_SIZE } from './island'
import { noise2, smoothstep } from './random'

const SIZE = 512
const TEXELS = SIZE * SIZE
/** 每帧向目标靠近的比例：让草长出来、水漫开，而不是瞬间切换。 */
const EASE = 0.13

export type Ground = 'grass' | 'path' | 'water' | 'clear'

export interface Stamp {
  x: number
  z: number
  radius: number
  /** 仅 grass 使用，0..1 */
  length?: number
}

/**
 * 地表遮罩。通道：R 草长、G 小路、B 水、A 到岛边的距离（/4）。
 * target 是逻辑状态（撤销、存档都用它），texture 是缓动后的显示状态。
 */
export class GroundMask {
  readonly texture: THREE.DataTexture
  private target = new Uint8Array(TEXELS * 4)
  private shown = new Uint8Array(TEXELS * 4)
  private settling = false

  constructor() {
    this.texture = new THREE.DataTexture(this.shown, SIZE, SIZE, THREE.RGBAFormat)
    this.texture.minFilter = THREE.LinearFilter
    this.texture.magFilter = THREE.LinearFilter
  }

  /** 按岛形重置：全岛指定草长（0..1），无路无水。 */
  reset(shape: IslandShape, grassLength: number) {
    for (let i = 0; i < TEXELS; i++) {
      this.target[i * 4] = grassLength * 255
      this.target[i * 4 + 1] = 0
      this.target[i * 4 + 2] = 0
    }
    this.bakeEdges(shape)
    this.showImmediately()
  }

  snapshot() {
    return this.target.slice()
  }

  restore(data: Uint8Array, shape: IslandShape) {
    if (data.length !== this.target.length) {
      throw new Error(`地表存档长度不符：预期 ${this.target.length}，实际 ${data.length}`)
    }
    this.target.set(data)
    this.bakeEdges(shape)
    this.settling = true
  }

  showImmediately() {
    this.shown.set(this.target)
    this.settling = false
    this.texture.needsUpdate = true
  }

  paint(ground: Ground, stamp: Stamp) {
    const reach = stamp.radius * 1.3
    const [x0, x1] = this.texelRange(stamp.x, reach)
    const [z0, z1] = this.texelRange(stamp.z, reach)
    for (let row = z0; row <= z1; row++) {
      for (let col = x0; col <= x1; col++) {
        const x = ((col + 0.5) / SIZE - 0.5) * WORLD_SIZE
        const z = ((row + 0.5) / SIZE - 0.5) * WORLD_SIZE
        const wobble = 0.82 + noise2(x * 1.7, z * 1.7) * 0.36
        const distance = Math.hypot(x - stamp.x, z - stamp.z) / (stamp.radius * wobble)
        const strength = 1 - smoothstep(0.7, 1.12, distance)
        if (strength > 0) this.blendTexel((row * SIZE + col) * 4, ground, strength, stamp.length)
      }
    }
    this.settling = true
  }

  groundAt(x: number, z: number): 'grass' | 'path' | 'water' {
    const col = Math.min(SIZE - 1, Math.floor(toMaskUnit(x) * SIZE))
    const row = Math.min(SIZE - 1, Math.floor(toMaskUnit(z) * SIZE))
    const i = (row * SIZE + col) * 4
    if (this.target[i + 2] > 110) return 'water'
    return this.target[i + 1] > 110 ? 'path' : 'grass'
  }

  /** 推进显示状态，返回本帧是否有变化。 */
  update() {
    if (!this.settling) return false
    const { target, shown } = this
    let changed = false
    for (let i = 0; i < target.length; i++) {
      const diff = target[i] - shown[i]
      if (diff === 0) continue
      shown[i] += diff > 0 ? Math.ceil(diff * EASE) : Math.floor(diff * EASE)
      changed = true
    }
    this.settling = changed
    if (changed) this.texture.needsUpdate = true
    return changed
  }

  private blendTexel(i: number, ground: Ground, strength: number, length = 0.5) {
    const { target } = this
    const raise = (c: number) => (target[i + c] = Math.max(target[i + c], strength * 255))
    const lower = (c: number) => (target[i + c] = Math.min(target[i + c], (1 - strength) * 255))
    if (ground === 'grass') target[i] += (length * 255 - target[i]) * strength
    if (ground === 'path') raise(1)
    else lower(1)
    if (ground === 'water') raise(2)
    else lower(2)
  }

  private bakeEdges(shape: IslandShape) {
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const x = ((col + 0.5) / SIZE - 0.5) * WORLD_SIZE
        const z = ((row + 0.5) / SIZE - 0.5) * WORLD_SIZE
        const i = (row * SIZE + col) * 4 + 3
        this.target[i] = Math.max(0, Math.min(255, (shape.edgeDistance(x, z) / 4) * 255))
      }
    }
  }

  private texelRange(center: number, reach: number): [number, number] {
    const from = Math.floor(toMaskUnit(center - reach) * SIZE)
    const to = Math.ceil(toMaskUnit(center + reach) * SIZE)
    return [Math.max(0, from), Math.min(SIZE - 1, to)]
  }
}
