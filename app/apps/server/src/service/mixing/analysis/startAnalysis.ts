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
 * list after an update).
 */
export function startAnalysis(): void {
  writeServerCommand()
  const { purelib } = readPythonState()
  if (purelib) linkPythonPackage(purelib)
  const settings = readAnalysisSettings()
  if (!settings.allowed || !settings.autoInstall) return
  ensurePythonEnv().catch((error) =>
    mixingLogger.error('Python for agents could not start installing', {
      error: String(error),
    }),
  )
}
