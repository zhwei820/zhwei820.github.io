import * as THREE from 'three'
import { uniforms } from './materials'
import { clamp, createRandom, lerp } from './random'
import { type Theme } from './themes'

export interface WeatherState {
  /** WEATHER_NAMES 的下标 */
  kind: number
  /** 0..1 */
  intensity: number
  /** 1 表示按气候自动变化 */
  auto: number
}

/** 天气对灯光的影响，由 Lighting 消费。 */
export interface Mood {
  /** 0..1，天色变暗变灰的程度 */
  gloom: number
  /** 0..1，闪电亮度 */
  flash: number
}

interface Blend { cloud: number; rain: number; snow: number; fog: number; gloom: number; gust: number }

const RECIPES: Blend[] = [
  { cloud: 0, rain: 0, snow: 0, fog: 0, gloom: 0, gust: 0 },
  { cloud: 1, rain: 0, snow: 0, fog: 0, gloom: 0.35, gust: 0.12 },
  { cloud: 0.5, rain: 0.65, snow: 0, fog: 0.12, gloom: 0.6, gust: 0.15 },
  { cloud: 0.7, rain: 1, snow: 0, fog: 0.15, gloom: 1, gust: 0.5 },
  { cloud: 0.4, rain: 0, snow: 1, fog: 0.15, gloom: 0.3, gust: 0.05 },
  { cloud: 0.1, rain: 0, snow: 0, fog: 1, gloom: 0.35, gust: 0 },
]
const STORM = 3

const AREA = { x: 21, y: 9.5, z: 16 }
const RAIN_DROPS = 1500
const SNOW_FLAKES = 1300
const FOG_BANKS = 26
/** 积满 / 化完大约需要的秒数 */
const SNOW_SETTLE_SECONDS = 14
const SNOW_MELT_SECONDS = 22

const FALLING = /* glsl */ `
uniform float uTime, uWind, uAmount;
attribute vec4 aSeed;
vec3 fall(float speed, float drift) {
  float y = fract(aSeed.y - uTime * speed);
  vec3 p = (vec3(aSeed.x, y, aSeed.z) - vec3(0.5, 0.0, 0.5)) * vec3(${AREA.x.toFixed(1)}, ${AREA.y.toFixed(1)}, ${AREA.z.toFixed(1)});
  p.xz += vec2(0.8, 0.45) * uWind * drift * p.y;
  return p;
}`

const RAIN_VERTEX = /* glsl */ `
${FALLING}
varying float vAlpha;
void main() {
  vec3 p = fall(mix(1.3, 1.9, aSeed.w), -0.35);
  p.y += position.y * 0.55;
  p.xz -= vec2(0.8, 0.45) * uWind * 0.35 * position.y * 0.55;
  vAlpha = step(fract(aSeed.w * 37.0), uAmount) * (0.12 + 0.3 * position.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`

const RAIN_FRAGMENT = /* glsl */ `
varying float vAlpha;
void main() { gl_FragColor = vec4(0.62, 0.76, 0.95, vAlpha); }`

const SNOW_VERTEX = /* glsl */ `
${FALLING}
uniform float uPixelScale;
varying float vAlpha;
void main() {
  vec3 p = fall(mix(0.07, 0.13, aSeed.w), -0.5);
  p.x += sin(uTime * 0.9 + aSeed.w * 40.0) * 0.3;
  p.z += cos(uTime * 0.7 + aSeed.x * 40.0) * 0.3;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vAlpha = step(fract(aSeed.w * 37.0), uAmount) * smoothstep(0.0, 0.5, p.y) * 0.9;
  gl_PointSize = uPixelScale * mix(0.05, 0.12, aSeed.z) / -mv.z;
  gl_Position = projectionMatrix * mv;
}`

const SNOW_FRAGMENT = /* glsl */ `
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(0.88, 0.93, 1.0, vAlpha * smoothstep(1.0, 0.35, d));
}`

