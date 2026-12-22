import type { ReactNode } from 'react'
import { GROUP } from './styles'

interface Props {
  /** Accessible name of the section, and the heading when `heading` is absent. */
  label: string
  heading?: ReactNode
  children: ReactNode
}

/**
 * A titled group of rows.
 *
 * @param props - The accessible label, an optional longer heading and the rows.
 * @returns The section.
 */
export function Group({ label, heading = label, children }: Readonly<Props>) {
  return (
    <section aria-label={label} className={GROUP}>
      <h3 className="m-0 text-xs font-semibold text-slate-400">{heading}</h3>
      {children}
    </section>
  )
}
