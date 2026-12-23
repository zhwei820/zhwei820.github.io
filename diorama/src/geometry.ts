import * as THREE from 'three'
import { clamp, createRandom, lerp, noise2, type Random } from './random'

const V = THREE.Vector3
type Vec = THREE.Vector3

export class GeometryBuilder {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []

  vertex(p: Vec, n: Vec, c: THREE.Color) {
    this.positions.push(p.x, p.y, p.z)
    this.normals.push(n.x, n.y, n.z)
    this.colors.push(c.r, c.g, c.b)
  }

  triangle(points: [Vec, Vec, Vec], normal: Vec, colors: [THREE.Color, THREE.Color, THREE.Color]) {
    points.forEach((p, i) => this.vertex(p, normal, colors[i]))
  }

  /** 菱形叶片：base → 两侧最宽处 → tip。 */
  leaf(base: Vec, tip: Vec, side: Vec, normal: Vec, colors: [THREE.Color, THREE.Color]) {
    const middle = base.clone().lerp(tip, 0.42)
    const left = middle.clone().add(side)
    const right = middle.clone().sub(side)
    const blend = colors[0].clone().lerp(colors[1], 0.5)
    this.triangle([base, left, right], normal, [colors[0], blend, blend])
    this.triangle([left, tip, right], normal, [blend, colors[1], blend])
  }

  /** 沿折线生成锥形管（树干、枝条、花茎）。 */
  tube(points: Vec[], radii: number[], sides: number, color: THREE.Color) {
    const ring = (i: number) => {
      const next = points[Math.min(i + 1, points.length - 1)]
      const prev = points[Math.max(i - 1, 0)]
      const axis = next.clone().sub(prev).normalize()
      const reference = Math.abs(axis.y) > 0.9 ? new V(1, 0, 0) : new V(0, 1, 0)
      const u = new V().crossVectors(axis, reference).normalize()
      const v = new V().crossVectors(axis, u)
      return Array.from({ length: sides }, (_, s) => {
        const a = (s / sides) * Math.PI * 2
        return u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a))
      })
    }
    for (let i = 0; i < points.length - 1; i++) {
      const lower = ring(i)
      const upper = ring(i + 1)
      for (let s = 0; s < sides; s++) {
        const t = (s + 1) % sides
        const at = (dirs: Vec[], k: number, j: number) =>
          points[j].clone().addScaledVector(dirs[k], radii[j])
        const corner = (dirs: Vec[], k: number, j: number) =>
          this.vertex(at(dirs, k, j), dirs[k], color)
        corner(lower, s, i), corner(upper, s, i + 1), corner(lower, t, i)
        corner(lower, t, i), corner(upper, s, i + 1), corner(upper, t, i + 1)
      }
    }
  }

  build() {
    const geometry = new THREE.BufferGeometry()
    const set = (name: string, data: number[]) =>
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, 3))
    set('position', this.positions)
    set('normal', this.normals)
    set('color', this.colors)
    return geometry
  }
}

export const jitterColor = (hex: string, random: Random, amount = 0.05) =>
  new THREE.Color(hex).offsetHSL((random() - 0.5) * amount * 0.6, 0, (random() - 0.5) * amount)

/** 单位球面均匀方向。three 自带的 randomDirection 用 Math.random，无法按种子复现。 */
export function seededDirection(random: Random) {
  const y = random() * 2 - 1
  const angle = random() * Math.PI * 2
  const r = Math.sqrt(1 - y * y)
  return new V(Math.cos(angle) * r, y, Math.sin(angle) * r)
}

export interface RockPalette {
  light: string
  dark: string
  moss: string | null
}

/** 用随机平面反复切削球体，得到带大切面的卵石；比纯噪声变形更像手工雕的石头。 */
export function createRockGeometry(seed: number, palette: RockPalette, stretchY = 0.8) {
  const random = createRandom(seed)
  const cuts = Array.from({ length: 22 }, () => ({
    normal: seededDirection(random),
    depth: lerp(0.6, 0.84, random()),
  }))
  const source = new THREE.IcosahedronGeometry(1, 6)
  const position = source.getAttribute('position')
  const p = new V()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    for (const { normal, depth } of cuts) {
      const over = p.dot(normal) - depth
      if (over > 0) p.addScaledVector(normal, -over * 0.94)
    }
    position.setXYZ(i, p.x, p.y * stretchY, p.z)
  }
  source.computeVertexNormals()
  paintRock(source, palette, seed)
  source.deleteAttribute('uv')
  return source
}

function paintRock(geometry: THREE.BufferGeometry, palette: RockPalette, seed: number) {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const light = new THREE.Color(palette.light)
  const dark = new THREE.Color(palette.dark)
  const moss = palette.moss ? new THREE.Color(palette.moss) : null
  const offset = seed % 97
  const colors = new Float32Array(position.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const speckle = noise2(x * 3 + offset, z * 3 + y * 3)
    c.copy(dark).lerp(light, clamp(0.55 + y * 0.55 + (speckle - 0.5) * 0.35, 0, 1))
    if (moss) {
      const cover = normal.getY(i) * 0.7 + noise2(x * 2.6 + offset, z * 2.6) * 0.8
      c.lerp(moss, clamp((cover - 1.02) * 7, 0, 0.85))
    }
    c.toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}
