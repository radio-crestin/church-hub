import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listPlaybooks } from '../../playbooks'

export const listPlaybooksTool = defineTool({
  name: 'list_playbooks',
  description:
    'List the playbooks: step-by-step procedures (line check, ring-out, vocal blend…) you can run with the user. Built-in ones ship with Church Hub; "customized" ones are the user\'s edits of a built-in (builtinChanged: the shipped version changed since), "user" ones are the user\'s own.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => listPlaybooks(),
})
