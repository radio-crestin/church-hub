import { z } from 'zod'

import { broadcastWriter } from './broadcastWriter'
import { mixerArg } from './mixerArg'
import { aiMixingCopyStatus } from '../../broadcast/aiMixing/aiMixingCopyStatus'
import {
  COPY_REASON,
  copyAiMixing,
} from '../../broadcast/aiMixing/copyAiMixing'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { MixingConflictError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { virtualMixerId } from '../../mixers/virtual/virtualMixerId'
import { text } from '../../planText/planText'

export const broadcastAiMixingCopyTool = defineTool({
  name: 'broadcast_ai_mixing_copy',
  description:
    "Copies AI Mixing's virtual mixer into an empty virtual mixer: its channels, effects and sound card settings, as " +
    'one change that one undo takes back. AI Mixing itself is only read, the mix is not started, and what OBS and the ' +
    'stream play does not change. Refused, with the reason, when the mix has channels already, no real console is ' +
    'connected, there is no setup to copy, or a service is live.',
  input: z.object({ mixer: mixerArg }),
  permission: 'mixing.setup',
  run: async ({ mixer }, caller) => {
    const mixerId = virtualMixerId(mixer)
    const why =
      readBroadcast(mixerId).config.channels.length > 0
        ? text('aiMixing.cannot.notEmpty')
        : await copyAiMixing(
            broadcastWriter(caller, COPY_REASON),
            mixerId,
          )
    if (why) {
      throw new MixingConflictError(
        `AI Mixing's virtual mixer can't be copied: ${why.key}`,
        why,
      )
    }
    return aiMixingCopyStatus(mixerId)
  },
})
