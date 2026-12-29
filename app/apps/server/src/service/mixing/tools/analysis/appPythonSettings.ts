import { z } from 'zod'

import { readAnalysisSettings } from '../../analysis/readAnalysisSettings'
import { upsertAnalysisSettings } from '../../analysis/upsertAnalysisSettings'
import { MixingPermissionError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { refuseCopiedSignIn } from '../../mcp/refuseCopiedSignIn'

export const appPythonSettingsTool = defineTool({
  name: 'app_python_settings',
  description:
    'The analysis setting in the app (Settings › Mixing › Listening and analysis): allowed, whether agents may install Python and Rust on this computer ' +
    '(on unless a person turned it off; nothing is installed until python_env or rust_env is asked to). ' +
    'Omit it to read it (canAllow: whether this caller may turn it on). Only an administrator can turn it on; an agent may turn it off.',
  input: z.object({
    allowed: z
      .boolean()
      .optional()
      .describe(
        'Allow installing Python and Rust for agents; omitted: unchanged',
      ),
  }),
  permission: 'mixing.setup',
  run: ({ allowed }, caller) => {
    // Turning installs on runs code from PyPI on this computer: an administrator's call.
    const canAllow = caller.kind === 'user' && caller.admin
    if (allowed === undefined) return { ...readAnalysisSettings(), canAllow }
    if (allowed) refuseCopiedSignIn(caller, 'allow installs')
    if (allowed && !canAllow) {
      throw new MixingPermissionError(
        'Only an administrator can allow installs: ask them to turn it on in Settings › Mixing › Listening and analysis.',
      )
    }
    return { ...upsertAnalysisSettings({ allowed }), canAllow }
  },
})
