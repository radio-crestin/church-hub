import { randomUUID } from 'node:crypto'

import { upsertActiveConfiguration } from './activeConfigurations'
import { checkConfigurationOwner } from './checkConfigurationOwner'
import { CONFIGURATION_REASON } from './configurationReason'
import { getScene } from '../../scenes/getScene'
import { restoreScene } from '../../scenes/restoreScene'
import type { RestoreResult } from '../../scenes/types'
import type { MixWriter } from '../../tools/types'
import { resolveMixer } from '../resolveMixer'
import type { MixerRef, MixerTag } from '../types'
import { getVirtualConfig } from '../virtual/virtualConfigs'
import {
  applyVirtualSettings,
  diffVirtualSettings,
} from '../virtual/virtualSections'

/** A switch, as a restore says it (on the virtual mixer: no console parameters, `applied` its changed settings), with the mixer and its sections. */
export interface ConfigurationSwitch extends RestoreResult {
  mixer: MixerTag
  configuration: { id: number; name: string }
  /** The virtual mixer's sections that differ from it now (`hostFx`). */
  sections: string[]
}

/**
 * Switches a mixer to a saved configuration, or says what that would change
 * (`dryRun`). On the console, what differs from now is written as one change
 * group, "Switched to <name>", through `writer`'s safety rules, so one undo
 * puts it all back; the setup (routing, +48V) stays as it is, as a restore
 * leaves it. The mixer is on it from then: its "edited" count starts over.
 * AI Mixing: mixer_configuration_apply.
 */
export async function applyConfiguration(
  ref: MixerRef | null | undefined,
  configId: number,
  options: { dryRun?: boolean },
  writer: MixWriter,
): Promise<ConfigurationSwitch> {
  const mixer = resolveMixer(ref)
  checkConfigurationOwner(mixer, configId)
  if (mixer.kind === 'virtual') {
    const saved = getVirtualConfig(configId)
    const sections = diffVirtualSettings(mixer.id, saved.settings)
    // One change group, "Switched to <name>": one undo in Changes puts it all back.
    const log = {
      writer: { ...writer, reason: `${CONFIGURATION_REASON}${saved.name}` },
      groupId: randomUUID(),
    }
    const applied = options.dryRun
      ? 0
      : await applyVirtualSettings(mixer.id, saved.settings, log)
    if (!options.dryRun) upsertActiveConfiguration(mixer.id, configId)
    return {
      mixer,
      configuration: { id: saved.id, name: saved.name },
      sections,
      planned: [],
      groupId: applied > 0 ? log.groupId : null,
      applied,
      skipped: 0,
      failed: null,
      partial: false,
      unread: [],
      held: [],
    }
  }
  const scene = getScene(configId)
  const result = await restoreScene(
    configId,
    { dryRun: options.dryRun, reason: `${CONFIGURATION_REASON}${scene.name}` },
    writer,
  )
  if (!options.dryRun && !result.failed) {
    upsertActiveConfiguration(mixer.id, configId)
  }
  return {
    ...result,
    mixer,
    configuration: { id: scene.id, name: scene.name },
    sections: [],
  }
}
