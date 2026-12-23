

/**
 * Looks up a name, falling back to the id.
 *
 * @param names - The names by human id.
 * @param id - The human id.
 * @returns The name, or the id when unknown.
 */
export function nameIn(names: Readonly<Record<string, string>>, id: string): string {
  return names[id] ?? id
}
