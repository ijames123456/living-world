import type { GroupOrigin } from '../simulation/communityView'
import type { Messages } from './i18n/messages'

/**
 * The name of a group, from who started it and on which day. No name is stored.
 *
 * @param origin - The founder and founding tick.
 * @param names - Names by human id.
 * @param m - The language to write in.
 * @returns The name.
 */
export function groupName(
  { founderId, foundedTick }: GroupOrigin,
  names: Readonly<Record<string, string>>,
  m: Messages,
): string {
  return m.world.groupName(names[founderId] ?? founderId, Math.floor(foundedTick / 1440) + 1)
}
