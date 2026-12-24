import { useNow } from '~/hooks/useNow'
import { formatClockTime } from '../utils/formatClockTime'

/**
 * The operator's clock, large and always there: also where the church hid the
 * clock on the projected screen, which the preview then hides too.
 */
export function ControlRoomClock() {
  const now = useNow()
  return (
    <time
      data-testid="control-room-clock"
      dateTime={now.toISOString()}
      className="shrink-0 text-xl font-semibold leading-8 tabular-nums text-fg lg:text-3xl"
    >
      {formatClockTime(now)}
    </time>
  )
}
