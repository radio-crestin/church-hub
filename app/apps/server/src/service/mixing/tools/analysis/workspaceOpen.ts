import { z } from 'zod'

import { openInFileManager } from '../../../../utils/openInFileManager'
import { listHistory } from '../../analysis/listHistory'
import { resolveWorkspace } from '../../analysis/resolveWorkspace'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'

export const workspaceOpenTool = defineTool({
  name: 'workspace_open',
  description:
    "Open the console's or the room's workspace folder (or a folder in its history) in Explorer, Finder or the file manager on the computer running Church Hub.",
  input: z.object({
    kind: z.enum(['mixer', 'room']).describe('mixer (the console) or room'),
    deviceId: z
      .string()
      .optional()
      .describe(
        'A console id from osc_list_devices (default the chosen console)',
      ),
    roomId: z
      .string()
      .optional()
      .describe('The room id, as workspace_get takes it'),
    entry: z
      .string()
      .optional()
      .describe('A history folder name from workspace_get, to open that one'),
  }),
  permission: 'mixing.setup',
  run: async ({ kind, deviceId, roomId, entry }) => {
    const workspace = resolveWorkspace(
      kind,
      kind === 'mixer' ? deviceId : roomId,
    )
    const target = entry
      ? listHistory(workspace.dir, 10_000).find((h) => h.name === entry)?.dir
      : workspace.dir
    if (!target) {
      throw new MixingInputError(
        `No "${entry}" in ${workspace.name}'s history: workspace_get lists it`,
      )
    }
    await openInFileManager(target)
    return { opened: target }
  },
})
