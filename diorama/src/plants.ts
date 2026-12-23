import * as THREE from 'three'
import { GeometryBuilder, jitterColor, seededDirection } from './geometry'
import { createRandom, lerp, type Random } from './random'

const V = THREE.Vector3
const UP = new V(0, 1, 0)
const GOLDEN_ANGLE = 2.39996

export type TreeKind = 'pine' | 'broadleaf'

export interface TreeOptions {
  kind: TreeKind
  leaf: number
  /** 0..1 */
  fullness: number
  seed: number
}

/** 每种叶色：[内侧暗色, 外侧亮色] */
export const LEAF_COLORS: [string, string][] = [
  ['#1f5a42', '#5b9a5a'],
  ['#3f7a2a', '#a5c845'],
  ['#17463a', '#3c7a58'],
  ['#9a6420', '#e8b84a'],
  ['#b0577e', '#f7b7cd'],
  ['#8a3324', '#e2703a'],
]

/** FLOWER_COLORS 的下标：白、粉、紫（薰衣草）、黄 */
export type FlowerColor = 0 | 1 | 2 | 3

export const FLOWER_COLORS = ['#fbf6ea', '#f0a3bd', '#6a55d8', '#f6dc55']

const TRUNK = '#7d4a3a'

export function createTreeGeometry(options: TreeOptions) {
  return options.kind === 'pine' ? createPine(options) : createBroadleaf(options)
}

const directionAt = (angle: number) => new V(Math.cos(angle), 0, Math.sin(angle))

function createPine({ leaf, fullness, seed }: TreeOptions) {
  const random = createRandom(seed)
  const builder = new GeometryBuilder()
  const height = 5
  builder.tube(
    [new V(0, -0.1, 0), new V(0, height * 0.5, 0), new V(0, height * 0.96, 0)],
    [0.2, 0.12, 0.02], 7, new THREE.Color(TRUNK),
  )
  const tiers = 13
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1)
    const y = lerp(0.95, height * 0.97, Math.pow(t, 0.92))
    const length = lerp(1.6, 0.26, Math.pow(t, 0.85))
    const count = Math.round(lerp(8, 13, fullness) * lerp(1, 0.5, t))
    for (let i = 0; i < count; i++) {
      const angle = ((i + random() * 0.5) / count) * Math.PI * 2 + tier * GOLDEN_ANGLE
      addFrond(builder, random, {
        origin: new V(0, y + (random() - 0.5) * 0.16, 0),
        angle,
        length: length * lerp(0.82, 1.12, random()),
        colors: LEAF_COLORS[leaf],
      })
    }
  }
  return builder.build()
}

interface Frond {
  origin: THREE.Vector3
  angle: number
  length: number
  colors: [string, string]
}

/** 羽状枝片：中轴先平伸后下垂，两侧成对的尖叶互相搭接出锯齿轮廓。 */
function addFrond(builder: GeometryBuilder, random: Random, frond: Frond) {
  const out = directionAt(frond.angle)
  const across = new V(-out.z, 0, out.x)
  const inner = jitterColor(frond.colors[0], random, 0.07)
  const outer = jitterColor(frond.colors[1], random, 0.1)
  const droop = lerp(0.42, 0.62, random())
  const spine = (t: number) =>
    frond.origin.clone()
      .addScaledVector(out, frond.length * t)
      .addScaledVector(UP, frond.length * (0.12 * t - droop * t * t))
  const normal = out.clone().multiplyScalar(0.75).addScaledVector(UP, 0.8).normalize()
  const pairs = 8
  for (let i = 0; i < pairs; i++) {
    const t = lerp(0.12, 0.9, i / (pairs - 1))
    const base = spine(t)
    const forward = spine(t + 0.05).sub(base).normalize()
    const reach = frond.length * 0.36 * Math.sin(Math.PI * lerp(0.28, 0.93, t))
    const shade = [inner.clone().lerp(outer, t * 0.7), inner.clone().lerp(outer, 0.25 + t * 0.75)] as
      [THREE.Color, THREE.Color]
    for (const sign of [-1, 1]) {
      const tip = base.clone()
        .addScaledVector(across, sign * reach)
        .addScaledVector(forward, reach * 0.75)
        .addScaledVector(UP, -reach * 0.22)
      const tilted = normal.clone().addScaledVector(across, sign * 0.22).normalize()
      builder.leaf(base, tip, forward.clone().multiplyScalar(frond.length * 0.075), tilted, shade)
    }
  }
  builder.leaf(spine(0.82), spine(1.04), across.clone().multiplyScalar(frond.length * 0.06), normal, [inner, outer])
}

