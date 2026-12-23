import type { Experience } from '../simulation/engine/types'
import { useMessages } from './i18n'
import type { Messages, NameOf } from './i18n/messages'
import { nameIn } from './nameIn'
import { formatTime } from './time'

const RECENT_EXPERIENCES = 10

/**
 * Experiences have no id. Key = content + count of identical earlier ones,
 * counted over the full list so the key survives new items at the end.
 *
 * @param experiences - The experiences, oldest first.
 * @returns Each experience with its key.
 */
function keyExperiences(experiences: Experience[]): { key: string; experience: Experience }[] {
  const seen = new Map<string, number>()
  return experiences.map((experience) => {
    const content = JSON.stringify(experience)
    const count = seen.get(content) ?? 0
    seen.set(content, count + 1)
    return { key: `${content}#${count}`, experience }
  })
}

/**
 * The Experiences tab: the most recent experiences, newest first.
 *
 * @param props - The experiences, oldest first, and the names by human id.
 * @returns The tab content, or a note when there are none.
 */
export function Experiences({
  experiences,
  names,
}: Readonly<{ experiences: Experience[]; names: Readonly<Record<string, string>> }>) {
  const m = useMessages()
  const recent = keyExperiences(experiences).slice(-RECENT_EXPERIENCES).reverse()
  /**
   * Looks up a name, falling back to the id.
   *
   * @param id - The human id.
   * @returns The name.
   */
  const nameOf = (id: string | undefined = '') => nameIn(names, id)
  return (
    <>
      {recent.length === 0 ? (
        <p className="m-0 text-slate-400">{m.inspector.noExperiences}</p>
      ) : (
        <ol className="m-0 list-none space-y-1 p-0 wrap-anywhere">
          {recent.map(({ key, experience }) => (
            <li key={key} className="grid grid-cols-[5.5rem_1fr] items-start gap-2 rounded-lg bg-slate-800 px-2 py-1.5">
              <time className="pt-0.5 text-xs whitespace-nowrap tabular-nums text-slate-400">{formatTime(experience.tick, m)}</time>
              <div>{describeExperience(experience, m, nameOf)}</div>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

/**
 * The sentence for an experience, in the given language.
 *
 * @param experience - The experience to describe.
 * @param messages - The language to write in.
 * @param nameOf - Turns a human id into a name.
 * @returns The sentence.
 */
function describeExperience(experience: Experience, messages: Messages, nameOf: NameOf): string {
  // The table is keyed by the experience's own type, which TypeScript cannot follow through an index.
  const sentence = messages.experience[experience.type] as (experience: Experience, nameOf: NameOf) => string
  return sentence(experience, nameOf)
}
