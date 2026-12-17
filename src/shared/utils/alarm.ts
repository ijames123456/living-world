/**
 * Whether a wolf bit a human less than `alarmTicks` ago (T-043 C4). One rule for the decision
 * (`alarmed` in ai/targets) and for the Human Inspector. `alarmTicks` is absent without wolves.
 */
export function isAlarmed(attackedTick: number | undefined, tick: number, alarmTicks: number | undefined): boolean {
  return alarmTicks !== undefined && attackedTick !== undefined && tick - attackedTick < alarmTicks
}
