import { activeMixer } from './activeMixer'
import { countEditsSince } from './configurations/countEditsSince'
import { currentConfiguration } from './configurations/currentConfiguration'
import { DEFAULT_CONFIGURATION } from './configurations/defaultConfiguration'
import { listConsoleConfigurations } from './configurations/listConsoleConfigurations'
<<<<<<< HEAD
import { virtualTag } from './consoleTag'
import type { ActiveConfiguration, MixerSummary } from './types'
import { readVirtualMixers } from './virtual/store/readVirtualMixers'
=======
import { VIRTUAL_MIXER } from './consoleTag'
import type { MixerConfiguration, MixerRef, MixerSummary } from './types'
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
import { listVirtualConfigs } from './virtual/virtualConfigs'
import { readBroadcast } from '../broadcast/store/readBroadcast'
import { getMixingStatus } from '../console/consoleConnection'
import { listSavedConsoles } from '../consoles/listSavedConsoles'

/** A mixer's configurations, the default one first, the one it is on and how many edits since. */
function configurationsOf(mixer: MixerRef, saved: MixerConfiguration[]) {
  const { configId, appliedAt } = currentConfiguration(mixer)
  return {
    configurations: [DEFAULT_CONFIGURATION, ...saved],
    activeConfigId: configId,
    editedSince:
      configId === DEFAULT_CONFIGURATION.id
        ? 0
        : countEditsSince(mixer.id, appliedAt),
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
  const consoles = listSavedConsoles().map((saved): MixerSummary => {
    const isChosen = saved.id === chosen?.id
    return {
      kind: 'console',
      id: saved.id,
      name: saved.name,
      console: { kind: saved.kind, host: saved.host, port: saved.port },
      connected: isChosen && connected,
      active: isChosen,
      ...configurationsOf(
        { kind: 'console', id: saved.id },
        listConsoleConfigurations(saved.id),
      ),
    }
  })
<<<<<<< HEAD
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
=======
  const virtual: MixerSummary = {
    ...VIRTUAL_MIXER,
    connected: chosen !== null && connected,
    active: false,
    ...configurationsOf(VIRTUAL_MIXER, listVirtualConfigs()),
  }
  return [...consoles, virtual]
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
}
