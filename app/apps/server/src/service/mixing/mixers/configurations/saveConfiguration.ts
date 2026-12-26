import { upsertActiveConfiguration } from './activeConfigurations'
import { checkEditable } from './checkEditable'
import { readConfigurationRow } from './configurationRow'
import { isOnDefault } from './currentConfiguration'
import { keepDefault } from './defaultConfiguration'
import { inConfigurationTurn } from './inConfigurationTurn'
import { logConfiguration } from './logConfiguration'
import { inConsoleTurn } from '../../changes/consoleTurn'
import { MixingInputError } from '../../console/mixingErrors'
import { readConsoleScene } from '../../scenes/readConsoleScene'
import { MAX_SCENE_NAME } from '../../scenes/types'
import { insertScene, replaceSceneLines } from '../../scenes/upsertScene'
import type { MixerWriter } from '../changes/types'
import { resolveMixer } from '../resolveMixer'
import type { MixerConfiguration, MixerRef, MixerTag } from '../types'
import { upsertVirtualConfig } from '../virtual/virtualConfigs'
import { captureVirtualSettings } from '../virtual/virtualSections'

function checkedName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > MAX_SCENE_NAME) {
    throw new MixingInputError(
      `A configuration's name is 1 to ${MAX_SCENE_NAME} characters`,
    )
  }
  return trimmed
}

/**
 * Keeps how a mixer is now as a configuration, new (`name`) or over a saved
 * one (`configId`), and puts the mixer on it: its "edited" count starts over.
 * The console is read whole (as a snapshot is); the virtual mixer keeps its
 * settings by section. A mixer leaving its default configuration has that one
 * kept too, as it is now. It is in Changes, with Undo. The console must be the connected one.
 * AI Mixing: mixer_configuration_save.
 */
export async function saveConfiguration(
  ref: MixerRef | null | undefined,
  input: { name: string } | { configId: number },
  writer: MixerWriter,
): Promise<{ mixer: MixerTag; configuration: MixerConfiguration }> {
  const mixer = resolveMixer(ref)
  return inConfigurationTurn(mixer, () => saveInTurn(mixer, input, writer))
}

async function saveInTurn(
  mixer: MixerTag,
  input: { name: string } | { configId: number },
  writer: MixerWriter,
): Promise<{ mixer: MixerTag; configuration: MixerConfiguration }> {
  if ('configId' in input) checkEditable(mixer, input.configId)
  const before =
    'configId' in input ? readConfigurationRow(mixer, input.configId) : ''
  const leavesDefault = isOnDefault(mixer)
  let configuration: MixerConfiguration | null
  if (mixer.kind === 'virtual') {
    if (leavesDefault) await keepDefault(mixer)
    configuration = upsertVirtualConfig({
      ...('configId' in input
        ? { id: input.configId }
        : { mixerId: mixer.id, name: checkedName(input.name) }),
      settings: captureVirtualSettings(mixer.id),
    })
  } else {
    const scene = await inConsoleTurn(readConsoleScene)
    if (leavesDefault) await keepDefault(mixer, scene)
    configuration =
      'configId' in input
        ? replaceSceneLines(input.configId, scene.lines, scene.missing)
        : insertScene({
            kind: 'configuration',
            origin: 'manual',
            consoleId: mixer.id,
            family: scene.family,
            name: checkedName(input.name),
            lines: scene.lines,
            missing: scene.missing,
          })
  }
  if (!configuration) throw new MixingInputError('No such configuration')
  upsertActiveConfiguration(mixer.id, configuration.id)
  const { id, name, createdAt, updatedAt } = configuration
  logConfiguration(mixer, id, { what: 'saved', name, before }, writer)
  return { mixer, configuration: { id, name, createdAt, updatedAt } }
}
