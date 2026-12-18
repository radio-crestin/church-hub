import type { RoutingHolder } from './types'
import { MixingConflictError } from '../console/mixingErrors'
import { text } from '../planText/planText'

/** The refusal naming what runs: `"Sunday" is recording. Stop it first.` */
export function routingBusyError(holder: RoutingHolder): MixingConflictError {
  return holder.kind === 'recording'
    ? new MixingConflictError(
        `"${holder.name}" is recording. Stop it first (recording_stop).`,
        text('busy.recording', { name: holder.name }),
      )
    : new MixingConflictError(
        `"${holder.name}" is playing. Stop it first (playback_stop).`,
        text('busy.playback', { name: holder.name }),
      )
}
