import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { LoggedEvent } from '../../src/app/store'
import { EventLog } from '../../src/ui/EventLog'
import { EVENT_GROUPS } from '../../src/ui/eventGroups'
import { th } from '../../src/ui/i18n/th'
import { logRows } from '../../src/ui/logRows'

// Repeated Event Log rows merge into one (T-065, D-108).

const ate = (id: number, actor = 'a') =>
  ({ id, tick: id, actors: [actor], type: 'human.ate', data: { hunger: 5 } }) as unknown as LoggedEvent
const text = (event: LoggedEvent) => event.actors.join()

describe('logRows', () => {
  it('merges neighbours that read the same, shows the newest and keys by the oldest', () => {
    const rows = logRows([ate(3), ate(2), ate(1)], text)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ count: 3, key: 1, event: { tick: 3 } })
  })

  it('keeps runs apart when another event is between them', () => {
    expect(logRows([ate(3), ate(2, 'b'), ate(1)], text).map((row) => row.count)).toEqual([1, 1, 1])
  })

  it('does not merge different actors that read the same', () => {
    expect(logRows([ate(2), ate(1, 'b')], () => 'same')).toHaveLength(2)
  })
})

describe('Event Log repeat count', () => {
  const log = (events: LoggedEvent[]) =>
    renderToStaticMarkup(createElement(EventLog, { events, names: {}, active: new Set(EVENT_GROUPS), onToggle: () => undefined }))

  it('shows the count and says it to screen readers', () => {
    const markup = log([ate(1), ate(2)])
    expect(markup.match(/<li/g)).toHaveLength(1)
    expect(markup).toContain('×2')
    expect(markup).toContain(th.log.repeated(2))
  })

  it('adds nothing to a single event', () => {
    expect(log([ate(1)])).not.toContain('×')
  })
})
