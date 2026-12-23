import type { Locale } from '../ui/i18n'

const KEY = 'living-world:locale'

/**
 * The language chosen earlier in this browser. Thai when none was, or when storage is blocked (D-095).
 *
 * @returns The language.
 */
export function loadLocale(): Locale {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'th'
  } catch {
    return 'th'
  }
}

/**
 * Keeps the chosen language for the next visit.
 *
 * @param locale - The language to keep.
 */
export function saveLocale(locale: Locale): void {
  try {
    localStorage.setItem(KEY, locale)
  } catch (error) {
    // Blocked or full storage: the choice still applies until the page is closed.
    console.warn('Language not saved', error)
  }
}
