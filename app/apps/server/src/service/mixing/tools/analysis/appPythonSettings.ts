import { z } from 'zod'

import { ensurePythonEnv } from '../../analysis/ensurePythonEnv'
import { readAnalysisSettings } from '../../analysis/readAnalysisSettings'
import { upsertAnalysisSettings } from '../../analysis/upsertAnalysisSettings'
import { MixingPermissionError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { defineTool } from '../../mcp/defineTool'

export const appPythonSettingsTool = defineTool({
  name: 'app_python_settings',
  description:
    'The analysis setting in the app (Settings › Mixing › Listening and analysis): allowed (whether agents may install Python and Rust on this computer at all; ' +
    'off until a person turns it on) and autoInstall (once allowed, the app installs Python by itself, now and at start). ' +
    'Omit both to read them (canAllow: whether this caller may turn them on). Only an administrator can turn either on; an agent may turn them off.',
  input: z.object({
    allowed: z
      .boolean()
      .optional()
      .describe(
        'Allow installing Python and Rust for agents; omitted: unchanged',
      ),
    autoInstall: z
      .boolean()
      .optional()
      .describe('Install Python by itself once allowed; omitted: unchanged'),
  }),
  permission: 'mixing.setup',
  run: ({ allowed, autoInstall }, caller) => {
    // Turning installs on runs code from PyPI on this computer: an administrator's call.
    const canAllow = caller.kind === 'user' && caller.admin
    if (allowed === undefined && autoInstall === undefined)
      return { ...readAnalysisSettings(), canAllow }
    if ((allowed || autoInstall) && !canAllow) {
      throw new MixingPermissionError(
        'Only an administrator can allow installs: ask them to turn it on in Settings › Mixing › Listening and analysis.',
      )
    }
    const settings = upsertAnalysisSettings({
      ...(allowed !== undefined && { allowed }),
      ...(autoInstall !== undefined && { autoInstall }),
    })
    if (settings.allowed && settings.autoInstall) {
      ensurePythonEnv().catch((error) =>
        mixingLogger.error('Python for agents could not start installing', {
          error: String(error),
        }),
      )
    }
    return { ...settings, canAllow }
  },
})
