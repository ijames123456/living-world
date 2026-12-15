import * as Phaser from 'phaser'
import { useEffect, useRef, useState } from 'react'
import { TILE_PIXELS, WorldScene } from '../rendering/scenes/WorldScene'
import { createWorld } from '../simulation/engine/createWorld'

/** `?seed=123` in the URL picks the world. */
function seedFromUrl(): number {
  const seed = Number(new URLSearchParams(window.location.search).get('seed') ?? 1)
  return Number.isSafeInteger(seed) ? seed : 1
}

export function App() {
  const container = useRef<HTMLDivElement>(null)
  const [world] = useState(() => createWorld({ seed: seedFromUrl() }))

  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container.current,
      width: world.map.width * TILE_PIXELS,
      height: world.map.height * TILE_PIXELS,
      pixelArt: true,
      scene: new WorldScene(world),
    })
    return () => game.destroy(true)
  }, [world])

  return (
    <main>
      <h1>Living World</h1>
      <p>Seed: {world.seed}</p>
      <div ref={container} />
    </main>
  )
}
