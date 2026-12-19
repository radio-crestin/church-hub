import { activeRingOut } from './activeRingOut'
import { intoLabel, intoText, micLabel } from './ringOutLabels'
import { MixingConflictError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'

/** Refuses `what` (a recording, a playback, a measurement) while a ring-out raises the gain: it lasts at most 3 minutes. */
export function refuseDuringRingOut(what: string): void {
  const run = activeRingOut()
  if (!run) return
  const mic = micLabel(run.record.micChannel)
  const into = intoLabel(run.record.into)
  throw new MixingConflictError(
    `${what} can't start while a ring-out of ${mic} into ${into} runs: wait for it or stop it (ringout_stop)`,
    text('ringout.running', {
      channel: run.record.micChannel,
      into: intoText(run.record.into),
    }),
  )
}
