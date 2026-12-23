import * as THREE from 'three'
import { createRockGeometry, type RockPalette } from './geometry'
import { type IslandShape } from './island'
import { createGrassMaterial, createGroundMaterial, createRockMaterial, createWaterMaterial } from './materials'
import { createRandom, lerp, noise2 } from './random'

const RINGS = 110
const SEGMENTS = 220
const MAX_BLADES = 120_000
const MIN_BLADES = 30_000
const RIM_ROCK: RockPalette = { light: '#b3a2e0', dark: '#5d4b94', moss: null }

/** 岛本体：地面、水面、草、土层、岛缘与岛底岩石。换岛时整体重建。 */
export class Terrain {
  private group = new THREE.Group()
  private grass!: THREE.Mesh<THREE.InstancedBufferGeometry>
  private bladeCount = MAX_BLADES
  private readonly groundMaterial = createGroundMaterial()
  private readonly waterMaterial = createWaterMaterial()
  private readonly grassMaterial = createGrassMaterial()
  readonly rockMaterial = createRockMaterial()
  private readonly rimRocks = [101, 113, 127, 139, 151].map((seed) => createRockGeometry(seed, RIM_ROCK, 1))

  constructor(scene: THREE.Scene) {
    scene.add(this.group)
  }

  rebuild(shape: IslandShape) {
    this.group.children.forEach((child) => {
      const mesh = child as THREE.Mesh
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose()
      else mesh.geometry.dispose()
    })
    this.group.clear()

    const surface = createSurface(shape)
    const ground = new THREE.Mesh(surface, this.groundMaterial)
    ground.receiveShadow = true
    const water = new THREE.Mesh(surface.clone(), this.waterMaterial)
    water.receiveShadow = true
    this.grass = new THREE.Mesh(createGrassGeometry(shape), this.grassMaterial)
    this.grass.geometry.instanceCount = this.bladeCount
    this.grass.receiveShadow = true
    this.grass.frustumCulled = false
    this.group.add(ground, water, this.grass, this.createUnderside(shape), ...this.createRimRocks(shape))
  }

  /** 设备吃力时减少草量，返回是否还能再降。 */
  reduceGrass() {
    this.bladeCount = Math.max(MIN_BLADES, Math.round(this.bladeCount * 0.7))
    this.grass.geometry.instanceCount = this.bladeCount
    return this.bladeCount > MIN_BLADES
  }

  private createUnderside(shape: IslandShape) {
    const mesh = new THREE.Mesh(createUndersideGeometry(shape), this.rockMaterial)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }

  private createRimRocks(shape: IslandShape) {
    const random = createRandom(shape.seed + 9)
    const matrices: THREE.Matrix4[][] = this.rimRocks.map(() => [])
    const helper = new THREE.Object3D()
    const layers = [
      { count: 74, ratio: 0.97, y: -1.1, size: 0.62 },
      { count: 50, ratio: 0.84, y: -1.55, size: 0.85 },
      { count: 30, ratio: 0.6, y: -2.35, size: 1.15 },
      { count: 14, ratio: 0.32, y: -3.2, size: 1.3 },
    ]
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        const angle = ((i + random() * 0.6) / layer.count) * Math.PI * 2
        const [x, z] = shape.pointAt(angle, layer.ratio * lerp(0.97, 1.02, random()))
        const size = layer.size * lerp(0.75, 1.3, random())
        helper.position.set(x, layer.y - random() * 0.3, z)
        helper.rotation.set(random() * 0.5, random() * 6.3, random() * 0.5)
        helper.scale.set(size, size * lerp(0.95, 1.4, random()), size)
        helper.updateMatrix()
        matrices[Math.floor(random() * matrices.length)].push(helper.matrix.clone())
      }
    }
    return matrices.map((list, i) => {
      const mesh = new THREE.InstancedMesh(this.rimRocks[i], this.rockMaterial, list.length)
      list.forEach((matrix, k) => mesh.setMatrixAt(k, matrix))
      mesh.castShadow = true
      mesh.receiveShadow = true
      return mesh
    })
  }
}

