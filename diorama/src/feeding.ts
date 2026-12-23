import * as THREE from 'three'
import { createFoodGeometry, FOOD_NAMES } from './animals'
import { type IslandShape } from './island'
import { createRockMaterial } from './materials'
import { clamp } from './random'

/** 没有动物来吃，食物放这么久后消失。 */
const UNEATEN_SECONDS = 9
const POP_SECONDS = 1.4

export interface Food {
  readonly x: number
  readonly z: number
  mesh: THREE.Mesh
  born: number
  /** 最后一只动物吃完的时刻；还没有动物开吃时为 null */
  finishAt: number | null
  eaters: Map<number, THREE.Vector3>
  leaving?: number
}

interface Pop {
  sprite: THREE.Sprite
  from: THREE.Vector3
  born: number
}

/** 地上的食物，以及动物头顶冒出的爱心、感叹号。都是一次性的，不进存档。 */
export class Feeding {
  private foods: Food[] = []
  private pops: Pop[] = []
  private readonly geometries = FOOD_NAMES.map((_, i) => createFoodGeometry(i))
  private readonly material = createRockMaterial()
  private readonly heart = createSymbolMaterial('heart')
  private readonly alarm = createSymbolMaterial('alarm')

  constructor(private scene: THREE.Scene, private getShape: () => IslandShape) {}

  drop(x: number, z: number, kind: number, now: number): Food {
    const mesh = new THREE.Mesh(this.geometries[kind], this.material)
    mesh.castShadow = true
    mesh.rotation.y = Math.random() * Math.PI * 2
    mesh.position.set(x, this.getShape().heightAt(x, z), z)
    mesh.scale.setScalar(0.001)
    this.scene.add(mesh)
    const food: Food = { x, z, mesh, born: now, finishAt: null, eaters: new Map() }
    this.foods.push(food)
    return food
  }

  isGone(food: Food) {
    return !this.foods.includes(food) || food.leaving !== undefined
  }

  /** head 为动物头顶的世界坐标，吃完后在那里冒爱心。 */
  startEating(food: Food, animalId: number, head: THREE.Vector3, until: number) {
    food.eaters.set(animalId, head)
    food.finishAt = Math.max(food.finishAt ?? 0, until)
  }

  alarmAt(head: THREE.Vector3, now: number) {
    this.pop(this.alarm, head, now)
  }

  clear() {
    this.foods.forEach(({ mesh }) => this.scene.remove(mesh))
    this.pops.forEach(({ sprite }) => this.scene.remove(sprite))
    this.foods = []
    this.pops = []
  }

  /** 返回本帧是否有东西在变化（需要重算阴影）。 */
  update(now: number) {
    for (const food of this.foods) {
      const isDone = food.finishAt !== null ? now > food.finishAt : now - food.born > UNEATEN_SECONDS
      if (isDone && food.leaving === undefined) {
        food.leaving = now
        food.eaters.forEach((head) => this.pop(this.heart, head, now))
      }
      const grow = clamp((now - food.born) / 0.35, 0, 1)
      const shrink = food.leaving === undefined ? 1 : 1 - clamp((now - food.leaving) / 0.4, 0, 1)
      food.mesh.scale.setScalar(Math.max(0.001, grow * shrink))
    }
    const gone = this.foods.filter((food) => food.leaving !== undefined && now - food.leaving > 0.4)
    gone.forEach(({ mesh }) => this.scene.remove(mesh))
    this.foods = this.foods.filter((food) => !gone.includes(food))

    for (const pop of this.pops) {
      const t = (now - pop.born) / POP_SECONDS
      pop.sprite.position.copy(pop.from).setY(pop.from.y + 0.1 + t * 0.45)
      pop.sprite.material.opacity = 1 - clamp((t - 0.55) / 0.45, 0, 1)
      pop.sprite.scale.setScalar(0.26 * Math.min(1, t * 6))
    }
    const expired = this.pops.filter((pop) => now - pop.born > POP_SECONDS)
    expired.forEach(({ sprite }) => {
      this.scene.remove(sprite)
      sprite.material.dispose()
    })
    this.pops = this.pops.filter((pop) => !expired.includes(pop))
    return this.foods.length > 0
  }

  private pop(material: THREE.SpriteMaterial, head: THREE.Vector3, now: number) {
    const sprite = new THREE.Sprite(material.clone())
    sprite.position.copy(head)
    sprite.scale.setScalar(0.001)
    sprite.renderOrder = 5
    this.scene.add(sprite)
    this.pops.push({ sprite, from: head.clone(), born: now })
  }
}

function createSymbolMaterial(symbol: 'heart' | 'alarm') {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const g = canvas.getContext('2d')!
  g.lineWidth = 5
  g.strokeStyle = '#fffbe8'
  if (symbol === 'heart') {
    g.beginPath()
    g.moveTo(32, 54)
    g.bezierCurveTo(4, 36, 6, 10, 22, 10)
    g.bezierCurveTo(28, 10, 32, 15, 32, 20)
    g.bezierCurveTo(32, 15, 36, 10, 42, 10)
    g.bezierCurveTo(58, 10, 60, 36, 32, 54)
    g.closePath()
    g.fillStyle = '#ef5f7a'
    g.stroke()
    g.fill()
  } else {
    g.font = '900 58px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = 8
    g.strokeStyle = '#3a2440'
    g.fillStyle = '#ff9f2e'
    g.strokeText('!', 32, 34)
    g.fillText('!', 32, 34)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
}
