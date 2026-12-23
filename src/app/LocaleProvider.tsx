import { useEffect, useState, type ReactNode } from 'react'
import { LocaleContext, SetLocaleContext, type Locale } from '../ui/i18n'
import { loadLocale, saveLocale } from './locale'

/**
 * Holds the UI language, keeps it in the browser and writes it to `<html lang>`.
 *
 * @param props - The application.
 * @returns The application inside the language contexts.
 */
export function LocaleProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [locale, setLocale] = useState<Locale>(loadLocale)
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])
  /**
   * Switches the language and keeps the choice.
   *
   * @param next - The chosen language.
   */
  const choose = (next: Locale) => {
    setLocale(next)
    saveLocale(next)
  }
  return (
    <SetLocaleContext value={choose}>
      <LocaleContext value={locale}>{children}</LocaleContext>
    </SetLocaleContext>
  )
}
