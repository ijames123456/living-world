import { useSyncExternalStore } from 'react'
import { applyCommands, validateCommand } from '../simulation/engine/commands'
import { tick } from '../simulation/engine/tick'
import type {
  Archetype,
  Command,
  CommandError,
  Experience,
  Human,
  LifeRecord,
  Sex,
  SimEvent,
  WorldState,
} from '../simulation/engine/types'
import type { TilePos } from '../shared/utils/grid'
import {
  getHeard,
  getKnowledge,
  getRelationships,
  listHumans,
  listResources,
  type HeardView,
  type Knowledge,
  type Relationship,
} from '../simulation/selectors'
import { summarizeWorld, type WorldSummary } from '../simulation/worldStatus'
import { RunRatio } from './RunRatio'
import { SimulationClock, type Speed } from './SimulationClock'

export { SPEEDS, type Speed } from './SimulationClock'

/** How many events the store keeps for the Event Log. */
export const EVENT_LOG_CAPACITY = 200

/** How long one frame may spend on simulation ticks, leaving the rest for React and Phaser. */
export const FRAME_BUDGET_MS = 12

/** While the clock runs, React gets at most one snapshot per this many milliseconds (D-076). */
export const PUBLISH_INTERVAL_MS = 100

/** Camera zoom levels are the whole numbers in this range, so pixel art stays sharp (D-077). */
export const ZOOM_MIN = 1
export const ZOOM_MAX = 4
export const DEFAULT_ZOOM = 2

/** What a click on the map does: pick a human (`select`) or issue a Creator command (V2.1, D-078). */
export type ToolMode = 'select' | 'place_food' | 'move_human' | 'add_human'

/** Sex and archetype of the next human the `add_human` tool puts on the map. */
export interface Newcomer {
  sex: Sex
  archetype: Archetype
}

/** Why the tile under the pointer cannot take the current tool. */
export type TileProblem = CommandError | 'no_human'

/** The bush picked on the map, for the Creator's bush editor. */
export interface BushView {
  id: string
  amount: number
  capacity: number
}

/** A simulation event with the store's sequence number, for React keys. */
export type LoggedEvent = SimEvent & { id: number }

/** A human as the UI sees it. Raw memory is left out to keep snapshots small. */
export type HumanView = Omit<Human, 'memory'> & {
  knowledge: Knowledge
  relationships: Relationship[]
  heard: HeardView[]
  /** Cloned, oldest first. */
  experiences: Experience[]
}

/** What React renders. A new copy is made on every change. */
export interface Snapshot {
  seed: number
  tick: number
  paused: boolean
  speed: Speed
  /** Ticks per second the world really runs, in units of 1x. Null while paused or not measured yet. */
  effectiveSpeed: number | null
  humans: HumanView[]
  /** Everyone ever born or created, by id. Empty without a population. */
  records: Readonly<Record<string, LifeRecord>>
  /** Most HP a human can have; 100 without a population. */
  hpMax: number
  /** Ticks a human stays alarmed after a wolf bite; absent without wolves. */
  alarmTicks?: number
  /** Names of the living and the dead, by id. */
  names: Readonly<Record<string, string>>
  selectedHumanId: string | null
  tool: ToolMode
  newcomer: Newcomer
  tileProblem: TileProblem | null
  bush: BushView | null
  /** The camera follows the selected human. */
  following: boolean
  /** Camera zoom level, `ZOOM_MIN`..`ZOOM_MAX`. */
  zoom: number
  /** Oldest first, at most the store's event capacity. */
  events: readonly LoggedEvent[]
  worldStatus: WorldSummary
}

/** A square of tiles for the camera to centre on. */
export interface CameraFocus {
  pos: TilePos
  size: number
}

