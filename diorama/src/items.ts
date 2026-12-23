import * as THREE from 'three'
import { ANIMAL_HOP, ANIMAL_NAMES, createAnimalGeometry } from './animals'
import { createRockGeometry, type RockPalette } from './geometry'
import { type IslandShape } from './island'
import { createPlantMaterial, createRockMaterial } from './materials'
import { clamp, lerp } from './random'
import {
  createBushGeometry, createFlowerGeometry, createTreeGeometry, createTuftGeometry,
  FLOWER_COLORS, type TreeOptions,
} from './plants'

export type ItemKind = 'tree' | 'bush' | 'rock' | 'flower' | 'animal'

/** 不可变：撤销快照直接共享引用。 */
export interface Item {
  readonly id: number
  readonly kind: ItemKind
  readonly x: number
  readonly z: number
  readonly scale: number
  readonly rotation: number
  /** bush/rock 为形状编号；flower 为颜色编号；animal 为 ANIMAL_NAMES 下标；tree 不用 */
  readonly variant: number
  readonly tree?: TreeOptions
}

const ROCK: RockPalette = { light: '#e4d3dc', dark: '#6d5c9c', moss: '#8fae48' }
const ROCK_VARIANTS = 7
export const ROUND_BUSHES = 4
export const VARIANTS: Record<Exclude<ItemKind, 'tree'>, number> = {
  bush: ROUND_BUSHES + 3,
  rock: ROCK_VARIANTS,
  flower: FLOWER_COLORS.length,
  animal: ANIMAL_NAMES.length,
}

const GROW_SECONDS: Record<ItemKind, number> = { tree: 1.1, bush: 0.6, rock: 0.4, flower: 0.6, animal: 0.5 }

/** 占地半径（scale=1），用于橡皮命中与摆放间距。 */
export const FOOTPRINT: Record<ItemKind, number> = { tree: 0.35, bush: 0.6, rock: 0.75, flower: 0.12, animal: 0.45 }

export type TripMode = 'flee' | 'walk'
type Point = { x: number; z: number }

interface Trip {
  from: Point
  to: Point
  start: number
  duration: number
  mode: TripMode
  heading: number
  /** 到达后朝向；不给就保持行进方向 */
  face?: number
}

/** 模型朝 +x，绕 y 转 θ 后朝 (cosθ, -sinθ)。 */
export const headingOf = (dx: number, dz: number) => Math.atan2(-dz, dx)

const easeOutBack = (t: number) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2)

class Pool {
  mesh: THREE.InstancedMesh
  items: Item[] = []

  constructor(private scene: THREE.Scene, private geometry: THREE.BufferGeometry, private material: THREE.Material) {
    this.mesh = this.allocate(64)
  }

  setItems(items: Item[]) {
    this.items = items
    if (items.length > this.mesh.instanceMatrix.count) {
      this.scene.remove(this.mesh)
      this.mesh.dispose()
      this.mesh = this.allocate(items.length * 2)
    }
    this.mesh.count = items.length
  }

  private allocate(capacity: number) {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity)
    mesh.castShadow = true
    mesh.receiveShadow = true
    // 包围球按实例矩阵缓存，而实例会不断增删；岛始终在画面里，直接关掉剔除
    mesh.frustumCulled = false
    this.scene.add(mesh)
    return mesh
  }
}

export class ItemLayer {
  private items = new Map<number, Item>()
  private pools = new Map<string, Pool>()
  /** 以 Item 引用为键：id 只在单个世界内唯一，换世界后会重号。 */
  private trees = new Map<Item, THREE.Mesh>()
  private bornAt = new Map<number, number>()
  private nextId = 1
  private trips = new Map<number, Trip>()
  private eatingUntil = new Map<number, number>()
  /** 动物走到目的地、位置已写回后调用。 */
  onArrive: (item: Item, mode: TripMode) => void = () => {}
  private readonly treeMaterial = createPlantMaterial(260)
  readonly bushMaterial = createPlantMaterial(14)
  private readonly helper = new THREE.Object3D()

