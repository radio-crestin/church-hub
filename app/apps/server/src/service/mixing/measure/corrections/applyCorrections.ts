import { mergeBySpeaker } from './mergeBySpeaker'
import { planAllCorrections } from './planAllCorrections'
import type { CorrectionOptions } from './types'
import { applyTracked } from '../../changes/applyTracked'
import { MixingInputError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { addObservationAs, roomMemorySource } from '../../memory'
import { requireRoom } from '../../rooms/requireRoom'
import type { MixWriter } from '../../tools/types'
import { asChange } from '../asChange'
import { stepsNotInPlace } from '../stepsNotInPlace'
import { readMeasurementCorrections } from '../store/readMeasurementCorrections'
import { readMeasurementResults } from '../store/readMeasurementResults'
import { upsertMeasurementCorrections } from '../store/upsertMeasurementCorrections'

export interface ApplyCorrectionsInput extends CorrectionOptions {
  roomId?: string
  measurementId: string
  dryRun: boolean
  userAgreed: boolean
}

/**
 * Applies an analysed measurement's suggested corrections (PEQ on each
 * speaker's mix, the mix fader, X32 output delay and polarity) as one change
 * set through the change log, its id kept in corrections.json for
 * measure_undo_corrections. Only what differs is written; the assistant's
 * writes pass the safety rules, and what they skipped comes back. A dry run
 * writes nothing; a real one needs the user's agreement.
 */
export async function applyCorrections(
  input: ApplyCorrectionsInput,
  writer: MixWriter,
  caller: ToolCaller,
) {
  const room = requireRoom(input.roomId)
  const results = readMeasurementResults(room.id, input.measurementId)
  if (!results) {
    throw new MixingInputError(
      `Measurement ${input.measurementId} has not been analysed yet: run measure_analyze`,
    )
  }
  const plans = await planAllCorrections(room, results, input)
  const manual = plans.flatMap((p) =>
    p.manual.map((m) => `${p.speakerId}: ${m}`),
  )
  if (input.dryRun) return { dryRun: true, plans, manual }
  if (!input.userAgreed) {
    throw new MixingInputError(
      'Show the user the suggested changes (dryRun) and get their agreement first; then pass userAgreed: true',
    )
  }
  const steps = await stepsNotInPlace(plans.flatMap((p) => p.steps))
  if (steps.length === 0) {
    return {
      verified: true,
      applied: [],
      manual,
      note: 'The console already holds these corrections.',
    }
  }
  const result = await applyTracked({
    ...writer,
    reason:
      writer.reason ?? `Corrections from measurement ${input.measurementId}`,
    changes: steps.map(asChange),
  })
  const earlier = readMeasurementCorrections(room.id, input.measurementId)
  if (result.applied.length > 0) {
    upsertMeasurementCorrections(room.id, input.measurementId, {
      measurementId: input.measurementId,
      appliedAt: new Date().toISOString(),
      changeSets: [...(earlier?.changeSets ?? []), result.groupId],
      ...mergeBySpeaker(earlier, plans, input.override),
    })
  }
  const verified = result.skipped.length === 0 && result.failed === null
  addObservationAs(caller, roomMemorySource(room.id), {
    topic: 'speakers',
    text: `Applied corrections from measurement ${input.measurementId} to ${plans.map((p) => `${p.speakerId} (${p.eqPrefix})`).join(', ')}${verified ? '' : `; ${result.skipped.length} changes were skipped${result.failed ? ' and the console refused one' : ''}`}.`,
  })
  return {
    verified,
    groupId: result.groupId,
    applied: result.applied,
    skipped: result.skipped,
    failed: result.failed,
    manual,
    next: verified
      ? 'Re-measure with measure_speakers (kind "verification") at the same positions and compare; measure_undo_corrections puts the old values back.'
      : 'Some values were not written (skipped: the operator holds them, a safety limit or the rate limit; failed: the console refused one): see skipped and failed.',
  }
}
