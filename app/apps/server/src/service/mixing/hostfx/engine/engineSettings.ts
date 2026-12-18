import { voiceIsolatorStatus } from '../voiceIsolator/voiceIsolatorStatus'

/** What `fx.configure` tells the engine of this computer: where the voice isolator's downloads are, once they are. */
export function engineSettings(): { ortLibPath?: string; modelPath?: string } {
  const status = voiceIsolatorStatus()
  return status.installed
    ? { ortLibPath: status.ortLibPath, modelPath: status.modelPath }
    : {}
}
