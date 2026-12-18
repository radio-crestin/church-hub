/**
 * Reads a recording's WAVs off the server's main thread: an hour of tracks is seconds of CPU. A separate entrypoint
 * of the compiled sidecar (scripts/workerEntrypoints.ts).
 */
import { computeAnalysisJob } from './computeAnalysisJob'
import type { AnalysisJob } from './types'

declare const self: Worker

self.onmessage = (event: MessageEvent<AnalysisJob>) => {
  try {
    self.postMessage({ type: 'done', result: computeAnalysisJob(event.data) })
  } catch (error) {
    self.postMessage({ type: 'failed', error: String(error) })
  }
}
