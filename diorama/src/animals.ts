import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GeometryBuilder } from './geometry'

/** 顺序即存档里的 variant 编号，只能往后追加。 */
export const ANIMAL_NAMES = ['兔子', '小羊', '小狗', '小猪', '乌龟', '小鸡', '小猫']

/** 每种动物的蹦跳高度（scale=1）；乌龟只轻轻晃一下。 */
export const ANIMAL_HOP = [0.12, 0.035, 0.06, 0.03, 0.008, 0.05, 0.045]

type Vec3 = [number, number, number]

const INK = '#2a2433'

/** 一个上了纯色的零件；动物朝 +x，脚踩 y=0。 */
class Body {
  private parts: THREE.BufferGeometry[] = []

  add(geometry: THREE.BufferGeometry, color: string, at: Vec3, stretch: Vec3 = [1, 1, 1], turn: Vec3 = [0, 0, 0]) {
    geometry.deleteAttribute('uv')
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(...stretch),
    )
    geometry.applyMatrix4(matrix)
    const flat = geometry.toNonIndexed()
    const c = new THREE.Color(color)
    const colors = new Float32Array(flat.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.parts.push(flat)
    return this
  }

  ball(radius: number, color: string, at: Vec3, stretch?: Vec3, turn?: Vec3) {
    return this.add(new THREE.SphereGeometry(radius, 14, 10), color, at, stretch, turn)
  }

  /** 左右对称的一对，at 给 +z 那一侧。 */
  pair(make: (at: Vec3, side: number) => void, [x, y, z]: Vec3) {
    make([x, y, z], 1)
    make([x, y, -z], -1)
    return this
  }

  leg(radius: number, height: number, color: string, at: Vec3) {
    return this.add(new THREE.CylinderGeometry(radius, radius * 0.9, height, 8), color, [at[0], height / 2, at[2]])
  }

  eyes(at: Vec3, radius = 0.014, color = INK) {
    return this.pair((p) => this.ball(radius, color, p), at)
  }

  tail(points: Vec3[], radii: number[], color: string) {
    const builder = new GeometryBuilder()
    builder.tube(points.map((p) => new THREE.Vector3(...p)), radii, 6, new THREE.Color(color))
    this.parts.push(builder.build())
    return this
  }

  build() {
    const merged = mergeGeometries(this.parts)
    merged.computeBoundingSphere()
    return merged
  }
}

function rabbit() {
  const fur = '#ece4da'
  const b = new Body()
  b.ball(0.15, fur, [-0.02, 0.15, 0], [1.15, 0.95, 0.9])
  b.ball(0.1, fur, [0.14, 0.28, 0])
  b.pair((p, s) => {
    b.ball(0.05, fur, p, [0.6, 2.3, 1], [0.25 * s, 0, -0.25])
    b.ball(0.03, '#f2b4c0', [p[0] + 0.022, p[1] + 0.01, p[2]], [0.35, 2.6, 0.7], [0.25 * s, 0, -0.25])
  }, [0.1, 0.43, 0.045])
  b.ball(0.05, '#fffaf4', [-0.18, 0.18, 0])
  b.eyes([0.22, 0.31, 0.05])
  b.ball(0.014, '#e98a9c', [0.237, 0.27, 0])
  b.pair((p) => b.ball(0.04, fur, p, [1.2, 0.7, 1]), [0.1, 0.03, 0.065])
  b.pair((p) => b.ball(0.05, fur, p, [1.7, 0.7, 0.9]), [-0.06, 0.035, 0.09])
  return b.build()
}

function sheep() {
  const wool = '#f4f0e6'
  const face = '#3b3340'
  const b = new Body()
  const puffs: [Vec3, number][] = [
    [[0, 0.26, 0], 0.14], [[0.09, 0.27, 0.06], 0.1], [[0.09, 0.27, -0.06], 0.1],
    [[-0.1, 0.26, 0.06], 0.1], [[-0.1, 0.26, -0.06], 0.1], [[0, 0.33, 0.06], 0.09],
    [[0, 0.33, -0.06], 0.09], [[-0.16, 0.28, 0], 0.08], [[0.04, 0.2, 0.1], 0.08], [[0.04, 0.2, -0.1], 0.08],
  ]
  puffs.forEach(([at, r]) => b.ball(r, wool, at))
  b.pair((p) => b.leg(0.025, 0.17, face, p), [0.09, 0, 0.065])
  b.pair((p) => b.leg(0.025, 0.17, face, p), [-0.1, 0, 0.065])
  b.ball(0.075, face, [0.2, 0.28, 0], [1.3, 0.95, 0.85])
  b.ball(0.055, wool, [0.17, 0.35, 0])
  b.pair((p, s) => b.ball(0.035, face, p, [0.7, 0.45, 1.6], [0.5 * s, 0, 0]), [0.17, 0.3, 0.085])
  b.eyes([0.255, 0.3, 0.038], 0.013, '#f6f1e8')
  return b.build()
}

