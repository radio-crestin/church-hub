import { runningImports } from './runningImports'
import { getRecording } from '../getRecording'
import type { Recording } from '../types'

/** Waits for an import running here to finish (tests, an agent that wants the result), then the recording. */
export async function waitForImport(
  id: string,
  timeoutMs = 10 * 60_000,
): Promise<Recording> {
  const deadline = Date.now() + timeoutMs
  while (runningImports.has(id) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return getRecording(id)
}