  constructor(private scene: THREE.Scene, private getShape: () => IslandShape) {
    const flower = createPlantMaterial(2.2)
    const rock = createRockMaterial()
    for (let i = 0; i < VARIANTS.bush; i++) {
      const geometry = i < ROUND_BUSHES
        ? createBushGeometry(i + 11)
        : createTuftGeometry(i + 31, i === VARIANTS.bush - 1 ? 5 : 0)
      this.pools.set(`bush-${i}`, new Pool(scene, geometry, this.bushMaterial))
    }
    for (let i = 0; i < VARIANTS.rock; i++) {
      this.pools.set(`rock-${i}`, new Pool(scene, createRockGeometry(i * 7 + 3, ROCK), rock))
    }
    for (let i = 0; i < VARIANTS.flower; i++) {
      this.pools.set(`flower-${i}`, new Pool(scene, createFlowerGeometry(i, i + 51), flower))
    }
    const fur = createRockMaterial()
    for (let i = 0; i < VARIANTS.animal; i++) {
      this.pools.set(`animal-${i}`, new Pool(scene, createAnimalGeometry(i), fur))
    }
  }

  get all(): Item[] {
    return [...this.items.values()]
  }

  add(items: Omit<Item, 'id'>[], now: number) {
    for (const draft of items) {
      const item = { ...draft, id: this.nextId++ }
      this.items.set(item.id, item)
      this.bornAt.set(item.id, now)
    }
    this.sync()
  }

  /** 移除圆内物件，返回是否有命中。 */
  removeWithin(x: number, z: number, radius: number, kinds: ItemKind[]) {
    const hit = this.all.filter((item) =>
      kinds.includes(item.kind) &&
      Math.hypot(item.x - x, item.z - z) < radius + FOOTPRINT[item.kind] * item.scale * 0.5)
    hit.forEach((item) => this.items.delete(item.id))
    if (hit.length) this.sync()
    return hit.length > 0
  }

  hasNear(kind: ItemKind, x: number, z: number, distance: number) {
    return this.all.some((item) => item.kind === kind && Math.hypot(item.x - x, item.z - z) < distance)
  }

  animalsNear(x: number, z: number, radius: number, now: number) {
    return this.all.filter((item) => {
      if (item.kind !== 'animal') return false
      const p = this.positionOf(item, now)
      return Math.hypot(p.x - x, p.z - z) < radius
    })
  }

  /** 动物此刻所在位置（走在半路时取插值）。 */
  positionOf(item: Item, now: number): Point {
    const trip = this.trips.get(item.id)
    if (!trip) return { x: item.x, z: item.z }
    const t = clamp((now - trip.start) / trip.duration, 0, 1)
    const eased = trip.mode === 'flee' ? 1 - (1 - t) * (1 - t) : t * t * (3 - 2 * t)
    return { x: lerp(trip.from.x, trip.to.x, eased), z: lerp(trip.from.z, trip.to.z, eased) }
  }

  /** 从当前位置出发走向 to；会打断正在进行的行程和进食。 */
  send(item: Item, to: Point, mode: TripMode, speed: number, now: number, face?: number) {
    const from = this.positionOf(item, now)
    const distance = Math.hypot(to.x - from.x, to.z - from.z)
    this.eatingUntil.delete(item.id)
    this.trips.set(item.id, {
      from, to, start: now, mode, face,
      duration: Math.max(0.2, distance / speed),
      heading: distance > 0.01 ? headingOf(to.x - from.x, to.z - from.z) : item.rotation,
    })
  }

  eat(id: number, until: number) {
    this.eatingUntil.set(id, until)
  }

  /** 整体替换（撤销、读档、换岛）；animateAt 有值时所有物件从该时刻重新长出。 */
  replaceAll(items: Item[], animateAt?: number) {
    this.trips.clear()
    this.eatingUntil.clear()
    this.items = new Map(items.map((item) => [item.id, item]))
    this.nextId = items.reduce((max, item) => Math.max(max, item.id), 0) + 1
    this.bornAt.clear()
    if (animateAt !== undefined) {
      items.forEach((item) => this.bornAt.set(item.id, animateAt + Math.hypot(item.x, item.z) * 0.06))
    }
    this.sync()
  }

  /** 推进生长与动物动画，返回阴影是否需要重算。原地蹦跳幅度小，不算在内。 */
  update(now: number) {
    const isWalking = this.trips.size > 0
    this.pools.forEach((pool, key) => {
      if (key.startsWith('animal-') && pool.items.length) this.writePool(pool, now)
    })
    this.finishTrips(now)
    if (!this.bornAt.size) return isWalking
    this.pools.forEach((pool, key) => {
      if (!key.startsWith('animal-') && pool.items.some((item) => this.bornAt.has(item.id))) this.writePool(pool, now)
    })
    this.trees.forEach((mesh, item) => {
      if (this.bornAt.has(item.id)) this.applyTransform(mesh, item, now)
    })
    this.bornAt.forEach((born, id) => {
      const item = this.items.get(id)
      if (!item || now - born > GROW_SECONDS[item.kind]) this.bornAt.delete(id)
    })
    return true
  }