export class SimulationStore {
  readonly world: WorldState
  private readonly clock = new SimulationClock()
  private readonly runRatio = new RunRatio()
  private readonly listeners = new Set<() => void>()
  private selected: string | null = null
  private follow = false
  /** A shelter the camera was asked to go to, until the scene takes it. */
  private focus: CameraFocus | null = null
  private zoomLevel = DEFAULT_ZOOM
  private tool: ToolMode = 'select'
  private newcomer: Newcomer = { sex: 'female', archetype: 'explorer' }
  private tileProblem: TileProblem | null = null
  private bushId: string | null = null
  private readonly previous = new Map<string, TilePos>()
  private readonly events: LoggedEvent[] = []
  private nextEventId = 1
  private readonly eventCapacity: number
  private readonly now: () => number
  private readonly sinks = new Set<(events: readonly SimEvent[]) => void>()
  private snapshot: Snapshot
  private publishedAt = -Infinity
  /** True when the world moved on since the last snapshot. */
  private stale = false

  /**
   * Wraps a world. A world with nobody left starts paused.
   *
   * @param world - The world to run.
   * @param eventCapacity - How many events the Event Log keeps.
   * @param now - Clock in milliseconds; tests pass a fake one.
   */
  constructor(
    world: WorldState,
    eventCapacity: number = EVENT_LOG_CAPACITY,
    now: () => number = () => performance.now(),
  ) {
    this.world = world
    this.eventCapacity = eventCapacity
    this.now = now
    // A saved world with nobody left starts stopped.
    if (this.isExtinct()) this.clock.paused = true
    this.snapshot = this.takeSnapshot()
  }

