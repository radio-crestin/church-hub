import { upsertActiveConfiguration } from './activeConfigurations'
import { checkConfigurationOwner } from './checkConfigurationOwner'
import { CONFIGURATION_REASON } from './configurationReason'
import { getScene } from '../../scenes/getScene'
import { restoreScene } from '../../scenes/restoreScene'
import type { MixDiffEntry } from '../../scenes/types'
import type { MixWriter } from '../../tools/types'
import { resolveMixer } from '../resolveMixer'
import type { MixerRef, MixerTag } from '../types'
import { getVirtualConfig } from '../virtual/virtualConfigs'
import {
  applyVirtualSettings,
  diffVirtualSettings,
} from '../virtual/virtualSections'

export interface ConfigurationSwitch {
  mixer: MixerTag
  configuration: { id: number; name: string }
  /** The console's parameters that differ from it now, as they'll be written (a console). */
  planned: MixDiffEntry[]
  /** The virtual mixer's sections that differ from it now (`hostFx`). */
  sections: string[]
  /** The change group it was written as, undone as one; null on a dry run or with nothing to write. */
  groupId: string | null
  applied: number
  /** The console stopped answering midway: what came before is in `groupId`. */
  failed: { address: string; error: string } | null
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
  if (mixer.kind === 'virtual') {
    const saved = getVirtualConfig(configId)
    const sections = diffVirtualSettings(saved.settings)
    const applied = options.dryRun ? 0 : applyVirtualSettings(saved.settings)
    if (!options.dryRun) upsertActiveConfiguration(mixer.id, configId)
    return {
      mixer,
      configuration: { id: saved.id, name: saved.name },
      planned: [],
      sections,
      groupId: null,
      applied,
      failed: null,
    }
  }
  checkConfigurationOwner(mixer, configId)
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
    mixer,
    configuration: { id: scene.id, name: scene.name },
    planned: result.planned,
    sections: [],
    groupId: result.groupId,
    applied: result.applied,
    failed: result.failed,
  }
}
