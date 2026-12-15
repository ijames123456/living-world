import type { HumanView, LoggedEvent } from '../app/store'
import './eventLog.css'

interface Props {
  /** Oldest first. */
  events: readonly LoggedEvent[]
  humans: HumanView[]
}

/** Stub from C0. C2 fills it in. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- stub until C2
export function EventLog(_props: Props) {
  return (
    <section className="event-log">
      <h2>บันทึกเหตุการณ์</h2>
    </section>
  )
}
