import { isWebApp } from '~/config'
import { hasChurchPc } from '~/features/app-runtime/service/appRuntime'
import type { BackgroundMedia } from './types'
import { uploadToChurchPc } from './uploadToChurchPc'
import { uploadToChurchStorage } from './uploadToChurchStorage'

/**
 * Uploads an image or video to the gallery: to the church PC when it
 * serves this app (it keeps a copy to present offline), else straight to
 * the church's storage. `onProgress` gets the share sent (0–1) where it can
 * be counted.
 */
export function uploadBackgroundMedia(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<BackgroundMedia> {
  return isWebApp && !hasChurchPc()
    ? uploadToChurchStorage(file, onProgress)
    : uploadToChurchPc(file, onProgress)
}