  /**
   * Drives the clock from the browser's frame loop. Returns a stop function.
   *
   * @returns A function that cancels the frame loop.
   */
  start(): () => void {
    let frame = 0
    let last: number | null = null
    /**
     * Runs the ticks due for one frame, publishes if needed and requests the next frame.
     *
     * @param now - The frame timestamp in milliseconds.
     */
    const loop = (now: number) => {
      const elapsed = last === null ? 0 : now - last
      const ticks = this.clock.advance(elapsed)
      last = now
      const ran = this.runTicks(ticks, FRAME_BUDGET_MS, PUBLISH_INTERVAL_MS)
      if (!this.clock.paused && this.runRatio.record(ticks, ran, elapsed)) this.stale = true
      // Also sends what an earlier frame held back, when no later tick does.
      if (this.stale) this.publishIfDue(PUBLISH_INTERVAL_MS)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }

  /**
   * Advances the world, buffers its events and publishes once, unless the last
   * snapshot is younger than `publishEveryMs`. Returns how many ticks ran.
   * With a budget it stops once that many milliseconds are spent and
   * drops the rest, so a slow world runs slower instead of freezing the UI. At
   * least one tick always runs, so the world keeps moving.
   *
   * @param count - The most ticks to run.
   * @param budgetMs - How many milliseconds may be spent on ticks.
   * @param publishEveryMs - The minimum time between snapshots; 0 means publish now.
   * @returns How many ticks ran.
   */
  runTicks(count: number, budgetMs: number = Infinity, publishEveryMs: number = 0): number {
    const limited = budgetMs !== Infinity
    const deadline = limited ? this.now() + budgetMs : Infinity
    let ran = 0
    const batch: SimEvent[] = []
    while (ran < count && (ran === 0 || !limited || this.now() < deadline)) {
      this.rememberPositions()
      batch.push(...tick(this.world).events)
      ran++
      if (this.isExtinct()) {
        // Nobody is left to watch: stop the clock at once, not at the end of the batch.
        this.clock.paused = true
        this.runRatio.reset()
        break
      }
    }
    if (ran === 0) return 0
    // The camera cannot follow someone who is gone; the selection stays to show the record.
    if (this.selected !== null && !(this.selected in this.world.humans)) this.follow = false
    this.record(batch)
    this.stale = true
    this.publishIfDue(publishEveryMs)
    return ran
  }

  /**
   * Applies one Creator command now, between two ticks, also while paused. Returns why it was
   * rejected, or null when it was applied.
   *
   * @param command - The Creator command to apply.
   * @returns The rejection reason, or null when the command was applied.
   */
  issue = (command: Command): CommandError | null => {
    const error = this.check(command)
    if (error !== null) return error
    const events: SimEvent[] = []
    applyCommands(this.world, [command], events)
    // A moved human jumps: interpolating from the old tile would draw it halfway, also while paused.
    if (command.type === 'move_human') this.previous.set(command.humanId, { ...command.pos })
    this.record(events)
    this.publish()
    return null
  }

  /**
   * Why `issue` would reject the command now, or null. Changes nothing.
   *
   * @param command - The command to validate.
   * @returns The rejection reason, or null when `issue` would accept it.
   */
  check = (command: Command): CommandError | null => validateCommand(this.world, command)

  /**
   * Receives every event of each run of ticks, not only the last `eventCapacity`. Returns a remove function.
   *
   * @param sink - Called with each batch of events.
   * @returns A function that removes the sink.
   */
  addEventSink(sink: (events: readonly SimEvent[]) => void): () => void {
    this.sinks.add(sink)
    return () => this.sinks.delete(sink)
  }

  /**
   * Registers a listener that is called whenever a new snapshot is published.
   *
   * @param listener - Called after each publish.
   * @returns A function that removes the listener.
   */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /**
   * Gives the latest published snapshot.
   *
   * @returns The snapshot.
   */
  getSnapshot = (): Snapshot => this.snapshot

  /**
   * Pauses or resumes the clock and publishes; an extinct world cannot be resumed.
   *
   * @param paused - True to pause, false to resume.
   */
  setPaused = (paused: boolean): void => {
    // Nobody is left to watch: the world stays stopped until a new one starts.
    if (!paused && this.isExtinct()) return
    this.clock.paused = paused
    this.runRatio.reset()
    this.publish()
  }

  /**
   * Sets the simulation speed and publishes.
   *
   * @param speed - The new speed.
   */
  setSpeed = (speed: Speed): void => {
    this.clock.speed = speed
    this.runRatio.reset()
    this.publish()
  }

  /**
   * Selects a human, drops the picked bush and publishes; clearing the selection also stops following.
   *
   * @param id - The human to select, or null for none.
   */
  selectHuman = (id: string | null): void => {
    this.selected = id
    this.bushId = null
    if (id === null) this.follow = false
    this.publish()
  }

  /**
   * Following needs a selected human; with none, it stays off.
   *
   * @param following - True to make the camera follow the selected human.
   */
  setFollowing = (following: boolean): void => {
    const next = following && this.selected !== null && this.selected in this.world.humans
    if (next === this.follow) return
    this.follow = next
    this.publish()
  }

  /**
   * Asks the camera to go to a shelter and stops following; an unknown id does nothing.
   *
   * @param id - The shelter.
   */
  focusShelter = (id: string): void => {
    const shelter = this.world.structures[id]
    if (!shelter) return
    this.focus = { pos: { ...shelter.pos }, size: shelter.size }
    this.follow = false
    this.publish()
  }

  /**
   * Hands the pending camera request to the scene, once.
   *
   * @returns The request, or null when there is none.
   */
  takeFocus = (): CameraFocus | null => {
    const focus = this.focus
    this.focus = null
    return focus
  }

  /** Zooms the camera in by one level, within the allowed range. */
  zoomIn = (): void => this.setZoom(this.zoomLevel + 1)

  /** Zooms the camera out by one level, within the allowed range. */
  zoomOut = (): void => this.setZoom(this.zoomLevel - 1)

  /**
   * Gives the current camera zoom level.
   *
   * @returns The zoom level.
   */
  zoom = (): number => this.zoomLevel

  /**
   * Sets the zoom, clamped to the allowed range, and publishes when it changed.
   *
   * @param level - The wanted zoom level.
   */
  private setZoom(level: number): void {
    const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, level))
    if (next === this.zoomLevel) return
    this.zoomLevel = next
    this.publish()
  }

  /**
   * Switches the current tool, clears the tile problem and publishes; the same tool does nothing.
   *
   * @param tool - The tool to use.
   */
  setTool = (tool: ToolMode): void => {
    if (tool === this.tool) return
    this.tool = tool
    this.tileProblem = null
    this.publish()
  }

  /**
   * Sets what the `add_human` tool will put on the map, clears the tile problem and publishes.
   *
   * @param newcomer - The sex and archetype of the next human.
   */
  setNewcomer = (newcomer: Newcomer): void => {
    this.newcomer = { ...newcomer }
    this.tileProblem = null
    this.publish()
  }

  /**
   * Whether the current tool can act on `tile`; null means the pointer is off the map. A new
   * reason is published, so the panel can show it. Always true with the select tool.
   *
   * @param tile - The tile under the pointer, or null when it is off the map.
   * @returns True when the tool can act there, or there is nothing to check.
   */
  checkTile = (tile: TilePos | null): boolean => {
    const problem = tile && this.tool !== 'select' ? this.problemAt(tile) : null
    if (problem !== this.tileProblem) {
      this.tileProblem = problem
      this.publish()
    }
    return problem === null
  }

  /**
   * A click on `tile`: the current tool acts on it; with the select tool its bush is picked.
   *
   * @param tile - The clicked tile.
   */
  pickTile = (tile: TilePos): void => {
    if (this.tool === 'select') {
      this.bushId = this.bushAt(tile)
      this.publish()
      return
    }
    const command = this.commandAt(tile)
    if (command) this.issue(command)
    this.checkTile(tile)
  }

  /**
   * Gives the current tool.
   *
   * @returns The tool mode.
   */
  toolMode = (): ToolMode => this.tool

  /**
   * Gives the id of the selected human.
   *
   * @returns The id, or null when nobody is selected.
   */
  selectedHumanId = (): string | null => this.selected

  /**
   * Tells whether the camera follows the selected human.
   *
   * @returns True when following.
   */
  isFollowing = (): boolean => this.follow

  /**
   * Where a human was one tick ago, for smooth movement.
   *
   * @param id - The human to look up.
   * @returns The tile, or undefined when none is stored.
   */
  previousPosition = (id: string): TilePos | undefined => this.previous.get(id)

  /**
   * Gives the interpolation factor of the clock, for smooth movement.
   *
   * @returns The clock's `alpha` value.
   */
  alpha = (): number => this.clock.alpha

  /**
   * Builds the command the current tool would issue on a tile.
   *
   * @param pos - The tile that was clicked.
   * @returns The command, or null when the tool is select or there is no selected human to move.
   */
  private commandAt(pos: TilePos): Command | null {
    if (this.tool === 'place_food') return { type: 'place_food', pos, amount: this.world.config.foodCapacity }
    if (this.tool === 'add_human') return { type: 'add_human', pos, ...this.newcomer }
    if (this.tool === 'move_human' && this.selected !== null) {
      return { type: 'move_human', humanId: this.selected, pos }
    }
    return null
  }

  /**
   * Finds why the current tool cannot act on a tile.
   *
   * @param tile - The tile under the pointer.
   * @returns The command error, `no_human` when the tool has no command, or null when the command is valid.
   */
  private problemAt(tile: TilePos): TileProblem | null {
    const command = this.commandAt(tile)
    return command ? this.check(command) : 'no_human'
  }

  /**
   * Finds the food bush on a tile.
   *
   * @param tile - The tile to look at.
   * @returns The bush id, or null when the tile holds none.
   */
  private bushAt({ x, y }: TilePos): string | null {
    const bush = listResources(this.world).find((r) => r.kind === 'food' && r.pos.x === x && r.pos.y === y)
    return bush?.id ?? null
  }

  /**
   * Describes the selected bush for the Creator panel.
   *
   * @returns The id, amount and capacity of the selected bush, or null when none is selected or it is gone.
   */
  private bushView(): BushView | null {
    const bush = this.bushId === null ? undefined : this.world.resources[this.bushId]
    return bush?.kind === 'food' ? { id: bush.id, amount: bush.amount, capacity: bush.capacity } : null
  }

  /**
   * Puts events in the Event Log buffer and passes them to the sinks.
   *
   * @param batch - The events of one run, in order.
   */
  private record(batch: readonly SimEvent[]): void {
    for (const event of batch) this.events.push({ ...event, id: this.nextEventId++ })
    this.events.splice(0, this.events.length - this.eventCapacity)
    for (const sink of this.sinks) sink(batch)
  }

  /**
   * Tells whether a world with a population has no humans left.
   *
   * @returns True when the population exists and no human is alive.
   */
  private isExtinct(): boolean {
    return this.world.population !== undefined && Object.keys(this.world.humans).length === 0
  }

  /**
   * Stores each living human's tile for smooth movement and forgets the dead.
   */
  private rememberPositions(): void {
    for (const id of this.previous.keys()) {
      if (!(id in this.world.humans)) this.previous.delete(id)
    }
    for (const human of listHumans(this.world)) {
      this.previous.set(human.id, { ...human.position })
    }
  }

  /**
   * Maps human ids to names, for the living and for the recorded dead.
   *
   * @returns The names keyed by human id.
   */
  private nameMap(): Record<string, string> {
    const names: Record<string, string> = {}
    for (const record of Object.values(this.world.population?.records ?? {})) names[record.id] = record.name
    for (const human of listHumans(this.world)) names[human.id] = human.identity.name
    return names
  }

  /**
   * Copies the state the UI shows into a new snapshot.
   *
   * @returns The snapshot; the world data in it is a copy, not a reference.
   */
  private takeSnapshot(): Snapshot {
    return {
      seed: this.world.seed,
      tick: this.world.tick,
      paused: this.clock.paused,
      speed: this.clock.speed,
      effectiveSpeed: this.clock.paused || this.runRatio.ratio === null ? null : this.runRatio.ratio * this.clock.speed,
      humans: listHumans(this.world).map((human) => {
        const rest: Omit<Human, 'memory'> & { memory?: Human['memory'] } = { ...human }
        delete rest.memory
        return {
          ...structuredClone(rest),
          knowledge: getKnowledge(human),
          heard: getHeard(this.world, human),
          relationships: getRelationships(this.world, human),
          experiences: structuredClone(human.memory.experiences),
        }
      }),
      records: structuredClone(this.world.population?.records ?? {}),
      names: this.nameMap(),
      hpMax: this.world.config.population?.hp.max ?? 100,
      ...(this.world.config.wolves && { alarmTicks: this.world.config.wolves.alarmTicks }),
      selectedHumanId: this.selected,
      tool: this.tool,
      newcomer: { ...this.newcomer },
      tileProblem: this.tileProblem,
      bush: this.bushView(),
      following: this.follow,
      zoom: this.zoomLevel,
      events: [...this.events],
      worldStatus: summarizeWorld(this.world),
    }
  }

  /**
   * Publishes a snapshot when the interval has passed.
   *
   * @param everyMs - The minimum time between snapshots; 0 means always.
   */
  private publishIfDue(everyMs: number): void {
    if (everyMs === 0 || this.now() - this.publishedAt >= everyMs) this.publish()
  }

  /**
   * Takes a new snapshot and tells every listener.
   */
  private publish(): void {
    this.stale = false
    this.publishedAt = this.now()
    this.snapshot = this.takeSnapshot()
    for (const listener of this.listeners) listener()
  }
}

/**
 * React hook that re-renders when the store publishes a new snapshot.
 *
 * @param store - The store to follow.
 * @returns The latest snapshot.
 */
export function useSimulation(store: SimulationStore): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
