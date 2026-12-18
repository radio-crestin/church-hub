import { rm } from 'node:fs/promises'

import { mixingLogger } from '../../logger'
import type { ObsRequester } from '../obsRequester'

/** OBS finishes writing a stopped recording shortly after it answers. */
const CLIP_SETTLE_MS = 3000

/** Stops a test's recording that won't be measured and deletes its partial clip from OBS's folder. */
export async function discardRecording(obs: ObsRequester): Promise<void> {
  const { outputPath } = await obs
    .request<{ outputPath?: string }>('StopRecord')
    .catch((error: unknown) => {
      mixingLogger.warn('Could not stop the sync test recording', {
        error: String(error),
      })
      return { outputPath: undefined }
    })
  if (!outputPath) return
  setTimeout(() => {
    rm(outputPath, { force: true }).catch((error: unknown) =>
      mixingLogger.warn('Could not delete a sync test clip', {
        path: outputPath,
        error: String(error),
      }),
    )
  }, CLIP_SETTLE_MS)
}
