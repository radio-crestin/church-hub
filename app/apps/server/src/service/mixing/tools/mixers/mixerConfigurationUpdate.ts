import { z } from 'zod'

import { mixerWriter } from './mixerWriter'
import { configurationIdArg, mixerRefArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { renameConfiguration } from '../../mixers/configurations/editConfiguration'
import { namedMixer } from '../../mixers/configurations/namedMixer'

export const mixerConfigurationUpdateTool = defineTool({
  name: 'mixer_configuration_update',
  description:
    "Give a mixer's saved configuration another name. Nothing changes in the sound, and the console need not be connected. In Changes, with Undo.",
  input: z.object({
    mixer: mixerRefArg,
    configId: configurationIdArg,
    name: z.string().trim().min(1).max(120),
  }),
  permission: 'mixing.control',
  run: ({ mixer, configId, name }, caller) =>
    renameConfiguration(
      namedMixer(mixer),
      configId,
      name,
      mixerWriter(caller),
    ),
})
