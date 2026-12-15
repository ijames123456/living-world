import * as Phaser from 'phaser'
import { useEffect, useRef } from 'react'
import { WorldScene } from '../rendering/scenes/WorldScene'

export function App() {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container.current,
      width: 640,
      height: 640,
      pixelArt: true,
      backgroundColor: '#2f5d34',
      scene: [WorldScene],
    })
    return () => game.destroy(true)
  }, [])

  return (
    <main>
      <h1>Living World</h1>
      <div ref={container} />
    </main>
  )
}
