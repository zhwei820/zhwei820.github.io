import { type WeatherState } from './weather'
import { WEATHER_NAMES } from './themes'
import { FLOWER_COLORS, LEAF_COLORS } from './plants'
import { ANIMAL_NAMES, FOOD_NAMES } from './animals'

export type ToolId = 'grass' | 'flower' | 'bush' | 'tree' | 'rock' | 'animal' | 'feed' | 'path' | 'water' | 'erase' | 'light' | 'wind' | 'weather'
export type ActionId = 'undo' | 'daynight' | 'worlds'

export interface SliderSpec { type: 'slider'; key: string; label: string; min: number; max: number }
export interface SwatchSpec { type: 'swatch'; key: string; label: string; colors: string[] }
export interface ChoiceSpec { type: 'choice'; key: string; label: string; options: string[] }
export type ParamSpec = SliderSpec | SwatchSpec | ChoiceSpec

export interface ToolSpec {
  id: ToolId
  name: string
  hotkey: string
  tint: string
  accent: string
  params: ParamSpec[]
}

const slider = (key: string, label: string, min: number, max: number): SliderSpec =>
  ({ type: 'slider', key, label, min, max })

export const TOOLS: ToolSpec[] = [
  { id: 'grass', name: '草地', hotkey: 'G', tint: '#5d7440', accent: '#b5cf62',
    params: [slider('brush', '笔刷', 0.3, 2.4), slider('length', '长度', 0.05, 1)] },
  { id: 'flower', name: '花', hotkey: 'F', tint: '#8378b8', accent: '#f0e8ff',
    params: [slider('brush', '笔刷', 0.2, 1.8), slider('size', '花朵大小', 0.5, 1.6),
      { type: 'swatch', key: 'color', label: '颜色', colors: FLOWER_COLORS }] },
  { id: 'bush', name: '灌木', hotkey: 'B', tint: '#46653f', accent: '#9cc06a',
    params: [slider('size', '大小', 0.35, 1.5)] },
  { id: 'tree', name: '树', hotkey: 'T', tint: '#b5894a', accent: '#f2c766',
    params: [slider('size', '大小', 0.35, 1.5),
      { type: 'choice', key: 'kind', label: '种类', options: ['冷杉', '阔叶'] },
      { type: 'swatch', key: 'leaf', label: '叶色', colors: LEAF_COLORS.map(([, outer]) => outer) },
      slider('fullness', '茂密', 0, 1)] },
  { id: 'rock', name: '石头', hotkey: 'R', tint: '#7a6ca6', accent: '#d8c8f0',
    params: [slider('size', '大小', 0.18, 1.2)] },
  { id: 'animal', name: '小动物', hotkey: 'A', tint: '#b07a52', accent: '#f4d9b0',
    params: [{ type: 'choice', key: 'kind', label: '种类', options: [...ANIMAL_NAMES, '随机'] },
      slider('size', '大小', 0.8, 2.2)] },
  { id: 'feed', name: '喂食', hotkey: 'H', tint: '#c0703a', accent: '#f7c78a',
    params: [{ type: 'choice', key: 'kind', label: '食物', options: FOOD_NAMES }] },
  { id: 'path', name: '小路', hotkey: 'P', tint: '#4d6b3d', accent: '#e8a878',
    params: [slider('width', '宽度', 0.25, 1.4)] },
  { id: 'water', name: '水', hotkey: 'W', tint: '#4a5590', accent: '#8fd6cf',
    params: [slider('width', '宽度', 0.3, 1.8)] },
  { id: 'erase', name: '橡皮', hotkey: 'E', tint: '#3f6f70', accent: '#f0b8c4',
    params: [slider('brush', '笔刷', 0.2, 2)] },
  { id: 'light', name: '灯光', hotkey: 'L', tint: '#b0596e', accent: '#f6cf5e',
    params: [slider('size', '范围', 2, 10), slider('brightness', '亮度', 0, 1)] },
  { id: 'wind', name: '风', hotkey: 'Q', tint: '#36666a', accent: '#a5dcd0',
    params: [slider('strength', '风力', 0, 1)] },
  { id: 'weather', name: '天气', hotkey: 'Y', tint: '#4b6c9c', accent: '#a9cdf0',
    params: [{ type: 'choice', key: 'kind', label: '天气', options: WEATHER_NAMES },
      slider('intensity', '强度', 0, 1),
      { type: 'choice', key: 'auto', label: '变化', options: ['固定', '自动'] }] },
]

export interface Settings {
  grass: { brush: number; length: number }
  flower: { brush: number; size: number; color: number }
  bush: { size: number }
  tree: { size: number; kind: number; leaf: number; fullness: number }
  rock: { size: number }
  animal: { kind: number; size: number }
  feed: { kind: number }
  path: { width: number }
  water: { width: number }
  erase: { brush: number }
  light: { size: number; brightness: number }
  wind: { strength: number }
  weather: WeatherState
}

export const DEFAULT_SETTINGS: Settings = {
  grass: { brush: 0.9, length: 0.6 },
  flower: { brush: 0.6, size: 0.9, color: 0 },
  bush: { size: 0.75 },
  tree: { size: 0.9, kind: 0, leaf: 0, fullness: 0.75 },
  rock: { size: 0.5 },
  animal: { kind: ANIMAL_NAMES.length, size: 1.4 },
  feed: { kind: 0 },
  path: { width: 0.45 },
  water: { width: 0.8 },
  erase: { brush: 0.6 },
  light: { size: 5.8, brightness: 0.55 },
  wind: { strength: 0.35 },
  weather: { kind: 0, intensity: 0.7, auto: 0 },
}

/** 只有面板、不在地面上涂画的工具。 */
export const PANEL_ONLY: ToolId[] = ['wind', 'weather']

/** 光标圈的半径：告诉玩家这一笔会影响多大范围。 */
export const CURSOR_RADIUS: Record<ToolId, (s: Settings) => number> = {
  grass: (s) => s.grass.brush,
  flower: (s) => s.flower.brush,
  bush: (s) => s.bush.size * 0.8,
  tree: (s) => s.tree.size * 1.3,
  rock: (s) => s.rock.size,
  animal: (s) => s.animal.size * 0.3,
  feed: () => 0.25,
  path: (s) => s.path.width,
  water: (s) => s.water.width,
  erase: (s) => s.erase.brush,
  light: () => 0.25,
  wind: () => 0,
  weather: () => 0,
}
