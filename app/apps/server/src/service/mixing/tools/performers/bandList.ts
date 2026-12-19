import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listBands } from '../../performers'

export const bandListTool = defineTool({
  name: 'band_list',
  description:
    'The bands, each with its sound target (genre, reference recordings, where the vocal sits, lead vs backing balance), its members and its songs (Church Hub songs with their key and tempo from the library, or sound-only songs).',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listBands(),
})
