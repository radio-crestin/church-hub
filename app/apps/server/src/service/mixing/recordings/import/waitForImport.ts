import { runningImports } from './runningImports'
import { getRecording } from '../getRecording'
import type { Recording } from '../types'

/** Waits for an import running here to finish (tests, an agent that wants the result), then the recording. */
export async function waitForImport(
  id: string,
  timeoutMs = 10 * 60_000,
): Promise<Recording> {
  const running = runningImports.get(id)
  if (running) {
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      running.done,
      new Promise((resolve) => {
        timer = setTimeout(resolve, timeoutMs)
      }),
    ])
    clearTimeout(timer)
  }
  return getRecording(id)
}
