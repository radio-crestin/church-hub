import { z } from 'zod'

import { readHighlight } from '../../map/readHighlight'
import { defineTool } from '../../mcp/defineTool'

export const mapStatusTool = defineTool({
  name: 'map_status',
  description:
    'Map mode: the highlight on screen now and what the person did with a proposal: `pending` (still deciding), `applied` (written, with its change group to undo), with the id of its proposal (`proposalId`), `dismissed`, or `showing` (controls only). Null when nothing is highlighted.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => ({ highlight: readHighlight() }),
})
