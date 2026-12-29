import { channelUsers } from './channelUsers'
import { inputConflicts } from './inputConflicts'
import type { LiveInput } from './liveInput'
import { readLiveInputs } from './readLiveInputs'
import { readStage } from './readStage'
import { currentSession } from '../console/consoleConnection'
import { consoleLayout } from '../console/consoleLayout'
import type { MixerFamily } from '../family/mixerFamily'
import { requireRoom } from '../memory'
import type { ConsoleKind } from '../types'

export interface StageInputsQuery {
  roomId?: string
  /** Without a connected console: list this kind's channels with their default inputs. */
  mixerType?: MixerFamily
}

/**
 * The console channels a mic or a DI can be plugged into, each with what the
 * stage has on it. With the console connected: read live (name, source,
 * preamp); otherwise the default channels of `mixerType` (Ch N ← In N).
 */
export async function listStageInputs(query: StageInputsQuery) {
  const room = requireRoom(query.roomId)
  const stage = readStage(room.id)
  const session = currentSession()
  const kind: ConsoleKind = session?.address.kind ?? query.mixerType ?? 'x32'
  const count = consoleLayout(kind).counts.channel
  const inputs: LiveInput[] = session
    ? await readLiveInputs(session, count)
    : Array.from({ length: count }, (_, i) => ({
        channel: i + 1,
        label: `Ch ${i + 1} ← In ${i + 1}`,
        source: `In ${i + 1}`,
        input: i + 1,
      }))
  return {
    roomId: room.id,
    live: Boolean(session),
    console: kind,
    inputs: inputs.map((input) => {
      const linked = channelUsers(stage, input.channel)
      return linked.length ? { ...input, linked } : input
    }),
    conflicts: inputConflicts(stage),
  }
}
