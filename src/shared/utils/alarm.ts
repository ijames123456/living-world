/**
 * Whether a wolf bit a human less than `alarmTicks` ago (T-043 C4). One rule for the decision
 * (`alarmed` in ai/targets) and for the Human Inspector. `alarmTicks` is absent without wolves.
 * @param attackedTick Tick of the last wolf bite, or undefined if never bitten.
 * @param tick Current simulation tick.
 * @param alarmTicks How long the alarm lasts, or undefined without wolves.
 * @returns True while the alarm is still running.
 */
export function isAlarmed(attackedTick: number | undefined, tick: number, alarmTicks: number | undefined): boolean {
  return alarmTicks !== undefined && attackedTick !== undefined && tick - attackedTick < alarmTicks
}
