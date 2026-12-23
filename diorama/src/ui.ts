import { element } from './dom'
import { ICONS } from './icons'
import { type LightState } from './lighting'
import { clamp } from './random'
import { type ActionId, type ChoiceSpec, type ParamSpec, type Settings, type SliderSpec, type SwatchSpec, type ToolId, type ToolSpec, TOOLS } from './tools'
import './style.css'

const ACTIONS: Record<ActionId, { name: string; hotkey: string; tint: string }> = {
  undo: { name: '撤销', hotkey: 'Z', tint: '#b0623f' },
  daynight: { name: '白天', hotkey: 'D', tint: '#45438a' },
  worlds: { name: '世界', hotkey: 'N', tint: '#5a4fa0' },
}

/** 让 CSS 边框和 SVG 图标带一点手绘抖动。 */
const ROUGH_FILTER = `<svg class="defs"><filter id="rough" x="-10%" y="-10%" width="120%" height="120%">
  <feTurbulence type="fractalNoise" baseFrequency=".055" numOctaves="2" seed="4"/>
  <feDisplacementMap in="SourceGraphic" scale="2.6"/></filter></svg>`

const RAYS = `<svg class="rays" viewBox="0 0 74 74">${Array.from({ length: 16 }, (_, i) =>
  `<path d="M37 5v5" stroke="#fff3c4" stroke-width="2" stroke-linecap="round" transform="rotate(${i * 22.5} 37 37)"/>`).join('')}</svg>`

export interface UiHandlers {
  onTool(tool: ToolId | null): void
  onAction(action: ActionId): void
  onSetting(tool: ToolId): void
  onAzimuth(angle: number): void
  onResetLight(): void
}

export class Ui {
  private active: ToolId | null = null
  private readonly buttons = new Map<ToolId | ActionId, HTMLButtonElement>()
  private readonly panel = element('div', 'panel')
  private readonly toastBox = element('div', 'toast')
  private readonly hint = element('div', 'hint', '左键 涂画 · 右键拖动 旋转<br>滚轮 缩放 · Shift + 右键 平移')
  private toastTimer = 0

  constructor(
    root: HTMLElement,
    private settings: Settings,
    private getLight: () => LightState,
    private handlers: UiHandlers,
  ) {
    root.insertAdjacentHTML('beforeend', ROUGH_FILTER)
    this.toastBox.setAttribute('role', 'status')
    this.panel.hidden = true
    root.append(this.createToolbar(), this.panel, this.toastBox, this.hint)
    window.addEventListener('keydown', (event) => this.handleKey(event))
    window.addEventListener('resize', () => this.positionPanel())
  }

  selectTool(tool: ToolId | null) {
    this.active = tool
    TOOLS.forEach(({ id }) => {
      const button = this.buttons.get(id)!
      button.classList.toggle('is-active', id === tool)
      button.setAttribute('aria-pressed', String(id === tool))
    })
    this.renderPanel()
    this.handlers.onTool(tool)
  }

  showDay(isDay: boolean) {
    const button = this.buttons.get('daynight')!
    button.querySelector('svg')!.outerHTML = isDay ? ICONS.sun : ICONS.daynight
    button.style.setProperty('--tint', isDay ? '#a9845c' : ACTIONS.daynight.tint)
    button.querySelector('.tip')!.firstChild!.textContent = isDay ? '夜晚' : '白天'
  }

