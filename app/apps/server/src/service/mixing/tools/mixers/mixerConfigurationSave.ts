import { z } from 'zod'

import { mixerWriter } from './mixerWriter'
import { mixerRefArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { saveConfiguration } from '../../mixers/configurations/saveConfiguration'

export const mixerConfigurationSaveTool = defineTool({
  name: 'mixer_configuration_save',
  description:
    'Keep how a mixer is now as a configuration ("Sunday service", "Youth evening"): a new one by `name`, or over a saved one by `configId` (never the default one, 0). The mixer is then on it, and its `editedSince` starts over. A console configuration is the whole scene; OBS scene and song layers go on top of it. In Changes, with Undo.',
  input: z.object({
    mixer: mixerRefArg,
    name: z.string().min(1).max(120).optional().describe('A new configuration'),
    configId: z
      .number()
      .int()
      .optional()
      .describe('Save over this configuration instead'),
  }),
  permission: 'mixing.control',
  run: ({ mixer, name, configId }, caller) =>
    saveConfiguration(
      mixer,
      configId === undefined ? { name: name ?? '' } : { configId },
      mixerWriter(caller),
    ),
})
