import { listActiveConfigurations } from './activeConfigurations'
import { DEFAULT_CONFIGURATION } from './defaultConfiguration'
import { listConsoleConfigurations } from './listConsoleConfigurations'
import type { ActiveConfiguration, MixerRef } from '../types'
import { listVirtualConfigs } from '../virtual/virtualConfigs'

/** The configuration a mixer is on; its default one when none was chosen, or the one it was on is gone. */
export function currentConfiguration(mixer: MixerRef): ActiveConfiguration {
  const active = listActiveConfigurations()[mixer.id]
  const saved =
    mixer.kind === 'virtual'
      ? listVirtualConfigs(mixer.id)
      : listConsoleConfigurations(mixer.id)
  return active && saved.some((c) => c.id === active.configId)
    ? active
    : { configId: DEFAULT_CONFIGURATION.id, appliedAt: 0 }
}

/** Whether a mixer is on its default configuration. */
export const isOnDefault = (mixer: MixerRef): boolean =>
  currentConfiguration(mixer).configId === DEFAULT_CONFIGURATION.id
