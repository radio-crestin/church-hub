import { z } from 'zod'

import { MixingPermissionError } from '../../console/mixingErrors'
import { signInCodex } from '../../hearing/codex/signInCodex'
import { defineTool } from '../../mcp/defineTool'
import { refuseCopiedSignIn } from '../../mcp/refuseCopiedSignIn'

export const appHearingCodexSignInTool = defineTool({
  name: 'app_hearing_codex_sign_in',
  description:
    "Starts this computer's Codex signing in with ChatGPT, so it can hear clips (audio_hear): returns the page to open in a browser on this computer. Only an administrator, in Settings › Mixing › Listening and analysis; never an agent.",
  input: z.object({}),
  permission: 'mixing.setup',
  run: (_input, caller) => {
    refuseCopiedSignIn(caller, 'sign Codex in')
    if (caller.kind !== 'user' || !caller.admin) {
      throw new MixingPermissionError(
        'Only an administrator signs Codex in: ask them to, in Settings › Mixing › Listening and analysis.',
      )
    }
    return signInCodex()
  },
})
