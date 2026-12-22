import { createContext, useContext } from 'react'
import { en } from './en'
import type { Messages } from './messages'
import { th } from './th'

export type Locale = 'th' | 'en'

const MESSAGES: Readonly<Record<Locale, Messages>> = { th, en }

/** The language of the UI. Thai until a provider says otherwise (D-095). */
export const LocaleContext = createContext<Locale>('th')

/**
 * The texts of the current language.
 *
 * @returns The messages.
 */
export function useMessages(): Messages {
  return MESSAGES[useContext(LocaleContext)]
}
