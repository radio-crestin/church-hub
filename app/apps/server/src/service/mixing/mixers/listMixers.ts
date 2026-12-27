import { activeMixer } from './activeMixer'
import { countEditsSince } from './configurations/countEditsSince'
import { currentConfiguration } from './configurations/currentConfiguration'
import { DEFAULT_CONFIGURATION } from './configurations/defaultConfiguration'
import { listConsoleConfigurations } from './configurations/listConsoleConfigurations'
import { VIRTUAL_MIXER } from './consoleTag'
import type { MixerConfiguration, MixerRef, MixerSummary } from './types'
import { listVirtualConfigs } from './virtual/virtualConfigs'
import { getMixingStatus } from '../console/consoleConnection'
import { listSavedConsoles } from '../consoles/listSavedConsoles'

/** A mixer's configurations, the default one first, the one it is on and how many edits since. */
function configurationsOf(mixer: MixerRef, saved: MixerConfiguration[]) {
  const { configId, appliedAt, unwritten = 0 } = currentConfiguration(mixer)
  return {
    configurations: [DEFAULT_CONFIGURATION, ...saved],
    activeConfigId: configId,
    editedSince:
      configId === DEFAULT_CONFIGURATION.id
        ? 0
        : unwritten + countEditsSince(mixer.id, appliedAt),
  }
}

/**
 * The mixers this computer mixes on (the mixer picker): its saved consoles,
 * each with its address, then the virtual mixer, fed by the connected
 * console's USB. Each with its saved configurations, the one it is on, and
 * how many edits since. AI Mixing: list_mixers.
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
  const virtual: MixerSummary = {
    ...VIRTUAL_MIXER,
    connected: chosen !== null && connected,
    active: false,
    ...configurationsOf(VIRTUAL_MIXER, listVirtualConfigs()),
  }
  return [...consoles, virtual]
}
