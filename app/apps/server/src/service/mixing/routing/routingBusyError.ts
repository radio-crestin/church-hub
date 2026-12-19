import type { RoutingHolder } from './types'
import { MixingConflictError } from '../console/mixingErrors'
import { text } from '../planText/planText'

/** The refusal naming what runs: `"Sunday" is recording. Stop it first.` */
export function routingBusyError(holder: RoutingHolder): MixingConflictError {
  switch (holder.kind) {
    case 'recording':
      return new MixingConflictError(
        `"${holder.name}" is recording. Stop it first (recording_stop).`,
        text('busy.recording', { name: holder.name }),
      )
    case 'playback':
      return new MixingConflictError(
        `"${holder.name}" is playing. Stop it first (playback_stop).`,
        text('busy.playback', { name: holder.name }),
      )
    case 'listening':
      return new MixingConflictError(
        `${holder.name} changes the routing for its seconds and puts it back: try again when it ends.`,
        text('busy.listening'),
      )
  }
}
