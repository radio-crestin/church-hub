import { z } from 'zod'

import { initialiseConsole } from '../../console-snapshots/initialiseConsole'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'

export const consoleInitialiseTool = defineTool({
  name: 'console_initialise',
  description:
    "X AIR Edit's Initialize: resets the whole X Air to its factory mix (every strip, effect, routing). Only when the person asked for it, never during a service: pass the mixer's name (get_active_device) as confirmName. A backup of the live mix is kept first and what changed is logged as one group, so one Undo puts the mix back.",
  input: z.object({
    confirmName: z
      .string()
      .describe("The mixer's name, exactly: the person's confirmation"),
  }),
  permission: 'mixing.setup',
  run: ({ confirmName }, caller) =>
    initialiseConsole(confirmName, writerOf(caller, null)),
})
