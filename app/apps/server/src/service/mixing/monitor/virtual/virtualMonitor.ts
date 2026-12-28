import { partMixKey } from './virtualMixKey'
import { PART_KINDS, type PartKind, partsOf } from './virtualParts'
import { broadcastRun } from '../../broadcast/engine/broadcastRun'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { findVirtualMixer } from '../../mixers/virtual/findVirtualMixer'
import { isVirtualMixer } from '../../mixers/virtual/isVirtualMixer'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'

/** The virtual mixer that plays, as Monitor audio lists it. */
export interface VirtualMonitor {
  id: string
  name: string | null
  /** It runs, so it can be heard. */
  running: boolean
  parts: { mixKey: string; kind: PartKind; name: string }[]
}

/** What of the virtual mixer can be heard; null: this computer has none. */
export function virtualMonitor(): VirtualMonitor | null {
  const id = playingMixerId()
  if (!isVirtualMixer(id)) return null
  const { config } = readBroadcast(id)
  return {
    id,
    name: findVirtualMixer(id).name,
    running: broadcastRun().running,
    parts: PART_KINDS.flatMap((kind) =>
      partsOf(config, kind).map(({ name }) => ({
        mixKey: partMixKey({ kind, name }),
        kind,
        name,
      })),
    ),
  }
}
