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
import { inConfigurationTurn } from './inConfigurationTurn'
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
  const sections = diffVirtualSettings(mixer.id, settings)
  // One change group, "Switched to <name>": one undo in Changes puts it all back.
  const log = {
    writer: { ...writer, reason: `${CONFIGURATION_REASON}${name}` },
    groupId: randomUUID(),
  }
  const applied = dryRun
    ? 0
    : await applyVirtualSettings(mixer.id, settings, log)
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
 * kept first, as it is now, and is on the new one before anything is
 * written: a switch that stops midway, tried again, never keeps the half of
 * it as the default, and what it left unwritten counts as edits. Once done, the "edited" count starts over.
 * AI Mixing: mixer_configuration_apply.
 */
export async function applyConfiguration(
  ref: MixerRef | null | undefined,
  configId: number,
  options: { dryRun?: boolean },
  writer: MixWriter,
): Promise<ConfigurationSwitch> {
  const mixer = resolveMixer(ref)
  return inConfigurationTurn(mixer, () =>
    applyInTurn(mixer, configId, options.dryRun === true, writer),
  )
}

async function applyInTurn(
  mixer: MixerTag,
  configId: number,
  dryRun: boolean,
  writer: MixWriter,
): Promise<ConfigurationSwitch> {
  const configuration = findConfiguration(mixer, configId)
  const switchTo = mixer.kind === 'virtual' ? switchVirtual : switchConsole
  const leavesDefault = isOnDefault(mixer)
  if (leavesDefault) {
    if (configuration.isDefault) {
      return {
        ...NOTHING_TO_WRITE,
        mixer,
        configuration: { id: configId, name: configuration.name },
        sections: [],
      }
    }
    if (!dryRun) {
      await keepDefault(mixer)
      upsertActiveConfiguration(mixer.id, configId, 1)
    }
  }
  const result = await switchTo(mixer, configuration, dryRun, writer)
  if (!dryRun && (leavesDefault || !result.failed)) {
    const unwritten = result.failed ? result.planned.length - result.applied : 0
    upsertActiveConfiguration(mixer.id, configId, unwritten)
  }
  return result
}
