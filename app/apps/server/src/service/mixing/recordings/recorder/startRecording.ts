import { planAndRecord } from './planAndRecord'
import { startingRecordings } from './startingRecordings'
import type {
  StartRecordingInput,
  StartRecordingResult,
} from './startRecordingTypes'
import type { ToolCaller } from '../../mcp/types'
import { putBackLeftoverRouting } from '../../measure/routing/putBackLeftoverRouting'
import { endListening } from '../../mixAnalysis/listen/endListening'
import { claimRouting } from '../../routing/claimRouting'
import { releaseRouting } from '../../routing/releaseRouting'
import { currentConsole } from '../currentConsole'
import { defaultRecordingName, newRecordingId } from '../recordingNames'

/**
 * Starts recording the connected console (planAndRecord). It holds the console from the first moment, so a second
 * start, or a playback, is refused naming it, until the recording ends; a stop during the start waits for it. A test
 * routing an interrupted measurement left on the console is put back first, so it is never recorded.
 */
export async function startRecording(
  input: StartRecordingInput,
  caller: ToolCaller,
): Promise<StartRecordingResult> {
  const { key, device } = currentConsole()
  const now = new Date()
  const name = input.name?.trim() || defaultRecordingName(now)
  const id = newRecordingId(device.name, now)
  const owner = { kind: 'recording', id } as const
  // An agent's listen gives way: a person never waits for one.
  await endListening()
  claimRouting(key, { ...owner, name })
  const starting = putBackLeftoverRouting().then(() =>
    planAndRecord(input, caller, { id, name, now }),
  )
  startingRecordings.set(id, starting)
  try {
    const result = await starting
    if ('needsRouting' in result) releaseRouting(owner)
    return result
  } catch (error) {
    releaseRouting(owner)
    throw error
  } finally {
    startingRecordings.delete(id)
  }
}
