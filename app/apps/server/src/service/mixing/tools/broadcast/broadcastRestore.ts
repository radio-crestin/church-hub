import { randomUUID } from 'node:crypto'
import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { writeResult } from './writeResult'
import { restoreBroadcastMoment } from '../../broadcast/changes/restoreBroadcastMoment'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { listChangeGroups } from '../../changes/log/listChangeGroups'
import { netChanges } from '../../changes/log/netChanges'
import { MOMENT_REASON } from '../../changes/restoreMoment'
import { MixingNotFoundError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'

export const broadcastRestoreTool = defineTool({
  name: 'broadcast_restore',
  description:
    'Takes the broadcast mix back to how it was just before a change set (broadcast_versions): everything of it changed ' +
    'since goes back, as one change set (undo it as one). Its console stays as it is.',
  input: z.object({
    version: z
      .string()
      .min(1)
      .describe('A change set id from broadcast_versions'),
  }),
  permission: 'mixing.control',
  run: async ({ version }, caller) => {
    const [group] = listChangeGroups(
      { groupId: version, mixers: [VIRTUAL_MIXER_ID] },
      1,
    )
    if (!group)
      throw new MixingNotFoundError(`No broadcast mix change set "${version}"`)
    const net = netChanges({
      since: group.from,
      targets: ['broadcast'],
      mixers: [VIRTUAL_MIXER_ID],
    })
    const result = await restoreBroadcastMoment(
      net,
      broadcastWriter(caller, `${MOMENT_REASON}${group.from}`),
      randomUUID(),
    )
    return {
      restored: result !== null,
      ...(result && writeResult(result)),
      config: readBroadcast().config,
    }
  },
})
