import { changeFilterInput, toChangeFilter } from './schemas'
import { groupDiff } from '../../changes/log/groupDiff'
import { netChanges } from '../../changes/log/netChanges'
import { defineTool } from '../../mcp/defineTool'

export const oscDiffChangesTool = defineTool({
  name: 'osc_diff_changes',
  description:
    "What a set of changes did in the end, before → after, grouped per strip and section: chosen changes (`ids`), one change set (`groupId`), an agent's whole session (`agent`), or everything between two moments. A parameter changed several times shows its first value → its last, with `count`; one that ended where it began is left out.",
  input: changeFilterInput,
  permission: 'mixing.view',
  readOnly: true,
  run: (input) => groupDiff(netChanges(toChangeFilter(input))),
})
