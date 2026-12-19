import { activeMixer } from './activeMixer'
import { listActiveConfigurations } from './configurations/activeConfigurations'
import { countEditsSince } from './configurations/countEditsSince'
import { listConsoleConfigurations } from './configurations/listConsoleConfigurations'
import { VIRTUAL_MIXER } from './consoleTag'
import type { ActiveConfiguration, MixerSummary } from './types'
import { listVirtualConfigs } from './virtual/virtualConfigs'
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
 * each with its address, then the virtual mixer, fed by the connected
 * console's USB. Each with its saved configurations, the one it is on, and
 * how many edits since. AI Mixing: list_mixers.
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
  const virtualConfigs = listVirtualConfigs()
  const virtual: MixerSummary = {
    ...VIRTUAL_MIXER,
    connected: chosen !== null && connected,
    active: false,
    configurations: virtualConfigs,
    ...onConfiguration(
      VIRTUAL_MIXER.id,
      virtualConfigs.map((c) => c.id),
      on[VIRTUAL_MIXER.id],
    ),
  }
  return [...consoles, virtual]
}
