import { existsSync } from 'node:fs'

import { installState } from './installState'
import { voiceIsolatorPaths } from './voiceIsolatorPaths'

/** Whether the voice isolator's model and ONNX Runtime are on this computer, or downloading. */
export function voiceIsolatorStatus() {
  const { modelPath, ortLibPath } = voiceIsolatorPaths()
  const installed =
    ortLibPath !== null && existsSync(modelPath) && existsSync(ortLibPath)
  return {
    /** False where ONNX Runtime has no build (an Intel Mac). */
    available: ortLibPath !== null,
    installed,
    installing: installState.running !== null,
    error: installState.error,
    ...(installed && { modelPath, ortLibPath }),
  }
}
