import { existsSync } from 'node:fs'

import { installState } from './installState'
import { runtimeFileReady } from './runtimeFileReady'
import { onnxRuntimeFiles } from './voiceIsolatorPackages'
import { voiceIsolatorPaths } from './voiceIsolatorPaths'

/**
 * Whether the voice isolator's model and every ONNX Runtime file are on this
 * computer (each runtime file checked against its pinned SHA-256), or
 * downloading. `error` says why the last download failed, for agents;
 * `said`, for the app.
 */
export function voiceIsolatorStatus() {
  const { modelPath, ortLibPath, runtimeDir } = voiceIsolatorPaths()
  const installed =
    ortLibPath !== null &&
    existsSync(modelPath) &&
    onnxRuntimeFiles().every((file) => runtimeFileReady(runtimeDir, file))
  return {
    /** False where ONNX Runtime has no build (an Intel Mac). */
    available: ortLibPath !== null,
    installed,
    installing: installState.running !== null,
    error: installState.error,
    said: installState.said,
    ...(installed && { modelPath, ortLibPath }),
  }
}