/** 雾团是始终朝向镜头的柔边圆片，贴着地面缓慢横移。 */
const FOG_VERTEX = /* glsl */ `
uniform float uTime;
attribute vec4 aSeed;
varying vec2 vUv2;
varying float vFade;
void main() {
  float x = fract(aSeed.x + uTime * mix(0.004, 0.012, aSeed.w));
  vec3 center = vec3((x - 0.5) * 18.0, mix(0.4, 1.7, aSeed.y), (aSeed.z - 0.5) * 9.0);
  vec4 mv = modelViewMatrix * vec4(center, 1.0);
  mv.xy += position.xy * vec2(5.0, 2.0) * mix(0.8, 1.4, aSeed.w);
  vUv2 = position.xy;
  vFade = smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x);
  gl_Position = projectionMatrix * mv;
}`

const FOG_FRAGMENT = /* glsl */ `
uniform float uAmount;
varying vec2 vUv2;
varying float vFade;
void main() {
  float soft = smoothstep(1.0, 0.0, length(vUv2));
  soft *= soft;
  gl_FragColor = vec4(0.62, 0.68, 0.82, soft * vFade * uAmount * 0.26);
}`

function createSeeds(count: number, seed: number) {
  const random = createRandom(seed)
  return Float32Array.from({ length: count * 4 }, random)
}

export class Weather {
  readonly mood: Mood = { gloom: 0, flash: 0 }
  private blend: Blend = { ...RECIPES[0] }
  private snowCover = 0
  private baseSnow = 0
  private climate: number[] = [1, 0, 0, 0, 0, 0]
  private nextChangeIn = 40
  private nextBoltIn = 3
  private readonly pixelScale = { value: 1000 }
  private readonly amounts = { rain: { value: 0 }, snow: { value: 0 }, fog: { value: 0 } }
  private readonly layers: { mesh: THREE.Object3D; amount: { value: number } }[]
  private readonly clouds = createClouds()
  onAutoChange = () => {}

  constructor(scene: THREE.Scene, private state: WeatherState) {
    this.layers = [
      { mesh: this.createRain(), amount: this.amounts.rain },
      { mesh: this.createSnow(), amount: this.amounts.snow },
      { mesh: this.createFog(), amount: this.amounts.fog },
    ]
    this.layers.forEach(({ mesh }) => {
      mesh.frustumCulled = false
      scene.add(mesh)
    })
    scene.add(this.clouds)
  }

  get gust() {
    return this.blend.gust
  }

  /** 进入一个世界：立即到位，不从上一个世界的天气过渡。 */
  enter(theme: Theme) {
    this.climate = theme.climate
    this.baseSnow = theme.snow
    this.blend = this.targetBlend()
    this.snowCover = Math.max(this.baseSnow, this.blend.snow * 0.8)
    this.nextChangeIn = lerp(35, 80, Math.random())
  }

  resize(pixelScale: number) {
    this.pixelScale.value = pixelScale
  }

  update(delta: number, camera: THREE.Camera) {
    if (this.state.auto) this.tickClimate(delta)
    const target = this.targetBlend()
    const k = 1 - Math.exp(-delta * 1.1)
    for (const key of Object.keys(target) as (keyof Blend)[]) {
      this.blend[key] = lerp(this.blend[key], target[key], k)
    }
    this.settleSnow(delta)
    this.tickLightning(delta)
    this.mood.gloom = this.blend.gloom
    uniforms.uRain.value = this.blend.rain
    uniforms.uCloud.value = this.blend.cloud
    uniforms.uSnow.value = this.snowCover
    this.amounts.rain.value = this.blend.rain
    this.amounts.snow.value = this.blend.snow
    this.amounts.fog.value = this.blend.fog
    this.layers.forEach(({ mesh, amount }) => { mesh.visible = amount.value > 0.01 })
    this.updateClouds(camera)
  }

  private targetBlend(): Blend {
    const recipe = RECIPES[this.state.kind]
    const strength = lerp(0.3, 1, this.state.intensity)
    return Object.fromEntries(Object.entries(recipe).map(([key, v]) => [key, v * strength])) as unknown as Blend
  }

  private settleSnow(delta: number) {
    const goal = Math.max(this.baseSnow, this.blend.snow)
    const rate = goal > this.snowCover ? delta / SNOW_SETTLE_SECONDS : -delta / SNOW_MELT_SECONDS
    const next = this.snowCover + rate
    this.snowCover = rate > 0 ? Math.min(goal, next) : Math.max(goal, next)
  }

