import { ensurePythonEnv } from './ensurePythonEnv'
import { linkPythonPackage } from './linkPythonPackage'
import { readAnalysisSettings } from './readAnalysisSettings'
import { readPythonState } from './readPythonState'
import { writeServerCommand } from './writeServerCommand'
import { mixingLogger } from '../logger'

/**
 * At the server's start: tells scripts how to reach it, points the env at
 * this app's church_hub package, and installs Python in the background when a
 * person allowed it with auto-install on (missing, failed, or a new library
 * list after an update). A data folder it can't write is logged, never a
 * server that doesn't start.
 */
export function startAnalysis(): void {
  try {
    writeServerCommand()
    const { purelib } = readPythonState()
    if (purelib) linkPythonPackage(purelib)
  } catch (error) {
    // The app still starts; only Python scripts can't reach it.
    mixingLogger.error('Python scripts could not be pointed at Church Hub', {
      error: String(error),
    })
  }
  const settings = readAnalysisSettings()
  if (!settings.allowed || !settings.autoInstall) return
  ensurePythonEnv().catch((error) =>
    mixingLogger.error('Python for agents could not start installing', {
      error: String(error),
    }),
  )
}