/** 极坐标网格。水岸处靠顶点下陷，所以要足够密。 */
function createSurface(shape: IslandShape) {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  for (let ring = 0; ring <= RINGS; ring++) {
    for (let s = 0; s < SEGMENTS; s++) {
      const [x, z] = shape.pointAt((s / SEGMENTS) * Math.PI * 2, ring / RINGS)
      positions.push(x, shape.heightAt(x, z), z)
      normals.push(0, 1, 0)
      if (ring === RINGS) continue
      const a = ring * SEGMENTS + s
      const b = ring * SEGMENTS + ((s + 1) % SEGMENTS)
      indices.push(a, b, a + SEGMENTS, b, b + SEGMENTS, a + SEGMENTS)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setIndex(indices)
  return geometry
}

function createGrassGeometry(shape: IslandShape) {
  const levels = [0, 0.35, 0.7]
  const blade: number[] = []
  levels.forEach((y) => blade.push(-0.5 * (1 - y * 0.55), y, 0, 0.5 * (1 - y * 0.55), y, 0))
  blade.push(0, 1, 0)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(21).fill(0), 3))
  geometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6])

  const random = createRandom(shape.seed + 5)
  const roots = new Float32Array(MAX_BLADES * 3)
  const traits = new Float32Array(MAX_BLADES * 3)
  for (let i = 0; i < MAX_BLADES; i++) {
    // sqrt 保证面积均匀；边缘额外多撒一圈，盖住土层接缝
    const ratio = i % 9 === 0 ? lerp(0.95, 1.005, random()) : Math.sqrt(random())
    const [x, z] = samplePoint(shape, random, ratio)
    roots.set([x, shape.heightAt(x, z), z], i * 3)
    traits.set([random() * Math.PI * 2, random(), random()], i * 3)
  }
  geometry.setAttribute('aRoot', new THREE.InstancedBufferAttribute(roots, 3))
  geometry.setAttribute('aRand', new THREE.InstancedBufferAttribute(traits, 3))
  return geometry
}

/** 极角按 r² 加权取样（拒绝采样），否则椭圆的窄处会过密。 */
function samplePoint(shape: IslandShape, random: () => number, ratio: number): [number, number] {
  for (;;) {
    const angle = random() * Math.PI * 2
    const r = shape.radiusAt(angle)
    if (random() * 160 < r * r) return shape.pointAt(angle, ratio)
  }
}

/** 棕色土层 + 向下收拢的紫色岩体，岩石环贴在它外面。 */
function createUndersideGeometry(shape: IslandShape) {
  const soil = new THREE.Color('#96604c')
  const soilDark = new THREE.Color('#5e3d48')
  const rock = new THREE.Color('#58478c')
  const profile = [
    { ratio: 1.0, y: -0.2, color: soil },
    { ratio: 1.0, y: -0.52, color: soil },
    { ratio: 0.985, y: -0.78, color: soilDark },
    { ratio: 0.93, y: -1.15, color: rock },
    { ratio: 0.8, y: -1.8, color: rock },
    { ratio: 0.55, y: -2.7, color: rock },
    { ratio: 0.28, y: -3.7, color: rock },
    { ratio: 0.0, y: -4.4, color: rock },
  ]
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  profile.forEach(({ ratio, y, color }, ring) => {
    for (let s = 0; s < SEGMENTS; s++) {
      const angle = (s / SEGMENTS) * Math.PI * 2
      const rough = 1 + (noise2(Math.cos(angle) * 9 + 50, Math.sin(angle) * 9 + ring * 3 + 50) - 0.5) * 0.05 * (ring > 1 ? 2 : 0)
      const [x, z] = shape.pointAt(angle, ratio * rough)
      const shade = 0.8 + noise2(s * 0.35, ring * 2.3) * 0.4
      // 首圈必须贴住地面边缘的起伏，否则会露出一条缝
      positions.push(x, ring === 0 ? shape.heightAt(x, z) + 0.01 : y, z)
      colors.push(color.r * shade, color.g * shade, color.b * shade)
      if (ring === profile.length - 1) continue
      const a = ring * SEGMENTS + s
      const b = ring * SEGMENTS + ((s + 1) % SEGMENTS)
      indices.push(a, b, a + SEGMENTS, b, b + SEGMENTS, a + SEGMENTS)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
