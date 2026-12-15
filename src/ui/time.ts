/** One tick is one simulated minute. */
export function formatTime(tick: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = Math.floor(tick / 1440) + 1
  return `วันที่ ${day} ${pad(Math.floor(tick / 60) % 24)}:${pad(tick % 60)}`
}
