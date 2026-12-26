import { upsertActiveConfiguration } from './activeConfigurations'
import { checkConfigurationOwner } from './checkConfigurationOwner'
import { MixingInputError } from '../../console/mixingErrors'
import { readConsoleScene } from '../../scenes/readConsoleScene'
import { MAX_SCENE_NAME } from '../../scenes/types'
import { insertScene, replaceSceneLines } from '../../scenes/upsertScene'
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
 * settings by section. The console must be the connected one.
 * AI Mixing: mixer_configuration_save.
 */
export async function saveConfiguration(
  ref: MixerRef | null | undefined,
  input: { name: string } | { configId: number },
): Promise<{ mixer: MixerTag; configuration: MixerConfiguration }> {
  const mixer = resolveMixer(ref)
  if ('configId' in input) checkConfigurationOwner(mixer, input.configId)
  let configuration: MixerConfiguration | null
  if (mixer.kind === 'virtual') {
    configuration = upsertVirtualConfig({
      ...('configId' in input
        ? { id: input.configId }
        : { mixerId: mixer.id, name: checkedName(input.name) }),
      settings: captureVirtualSettings(mixer.id),
    })
  } else {
    const scene = await readConsoleScene()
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
  return { mixer, configuration: { id, name, createdAt, updatedAt } }
}
