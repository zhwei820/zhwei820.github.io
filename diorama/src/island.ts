import { clamp, createRandom, noise2, smoothstep } from './random'

/** 遮罩图覆盖的世界边长；岛的最大半径必须小于它的一半。 */
export const WORLD_SIZE = 26

const RADIUS_X = 9.6
const RADIUS_Z = 7
const HARMONICS = [2, 3, 4, 5, 7]
const AMPLITUDES = [0.05, 0.085, 0.05, 0.04, 0.022]

export class IslandShape {
  private phases: number[]

  constructor(readonly seed: number) {
    const random = createRandom(seed)
    this.phases = HARMONICS.map(() => random() * Math.PI * 2)
  }

  /** 岛心到边缘的距离，angle 为世界极角。 */
  radiusAt(angle: number) {
    const c = Math.cos(angle) / RADIUS_X
    const s = Math.sin(angle) / RADIUS_Z
    const ellipse = 1 / Math.sqrt(c * c + s * s)
    const wobble = HARMONICS.reduce(
      (sum, k, i) => sum + Math.sin(angle * k + this.phases[i]) * AMPLITUDES[i],
      1,
    )
    return ellipse * wobble
  }

  pointAt(angle: number, ratio = 1): [number, number] {
    const r = this.radiusAt(angle) * ratio
    return [Math.cos(angle) * r, Math.sin(angle) * r]
  }

  /** 到边缘的近似距离，岛外为负。 */
  edgeDistance(x: number, z: number) {
    return this.radiusAt(Math.atan2(z, x)) - Math.hypot(x, z)
  }

  contains(x: number, z: number, margin = 0) {
    return this.edgeDistance(x, z) > margin
  }

  heightAt(x: number, z: number) {
    const droop = 1 - smoothstep(0, 1.1, this.edgeDistance(x, z))
    const bumps = noise2(x * 0.35 + 40, z * 0.35 + 40) - 0.5
    return bumps * 0.22 - droop * 0.22
  }
}

export const toMaskUnit = (v: number) => clamp(v / WORLD_SIZE + 0.5, 0, 1)
