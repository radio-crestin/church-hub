import { z } from 'zod'

import { openCodex } from '../../hearing/codex/openCodex'
import { readCodexEar } from '../../hearing/codex/readCodexEar'
import { readHearingSettings } from '../../hearing/readHearingSettings'
import { defineTool } from '../../mcp/defineTool'

export const appHearingCodexTool = defineTool({
  name: 'app_hearing_codex',
  description:
    "Whether this computer's Codex can hear clips for audio_hear: ready, notInstalled, signedOut, apiKey (signed in with a key, which listening never uses: it needs a ChatGPT sign-in) or tooOld (no model that takes sound in). Asks Codex itself; sends no sound.",
  input: z.object({}),
  permission: 'mixing.setup',
  readOnly: true,
  run: async (_input, caller) => {
    const codex = await openCodex(caller.signal)
    try {
      return await readCodexEar(codex, readHearingSettings())
    } finally {
      codex?.close()
    }
  },
})
