import { useContext } from 'react'
import { LANGUAGE_NAMES, LocaleContext, SetLocaleContext, useMessages, type Locale } from './i18n'
import { CONTROL } from './styles'

const LOCALES = Object.keys(LANGUAGE_NAMES) as Locale[]

/**
 * One button per language; the one in use is pressed.
 *
 * @returns The fieldset with the buttons.
 */
export function LanguageSwitch() {
  const current = useContext(LocaleContext)
  const setLocale = useContext(SetLocaleContext)
  const m = useMessages()
  return (
    <fieldset aria-label={m.language.label} className="m-0 flex min-w-0 shrink-0 gap-1 border-0 p-0">
      {LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={current === locale}
          onClick={() => setLocale(locale)}
          className={`${CONTROL} flex-1 rounded-md px-3 text-sm ${
            current === locale ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400' : 'bg-slate-700 hover:bg-slate-600'
          }`}
        >
          {LANGUAGE_NAMES[locale]}
        </button>
      ))}
    </fieldset>
  )
}
