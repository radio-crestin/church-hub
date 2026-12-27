import type { ToolWriter } from './types'
import { writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import { agentAsksFirst } from '../listen/agentAsksFirst'
import type { MixParamValue, MixValue } from '../types'

/** What the headphones play: a solo switch, every solo cleared, the solo bus's own settings. */
const ON_THE_PHONES = /^\/?(-stat\/solosw|-action\/clearsolo|config\/solo)\b/i

export type ParameterWrite =
  | { address: string; value: MixParamValue }
  | MixValue

/**
 * Sets parameters, by OSC address or by target and name, as one undoable
 * group, through the safety rules for the assistant, which asks before it changes what the headphones play. With a `gesture` (a
 * control dragged by hand) the drag is logged as one change. AI Mixing:
 * osc_set_parameter, osc_set_live, /osc-set.
 */
export async function setParameters(
  writes: ParameterWrite[],
  writer: ToolWriter,
): Promise<TrackedResult> {
  const changes = writes.map((write) =>
    'address' in write
      ? { ...mixParamOfAddress(write.address), value: write.value }
      : write,
  )
  if (
    writer.source === 'ai' &&
    changes.some((change) => ON_THE_PHONES.test(change.param))
  ) {
    await agentAsksFirst(
      { userId: writer.userId ?? null, agent: writer.agent ?? 'agent' },
      writer.confirmSoloLoop === true,
      'confirm: true',
    )
  }
  return writeChanges(changes, writer)
}
