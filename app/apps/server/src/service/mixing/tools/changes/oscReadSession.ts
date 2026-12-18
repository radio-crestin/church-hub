import { changeFilterInput, toChangeFilter } from './schemas'
import { groupDiff } from '../../changes/log/groupDiff'
import { listChanges } from '../../changes/log/listChanges'
import { netChanges } from '../../changes/log/netChanges'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'

/** The most changes a session read returns; its diff counts them all. */
const MAX_CHANGES = 1000

export const oscReadSessionTool = defineTool({
  name: 'osc_read_session',
  description:
    "One change set (`groupId` from osc_list_sessions) or one agent's session (`agent`, optionally between `since` and `until`): its changes, oldest first, with before → after and whether each was written or undone, and what they did in the end, grouped per strip and section.",
  input: changeFilterInput.pick({
    groupId: true,
    agent: true,
    since: true,
    until: true,
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: (input) => {
    if (input.groupId === undefined && input.agent === undefined) {
      throw new MixingInputError('Give a `groupId` or an `agent`')
    }
    const filter = toChangeFilter(input)
    const page = listChanges({ ...filter, limit: MAX_CHANGES })
    return {
      changes: page.changes.reverse(),
      more: page.nextBefore !== null,
      diff: groupDiff(netChanges(filter)),
    }
  },
})
