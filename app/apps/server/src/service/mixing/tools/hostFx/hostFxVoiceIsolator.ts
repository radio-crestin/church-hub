import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { requireAdmin } from '../../hostfx/settings/requireAdmin'
import { startVoiceIsolatorInstall } from '../../hostfx/voiceIsolator/startVoiceIsolatorInstall'
import { voiceIsolatorStatus } from '../../hostfx/voiceIsolator/voiceIsolatorStatus'
import { defineTool } from '../../mcp/defineTool'

export const hostFxVoiceIsolatorTool = defineTool({
  name: 'host_fx_voice_isolator',
  description:
    "The voice isolator effect's files (`voice-isolator`): Inworld's model (Apache-2.0, 233 MB, from Hugging Face) and " +
    "Microsoft's ONNX Runtime (MIT), which are not part of the app. Reads whether they are on this computer (available: false " +
    'where ONNX Runtime has no build, an Intel Mac). `install: true` downloads them in the background, each checked against ' +
    "its pinned SHA-256, into the app's data folder (only an administrator); pages hear `hostfx` when it ends, and the engine " +
    'is told where they are.',
  input: z.object({
    install: z
      .boolean()
      .optional()
      .describe('Download the files now (administrator)'),
  }),
  permission: 'mixing.view',
  run: ({ install }, caller) => {
    if (!install) return voiceIsolatorStatus()
    requireAdmin(caller, 'download the voice isolator')
    const status = voiceIsolatorStatus()
    if (!status.available) {
      throw new MixingInputError(
        'ONNX Runtime has no build for this computer: the voice isolator cannot run here.',
      )
    }
    if (!status.installed) startVoiceIsolatorInstall()
    return voiceIsolatorStatus()
  },
})
