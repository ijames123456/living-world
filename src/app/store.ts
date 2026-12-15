import { useSyncExternalStore } from 'react'
import { tick } from '../simulation/engine/tick'
import type { Human, WorldState } from '../simulation/engine/types'
import { listHumans } from '../simulation/selectors'
import { SimulationClock, type Speed } from './SimulationClock'

export { SPEEDS, type Speed } from './SimulationClock'

/** What React renders. A new copy is made on every change. */
export interface Snapshot {
  seed: number
  tick: number
  paused: boolean
  speed: Speed
  humans: Human[]
  selectedHumanId: string | null
}

export class SimulationStore {
  readonly world: WorldState
  private readonly clock = new SimulationClock()
  private readonly listeners = new Set<() => void>()
  private selected: string | null = null
  private snapshot: Snapshot

  constructor(world: WorldState) {
    this.world = world
    this.snapshot = this.takeSnapshot()
  }

  /** Drives the clock from the browser's frame loop. Returns a stop function. */
  start(): () => void {
    let frame = 0
    let last: number | null = null
    const loop = (now: number) => {
      const ticks = this.clock.advance(last === null ? 0 : now - last)
      last = now
      for (let i = 0; i < ticks; i++) tick(this.world)
      if (ticks > 0) this.publish()
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): Snapshot => this.snapshot

  setPaused = (paused: boolean): void => {
    this.clock.paused = paused
    this.publish()
  }

  setSpeed = (speed: Speed): void => {
    this.clock.speed = speed
    this.publish()
  }

  selectHuman = (id: string | null): void => {
    this.selected = id
    this.publish()
  }

  selectedHumanId = (): string | null => this.selected

  private takeSnapshot(): Snapshot {
    return {
      seed: this.world.seed,
      tick: this.world.tick,
      paused: this.clock.paused,
      speed: this.clock.speed,
      humans: structuredClone(listHumans(this.world)),
      selectedHumanId: this.selected,
    }
  }

  private publish(): void {
    this.snapshot = this.takeSnapshot()
    for (const listener of this.listeners) listener()
  }
}

export function useSimulation(store: SimulationStore): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
