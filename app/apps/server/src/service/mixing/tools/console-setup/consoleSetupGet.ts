import { z } from 'zod'

import { setupIdField } from './setupInputs'
import {
  listConsoleSetups,
  requireConsoleSetup,
  setupNotesInEnglish,
  stripRisks,
  summarizeDiff,
} from '../../console-setup'
import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../memory'
import { roomIdField } from '../performers/performerInputs'

export const consoleSetupGetTool = defineTool({
  name: 'console_setup_get',
  description:
    "A console setup as it was saved: its status (proposed, awaiting-approval, applied, undone or superseded), the request, the whole plan, the settings it writes, the diff against the console when it was planned (field by field, as one line per strip in summary, and in risks the strips that need the user's eye, by strip, with why), and once applied when, in which change group and how many parameters it wrote. Without setupId: the room's newest setup (the only one that can still be applied), or null before the first plan.",
  input: z.object({
    setupId: setupIdField.optional(),
    roomId: roomIdField,
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ setupId, roomId }) => {
    const setup = setupId
      ? requireConsoleSetup(setupId)
      : listConsoleSetups(requireRoom(roomId).id, { limit: 1 })[0]
    if (!setup) return null
    const { beforeLines, written, ...rest } = setup
    return {
      ...rest,
      ...setupNotesInEnglish(setup),
      written: written?.length ?? null,
      backupLines: beforeLines?.length ?? null,
      summary: summarizeDiff(setup.diff.groups, setup.plan),
      risks: Object.fromEntries(
        setup.diff.groups.flatMap((g) => {
          const why = stripRisks(g, setup.plan)
          return why.length ? [[g.strip, why]] : []
        }),
      ),
    }
  },
})