  private tickLightning(delta: number) {
    this.mood.flash *= Math.exp(-delta * 7)
    if (this.state.kind !== STORM) return
    this.nextBoltIn -= delta
    if (this.nextBoltIn > 0) return
    this.mood.flash = lerp(0.6, 1, Math.random())
    // 偶尔紧跟一次余闪
    this.nextBoltIn = Math.random() < 0.35 ? 0.14 : lerp(3, 9, Math.random())
  }

  private tickClimate(delta: number) {
    this.nextChangeIn -= delta
    if (this.nextChangeIn > 0) return
    this.nextChangeIn = lerp(35, 80, Math.random())
    this.state.kind = this.pickFromClimate()
    this.onAutoChange()
  }

  private pickFromClimate() {
    const weights = this.climate.map((weight, kind) => (kind === this.state.kind ? 0 : weight))
    let roll = Math.random() * weights.reduce((sum, w) => sum + w, 0)
    const picked = weights.findIndex((weight) => (roll -= weight) < 0)
    return Math.max(0, picked)
  }

  /** 云始终停在岛的远侧，转镜头也不会挡住岛面。 */
  private updateClouds(camera: THREE.Camera) {
    const amount = clamp(Math.max(this.blend.cloud, this.blend.rain, this.blend.snow * 0.8), 0, 1)
    this.clouds.visible = amount > 0.02
    this.clouds.rotation.y = Math.atan2(camera.position.x, camera.position.z)
    const material = this.clouds.userData.material as THREE.MeshLambertMaterial
    material.color.set('#e6e4f4').lerp(new THREE.Color('#77799c'), this.blend.gloom)
    this.clouds.children.forEach((cloud, i) => {
      cloud.scale.setScalar(Math.max(0.001, amount) * (0.85 + (i % 3) * 0.16))
      cloud.position.x = cloud.userData.x + Math.sin(uniforms.uTime.value * 0.12 + i * 2.1) * 0.6
    })
  }

  private createMaterial(vertexShader: string, fragmentShader: string, amount: { value: number }) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uWind: uniforms.uWind, uAmount: amount, uPixelScale: this.pixelScale },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
    })
  }

  private createRain() {
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0], 3))
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(createSeeds(RAIN_DROPS, 71), 4))
    return new THREE.LineSegments(geometry, this.createMaterial(RAIN_VERTEX, RAIN_FRAGMENT, this.amounts.rain))
  }

  private createSnow() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SNOW_FLAKES * 3), 3))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(createSeeds(SNOW_FLAKES, 72), 4))
    return new THREE.Points(geometry, this.createMaterial(SNOW_VERTEX, SNOW_FRAGMENT, this.amounts.snow))
  }

  private createFog() {
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(createSeeds(FOG_BANKS, 73), 4))
    const material = this.createMaterial(FOG_VERTEX, FOG_FRAGMENT, this.amounts.fog)
    // 雾片会和草、树相交，开深度测试会切出硬边
    material.depthTest = false
    return new THREE.Mesh(geometry, material)
  }
}

function createClouds() {
  const group = new THREE.Group()
  const material = new THREE.MeshLambertMaterial({ emissive: '#8f93b8', emissiveIntensity: 0.45 })
  const puff = new THREE.IcosahedronGeometry(1, 4)
  const random = createRandom(74)
  for (const [x, y] of [[-7.4, 4.6], [-4.1, 6.3], [4.4, 6.2], [7.6, 4.4]]) {
    const cloud = new THREE.Group()
    for (let i = 0; i < 6; i++) {
      const part = new THREE.Mesh(puff, material)
      const side = (i - 2.5) / 2.5
      const size = lerp(0.85, 0.45, Math.abs(side)) * lerp(0.85, 1.15, random())
      part.position.set(side * 1.45, size * 0.35 + random() * 0.12, (random() - 0.5) * 0.7)
      part.scale.set(size * 1.1, size * 0.78, size)
      cloud.add(part)
    }
    cloud.userData.x = x
    cloud.position.set(x, y, -5.5)
    group.add(cloud)
  }
  group.userData.material = material
  return group
}
