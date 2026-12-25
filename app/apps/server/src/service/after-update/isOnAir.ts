import { toLiveContent } from '../live-events/toLiveContent'
import { serviceLiveNow } from '../mixing/measure/live/serviceLiveNow'
import { activeRecordings } from '../mixing/recordings/recorder/activeRecordings'
import { getPresentationState } from '../presentation/presentation-state'

/**
 * Whether something runs that nothing may appear over: a presentation, a
 * live stream, or a recording (OBS's or the mixer's).
 */
export function isOnAir(): boolean {
  return (
    serviceLiveNow() ||
    activeRecordings.size > 0 ||
    toLiveContent(getPresentationState()).visible
  )
}
