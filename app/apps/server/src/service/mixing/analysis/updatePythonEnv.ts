import { ensurePythonEnv } from './ensurePythonEnv'
import { readAnalysisSettings } from './readAnalysisSettings'
import { readPythonState } from './readPythonState'
import { mixingLogger } from '../logger'
import type { ToolCaller } from '../mcp/types'

/** Tried since the app started: without internet an agent isn't kept waiting for it again. */
let tried = false

/**
 * An agent on this computer needs the Python that was set up here: it is put
 * right in the background when an update of the app changed its libraries, its
 * last install failed or it is of another processor. Never one that nobody
 * asked for, nor with installs turned off; and never because the app started.
 */
export function updatePythonEnv(caller: ToolCaller): void {
  if (!caller.localAgent || tried || !readAnalysisSettings().allowed) return
  if (readPythonState().status === 'missing') return
  tried = true
  ensurePythonEnv().catch((error) =>
    mixingLogger.error('Python for agents could not be updated', {
      error: String(error),
    }),
  )
}
