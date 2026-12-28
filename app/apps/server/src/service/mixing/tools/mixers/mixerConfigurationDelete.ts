import { z } from 'zod'

import { mixerWriter } from './mixerWriter'
import { configurationIdArg, mixerRefArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { deleteConfiguration } from '../../mixers/configurations/editConfiguration'
import { namedMixer } from '../../mixers/configurations/namedMixer'

export const mixerConfigurationDeleteTool = defineTool({
  name: 'mixer_configuration_delete',
  description:
    'Delete a saved configuration of a mixer; only when the user asked to. The sound stays as it is: a mixer that was on it is then on its default one. In Changes, with Undo, which brings it back whole.',
  input: z.object({ mixer: mixerRefArg, configId: configurationIdArg }),
  permission: 'mixing.control',
  run: async ({ mixer, configId }, caller) => {
    await deleteConfiguration(namedMixer(mixer), configId, mixerWriter(caller))
    return { deleted: configId }
  },
})
