import { z } from 'zod'

import { dataPaths } from '../../analysis/dataPaths'
import { defineTool } from '../../mcp/defineTool'

export const dataPathsTool = defineTool({
  name: 'data_paths',
  description:
    "Where Church Hub keeps Mixing's data on this computer (the app's database with the change log, memory, notes, playbooks and pages; the mixing " +
    "folder; the agents' Python and Rust; the console and room workspaces), with what each holds and whether it exists yet. For scripts: " +
    'read the database through the tools (in Python, church_hub.data.changes(), memory(), pages()), and keep files in the workspaces.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => dataPaths(),
})
