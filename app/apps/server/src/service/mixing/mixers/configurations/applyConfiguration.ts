import { randomUUID } from 'node:crypto'

import { upsertActiveConfiguration } from './activeConfigurations'
import { CONFIGURATION_REASON } from './configurationReason'
import { isOnDefault } from './currentConfiguration'
import {
  DEFAULT_CONFIGURATION,
  defaultSceneId,
  defaultVirtualSettings,
  keepDefault,
} from './defaultConfiguration'
import { findConfiguration } from './findConfiguration'
import { restoreScene } from '../../scenes/restoreScene'
import type { RestoreResult } from '../../scenes/types'
import type { MixWriter } from '../../tools/types'
import { resolveMixer } from '../resolveMixer'
import type { MixerConfiguration, MixerRef, MixerTag } from '../types'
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

/** Nothing to write: the mixer is already as the configuration holds it. */
const NOTHING_TO_WRITE: RestoreResult = {
  planned: [],
  groupId: null,
  applied: 0,
  skipped: 0,
  failed: null,
  partial: false,
  unread: [],
  held: [],
}

async function switchVirtual(
  mixer: MixerTag,
  { id, name }: MixerConfiguration,
  dryRun: boolean,
  writer: MixWriter,
): Promise<ConfigurationSwitch> {
  const settings =
    id === DEFAULT_CONFIGURATION.id
      ? (defaultVirtualSettings(mixer.id) ?? {})
      : getVirtualConfig(id).settings
  const sections = diffVirtualSettings(settings)
  // One change group, "Switched to <name>": one undo in Changes puts it all back.
  const log = {
    writer: { ...writer, reason: `${CONFIGURATION_REASON}${name}` },
    groupId: randomUUID(),
  }
  const applied = dryRun ? 0 : await applyVirtualSettings(settings, log)
  return {
    ...NOTHING_TO_WRITE,
    mixer,
    configuration: { id, name },
    sections,
    groupId: applied > 0 ? log.groupId : null,
    applied,
  }
}

async function switchConsole(
  mixer: MixerTag,
  { id, name }: MixerConfiguration,
  dryRun: boolean,
  writer: MixWriter,
): Promise<ConfigurationSwitch> {
  // A default the console never left holds nothing yet: it is how the console is now.
  const sceneId =
    id === DEFAULT_CONFIGURATION.id ? defaultSceneId(mixer.id) : id
  const result =
    sceneId === null
      ? NOTHING_TO_WRITE
      : await restoreScene(
          sceneId,
          { dryRun, reason: `${CONFIGURATION_REASON}${name}` },
          writer,
        )
  return { ...result, mixer, configuration: { id, name }, sections: [] }
}

/**
 * Switches a mixer to one of its configurations, or says what that would
 * change (`dryRun`). On the console, what differs from now is written as one
 * change group, "Switched to <name>", through `writer`'s safety rules, so one
 * undo puts it all back; the setup (routing, +48V) stays as it is, as a
 * restore leaves it. A mixer leaving its default configuration has that one
 * kept first, as it is now. The mixer is on the new one from then: its
 * "edited" count starts over.
 * AI Mixing: mixer_configuration_apply.
 */
export async function applyConfiguration(
  ref: MixerRef | null | undefined,
  configId: number,
  options: { dryRun?: boolean },
  writer: MixWriter,
): Promise<ConfigurationSwitch> {
  const mixer = resolveMixer(ref)
<<<<<<< HEAD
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
=======
  const configuration = findConfiguration(mixer, configId)
  const dryRun = options.dryRun === true
  const switchTo = mixer.kind === 'virtual' ? switchVirtual : switchConsole
  if (isOnDefault(mixer)) {
    if (configuration.isDefault) {
      return {
        ...NOTHING_TO_WRITE,
        mixer,
        configuration: { id: configId, name: configuration.name },
        sections: [],
      }
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
    }
    if (!dryRun) await keepDefault(mixer)
  }
<<<<<<< HEAD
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
=======
  const result = await switchTo(mixer, configuration, dryRun, writer)
  if (!dryRun && !result.failed) upsertActiveConfiguration(mixer.id, configId)
  return result
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
}
