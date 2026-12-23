import { type Item, ROUND_BUSHES, VARIANTS } from './items'
import { type IslandShape } from './island'
import { type GroundMask, type Stamp } from './mask'
import { createRandom, lerp, type Random, randomSeed } from './random'
import { type Theme } from './themes'

type Draft = Omit<Item, 'id'>

export const spin = (random: Random) => random() * Math.PI * 2

/** 大多是圆灌木，偶尔混入长叶丛，避免一排灌木看起来像复制粘贴。 */
export const pickBushVariant = (random: Random) =>
  random() < 0.72
    ? Math.floor(random() * ROUND_BUSHES)
    : ROUND_BUSHES + Math.floor(random() * (VARIANTS.bush - ROUND_BUSHES))

/** 新岛的初始布置：岛缘灌木、小路、水塘、散石、花丛和两棵树。 */
export function furnishIsland(shape: IslandShape, mask: GroundMask, theme: Theme): Item[] {
  const random = createRandom(shape.seed + 1)
  mask.reset(shape, theme.grass.length)
  paintPath(mask, shape, random)
  const pond = { x: shape.radiusAt(0) * 0.5, z: -0.9 }
  for (let i = 0; i < 5; i++) {
    mask.paint('water', { x: pond.x + (i - 2) * 0.42, z: pond.z + Math.sin(i) * 0.2, radius: 0.85 })
  }
  const drafts = [
    ...rimBushes(shape, random, theme.bushCount),
    ...pondRocks(pond, random),
    ...scatteredRocks(shape, random),
    ...flowerPatches(shape, random, theme),
    ...starterTrees(theme),
    ...starterAnimals(shape, random),
  ].filter(({ x, z }) => mask.groundAt(x, z) === 'grass')
  mask.showImmediately()
  return drafts.map((draft, i) => ({ ...draft, id: i + 1 }))
}

function paintPath(mask: GroundMask, shape: IslandShape, random: Random) {
  const [endX, endZ] = shape.pointAt(1.25, 0.93)
  const start = { x: -1.9, z: 0.3 }
  const bend = lerp(0.6, 1.2, random())
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const stamp: Stamp = {
      x: lerp(start.x, endX, t) + Math.sin(t * Math.PI * 2) * bend * 0.6,
      z: lerp(start.z, endZ, t),
      radius: 0.42,
    }
    mask.paint('path', stamp)
  }
}

function rimBushes(shape: IslandShape, random: Random, count: number): Draft[] {
  return Array.from({ length: count }, (_, i) => {
    const [x, z] = shape.pointAt(((i + random() * 0.7) / count) * Math.PI * 2, lerp(0.84, 0.955, random()))
    return { kind: 'bush', x, z, scale: lerp(0.6, 1.2, random()), rotation: spin(random), variant: pickBushVariant(random) }
  })
}

const rockAt = (x: number, z: number, scale: number, random: Random): Draft => ({
  kind: 'rock', x, z, scale, rotation: spin(random), variant: Math.floor(random() * VARIANTS.rock),
})

function pondRocks(pond: { x: number; z: number }, random: Random): Draft[] {
  return Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI * 0.95 + i * 0.3
    return rockAt(pond.x + Math.cos(angle) * 2.0, pond.z + Math.sin(angle) * 1.25, lerp(0.26, 0.46, random()), random)
  })
}

function scatteredRocks(shape: IslandShape, random: Random): Draft[] {
  return Array.from({ length: 6 }, () => shape.pointAt(spin(random), lerp(0.55, 0.8, random())))
    .flatMap(([x, z]) => [
      rockAt(x, z, lerp(0.38, 0.6, random()), random),
      rockAt(x + 0.6, z + 0.25, lerp(0.2, 0.32, random()), random),
    ])
}

function flowerPatches(shape: IslandShape, random: Random, theme: Theme): Draft[] {
  const [main, accent, extra] = theme.flowers
  const patches = [
    ...Array.from({ length: 11 }, () => ({ color: main, count: 9, spread: 0.8 })),
    ...Array.from({ length: 15 }, () => ({ color: accent, count: 2, spread: 0.18 })),
    ...Array.from({ length: 3 }, () => ({ color: extra, count: 6, spread: 0.6 })),
  ]
  return patches.flatMap(({ color, count, spread }) => {
    const [cx, cz] = shape.pointAt(spin(random), Math.sqrt(random()) * 0.82)
    return Array.from({ length: count }, (): Draft => ({
      kind: 'flower',
      x: cx + (random() - 0.5) * 2 * spread,
      z: cz + (random() - 0.5) * 2 * spread,
      scale: lerp(0.6, 0.95, random()),
      rotation: spin(random),
      variant: color,
    }))
  })
}

function starterTrees({ leaves }: Theme): Draft[] {
  const tree = (x: number, z: number, scale: number, kind: 'pine' | 'broadleaf', leaf: number): Draft => ({
    kind: 'tree', x, z, scale, rotation: 0, variant: 0, tree: { kind, leaf, fullness: 0.75, seed: randomSeed() },
  })
  return [tree(0.5, -2.9, 1.25, 'pine', leaves[0]), tree(-3.9, -2, 1.2, 'broadleaf', leaves[1])]
}

function starterAnimals(shape: IslandShape, random: Random): Draft[] {
  return Array.from({ length: 4 }, () => {
    const [x, z] = shape.pointAt(spin(random), lerp(0.2, 0.7, random()))
    return { kind: 'animal', x, z, scale: lerp(1.2, 1.5, random()), rotation: spin(random), variant: Math.floor(random() * VARIANTS.animal) }
  })
}
