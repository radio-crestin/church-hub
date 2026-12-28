import { keepPythonCurrent } from './keepPythonCurrent'
import { linkPythonPackage } from './linkPythonPackage'
import { readPythonState } from './readPythonState'
import { writeServerCommand } from './writeServerCommand'
import { mixingLogger } from '../logger'

/**
 * At the server's start: tells scripts how to reach it and points the env at
 * this app's church_hub package. Python and Rust come the first time an agent
 * (or a person) asks for them; a Python that is here is kept current
 * (keepPythonCurrent). A data folder it can't write is logged, never a server
 * that doesn't start.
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
    return
  }
  keepPythonCurrent()
}
