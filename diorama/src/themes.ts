import { type FlowerColor } from './plants'

export type ThemeId = 'forest' | 'sakura' | 'autumn' | 'snow' | 'desert'

export const WEATHER_NAMES = ['晴', '多云', '雨', '雷雨', '雪', '雾']

export interface Theme {
  name: string
  grass: { root: string; low: string; high: string; rim: string; length: number }
  soil: string
  path: string
  water: { deep: string; shallow: string }
  /** 乘到灌木顶点色上的线性系数；绿色要变成橙色，红通道必须大于 1 */
  bushTint: [number, number, number]
  rockTint: string
  nightSky: string
  daySky: string
  /** 常年积雪 0..1 */
  snow: number
  bushCount: number
  flowers: FlowerColor[]
  /** 初始两棵树的叶色编号 */
  leaves: [pine: number, broadleaf: number]
  /** 自动天气的抽取权重，顺序同 WEATHER_NAMES */
  climate: number[]
}

export const THEMES: Record<ThemeId, Theme> = {
  forest: {
    name: '森林',
    grass: { root: '#2f6540', low: '#6da245', high: '#a5c653', rim: '#3f8250', length: 0.55 },
    soil: '#3d6b38', path: '#e0a27c', water: { deep: '#3a7d7c', shallow: '#66b3a2' },
    bushTint: [1, 1, 1], rockTint: '#ffffff', nightSky: '#262747', daySky: '#50527f',
    snow: 0, bushCount: 72, flowers: [0, 2, 1], leaves: [0, 1], climate: [4, 3, 2, 1, 0, 1],
  },
  sakura: {
    name: '樱花谷',
    grass: { root: '#3a6a4c', low: '#7fae62', high: '#b9d083', rim: '#58916a', length: 0.42 },
    soil: '#4c7048', path: '#e8c3b2', water: { deep: '#4a7d9c', shallow: '#8cc2cf' },
    bushTint: [1.5, 1, 1.2], rockTint: '#ffe6f4', nightSky: '#33264a', daySky: '#6d567f',
    snow: 0, bushCount: 54, flowers: [1, 0, 1], leaves: [0, 4], climate: [4, 3, 2, 0, 0, 2],
  },
  autumn: {
    name: '秋林',
    grass: { root: '#5b4a2c', low: '#a5883c', high: '#d6b04e', rim: '#8a6a38', length: 0.6 },
    soil: '#5e4a30', path: '#c98f68', water: { deep: '#3b6a74', shallow: '#74a69e' },
    bushTint: [3.4, 0.95, 0.5], rockTint: '#f6dcd6', nightSky: '#2c2440', daySky: '#66506a',
    snow: 0, bushCount: 64, flowers: [3, 0, 3], leaves: [3, 5], climate: [3, 4, 3, 1, 0, 2],
  },
  snow: {
    name: '雪原',
    grass: { root: '#3f6470', low: '#7ea2a4', high: '#b2cbc6', rim: '#628a92', length: 0.32 },
    soil: '#6d8790', path: '#b9a79f', water: { deep: '#4d86a8', shallow: '#a5d4e0' },
    bushTint: [0.9, 1.1, 1.6], rockTint: '#d6e6ff', nightSky: '#1f2c4c', daySky: '#5a6e94',
    snow: 0.75, bushCount: 42, flowers: [0, 2, 0], leaves: [2, 2], climate: [3, 2, 0, 0, 5, 2],
  },
  desert: {
    name: '荒原',
    grass: { root: '#7a5a38', low: '#b59a58', high: '#d9c07c', rim: '#a08450', length: 0.16 },
    soil: '#c4935e', path: '#e6bd86', water: { deep: '#2f8486', shallow: '#74c9b4' },
    bushTint: [2.2, 1.2, 0.8], rockTint: '#ffcfae', nightSky: '#2b2342', daySky: '#7a5c6c',
    snow: 0, bushCount: 22, flowers: [3, 3, 1], leaves: [1, 3], climate: [7, 2, 1, 0, 0, 1],
  },
}
