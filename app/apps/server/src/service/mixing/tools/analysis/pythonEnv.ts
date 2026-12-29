import { z } from 'zod'

import { analysisPaths } from '../../analysis/analysisPaths'
import { ensurePythonEnv } from '../../analysis/ensurePythonEnv'
import { installRuns } from '../../analysis/installRuns'
import { listHash } from '../../analysis/listHash'
import { packageName } from '../../analysis/packageName'
import { pythonDirSize } from '../../analysis/pythonDirSize'
import { readAddedPackages } from '../../analysis/readAddedPackages'
import { readAnalysisSettings } from '../../analysis/readAnalysisSettings'
import { readLibraryList } from '../../analysis/readLibraryList'
import { readPythonState } from '../../analysis/readPythonState'
import type { Library } from '../../analysis/types'
import { updatePythonEnv } from '../../analysis/updatePythonEnv'
import { mixingLogger } from '../../logger'
import { defineTool } from '../../mcp/defineTool'
import { requireAdminOrLocalAgent } from '../../mcp/requireAdminOrLocalAgent'
import { requirePermission } from '../../mcp/requirePermission'

function nextStep(status: string, allowed: boolean): string {
  if (status === 'installing')
    return 'Installing: call python_env again in a minute.'
  if (!allowed) {
    return 'Not installed, and installing is turned off on this computer: ask the person at it to turn it on in Settings › Mixing › Listening and analysis.'
  }
  return 'Call python_env with install: true.'
}

export const pythonEnvTool = defineTool({
  name: 'python_env',
  description:
    'The Python 3.12 for analysis scripts, with numpy, scipy, pandas, soundfile, librosa, pyloudnorm (LUFS), matplotlib, plotly and more, ' +
    'and the church_hub package: every Church Hub mixing tool from Python (`import church_hub; mx = church_hub.connect(); mx.osc_get_meters()`; ' +
    'church_hub.show(...) makes a page). Returns the interpreter to run scripts with, the libraries (versions, what each is for) and the status. ' +
    'install: true sets it up in the background the first time, or again when it failed (minutes; call again to see it ready); one that a Church Hub update left outdated is updated when you ask here. Neither when a person turned installs off in ' +
    'Settings › Mixing › Listening and analysis. A library it lacks: python_install. Never touches the console.',
  input: z.object({
    install: z
      .boolean()
      .optional()
      .describe(
        'Install it when it is missing, failed or outdated (default false)',
      ),
    reinstall: z.boolean().optional().describe('Install again even when ready'),
    size: z
      .boolean()
      .optional()
      .describe('Also measure what it takes on disk (a second or two)'),
  }),
  permission: 'mixing.view',
  review: true,
  run: async ({ install, reinstall, size }, caller) => {
    if (install || reinstall) {
      requirePermission(caller, 'mixing.setup', 'Installing Python')
      requireAdminOrLocalAgent(caller, 'install Python')
    }
    if (install || reinstall) {
      // Nothing to do when it is ready with this app's libraries.
      // Runs in the background; its outcome goes to state.json and the log.
      ensurePythonEnv(reinstall).catch((error) =>
        mixingLogger.error('Python for agents could not install', {
          error: String(error),
        }),
      )
    } else {
      updatePythonEnv(caller)
    }
    const state = readPythonState()
    const settings = readAnalysisSettings()
    const status = installRuns.python ? 'installing' : state.status
    const list = readLibraryList()
    const library = (l: Library) => ({
      name: l.name,
      use: l.use,
      version: state.versions[l.name.toLowerCase()] ?? null,
      ...(state.failed.includes(l.name) && { failed: true }),
    })
    const paths = analysisPaths().python
    return {
      status,
      ...(state.python && { python: state.python }),
      ...(state.error && { error: state.error }),
      libraries: [...list.core, ...list.extras].map(library),
      added: readAddedPackages().map((a) => ({
        spec: a.spec,
        use: a.use,
        version: state.versions[packageName(a.spec)] ?? null,
        ...(state.failed.includes(a.spec) && { failed: true }),
      })),
      ...(status === 'ready'
        ? {
            ...(state.listHash !== listHash(list) && {
              outdated:
                'An update changed its libraries: install: true gets them.',
            }),
            run: `"${state.python}" script.py (import church_hub; church_hub.connect() reaches every tool)`,
          }
        : { next: nextStep(status, settings.allowed) }),
      dir: paths.root,
      log: paths.log,
      ...settings,
      ...(size && { sizeBytes: await pythonDirSize(paths.root) }),
    }
  },
})
