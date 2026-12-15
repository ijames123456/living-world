import * as Phaser from 'phaser'
import { useEffect, useRef, useState } from 'react'
import { WorldScene } from '../rendering/scenes/WorldScene'
import { createWorld } from '../simulation/engine/createWorld'
import { EventLog } from '../ui/EventLog'
import { HumanInspector } from '../ui/HumanInspector'
import { TimeControls } from '../ui/TimeControls'
import { WorldStatus } from '../ui/WorldStatus'
import { SimulationStore, useSimulation } from './store'

/** `?seed=123` in the URL picks the world. */
function seedFromUrl(): number {
  const seed = Number(new URLSearchParams(window.location.search).get('seed') ?? 1)
  return Number.isSafeInteger(seed) ? seed : 1
}

export function App() {
  const container = useRef<HTMLDivElement>(null)
  const [store] = useState(() => new SimulationStore(createWorld({ seed: seedFromUrl() })))
  const snapshot = useSimulation(store)

  useEffect(() => store.start(), [store])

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
  }, [store])

  return (
    <main>
      <header>
        <h1>Living World</h1>
        <span>Seed: {snapshot.seed}</span>
        <TimeControls
          tick={snapshot.tick}
          paused={snapshot.paused}
          speed={snapshot.speed}
          onPause={store.setPaused}
          onSpeed={store.setSpeed}
        />
      </header>
      <div className="layout">
        <div ref={container} className="world-view" />
        <HumanInspector
          humans={snapshot.humans}
          selectedId={snapshot.selectedHumanId}
          onSelect={store.selectHuman}
        />
        <div className="panels">
          <WorldStatus tick={snapshot.tick} status={snapshot.worldStatus} />
          <EventLog events={snapshot.events} humans={snapshot.humans} />
        </div>
      </div>
    </main>
  )
}
