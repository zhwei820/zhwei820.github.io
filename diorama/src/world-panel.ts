import { element } from './dom'
import { type ThemeId, THEMES } from './themes'
import { type WorldInfo } from './worlds'

export interface WorldPanelHandlers {
  list(): Promise<WorldInfo[]>
  currentId(): string
  onSwitch(id: string): void
  onCreate(theme: ThemeId): void
  onRename(id: string, name: string): void
  onRemove(id: string): void
  onReshape(): void
}

/** 世界列表弹窗：缩略图卡片 + 按主题新建。 */
export class WorldPanel {
  private readonly dialog = element('dialog', 'worlds')

  constructor(root: HTMLElement, private handlers: WorldPanelHandlers) {
    this.dialog.setAttribute('aria-label', '世界')
    // 焦点落在弹窗自身，否则浏览器会给第一张卡片画焦点框
    this.dialog.autofocus = true
    this.dialog.tabIndex = -1
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.close()
    })
    root.append(this.dialog)
  }

  get isOpen() {
    return this.dialog.open
  }

  async toggle() {
    if (this.isOpen) return this.close()
    await this.refresh()
    this.dialog.showModal()
  }

  close() {
    this.dialog.close()
  }

  async refresh() {
    const worlds = await this.handlers.list()
    const cards = element('div', 'cards')
    cards.append(...worlds.map((world) => this.createCard(world)))
    this.dialog.replaceChildren(
      element('h2', '', '我的世界'), cards,
      element('h2', '', '新建世界'), this.createThemePicker(),
      this.createFooter(),
    )
  }

  private createCard(world: WorldInfo) {
    const isCurrent = world.id === this.handlers.currentId()
    const card = element('article', isCurrent ? 'card is-current' : 'card')
    const open = element('button', 'cover')
    open.setAttribute('aria-label', `进入 ${world.name}`)
    if (world.thumbnail) open.style.backgroundImage = `url(${world.thumbnail})`
    open.addEventListener('click', () => this.runAndClose(() => this.handlers.onSwitch(world.id)))

    const name = element('input', 'name')
    name.value = world.name
    name.maxLength = 12
    name.setAttribute('aria-label', '世界名称')
    name.addEventListener('keydown', (event) => { if (event.key === 'Enter') name.blur() })
    name.addEventListener('change', () => {
      name.value = name.value.trim() || world.name
      this.handlers.onRename(world.id, name.value)
    })
    const line = element('div', 'line')
    line.append(name, this.createRemoveButton(world))
    card.append(open, line)
    return card
  }

  /** 删除不可撤销，要点两次；移开后恢复。 */
  private createRemoveButton(world: WorldInfo) {
    const button = element('button', 'remove', '删除')
    let isArmed = false
    const arm = (armed: boolean) => {
      isArmed = armed
      button.textContent = armed ? '确认删除' : '删除'
      button.classList.toggle('is-armed', armed)
    }
    button.addEventListener('click', () => (isArmed ? this.handlers.onRemove(world.id) : arm(true)))
    button.addEventListener('blur', () => arm(false))
    button.addEventListener('pointerleave', () => arm(false))
    return button
  }

  private createThemePicker() {
    const box = element('div', 'themes')
    box.append(...(Object.keys(THEMES) as ThemeId[]).map((id) => {
      const { name, grass, water, nightSky } = THEMES[id]
      const button = element('button', 'theme', `<i></i>${name}`)
      button.style.setProperty('--swatch', `linear-gradient(150deg, ${grass.high}, ${grass.low} 45%, ${water.shallow} 46%, ${water.deep} 68%, ${nightSky} 69%)`)
      button.addEventListener('click', () => this.runAndClose(() => this.handlers.onCreate(id)))
      return button
    }))
    return box
  }

  private createFooter() {
    const footer = element('div', 'footer')
    const reshape = element('button', 'choice', '重新生成当前这座岛')
    reshape.addEventListener('click', () => this.runAndClose(() => this.handlers.onReshape()))
    const close = element('button', 'choice', '关闭')
    close.addEventListener('click', () => this.close())
    footer.append(reshape, close)
    return footer
  }

  private runAndClose(action: () => void) {
    this.close()
    action()
  }
}
