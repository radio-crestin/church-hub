import { isBeingWritten } from './isBeingWritten'
import { ownRecordingFolders } from './ownRecordingFolders'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { type PlanText, text } from '../../planText/planText'
import { activeRecordings } from '../recorder/activeRecordings'
import { startingRecordings } from '../recorder/startingRecordings'

/** Why nothing is copied now: a service is live, or a recording runs, here or in AI Mixing. Null: it can be. */
export function importHold(): PlanText | null {
  if (serviceLiveNow()) return text('aiMixingRecordings.hold.live')
  if (activeRecordings.size > 0 || startingRecordings.size > 0) {
    return text('aiMixingRecordings.hold.recording')
  }
  return ownRecordingFolders().some(isBeingWritten)
    ? text('aiMixingRecordings.hold.aiMixing')
    : null
}
