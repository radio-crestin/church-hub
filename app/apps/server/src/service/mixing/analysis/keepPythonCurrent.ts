import { ensurePythonEnv } from './ensurePythonEnv'
import { readAnalysisSettings } from './readAnalysisSettings'
import { readPythonState } from './readPythonState'
import { mixingLogger } from '../logger'

/**
 * Puts the Python once set up here right again, in the background: an update
 * changed its libraries, its last install failed, or it is of another
 * processor. One nobody asked for yet isn't downloaded, and with installs
 * turned off nothing changes.
 */
export function keepPythonCurrent(): void {
  if (!readAnalysisSettings().allowed) return
  if (readPythonState().status === 'missing') return
  ensurePythonEnv().catch((error) =>
    mixingLogger.error('Python for agents could not start installing', {
      error: String(error),
    }),
  )
}
