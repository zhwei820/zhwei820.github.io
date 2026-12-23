import { Brush } from './brush'
import { Garden } from './garden'
import { Stage } from './stage'
import { type ActionId, CURSOR_RADIUS, DEFAULT_SETTINGS, PANEL_ONLY, type ToolId } from './tools'
import { Ui } from './ui'
import { WorldPanel } from './world-panel'
import { Worlds } from './worlds'

const SAVE_DELAY_MS = 800
const SLOW_FRAME_SECONDS = 1 / 32
const PROBE_FRAMES = 90

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const settings = structuredClone(DEFAULT_SETTINGS)
const stage = new Stage(canvas)
const garden = new Garden(stage.scene, settings)
let activeTool: ToolId | null = null
let saveTimer = 0

const uiRoot = document.querySelector<HTMLElement>('#ui')!
const ui = new Ui(uiRoot, settings, () => garden.lighting.state, {
  onTool: (tool) => { activeTool = tool },
  onAction: (action) => ACTIONS[action](),
  onSetting: (tool) => {
    if (tool === 'light') garden.lighting.change(settings.light)
    scheduleSave()
  },
  onAzimuth: (azimuth) => {
    garden.lighting.change({ azimuth })
    scheduleSave()
  },
  onResetLight: () => {
    garden.resetLight()
    ui.renderPanel()
  },
})

const ACTIONS: Record<ActionId, () => void> = {
  undo: () => { if (!garden.undo()) ui.toast('没有可以撤销的了') },
  daynight: () => {
    const isDay = !garden.lighting.state.isDay
    garden.lighting.change({ isDay })
    ui.showDay(isDay)
    scheduleSave()
  },
  worlds: () => { worldPanel.toggle().catch(reportWorldError) },
}

const brush = new Brush(canvas, stage.camera, stage.scene, {
  canPaint: () => activeTool !== null && !PANEL_ONLY.includes(activeTool),
  isInside: (point) => garden.contains(point),
  tap: (point) => { if (activeTool !== 'animal' && activeTool !== 'feed') garden.startle(point) },
  begin: (point) => {
    ui.hideHint()
    garden.beginStroke(activeTool!, point)
  },
  move: (point) => { if (activeTool) garden.continueStroke(activeTool, point) },
  end: () => garden.endStroke(),
})

const worldPanel = new WorldPanel(uiRoot, {
  list: async () => {
    // 上次保存时植物可能还在生长，重拍一张缩略图
    worlds.markDirty()
    await worlds.save()
    return worlds.list()
  },
  currentId: () => worlds.current.id,
  onSwitch: (id) => changeWorld(() => worlds.switchTo(id)),
  onCreate: (theme) => changeWorld(() => worlds.create(theme)),
  onRename: (id, name) => { worlds.rename(id, name).catch(reportWorldError) },
  onRemove: (id) => changeWorld(() => worlds.remove(id), () => worldPanel.refresh()),
  onReshape: () => {
    garden.changeIsland()
    ui.toast('已重新生成，按 Z 可以回到原来那座')
  },
})

function reportWorldError(error: unknown) {
  console.error('世界存取失败', error)
  ui.toast('世界存取失败，改动可能没有保存')
}

let isChangingWorld = false

/** 切换期间忽略新的切换请求，避免两次加载交错。 */
async function changeWorld(change: () => Promise<void>, afterwards?: () => Promise<void>) {
  if (isChangingWorld) return
  isChangingWorld = true
  try {
    const previous = worlds.current.id
    await change()
    await afterwards?.()
    ui.renderPanel()
    ui.showDay(garden.lighting.state.isDay)
    if (worlds.current.id !== previous) ui.toast(`来到了「${worlds.current.name}」`)
    scheduleSave()
  } catch (error) {
    reportWorldError(error)
  } finally {
    isChangingWorld = false
  }
}

function scheduleSave() {
  worlds.markDirty()
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(saveNow, SAVE_DELAY_MS)
}

function saveNow() {
  clearTimeout(saveTimer)
  worlds.save().catch(reportWorldError)
}

/** 连续统计帧时间，太慢就先降分辨率、再减草。 */
function createPerformanceGuard() {
  let frames = 0
  let elapsed = 0
  let hasReducedResolution = false
  let isExhausted = false
  return (delta: number) => {
    // 切后台再回来的那一帧不算慢
    if (isExhausted || delta > 0.5) return
    frames++
    elapsed += delta
    if (frames < PROBE_FRAMES) return
    const isSlow = elapsed / frames > SLOW_FRAME_SECONDS
    frames = 0
    elapsed = 0
    if (!isSlow) return
    if (!hasReducedResolution) {
      hasReducedResolution = true
      stage.reduceResolution()
    } else {
      isExhausted = !garden.reduceDetail()
    }
    console.info('帧率偏低，已自动降低画质')
  }
}

function startLoop() {
  const guardPerformance = createPerformanceGuard()
  let last = performance.now()
  const frame = (now: number) => {
    const delta = Math.max(0, (now - last) / 1000)
    last = now
    guardPerformance(delta)
    brush.update(activeTool ? Math.max(0.001, CURSOR_RADIUS[activeTool](settings)) : 1)
    stage.render(garden.update(now / 1000, Math.min(delta, 0.1), stage.camera), delta)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

stage.onResize = (pixelScale) => garden.resize(pixelScale)
stage.resize()
const worlds = await Worlds.open(garden, () => stage.captureThumbnail())
garden.onEdited = scheduleSave
garden.onNotice = (message) => ui.toast(message)
garden.weather.onAutoChange = () => {
  ui.renderPanel()
  scheduleSave()
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow() })
ui.showDay(garden.lighting.state.isDay)
startLoop()
if (import.meta.env.DEV) Object.assign(window, { __garden: garden, __stage: stage, __worlds: worlds })
