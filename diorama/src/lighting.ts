import * as THREE from 'three'
import { lerp } from './random'
import { type Mood } from './weather'

export interface LightState {
  x: number
  z: number
  /** 光来向的水平角，弧度 */
  azimuth: number
  /** 光斑半径，世界单位 */
  size: number
  /** 0..1 */
  brightness: number
  isDay: boolean
}

export const DEFAULT_LIGHT: LightState = {
  x: 0, z: 0.8, azimuth: 2.35, size: 5.8, brightness: 0.55, isDay: false,
}

const NIGHT = { sky: '#8fa4dc', ground: '#5a4a90', ambient: 1.25, moon: '#a8c4ee', moonPower: 0.8 }
const DAY = { sky: '#b4c4e8', ground: '#6a5a8c', ambient: 1.7, moon: '#ffe9c4', moonPower: 1.6 }

/** 主光是一盏跟随 state 的暖色聚光灯；平行光只负责给暗部留形体。 */
export class Lighting {
  state: LightState = { ...DEFAULT_LIGHT }
  private shown: LightState = { ...DEFAULT_LIGHT }
  private dayness = 0
  private settled = false
  private readonly hemisphere = new THREE.HemisphereLight()
  private readonly moon = new THREE.DirectionalLight()
  private readonly lamp = new THREE.SpotLight('#ffe6a0')
  private readonly background = new THREE.Color()
  private sky = { night: '#262747', day: '#50527f' }
  private mood: Mood = { gloom: 0, flash: 0 }

  constructor(scene: THREE.Scene) {
    scene.background = this.background
    // 物理衰减会让光斑亮度随灯高变化，这里要的是舞台灯式的恒定亮度
    this.lamp.decay = 0
    this.lamp.penumbra = 1
    this.lamp.castShadow = true
    this.lamp.shadow.mapSize.set(2048, 2048)
    this.lamp.shadow.bias = -0.0008
    this.lamp.shadow.normalBias = 0.03
    this.lamp.shadow.radius = 5
    this.moon.castShadow = true
    this.moon.shadow.mapSize.set(2048, 2048)
    this.moon.shadow.bias = -0.0008
    this.moon.shadow.normalBias = 0.04
    this.moon.shadow.radius = 6
    Object.assign(this.moon.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 })
    scene.add(this.hemisphere, this.moon, this.moon.target, this.lamp, this.lamp.target)
    this.apply()
  }

  change(patch: Partial<LightState>) {
    Object.assign(this.state, patch)
    this.settled = false
  }

  setSky(night: string, day: string) {
    this.sky = { night, day }
    this.apply()
  }

  /** 天气只影响颜色和强度，不动光的方向，所以不需要重算阴影。 */
  setMood({ gloom, flash }: Mood) {
    if (Math.abs(gloom - this.mood.gloom) + Math.abs(flash - this.mood.flash) < 0.001) return
    this.mood = { gloom, flash }
    this.apply()
  }

  /** 缓动到目标状态，返回本帧光照是否变化（调用方据此刷新阴影）。 */
  update(delta: number) {
    if (this.settled) return false
    const k = 1 - Math.exp(-delta * 9)
    const { state, shown } = this
    const turn = Math.atan2(Math.sin(state.azimuth - shown.azimuth), Math.cos(state.azimuth - shown.azimuth))
    const day = (state.isDay ? 1 : 0) - this.dayness
    const remaining = Math.abs(turn) + Math.abs(day) + Math.hypot(state.x - shown.x, state.z - shown.z) +
      Math.abs(state.size - shown.size) + Math.abs(state.brightness - shown.brightness)
    this.settled = remaining < 0.002
    const step = this.settled ? 1 : k
    shown.azimuth += turn * step
    this.dayness += day * step
    for (const key of ['x', 'z', 'size', 'brightness'] as const) {
      shown[key] = lerp(shown[key], state[key], step)
    }
    this.apply()
    return true
  }

  private apply() {
    const { shown, dayness, lamp, moon, hemisphere, sky } = this
    const { gloom, flash } = this.mood
    const mix = (a: string, b: string) => new THREE.Color(a).lerp(new THREE.Color(b), dayness)
    const [dx, dz] = [Math.cos(shown.azimuth), Math.sin(shown.azimuth)]
    const height = 15
    const offset = 8
    lamp.target.position.set(shown.x, 0, shown.z)
    lamp.position.set(shown.x + dx * offset, height, shown.z + dz * offset)
    lamp.angle = Math.atan((shown.size * 1.35) / Math.hypot(height, offset))
    lamp.intensity = lerp(0.8, 8.5, shown.brightness) * lerp(1, 0.75, dayness) * (1 - gloom * 0.5)
    moon.position.set(dx * 14, 20, dz * 14)
    moon.color = mix(NIGHT.moon, DAY.moon)
    moon.intensity = lerp(NIGHT.moonPower, DAY.moonPower, dayness) * (1 - gloom * 0.4) + flash * 4
    hemisphere.color = mix(NIGHT.sky, DAY.sky)
    hemisphere.groundColor = mix(NIGHT.ground, DAY.ground)
    hemisphere.intensity = lerp(NIGHT.ambient, DAY.ambient, dayness) * (1 - gloom * 0.15) + flash * 1.5
    this.background.copy(mix(sky.night, sky.day))
      .lerp(new THREE.Color('#363a52'), gloom * 0.55)
      .lerp(new THREE.Color('#a9b4dc'), flash * 0.45)
  }
}
