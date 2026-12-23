export type Random = () => number

/** mulberry32：同一种子必得同一序列，存档只记种子就能还原形状。 */
export function createRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const randomSeed = () => Math.floor(Math.random() * 0xffffffff)

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export function smoothstep(min: number, max: number, v: number) {
  const t = clamp((v - min) / (max - min), 0, 1)
  return t * t * (3 - 2 * t)
}

function hash2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** 二维值噪声，返回 0..1。 */
export function noise2(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const top = lerp(hash2(ix, iy), hash2(ix + 1, iy), ux)
  const bottom = lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux)
  return lerp(top, bottom, uy)
}
