import { z } from 'zod'

import { targetFields } from './memoryInputs'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import {
  changeMemoryRow,
  memorySourceOf,
  readMemory,
  requirePerson,
} from '../../memory'

export const memoryChangeRowTool = defineTool({
  name: 'memory_change_row',
  description:
    "For the app: a person edits, deletes, pins, unpins, moves to History or restores one row, by its id (rowId) or by its line exactly as the memory shows it (row). Agents can't bring back a row the user deleted or the old text of one they edited. Not for agents: they add an observation saying why instead.",
  input: z.object({
    ...targetFields,
    rowId: z
      .number()
      .int()
      .positive()
      .optional()
      .describe("The row's id (rows[].id)"),
    row: z
      .string()
      .min(1)
      .optional()
      .describe('Or the row exactly as the memory shows it'),
    action: z.enum(['edit', 'delete', 'pin', 'unpin', 'history', 'restore']),
    text: z.string().optional().describe('For edit: the new text'),
    topic: z.string().optional().describe('For edit: a new topic'),
  }),
  permission: 'mixing.control',
  run: (
    { scope, deviceId, roomId, rowId, row, action, text, topic },
    caller,
  ) => {
    requirePerson(caller, 'memory_change_row')
    const source = memorySourceOf(scope, { deviceId, roomId })
    const ref =
      rowId !== undefined ? { rowId } : row !== undefined ? { row } : null
    if (!ref) throw new MixingInputError('Which row? Give rowId or row')
    const change =
      action === 'edit'
        ? { action, text: text ?? '', ...(topic && { topic }) }
        : { action }
    return {
      row: changeMemoryRow(source.target, ref, change),
      ...readMemory(source),
    }
  },
})
