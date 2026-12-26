import { activeMixer } from './activeMixer'
import { listActiveConfigurations } from './configurations/activeConfigurations'
import { countEditsSince } from './configurations/countEditsSince'
import { listConsoleConfigurations } from './configurations/listConsoleConfigurations'
import { virtualTag } from './consoleTag'
import type { ActiveConfiguration, MixerSummary } from './types'
import { readVirtualMixers } from './virtual/store/readVirtualMixers'
import { listVirtualConfigs } from './virtual/virtualConfigs'
import { readBroadcast } from '../broadcast/store/readBroadcast'
import { getMixingStatus } from '../console/consoleConnection'
import { listSavedConsoles } from '../consoles/listSavedConsoles'

/** A mixer's configuration now, and how many edits since: null and 0 when it is on none (or that one was deleted). */
function onConfiguration(
  mixerId: string,
  ids: number[],
  active: ActiveConfiguration | undefined,
) {
  if (!active || !ids.includes(active.configId)) {
    return { activeConfigId: null, editedSince: 0 }
  }
  return {
    activeConfigId: active.configId,
    editedSince: countEditsSince(mixerId, active.appliedAt),
  }
}

/**
 * The mixers this computer mixes on (the mixer picker): its saved consoles,
 * each with its address, then its virtual mixers. Each with its saved
 * configurations, the one it is on, and how many edits since. AI Mixing:
 * list_mixers.
 */
export function listMixers(): MixerSummary[] {
  const connected = getMixingStatus().state === 'connected'
  const chosen = activeMixer()
  const on = listActiveConfigurations()
  const consoles = listSavedConsoles().map((saved): MixerSummary => {
    const configurations = listConsoleConfigurations(saved.id)
    const isChosen = saved.id === chosen?.id
    return {
      kind: 'console',
      id: saved.id,
      name: saved.name,
      console: { kind: saved.kind, host: saved.host, port: saved.port },
      connected: isChosen && connected,
      active: isChosen,
      configurations,
      ...onConfiguration(
        saved.id,
        configurations.map((c) => c.id),
        on[saved.id],
      ),
    }
  })
  const { mixers, playing } = readVirtualMixers()
  const virtuals = mixers.map((saved): MixerSummary => {
    const configurations = listVirtualConfigs(saved.id)
    const { config, live } = readBroadcast(saved.id)
    return {
      ...virtualTag(saved),
      connected: true,
      virtual: {
        playing: saved.id === playing,
        enabled: live.enabled,
        channels: config.channels.length,
      },
      active: false,
      configurations,
      ...onConfiguration(
        saved.id,
        configurations.map((c) => c.id),
        on[saved.id],
      ),
    }
  })
  return [...consoles, ...virtuals]
}
