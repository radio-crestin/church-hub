import { BROADCAST_MIX, type VirtualPart } from './virtualMixKey'
import { partsOf } from './virtualParts'
import { broadcastRun } from '../../broadcast/engine/broadcastRun'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MonitorRefusal } from '../stream/monitorRefusal'

/** What the audio process is to stream of the virtual mixer, one part or all of it; refused while it doesn't run. */
export function virtualSource(part: VirtualPart | null): {
  label: string
  params: Record<string, unknown>
} {
  if (!broadcastRun().running) {
    throw new MonitorRefusal('mixOff', "The virtual mixer isn't running.")
  }
  if (!part)
    return { label: 'Broadcast mix', params: { source: BROADCAST_MIX } }
  const { kind, name } = part
  const index = partsOf(readBroadcast().config, kind).findIndex(
    (it) => it.name === name,
  )
  if (index < 0) {
    throw new MonitorRefusal(
      'noPart',
      `The virtual mixer has no ${kind} "${name}".`,
    )
  }
  return {
    label: name,
    params: { source: BROADCAST_MIX, node: { kind, index } },
  }
}
