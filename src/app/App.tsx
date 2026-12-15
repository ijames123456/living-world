import * as Phaser from 'phaser'
import { Activity, ScrollText, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { WorldScene } from '../rendering/scenes/WorldScene'
import { createWorld } from '../simulation/engine/createWorld'
import { EventLog } from '../ui/EventLog'
import { HumanInspector } from '../ui/HumanInspector'
import { Panel } from '../ui/Panel'
import { TimeControls } from '../ui/TimeControls'
import { WorldStatus } from '../ui/WorldStatus'
import { SimulationStore, useSimulation } from './store'

/** `?seed=123` in the URL picks the world. */
function seedFromUrl(): number {
  const seed = Number(new URLSearchParams(window.location.search).get('seed') ?? 1)
  return Number.isSafeInteger(seed) ? seed : 1
}

type PanelId = 'inspector' | 'status' | 'log'

export function App() {
  const container = useRef<HTMLDivElement>(null)
  const [store] = useState(() => new SimulationStore(createWorld({ seed: seedFromUrl() })))
  const snapshot = useSimulation(store)
  const [open, setOpen] = useState<Record<PanelId, boolean>>({
    inspector: true,
    status: true,
    log: true,
  })
  const toggle = (id: PanelId) => setOpen((current) => ({ ...current, [id]: !current[id] }))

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
    <main className="relative h-full w-full overflow-hidden font-sans text-slate-100">
      <div ref={container} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-3">
        <header className="flex shrink-0">
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 shadow-lg backdrop-blur">
            <h1 className="m-0 whitespace-nowrap text-base font-semibold">Living World</h1>
            <span className="whitespace-nowrap text-sm text-slate-400">Seed: {snapshot.seed}</span>
            <TimeControls
              tick={snapshot.tick}
              paused={snapshot.paused}
              speed={snapshot.speed}
              onPause={store.setPaused}
              onSpeed={store.setSpeed}
            />
          </div>
        </header>
        <div className="flex min-h-0 flex-1 justify-end">
          <div className="pointer-events-auto flex min-h-0 w-80 max-w-full flex-col gap-2 overflow-y-auto">
            <Panel title="ตัวละคร" icon={User} open={open.inspector} onToggle={() => toggle('inspector')}>
              <HumanInspector
                humans={snapshot.humans}
                selectedId={snapshot.selectedHumanId}
                onSelect={store.selectHuman}
                following={snapshot.following}
                onFollow={store.setFollowing}
              />
            </Panel>
            <Panel
              title="สถานะโลก"
              icon={Activity}
              open={open.status}
              onToggle={() => toggle('status')}
              fixed
            >
              <WorldStatus tick={snapshot.tick} status={snapshot.worldStatus} />
            </Panel>
            <Panel title="บันทึกเหตุการณ์" icon={ScrollText} open={open.log} onToggle={() => toggle('log')}>
              <EventLog events={snapshot.events} humans={snapshot.humans} />
            </Panel>
          </div>
        </div>
      </div>
    </main>
  )
}