function dog() {
  const coat = '#c98a4b'
  const dark = '#7a4a2a'
  const cream = '#f1dcc0'
  const b = new Body()
  b.ball(0.13, coat, [0, 0.21, 0], [1.4, 0.85, 0.8])
  b.ball(0.08, cream, [0.06, 0.18, 0], [1.2, 0.8, 0.85])
  b.pair((p) => b.leg(0.032, 0.15, coat, p), [0.1, 0, 0.06])
  b.pair((p) => b.leg(0.032, 0.15, coat, p), [-0.1, 0, 0.06])
  b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12), '#d8475a', [0.14, 0.28, 0], [1, 1, 1], [0, 0, -0.9])
  b.ball(0.1, coat, [0.19, 0.34, 0])
  b.ball(0.05, cream, [0.27, 0.31, 0], [1.3, 0.8, 0.9])
  b.ball(0.02, INK, [0.333, 0.322, 0])
  b.pair((p, s) => b.ball(0.05, dark, p, [0.55, 1.4, 0.35], [0.25 * s, 0, 0]), [0.17, 0.31, 0.09])
  b.eyes([0.268, 0.365, 0.045])
  b.tail([[-0.17, 0.25, 0], [-0.22, 0.3, 0], [-0.24, 0.37, 0]], [0.025, 0.02, 0.01], coat)
  return b.build()
}

function pig() {
  const skin = '#f2a7b0'
  const deep = '#e3828f'
  const b = new Body()
  b.ball(0.15, skin, [-0.02, 0.2, 0], [1.35, 1, 1])
  b.ball(0.11, skin, [0.16, 0.24, 0])
  b.add(new THREE.CylinderGeometry(0.045, 0.048, 0.05, 12), deep, [0.27, 0.23, 0], [1, 1, 1], [0, 0, -Math.PI / 2])
  b.pair((p) => b.ball(0.011, '#9c4a58', p), [0.296, 0.235, 0.017])
  b.pair((p, s) => b.add(new THREE.ConeGeometry(0.035, 0.07, 8), deep, p, [1, 1, 0.6], [0.35 * s, 0, -0.3]), [0.16, 0.35, 0.06])
  b.eyes([0.245, 0.285, 0.05])
  b.pair((p) => b.leg(0.035, 0.1, deep, p), [0.1, 0, 0.07])
  b.pair((p) => b.leg(0.035, 0.1, deep, p), [-0.12, 0, 0.07])
  b.tail([[-0.21, 0.24, 0], [-0.25, 0.27, 0.02], [-0.24, 0.3, -0.01], [-0.27, 0.31, 0]], [0.012, 0.012, 0.011, 0.008], deep)
  return b.build()
}

function turtle() {
  const shell = '#6e9a4a'
  const plate = '#4f7a36'
  const skin = '#b6c86c'
  const b = new Body()
  b.add(new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), shell, [0, 0.05, 0], [1.2, 0.8, 1])
  b.add(new THREE.CylinderGeometry(0.155, 0.15, 0.03, 16), '#c9b46a', [0, 0.05, 0], [1.2, 1, 1])
  const plates: Vec3[] = [[0, 0.17, 0], [0.09, 0.14, 0.06], [0.09, 0.14, -0.06], [-0.09, 0.14, 0.06], [-0.09, 0.14, -0.06]]
  plates.forEach((p) => b.ball(0.045, plate, p, [1, 0.35, 1], [0, 0, p[0] * -3]))
  b.ball(0.055, skin, [0.21, 0.08, 0], [1.25, 0.95, 0.95])
  b.eyes([0.252, 0.1, 0.03], 0.011)
  b.pair((p) => b.ball(0.045, skin, p, [1.4, 0.6, 1]), [0.11, 0.035, 0.11])
  b.pair((p) => b.ball(0.04, skin, p, [1.4, 0.6, 1]), [-0.11, 0.035, 0.11])
  b.add(new THREE.ConeGeometry(0.02, 0.06, 6), skin, [-0.2, 0.05, 0], [1, 1, 1], [0, 0, Math.PI / 2])
  return b.build()
}

function chick() {
  const down = '#f6d44a'
  const orange = '#f08a2c'
  const b = new Body()
  b.ball(0.09, down, [0, 0.1, 0], [1.1, 1, 1])
  b.ball(0.065, down, [0.06, 0.2, 0])
  b.ball(0.025, down, [0.05, 0.27, 0], [0.6, 1.3, 0.5], [0, 0, 0.4])
  b.add(new THREE.ConeGeometry(0.022, 0.05, 8), orange, [0.135, 0.195, 0], [1, 1, 0.8], [0, 0, -Math.PI / 2])
  b.eyes([0.11, 0.215, 0.035], 0.012)
  b.pair((p) => b.ball(0.05, '#ecbf36', p, [1.3, 0.65, 0.35], [0, 0, 0.3]), [-0.01, 0.11, 0.085])
  b.pair((p) => b.ball(0.022, orange, p, [1.6, 0.5, 1]), [0.02, 0.01, 0.035])
  return b.build()
}

