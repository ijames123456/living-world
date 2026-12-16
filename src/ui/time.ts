/** One tick is one simulated minute. */
export function formatTime(tick: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = Math.floor(tick / 1440) + 1
  return `วันที่ ${day} ${pad(Math.floor(tick / 60) % 24)}:${pad(tick % 60)}`
}

/** Whole days lived at `tick`. */
export function ageInDays(bornTick: number, tick: number): number {
  return Math.floor((tick - bornTick) / 1440)
}

/** Show the real speed only when the world falls clearly behind the chosen one. */
export function formatEffectiveSpeed(selected: number, effective: number | null): string | null {
  if (effective === null || effective >= selected * 0.9) return null
  return effective < 1 ? 'ได้จริง <1×' : `ได้จริง ~${Math.round(effective)}×`
}