function createBroadleaf({ leaf, fullness, seed }: TreeOptions) {
  const random = createRandom(seed)
  const builder = new GeometryBuilder()
  const height = 3.7
  const bark = new THREE.Color(TRUNK)
  const bend = seededDirection(random).setY(0).multiplyScalar(0.3)
  const trunkAt = (t: number) =>
    new V(0, height * t - 0.1, 0).addScaledVector(bend, Math.sin(t * Math.PI * 1.3))
  const steps = [0, 0.25, 0.5, 0.75, 1]
  builder.tube(steps.map(trunkAt), [0.17, 0.125, 0.095, 0.06, 0.02], 7, bark)

  const branches = 17
  for (let i = 0; i < branches; i++) {
    const t = lerp(0.32, 1, i / (branches - 1))
    const start = trunkAt(t)
    const direction = directionAt(i * GOLDEN_ANGLE + random() * 0.5)
    const length = lerp(1.2, 0.2, Math.pow(t, 1.8)) * lerp(0.75, 1.1, random())
    const end = start.clone().addScaledVector(direction, length).addScaledVector(UP, length * 0.28)
    const elbow = start.clone().lerp(end, 0.5).addScaledVector(UP, -length * 0.06)
    builder.tube([start, elbow, end], [0.045, 0.032, 0.014], 5, bark)
    const clumps = Math.round(lerp(1, 4.4, fullness))
    for (let c = 0; c < clumps; c++) {
      const center = elbow.clone().lerp(end, 0.45 + random() * 0.65)
        .addScaledVector(seededDirection(random), 0.24)
        .addScaledVector(UP, 0.08)
      addLeafClump(builder, random, { center, radius: lerp(0.25, 0.4, random()), leaves: 34, leafSize: 1, colors: LEAF_COLORS[leaf], crown: new V(0, height * 0.62, 0) })
    }
  }
  return builder.build()
}

interface LeafClump {
  center: THREE.Vector3
  radius: number
  leaves: number
  leafSize: number
  colors: [string, string]
  /** 整个树冠的中心：法线混入它的外向，让树冠有整体的受光面和背光面。 */
  crown: THREE.Vector3
}

function addLeafClump(builder: GeometryBuilder, random: Random, clump: LeafClump) {
  const crownward = clump.center.clone().sub(clump.crown).normalize()
  const inner = jitterColor(clump.colors[0], random, 0.05)
  const outer = jitterColor(clump.colors[1], random, 0.1)
  for (let i = 0; i < clump.leaves; i++) {
    const direction = seededDirection(random)
    direction.y = direction.y * 0.75 + 0.22
    direction.normalize()
    const base = clump.center.clone().addScaledVector(direction, clump.radius * 0.3)
    const tip = clump.center.clone().addScaledVector(direction, clump.radius * lerp(0.85, 1.15, random()))
    const side = new V().crossVectors(direction, seededDirection(random)).normalize()
      .multiplyScalar(clump.radius * 0.17 * clump.leafSize)
    const normal = direction.clone().multiplyScalar(0.7).addScaledVector(crownward, 0.6)
      .addScaledVector(UP, 0.3).normalize()
    const light = 0.45 + direction.y * 0.55
    builder.leaf(base, tip, side, normal, [inner, inner.clone().lerp(outer, Math.max(0.1, light))])
  }
}

export function createBushGeometry(seed: number) {
  const random = createRandom(seed)
  const builder = new GeometryBuilder()
  const crown = new V(0, 0, 0)
  const lobes = 11
  for (let i = 0; i < lobes; i++) {
    const spread = i === 0 ? 0 : 0.5
    const center = directionAt(i * GOLDEN_ANGLE).multiplyScalar(spread * lerp(0.8, 1.2, random()))
    center.y = i === 0 ? 0.45 : lerp(0.14, 0.42, random())
    addLeafClump(builder, random, { center, radius: lerp(0.36, 0.48, random()), leaves: 85, leafSize: 0.85, colors: ['#24583f', '#64a552'], crown })
  }
  return builder.build()
}

/** 放射状长叶丛；plumes 为中间抽出的浅色花穗数量。 */
export function createTuftGeometry(seed: number, plumes: number) {
  const random = createRandom(seed)
  const builder = new GeometryBuilder()
  const blades = 34
  for (let i = 0; i < blades; i++) {
    const out = directionAt(i * GOLDEN_ANGLE)
    const length = lerp(0.6, 1.1, random())
    const spread = lerp(0.25, 0.95, random())
    const at = (t: number) => out.clone().multiplyScalar(length * spread * t)
      .addScaledVector(UP, length * (t * 1.15 - spread * 0.62 * t * t))
    const across = new V(-out.z, 0, out.x).multiplyScalar(0.034)
    const root = new THREE.Color('#24563e')
    const tip = jitterColor('#6fae5c', random, 0.08)
    const normal = out.clone().multiplyScalar(0.5).add(UP).normalize()
    builder.leaf(at(0), at(0.62), across, normal, [root, root.clone().lerp(tip, 0.6)])
    builder.leaf(at(0.4), at(1), across.clone().multiplyScalar(0.8), normal, [root.clone().lerp(tip, 0.4), tip])
  }
  for (let i = 0; i < plumes; i++) addPlume(builder, random, i)
  return builder.build()
}

