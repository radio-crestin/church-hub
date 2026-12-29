import { z } from 'zod'

import { analysisPaths } from '../../analysis/analysisPaths'
import { ensurePythonEnv } from '../../analysis/ensurePythonEnv'
import { installRuns } from '../../analysis/installRuns'
import { packageName } from '../../analysis/packageName'
import { pythonDirSize } from '../../analysis/pythonDirSize'
import { readAddedPackages } from '../../analysis/readAddedPackages'
import { readAnalysisSettings } from '../../analysis/readAnalysisSettings'
import { readLibraryList } from '../../analysis/readLibraryList'
import { readPythonState } from '../../analysis/readPythonState'
import type { Library } from '../../analysis/types'
import { mixingLogger } from '../../logger'
import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'

function nextStep(status: string, allowed: boolean): string {
  if (status === 'installing')
    return 'Installing: call python_env again in a minute.'
  if (!allowed) {
    return 'Not installed, and installing is not allowed on this computer yet: ask the person at it to allow it in Settings › Mixing › Listening and analysis.'
  }
  return 'Call python_env with install: true.'
}

export const pythonEnvTool = defineTool({
  name: 'python_env',
  description:
    'The Python 3.12 for analysis scripts, with numpy, scipy, pandas, soundfile, librosa, pyloudnorm (LUFS), matplotlib, plotly and more, ' +
    'and the church_hub package: every Church Hub mixing tool from Python (`import church_hub; mx = church_hub.connect(); mx.osc_get_meters()`; ' +
    'church_hub.show(...) makes a page). Returns the interpreter to run scripts with, the libraries (versions, what each is for) and the status. ' +
    'Nothing is installed until a person allows it in Settings › Mixing › Listening and analysis; then the app installs it in the background, and install: true starts it ' +
    'when missing or failed (minutes; call again to see it ready). A library it lacks: python_install. Never touches the console.',
  input: z.object({
    install: z
      .boolean()
      .optional()
      .describe(
        'Start the install when it is missing or failed (default false)',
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
    }
    if (reinstall || (install && readPythonState().status !== 'ready')) {
      // Runs in the background; its outcome goes to state.json and the log.
      ensurePythonEnv(reinstall).catch((error) =>
        mixingLogger.error('Python for agents could not install', {
          error: String(error),
        }),
      )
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
