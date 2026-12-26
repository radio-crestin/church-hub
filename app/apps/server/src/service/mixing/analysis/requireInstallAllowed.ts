import { readAnalysisSettings } from './readAnalysisSettings'
import { MixingInputError } from '../console/mixingErrors'

/** Refuses an install a person hasn't allowed on this PC. */
export function requireInstallAllowed(): void {
  if (readAnalysisSettings().allowed) return
  throw new MixingInputError(
    'Installing Python and Rust for agents is not allowed on this computer yet. Ask the person at it to allow it in Settings › Mixing › Listening and analysis; nothing is installed until they do.',
  )
}