function addPlume(builder: GeometryBuilder, random: Random, index: number) {
  const out = directionAt(index * GOLDEN_ANGLE + random())
  const height = lerp(1.05, 1.5, random())
  const top = out.clone().multiplyScalar(0.28).setY(height)
  const neck = out.clone().multiplyScalar(0.16).setY(height * 0.66)
  builder.tube([new V(), neck], [0.014, 0.01], 4, new THREE.Color('#7f9a58'))
  const across = new V(-out.z, 0, out.x).multiplyScalar(0.055)
  const normal = out.clone().add(UP).normalize()
  const colors: [THREE.Color, THREE.Color] = [new THREE.Color('#c9b98a'), new THREE.Color('#f6ecd0')]
  builder.leaf(neck, top, across, normal, colors)
  builder.leaf(neck, top, out.clone().multiplyScalar(0.05), normal, colors)
}

export function createFlowerGeometry(colorIndex: number, seed: number) {
  return colorIndex === 2 ? createLavender(seed) : createDaisies(FLOWER_COLORS[colorIndex], seed)
}

function createDaisies(petalColor: string, seed: number) {
  const random = createRandom(seed)
  const builder = new GeometryBuilder()
  const stem = new THREE.Color('#4d8038')
  for (let bloom = 0; bloom < 3; bloom++) {
    const foot = directionAt(bloom * GOLDEN_ANGLE + random()).multiplyScalar(0.12 * bloom)
    const head = foot.clone().multiplyScalar(1.5).setY(lerp(0.42, 0.68, random()))
    builder.tube([foot, head], [0.011, 0.008], 4, stem)
    const facing = new V((random() - 0.5) * 0.7, 1, random() * 0.55).normalize()
    addBloom(builder, random, { head, facing, radius: lerp(0.12, 0.16, random()), color: petalColor })
  }
  return builder.build()
}

interface Bloom {
  head: THREE.Vector3
  facing: THREE.Vector3
  radius: number
  color: string
}

function addBloom(builder: GeometryBuilder, random: Random, { head, facing, radius, color }: Bloom) {
  const u = new V().crossVectors(facing, new V(1, 0, 0)).normalize()
  const v = new V().crossVectors(facing, u)
  const around = (a: number) => u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a))
  const tint = jitterColor(color, random, 0.04)
  const shade = tint.clone().multiplyScalar(0.8)
  const petals = 8
  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * Math.PI * 2
    const direction = around(angle)
    const tip = head.clone().addScaledVector(direction, radius).addScaledVector(facing, -radius * 0.12)
    builder.leaf(head, tip, around(angle + Math.PI / 2).multiplyScalar(radius * 0.3), facing, [shade, tint])
  }
  const yolk = new THREE.Color('#f2b632')
  const center = head.clone().addScaledVector(facing, radius * 0.16)
  for (let i = 0; i < 6; i++) {
    const rim = (k: number) => head.clone().addScaledVector(around((k / 6) * Math.PI * 2), radius * 0.3)
      .addScaledVector(facing, radius * 0.05)
    builder.triangle([center, rim(i), rim(i + 1)], facing, [yolk, yolk, yolk])
  }
}

function createLavender(seed: number) {
  const random = createRandom(seed)
  const builder = new GeometryBuilder()
  const stem = new THREE.Color('#47703f')
  for (let spike = 0; spike < 6; spike++) {
    const out = directionAt(spike * GOLDEN_ANGLE)
    const foot = out.clone().multiplyScalar(0.05)
    const head = out.clone().multiplyScalar(lerp(0.08, 0.26, random())).setY(lerp(0.6, 0.95, random()))
    builder.tube([foot, head], [0.012, 0.007], 4, stem)
    for (let i = 0; i < 16; i++) {
      const base = foot.clone().lerp(head, lerp(0.4, 1, i / 15))
      const direction = directionAt(i * GOLDEN_ANGLE).addScaledVector(UP, 0.8).normalize()
      const tip = base.clone().addScaledVector(direction, lerp(0.1, 0.055, i / 15))
      const side = new V().crossVectors(direction, UP).normalize().multiplyScalar(0.026)
      const tint = jitterColor(FLOWER_COLORS[2], random, 0.12)
      builder.leaf(base, tip, side, direction, [tint.clone().multiplyScalar(0.7), tint])
    }
  }
  return builder.build()
}
