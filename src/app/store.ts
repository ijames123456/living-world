import { useSyncExternalStore } from 'react'
import { applyCommands, validateCommand } from '../simulation/engine/commands'
import { tick } from '../simulation/engine/tick'
import type { Command, CommandError, SimEvent, WorldState } from '../simulation/engine/types'
import type { TilePos } from '../shared/utils/grid'
import { listHumans } from '../simulation/selectors'
import { MapTool } from './MapTool'
import { RunRatio } from './RunRatio'
import { SimulationClock, type Speed } from './SimulationClock'
import { buildSnapshot } from './storeSnapshot'
import type { LoggedEvent, Snapshot } from './storeTypes'
import { ViewState } from './ViewState'

export { SPEEDS, type Speed } from './SimulationClock'
export {
  DEFAULT_ZOOM,
  ZOOM_MAX,
  ZOOM_MIN,
  type BushView,
  type CameraFocus,
  type HumanView,
  type LoggedEvent,
  type Newcomer,
  type Snapshot,
  type TileProblem,
  type ToolMode,
} from './storeTypes'

/** How many events the store keeps for the Event Log. */
export const EVENT_LOG_CAPACITY = 200

/** How long one frame may spend on simulation ticks, leaving the rest for React and Phaser. */
export const FRAME_BUDGET_MS = 12

/** While the clock runs, React gets at most one snapshot per this many milliseconds (D-076). */
export const PUBLISH_INTERVAL_MS = 100

export class SimulationStore {
  readonly world: WorldState
  private readonly clock = new SimulationClock()
  private readonly runRatio = new RunRatio()
  private readonly listeners = new Set<() => void>()
  private readonly view = new ViewState(
    () => this.world,
    () => this.publish(),
  )
  private readonly map = new MapTool({
    world: () => this.world,
    selectedId: () => this.view.selectedHumanId(),
    check: (command) => this.check(command),
    issue: (command) => this.issue(command),
    publish: () => this.publish(),
  })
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
    this.view.dropFollowIfGone()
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
    this.view.select(id)
    this.map.dropBush()
    this.publish()
  }

  /** See `ViewState.setFollowing`. */
  setFollowing = this.view.setFollowing
  /** See `ViewState.focusShelter`. */
  focusShelter = this.view.focusShelter
  /** See `ViewState.focusGroup`. */
  focusGroup = this.view.focusGroup
  /** See `ViewState.takeFocus`. */
  takeFocus = this.view.takeFocus
  /** See `ViewState.zoomIn`. */
  zoomIn = this.view.zoomIn
  /** See `ViewState.zoomOut`. */
  zoomOut = this.view.zoomOut
  /** See `ViewState.zoom`. */
  zoom = this.view.zoom
  /** See `ViewState.selectedHumanId`. */
  selectedHumanId = this.view.selectedHumanId
  /** See `ViewState.isFollowing`. */
  isFollowing = this.view.isFollowing
  /** See `MapTool.setTool`. */
  setTool = this.map.setTool
  /** See `MapTool.setNewcomer`. */
  setNewcomer = this.map.setNewcomer
  /** See `MapTool.checkTile`. */
  checkTile = this.map.checkTile
  /** See `MapTool.pickTile`. */
  pickTile = this.map.pickTile
  /** See `MapTool.toolMode`. */
  toolMode = this.map.toolMode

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
   * Copies the state the UI shows into a new snapshot.
   *
   * @returns The snapshot; the world data in it is a copy, not a reference.
   */
  private takeSnapshot(): Snapshot {
    const { paused, speed } = this.clock
    const ratio = this.runRatio.ratio
    return buildSnapshot(this.world, {
      paused,
      speed,
      effectiveSpeed: paused || ratio === null ? null : ratio * speed,
      ...this.view.snapshotPart(),
      ...this.map.snapshotPart(),
      events: this.events,
    })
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
