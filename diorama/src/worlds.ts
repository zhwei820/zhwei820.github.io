import { type Garden, type SavedGarden } from './garden'
import { randomSeed } from './random'
import { type ThemeId, THEMES } from './themes'

const DATABASE = 'diorama'
const STORE = 'worlds'
const CURRENT_KEY = 'diorama.current-world'
const FIRST_ISLAND = 20261223

export interface WorldInfo {
  id: string
  name: string
  theme: ThemeId
  thumbnail: string
  createdAt: number
}

interface WorldRecord extends WorldInfo {
  garden: SavedGarden
}

const toPromise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** 每个世界的地表原始数据约 1MB，localStorage 放不下几个，所以用 IndexedDB。 */
class WorldStore {
  private constructor(private database: IDBDatabase) {}

  static async open() {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    return new WorldStore(await toPromise(request))
  }

  all = () => toPromise<WorldRecord[]>(this.table('readonly').getAll())
  get = (id: string) => toPromise<WorldRecord | undefined>(this.table('readonly').get(id))
  put = (record: WorldRecord) => toPromise(this.table('readwrite').put(record))
  delete = (id: string) => toPromise(this.table('readwrite').delete(id))

  private table(mode: IDBTransactionMode) {
    return this.database.transaction(STORE, mode).objectStore(STORE)
  }
}

/** 多世界的创建、切换、改名、删除与自动保存。当前世界始终恰有一个。 */
export class Worlds {
  current!: WorldInfo
  private isDirty = false

  private constructor(
    private store: WorldStore,
    private garden: Garden,
    private captureThumbnail: () => string,
  ) {}

  /** 打开上次所在的世界；没有任何世界时建一座森林岛。 */
  static async open(garden: Garden, captureThumbnail: () => string) {
    const worlds = new Worlds(await WorldStore.open(), garden, captureThumbnail)
    const records = await worlds.store.all()
    const lastId = localStorage.getItem(CURRENT_KEY)
    const record = records.find(({ id }) => id === lastId) ?? records[0]
    if (record) worlds.enter(record)
    else worlds.enterNew('forest', FIRST_ISLAND)
    return worlds
  }

  async list(): Promise<WorldInfo[]> {
    const records = await this.store.all()
    return records.sort((a, b) => a.createdAt - b.createdAt)
  }

  markDirty() {
    this.isDirty = true
  }

  /** 在第一个 await 之前就取好快照，之后再切换世界也不会存错内容。 */
  async save() {
    if (!this.isDirty) return
    this.isDirty = false
    this.current.thumbnail = this.captureThumbnail()
    const record = { ...this.current, garden: this.garden.capture() }
    try {
      await this.store.put(record)
    } catch (error) {
      this.isDirty = true
      throw error
    }
  }

  async create(theme: ThemeId) {
    await this.save()
    this.enterNew(theme, randomSeed())
  }

  async switchTo(id: string) {
    if (id === this.current.id) return
    await this.save()
    const record = await this.store.get(id)
    if (!record) throw new Error(`世界 ${id} 不存在`)
    this.enter(record)
  }

  async rename(id: string, name: string) {
    if (id === this.current.id) {
      this.current.name = name
      this.markDirty()
      return this.save()
    }
    const record = await this.store.get(id)
    if (record) await this.store.put({ ...record, name })
  }

  /** 删除当前世界时转到剩下的第一个；一个不剩就新建。 */
  async remove(id: string) {
    await this.store.delete(id)
    if (id !== this.current.id) return
    this.isDirty = false
    const [next] = await this.store.all()
    if (next) this.enter(next)
    else this.enterNew('forest', randomSeed())
  }

  private enter({ garden, ...info }: WorldRecord) {
    this.garden.load(info.theme, garden)
    this.setCurrent(info)
  }

  private enterNew(theme: ThemeId, islandSeed: number) {
    this.garden.create(theme, islandSeed)
    this.setCurrent({ id: crypto.randomUUID(), name: THEMES[theme].name, theme, thumbnail: '', createdAt: Date.now() })
    this.markDirty()
  }

  private setCurrent(info: WorldInfo) {
    this.current = info
    localStorage.setItem(CURRENT_KEY, info.id)
  }
}
