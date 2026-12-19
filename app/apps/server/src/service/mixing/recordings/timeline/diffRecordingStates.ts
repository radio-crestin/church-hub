import { getSceneSchema, selectScene } from '@church-hub/mixer-osc'

import { diffStates } from './diffStates'
import { requireTimeline } from './requireTimeline'
import { sceneAt } from './sceneAt'
import { sceneStripKey } from './sceneStripKey'
import type { Moment } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { formatClock } from '../analysis/formatClock'
import { getRecording } from '../getRecording'

const label = (at: Moment) => (typeof at === 'number' ? formatClock(at) : at)

/** How two recordings' console states differ (or two moments of one): every parameter, named, a → b. */
export function diffRecordingStates(
  a: { recordingId: string; at: Moment },
  b: { recordingId: string; at: Moment },
  options: { strips?: string[]; categories?: string[] } = {},
) {
  const ta = requireTimeline(a.recordingId)
  const tb = requireTimeline(b.recordingId)
  const { family } = ta.state
  if (tb.state.family !== family) {
    throw new MixingInputError(
      `They were recorded on different kinds of console (${family}, ${tb.state.family}).`,
    )
  }
  const strips = options.strips?.map((key) => sceneStripKey(family, key))
  const filter = (lines: string[]) =>
    strips?.length || options.categories?.length
      ? selectScene(lines, { strips, categories: options.categories })
      : lines
  const differences = diffStates(
    filter(sceneAt(ta, a.at).lines),
    filter(sceneAt(tb, b.at).lines),
    getSceneSchema(family),
  )
  const consoleOf = (id: string) => getRecording(id).device.consoleId
  return {
    a: { recordingId: a.recordingId, at: label(a.at) },
    b: { recordingId: b.recordingId, at: label(b.at) },
    differenceCount: differences.length,
    differences: differences.map(
      (d) => `${d.name}: ${d.aDisplay} → ${d.bDisplay}`,
    ),
    sameConsole: consoleOf(a.recordingId) === consoleOf(b.recordingId),
  }
}