function cat() {
  const fur = '#e8a25a'
  const stripe = '#c67a35'
  const b = new Body()
  b.ball(0.11, fur, [0, 0.18, 0], [1.45, 0.85, 0.8])
  ;[-0.06, 0, 0.06].forEach((x) => b.ball(0.02, stripe, [x, 0.27, 0], [0.6, 0.4, 3.2]))
  b.pair((p) => b.leg(0.026, 0.13, fur, p), [0.09, 0, 0.05])
  b.pair((p) => b.leg(0.026, 0.13, fur, p), [-0.09, 0, 0.05])
  b.ball(0.085, fur, [0.16, 0.29, 0], [1, 0.95, 1.05])
  b.pair((p, s) => {
    b.add(new THREE.ConeGeometry(0.032, 0.065, 4), fur, p, [1, 1, 0.6], [0.3 * s, 0, -0.15])
    b.add(new THREE.ConeGeometry(0.018, 0.04, 4), '#f2b4c0', [p[0] + 0.008, p[1] - 0.005, p[2]], [1, 1, 0.5], [0.3 * s, 0, -0.15])
  }, [0.155, 0.375, 0.045])
  b.eyes([0.232, 0.305, 0.035], 0.013, '#3d6b3a')
  b.ball(0.012, '#e98a9c', [0.245, 0.282, 0])
  b.tail([[-0.15, 0.2, 0], [-0.21, 0.24, 0], [-0.23, 0.33, 0.01], [-0.19, 0.4, 0.02]], [0.022, 0.02, 0.018, 0.012], fur)
  return b.build()
}

const BUILDERS = [rabbit, sheep, dog, pig, turtle, chick, cat]
/** 乌龟、小鸡本身矮小，放大一点免得埋进草里 */
const BOOST = [1, 1, 1, 1, 1.5, 1.35, 1]

export function createAnimalGeometry(variant: number) {
  const geometry = BUILDERS[variant]()
  geometry.scale(BOOST[variant], BOOST[variant], BOOST[variant])
  return geometry
}

/** 喂食工具的食物外观，顺序同工具面板里的选项。 */
export const FOOD_NAMES = ['胡萝卜', '谷粒', '骨头']

function carrots() {
  const b = new Body()
  const lying: [Vec3, number][] = [[[0, 0.035, 0], 0.2], [[0.02, 0.035, 0.07], -0.5], [[-0.05, 0.035, -0.06], 1.1]]
  lying.forEach(([at, yaw]) => {
    const dir = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    b.add(new THREE.ConeGeometry(0.035, 0.16, 8), '#f0802c', at, [1, 1, 1], [0, yaw, Math.PI / 2])
    const top: Vec3 = [at[0] - dir.x * 0.09, at[1], at[2] - dir.z * 0.09]
    b.add(new THREE.ConeGeometry(0.025, 0.06, 5), '#5f9a3c', top, [1, 1, 1], [0, yaw, -Math.PI / 2])
  })
  return b.build()
}

function grain() {
  const b = new Body()
  b.add(new THREE.CylinderGeometry(0.11, 0.08, 0.07, 16), '#a8673f', [0, 0.035, 0])
  b.add(new THREE.SphereGeometry(0.1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#ecc45a', [0, 0.065, 0], [1, 0.45, 1])
  const seeds: Vec3[] = [[0.03, 0.105, 0.02], [-0.04, 0.1, 0.03], [0.01, 0.105, -0.045], [-0.02, 0.11, -0.01], [0.05, 0.09, -0.03]]
  seeds.forEach((p) => b.ball(0.014, '#c98d3a', p, [1.4, 0.8, 1]))
  return b.build()
}

function bone() {
  const ivory = '#f3ead8'
  const b = new Body()
  b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), ivory, [0, 0.03, 0], [1, 1, 1], [0, 0.4, Math.PI / 2])
  const end = new THREE.Vector3(Math.cos(0.4), 0, -Math.sin(0.4)).multiplyScalar(0.08)
  ;[1, -1].forEach((s) => {
    const side = new THREE.Vector3(-end.z, 0, end.x).normalize().multiplyScalar(0.022)
    ;[1, -1].forEach((t) => b.ball(0.03, ivory, [end.x * s + side.x * t, 0.03, end.z * s + side.z * t]))
  })
  return b.build()
}

export function createFoodGeometry(kind: number) {
  return [carrots, grain, bone][kind]()
}
