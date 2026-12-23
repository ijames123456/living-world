import { useEffect } from 'react'
import type { SimulationStore } from './store'
import { createWorldLog, postToDevServer } from './worldLog'

const WORLD_LOG_FLUSH_MS = 2000

/**
 * Dev only: copies every event of this world to `.logs/worlds/<id>.jsonl` (T-033).
 *
 * @param store - The running store, or null before boot.
 * @param worldId - The id of the world being logged, or null before boot.
 */
export function useDevWorldLog(store: SimulationStore | null, worldId: string | null): void {
  useEffect(() => {
    if (!import.meta.env.DEV || !store || !worldId) return
    const log = createWorldLog(worldId, store.world, postToDevServer)
    const removeSink = store.addEventSink(log.record)
    const timer = window.setInterval(log.flush, WORLD_LOG_FLUSH_MS)
    window.addEventListener('pagehide', log.flush)
    return () => {
      removeSink()
      window.clearInterval(timer)
      window.removeEventListener('pagehide', log.flush)
      log.flush()
    }
  }, [store, worldId])
}
