import { readAnalysisSettings } from './readAnalysisSettings'
import { MixingInputError } from '../console/mixingErrors'

/** Refuses an install when a person turned them off on this PC. */
export function requireInstallAllowed(): void {
  if (readAnalysisSettings().allowed) return
  throw new MixingInputError(
    'Installing Python and Rust for agents is turned off on this computer. Ask the person at it to turn it on in Settings › Mixing › Listening and analysis; nothing is installed until they do.',
  )
}
