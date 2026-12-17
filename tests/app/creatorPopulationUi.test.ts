import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { SimulationStore } from '../../src/app/store'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { listHumans } from '../../src/simulation/selectors'
import { CreatorPanel } from '../../src/ui/CreatorPanel'

function panel(store: SimulationStore): string {
  const snapshot = store.getSnapshot()
  return renderToStaticMarkup(
    createElement(CreatorPanel, {
      tool: snapshot.tool,
      onTool: store.setTool,
      newcomer: snapshot.newcomer,
      onNewcomer: store.setNewcomer,
      population: Object.keys(snapshot.records).length > 0,
      problem: snapshot.tileProblem,
      human: snapshot.humans.find((human) => human.id === snapshot.selectedHumanId),
      bush: snapshot.bush,
      onIssue: store.issue,
    }),
  )
}

describe('Creator population tools (T-043 C3b)', () => {
  it('adds a human by click and removes the selected one', () => {
    const sim = toSimConfig(normalizeOptions({ seed: 1, humanCount: 4 }))
    const store = new SimulationStore(createWorld({ seed: 1, sim }), 100_000)
    expect(panel(store)).toContain('เพิ่มคน')

    store.setTool('add_human')
    store.setNewcomer({ sex: 'male', archetype: 'loner' })
    expect(panel(store)).toContain('aria-label="เพศ"')
    const first = listHumans(store.world)[0]!.position
    // A tile next to a human is grass in the base region in practice; find one the check accepts.
    const { width, height } = store.world.map
    let tile = { x: 0, y: 0 }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (store.check({ type: 'add_human', pos: { x, y }, sex: 'male', archetype: 'loner' }) === null) tile = { x, y }
    }
    expect(first).toBeDefined()
    store.pickTile(tile)
    const added = store.getSnapshot().humans.find((human) => human.identity.name === '5')!
    expect(added).toMatchObject({ identity: { archetype: 'loner' } })
    expect(store.getSnapshot().events.at(-1)!.type).toBe('creator.human_added')

    store.setTool('select')
    store.selectHuman(added.id)
    expect(panel(store)).toContain('นำ 5 ออกจากโลก')
    expect(store.issue({ type: 'remove_human', humanId: added.id })).toBeNull()
    expect(store.getSnapshot().humans.some((human) => human.id === added.id)).toBe(false)
    expect(store.getSnapshot().records[added.id]!.cause).toBe('removed')
  })

  it('hides the add tool without a population', () => {
    const store = new SimulationStore(createWorld({ seed: 1 }), 100_000)
    expect(panel(store)).not.toContain('เพิ่มคน')
  })
})
