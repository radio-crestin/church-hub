import type { AnalysisJob, AnalysisResult } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/**
 * The worker's file. In the compiled sidecar every worker is an entrypoint of its own (scripts/workerEntrypoints.ts),
 * found by its path from src/; from source, it is the file next to this one.
 */
function workerSpecifier(): string | URL {
  const compiled = Bun.main.includes('$bunfs') || Bun.main.includes('~BUN')
  return compiled
    ? './service/mixing/recordings/analysis/analysisWorker.ts'
    : new URL('./analysisWorker.ts', import.meta.url)
}

/** Runs an analysis job in a worker of its own, so the server stays free; `signal` stops it when the caller gives up. */
export function runAnalysisJob<J extends AnalysisJob>(
  job: J,
  signal?: AbortSignal,
): Promise<AnalysisResult<J>> {
  signal?.throwIfAborted()
  const worker = new Worker(workerSpecifier())
  return new Promise<AnalysisResult<J>>((resolve, reject) => {
    const stop = () => {
      worker.terminate()
      reject(new MixingInputError('The analysis was cancelled'))
    }
    signal?.addEventListener('abort', stop, { once: true })
    const finish = () => {
      signal?.removeEventListener('abort', stop)
      worker.terminate()
    }
    worker.onmessage = (event: MessageEvent) => {
      finish()
      if (event.data?.type === 'done') resolve(event.data.result)
      else reject(new Error(event.data?.error ?? 'The analysis failed'))
    }
    worker.onerror = (event) => {
      finish()
      reject(new Error(event.message))
    }
    worker.postMessage(job)
  })
}
