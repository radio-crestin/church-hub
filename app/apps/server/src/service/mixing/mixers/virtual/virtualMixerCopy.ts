import { readVirtualMixers } from './store/readVirtualMixers'
import { upsertVirtualMixer } from './store/upsertVirtualMixer'
import type { VirtualMixerSaved } from './types'
import {
  deleteVirtualConfig,
  getVirtualConfig,
  insertVirtualConfig,
  listVirtualConfigs,
} from './virtualConfigs'
import type { VirtualSettings } from './virtualSections'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { upsertBroadcast } from '../../broadcast/store/upsertBroadcast'
import type { BroadcastSaved } from '../../broadcast/types'

/** All a virtual mixer is, to bring it back once it was removed. */
export interface VirtualMixerCopy {
  mixer: VirtualMixerSaved
  mix: BroadcastSaved
  configurations: {
    id: number
    name: string
    settings: VirtualSettings
    createdAt: number
    updatedAt: number
  }[]
}

/** The whole of a virtual mixer now; null when there is none by this id. */
export function copyVirtualMixer(id: string): VirtualMixerCopy | null {
  const mixer = readVirtualMixers().mixers.find((saved) => saved.id === id)
  if (!mixer) return null
  return {
    mixer,
    mix: readBroadcast(id),
    configurations: listVirtualConfigs(id).map((config) => {
      const { mixerId: _, ...kept } = getVirtualConfig(config.id)
      return kept
    }),
  }
}

/** Brings a virtual mixer back as it was copied, switched off, its configurations under the ids they had. */
export function restoreVirtualMixer(copy: VirtualMixerCopy): void {
  const { mixer, mix, configurations } = copy
  upsertVirtualMixer(mixer)
  upsertBroadcast({ ...mix, live: { ...mix.live, enabled: false } }, mixer.id)
  for (const config of configurations) {
    insertVirtualConfig({ ...config, mixerId: mixer.id })
  }
}

/** Removes the configurations of a virtual mixer that goes. */
export function deleteVirtualConfigs(mixerId: string): void {
  for (const { id } of listVirtualConfigs(mixerId)) deleteVirtualConfig(id)
}
