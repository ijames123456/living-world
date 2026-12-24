import type { HumanView } from '../app/store'
import { Group } from './Group'
import { useMessages } from './i18n'
import { Stat } from './Stat'
import { formatTime } from './time'

/**
 * The facts a human heard from others, with the source, the time and how sure it is.
 *
 * @param props - The heard facts.
 * @returns The list, or a note when nothing was heard.
 */
function HeardFacts({ heard }: Readonly<{ heard: HumanView['heard'] }>) {
  const m = useMessages()
  if (heard.length === 0) return <p className="m-0 text-muted">{m.inspector.heardNothing}</p>
  return heard.map((fact) => (
    <Stat
      key={fact.key}
      label={
        <>
          {m.discovery[fact.kind]} {m.inspector.heardFrom} {fact.fromName}
          {fact.sourceName !== undefined && ` ${m.inspector.sawItself(fact.sourceName)}`}{' '}
          <time className="text-xs text-muted">{formatTime(fact.heardTick, m)}</time>
        </>
      }
      value={`${Math.round(fact.confidence * 100)}%`}
    />
  ))
}

/**
 * The Knowledge tab: what the human knows of the map, and what it heard.
 *
 * @param props - The knowledge summary and the heard facts.
 * @returns The tab content.
 */
export function Knowledge({
  knowledge,
  heard,
}: Readonly<{
  knowledge: HumanView['knowledge']
  heard: HumanView['heard']
}>) {
  const m = useMessages()
  /**
   * Says whether the human knows of something.
   *
   * @param value - True when it is known.
   * @returns The label.
   */
  const knows = (value: boolean) => (value ? m.inspector.known : m.inspector.unknown)
  return (
    <div className="space-y-1">
      <Stat label={m.inspector.explored} value={`${Math.floor(knowledge.explored * 100)}%`} />
      <Stat label={m.inspector.water} value={knows(knowledge.water)} />
      <Stat label={m.inspector.knownShelters} value={knowledge.shelters} />
      <Stat label={m.inspector.knownBushes} value={knowledge.food} />
      <Group label={m.inspector.heardGroup}>
        <HeardFacts heard={heard} />
      </Group>
    </div>
  )
}