  private finishTrips(now: number) {
    const arrived: [Item, TripMode][] = []
    this.trips.forEach((trip, id) => {
      if (now < trip.start + trip.duration) return
      this.trips.delete(id)
      const item = this.items.get(id)
      if (!item) return
      const moved = { ...item, x: trip.to.x, z: trip.to.z, rotation: trip.face ?? trip.heading }
      this.items.set(id, moved)
      arrived.push([moved, trip.mode])
    })
    this.eatingUntil.forEach((until, id) => { if (now > until) this.eatingUntil.delete(id) })
    if (!arrived.length) return
    this.sync()
    arrived.forEach(([item, mode]) => this.onArrive(item, mode))
  }

  private sync() {
    const groups = new Map<string, Item[]>()
    for (const item of this.items.values()) {
      if (item.kind === 'tree') continue
      const key = `${item.kind}-${item.variant}`
      groups.set(key, [...(groups.get(key) ?? []), item])
    }
    const now = performance.now() / 1000
    this.pools.forEach((pool, key) => {
      pool.setItems(groups.get(key) ?? [])
      this.writePool(pool, now)
    })
    this.syncTrees(now)
  }

  private syncTrees(now: number) {
    this.trees.forEach((mesh, item) => {
      if (this.items.get(item.id) === item) return
      this.scene.remove(mesh)
      mesh.geometry.dispose()
      this.trees.delete(item)
    })
    for (const item of this.items.values()) {
      if (!item.tree || this.trees.has(item)) continue
      const mesh = new THREE.Mesh(createTreeGeometry(item.tree), this.treeMaterial)
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.trees.set(item, mesh)
      this.scene.add(mesh)
      this.applyTransform(mesh, item, now)
    }
  }

  private growthOf(item: Item, now: number) {
    const born = this.bornAt.get(item.id)
    if (born === undefined) return 1
    const t = Math.min(1, Math.max(0, (now - born) / GROW_SECONDS[item.kind]))
    return Math.max(0.001, easeOutBack(t))
  }

  private writePool(pool: Pool, now: number) {
    pool.items.forEach((item, i) => {
      this.applyTransform(this.helper, item, now)
      this.helper.updateMatrix()
      pool.mesh.setMatrixAt(i, this.helper.matrix)
    })
    pool.mesh.instanceMatrix.needsUpdate = true
  }

  /** 赶路时连蹦带跳；闲着时按各自节奏隔几秒蹦一下。 */
  private hopOf(item: Item, now: number) {
    const height = ANIMAL_HOP[item.variant] * item.scale
    const trip = this.trips.get(item.id)
    if (trip) {
      const stride = trip.mode === 'flee' ? 0.26 : 0.42
      return Math.abs(Math.sin(((now - trip.start) / stride) * Math.PI)) * Math.max(height * 1.3, 0.02 * item.scale)
    }
    if (this.eatingUntil.has(item.id)) return 0
    const period = 2.6 + ((item.id * 0.618) % 1) * 3
    const t = (now + item.id * 1.7) % period
    const air = 0.36
    return t < air ? Math.sin((t / air) * Math.PI) * height : 0
  }

  /** 进食时整个身子往前点头。 */
  private peckOf(item: Item, now: number) {
    if (!this.eatingUntil.has(item.id)) return 0
    return -0.32 * Math.pow(Math.sin(now * 7 + item.id), 2)
  }

  private applyTransform(target: THREE.Object3D, item: Item, now: number) {
    const sink = item.kind === 'rock' ? item.scale * 0.3 : 0
    const { x, z } = item.kind === 'animal' ? this.positionOf(item, now) : item
    const hop = item.kind === 'animal' ? this.hopOf(item, now) : 0
    target.position.set(x, this.getShape().heightAt(x, z) + sink + hop, z)
    target.rotation.y = this.trips.get(item.id)?.heading ?? item.rotation
    target.rotation.z = item.kind === 'animal' ? this.peckOf(item, now) : 0
    target.scale.setScalar(item.scale * this.growthOf(item, now))
  }
}