  toast(message: string) {
    this.toastBox.textContent = message
    this.toastBox.classList.add('is-visible')
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => this.toastBox.classList.remove('is-visible'), 2200)
  }

  hideHint() {
    this.hint.classList.add('is-gone')
  }

  /** 灯光状态从别处改变（重置、撤销）后刷新面板。 */
  renderPanel() {
    const spec = TOOLS.find(({ id }) => id === this.active)
    this.panel.hidden = !spec
    if (!spec) return
    this.panel.style.setProperty('--accent', spec.accent)
    const rows = element('div', 'rows')
    rows.append(...spec.params.map((param) => this.createRow(spec, param)))
    if (spec.id === 'light') rows.append(this.createResetRow())
    this.panel.replaceChildren(...(spec.id === 'light' ? [this.createDial(), rows] : [rows]))
    this.positionPanel()
  }

  private createToolbar() {
    const bar = element('nav', 'toolbar')
    const gap = () => element('span', 'gap')
    const tools = TOOLS.map((spec) =>
      this.createButton(spec.id, spec, () => this.selectTool(this.active === spec.id ? null : spec.id)))
    const [undo, daynight, worlds] = (Object.keys(ACTIONS) as ActionId[]).map((id) =>
      this.createButton(id, ACTIONS[id], () => this.handlers.onAction(id)))
    bar.append(...tools.slice(0, 10), gap(), undo, gap(), ...tools.slice(10), daynight, gap(), worlds)
    return bar
  }

  private createButton(id: ToolId | ActionId, spec: Pick<ToolSpec, 'name' | 'hotkey' | 'tint'>, onClick: () => void) {
    const button = element('button', 'tool', `${ICONS[id]}${RAYS}<span class="tip">${spec.name}<kbd>${spec.hotkey}</kbd></span>`)
    button.style.setProperty('--tint', spec.tint)
    button.setAttribute('aria-label', spec.name)
    button.addEventListener('click', () => {
      onClick()
      // 留着焦点的话，之后按空格会再次触发这个按钮
      button.blur()
    })
    this.buttons.set(id, button)
    return button
  }

  private positionPanel() {
    if (!this.active || this.panel.hidden) return
    const box = this.buttons.get(this.active)!.getBoundingClientRect()
    const half = this.panel.offsetWidth / 2 + 10
    this.panel.style.left = `${clamp(box.left + box.width / 2, half, Math.max(half, window.innerWidth - half))}px`
  }

  private createRow(spec: ToolSpec, param: ParamSpec) {
    const row = element('div', 'row', `<span>${param.label}</span>`)
    const values = this.settings[spec.id] as Record<string, number>
    const update = (value: number) => {
      values[param.key] = value
      this.handlers.onSetting(spec.id)
    }
    row.append(param.type === 'slider'
      ? createSlider(param, values[param.key], update)
      : createOptions(param, values[param.key], update))
    return row
  }

  private createResetRow() {
    const row = element('div', 'row', '<span>重置</span>')
    const button = element('button', 'choice', '恢复默认')
    button.addEventListener('click', () => this.handlers.onResetLight())
    row.append(button)
    return row
  }

  private createDial() {
    const dial = element('button', 'dial', `<span class="core">${ICONS.worlds}</span><span class="sun">${ICONS.sun}</span>`)
    dial.setAttribute('aria-label', '光照方向')
    const show = (angle: number) => {
      dial.style.setProperty('--dx', `${Math.cos(angle) * 28}px`)
      dial.style.setProperty('--dy', `${Math.sin(angle) * 28}px`)
    }
    const turn = (angle: number) => {
      show(angle)
      this.handlers.onAzimuth(angle)
    }
    const follow = (event: PointerEvent) => {
      const box = dial.getBoundingClientRect()
      turn(Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2))
    }
    dial.addEventListener('pointerdown', (event) => {
      dial.setPointerCapture(event.pointerId)
      follow(event)
    })
    dial.addEventListener('pointermove', (event) => {
      if (dial.hasPointerCapture(event.pointerId)) follow(event)
    })
    dial.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: -0.15, ArrowRight: 0.15 }[event.key]
      if (step) turn(this.getLight().azimuth + step)
    })
    show(this.getLight().azimuth)
    return dial
  }

  private handleKey(event: KeyboardEvent) {
    // 弹窗里要能正常打字和按 Esc
    if (document.querySelector('dialog[open]')) return
    const key = event.key.toUpperCase()
    if (key === 'Z' && !event.shiftKey) {
      event.preventDefault()
      this.handlers.onAction('undo')
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
    if (key === 'ESCAPE') this.selectTool(null)
    const tool = TOOLS.find(({ hotkey }) => hotkey === key)
    if (tool) this.selectTool(this.active === tool.id ? null : tool.id)
    const action = (Object.keys(ACTIONS) as ActionId[]).find((id) => ACTIONS[id].hotkey === key)
    if (action) this.handlers.onAction(action)
  }
}

function createSlider({ label, min, max }: SliderSpec, value: number, onChange: (value: number) => void) {
  const input = element('input', '')
  Object.assign(input, { type: 'range', min: String(min), max: String(max), step: String((max - min) / 200) })
  input.value = String(value)
  input.setAttribute('aria-label', label)
  const showFill = () => input.style.setProperty('--fill', `${((Number(input.value) - min) / (max - min)) * 100}%`)
  input.addEventListener('input', () => {
    showFill()
    onChange(Number(input.value))
  })
  showFill()
  return input
}

function createOptions(spec: SwatchSpec | ChoiceSpec, value: number, onChange: (value: number) => void) {
  const box = element('div', 'options')
  const labels = spec.type === 'swatch' ? spec.colors : spec.options
  const buttons = labels.map((label, i) => {
    const button = element('button', spec.type === 'swatch' ? 'swatch' : 'choice', spec.type === 'choice' ? label : '')
    if (spec.type === 'swatch') button.style.setProperty('--color', label)
    button.setAttribute('aria-label', `${spec.label} ${spec.type === 'swatch' ? i + 1 : label}`)
    button.addEventListener('click', () => {
      press(i)
      onChange(i)
    })
    return button
  })
  const press = (selected: number) =>
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)))
  press(value)
  box.append(...buttons)
  return box
}
