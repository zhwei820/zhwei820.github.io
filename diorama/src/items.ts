import * as THREE from 'three'
import { createRockGeometry, type RockPalette } from './geometry'
import { type IslandShape } from './island'
import { createPlantMaterial, createRockMaterial } from './materials'
import {
  createBushGeometry, createFlowerGeometry, createTreeGeometry, createTuftGeometry,
  FLOWER_COLORS, type TreeOptions,
} from './plants'

export type ItemKind = 'tree' | 'bush' | 'rock' | 'flower'

/** 不可变：撤销快照直接共享引用。 */
export interface Item {
  readonly id: number
  readonly kind: ItemKind
  readonly x: number
  readonly z: number
  readonly scale: number
  readonly rotation: number
  /** bush/rock 为形状编号；flower 为颜色编号；tree 不用 */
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
}

const GROW_SECONDS: Record<ItemKind, number> = { tree: 1.1, bush: 0.6, rock: 0.4, flower: 0.6 }

/** 占地半径（scale=1），用于橡皮命中与摆放间距。 */
export const FOOTPRINT: Record<ItemKind, number> = { tree: 0.35, bush: 0.6, rock: 0.75, flower: 0.12 }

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

  /** 整体替换（撤销、读档、换岛）；animateAt 有值时所有物件从该时刻重新长出。 */
  replaceAll(items: Item[], animateAt?: number) {
    this.items = new Map(items.map((item) => [item.id, item]))
    this.nextId = items.reduce((max, item) => Math.max(max, item.id), 0) + 1
    this.bornAt.clear()
    if (animateAt !== undefined) {
      items.forEach((item) => this.bornAt.set(item.id, animateAt + Math.hypot(item.x, item.z) * 0.06))
    }
    this.sync()
  }

  /** 推进生长动画，返回是否仍有物件在变化（调用方据此刷新阴影）。 */
  update(now: number) {
    if (!this.bornAt.size) return false
    this.pools.forEach((pool) => {
      if (pool.items.some((item) => this.bornAt.has(item.id))) this.writePool(pool, now)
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

  private applyTransform(target: THREE.Object3D, item: Item, now: number) {
    const sink = item.kind === 'rock' ? item.scale * 0.3 : 0
    target.position.set(item.x, this.getShape().heightAt(item.x, item.z) + sink, item.z)
    target.rotation.y = item.rotation
    target.scale.setScalar(item.scale * this.growthOf(item, now))
  }
}
