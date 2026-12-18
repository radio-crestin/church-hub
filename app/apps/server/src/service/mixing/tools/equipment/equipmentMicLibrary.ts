import { z } from 'zod'

import { builtInModels, micLibrary, micPatterns } from '../../equipment'
import { defineTool } from '../../mcp/defineTool'

export const equipmentMicLibraryTool = defineTool({
  name: 'equipment_mic_library',
  description: `The mics to pick from when putting a mic on stage: the built-in models (${builtInModels('stage').join(', ')}, and the ${builtInModels('measurement').join(' and ')} measurement mics; builtIn true until someone saves a copy) and the ones people added. Each row: id, type, patterns, phantom, whether a response curve is known, typical uses. A stage mic links to one by its id; read one in full with equipment_mic_response.`,
  input: z.object({
    purpose: z
      .enum(['measurement', 'stage'])
      .optional()
      .describe('Only measurement mics, or only stage mics'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ purpose }) =>
    micLibrary(purpose).map((mic) => ({
      id: mic.id,
      name: mic.name,
      purpose: mic.purpose ?? 'measurement',
      builtIn: Boolean(mic.builtIn),
      micType: mic.micType,
      patterns: micPatterns(mic),
      phantom: mic.phantomPower?.required,
      hasResponseCurve: Boolean(mic.frequencyResponse),
      typicalUses: mic.typicalUses,
    })),
})
