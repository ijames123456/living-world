import type { ReactNode } from 'react'

interface Props {
  label: ReactNode
  value: ReactNode
  /** Rose row; the label must also say why, so colour is not the only signal. */
  critical?: boolean
}

/**
 * One label and value row.
 *
 * @param props - The label, the value and whether the row is critical.
 * @returns The row.
 */
export function Stat({ label, value, critical = false }: Readonly<Props>) {
  const tone = critical ? 'text-rose-400' : 'text-slate-300'
  return (
    <p className={`m-0 flex items-center justify-between gap-3${critical ? ' font-semibold text-rose-400' : ''}`}>
      <span className={`min-w-0 wrap-anywhere ${tone}`}>{label}</span>
      <strong className="shrink-0 text-right tabular-nums font-semibold">{value}</strong>
    </p>
  )
}
