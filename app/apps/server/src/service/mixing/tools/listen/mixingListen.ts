import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { startListen } from '../../listen/startListen'
import { stopListen } from '../../listen/stopListen'
import { defineTool } from '../../mcp/defineTool'

export const mixingListenTool = defineTool({
  name: 'mixing_listen',
  description:
    "Listen, as the app's Listen button: solo one strip alone on the console's phones (the other solos are cleared and remembered), or with stop end the listen and put every solo back. Nothing is recorded or measured: the `listen` tool does that. Each start and stop is one change-log group. Refuses a strip with no solo switch and what would feed the solo loop into itself. A mode (PFL/AFL) is the console's solo setting: it needs mixing.setup. Whoever wears the phones hears it: ask first during a service.",
  input: z.object({
    strip: z
      .string()
      .optional()
      .describe(
        'The strip as the console names it: "ch/05", "bus/1" (X Air) or "bus/01" (X32), "lr", "dca/2", "fxsend/1"; required unless stop',
      ),
    mode: z
      .enum(['pfl', 'afl'])
      .optional()
      .describe("Pre- or after-fader; left out keeps the console's setting"),
    stop: z
      .boolean()
      .default(false)
      .describe('End the listen on now and put the solos back'),
  }),
  permission: 'mixing.control',
  run: async ({ strip, mode, stop }, caller): Promise<object> => {
    if (stop) return stopListen()
    if (!strip?.trim()) {
      throw new MixingInputError('Give the strip to listen to, or stop')
    }
    return startListen(
      strip.trim(),
      mode ?? null,
      { userId: caller.userId, agent: caller.agent },
      caller.permissions,
    )
  },
})
