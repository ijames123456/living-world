import { createContext, useContext } from 'react'
import { en } from './en'
import type { Messages } from './messages'
import { th } from './th'
import type { Locale } from './messages'

export type { Locale }
export { LANGUAGE_NAMES } from './th'

const MESSAGES: Readonly<Record<Locale, Messages>> = { th, en }

/** The language of the UI. Thai until a provider says otherwise (D-095). */
export const LocaleContext = createContext<Locale>('th')

/** Changes the language of the UI. Does nothing without a provider. */
export const SetLocaleContext = createContext<(locale: Locale) => void>(() => {})

/**
 * The texts of the current language.
 *
 * @returns The messages.
 */
export function useMessages(): Messages {
  return MESSAGES[useContext(LocaleContext)]
}
