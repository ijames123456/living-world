import * as Phaser from 'phaser'
import { useEffect, type RefObject } from 'react'
import { WorldScene } from '../rendering/scenes/WorldScene'
import type { SimulationStore } from './store'

/**
 * Runs the Phaser game inside a container for as long as the store lives.
 *
 * @param store - The store the world scene reads.
 * @param container - The element Phaser draws into.
 */
export function usePhaserGame(store: SimulationStore, container: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container.current,
      // The canvas fills its container; the scene pans over the map (D-041).
      scale: { mode: Phaser.Scale.RESIZE },
      pixelArt: true,
      scene: new WorldScene(store),
    })
    return () => game.destroy(true)
  }, [store, container])
}
