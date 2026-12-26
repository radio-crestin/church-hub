import { isWebApp } from '~/config'
import {
  getAppRuntime,
  hasChurchPc,
} from '~/features/app-runtime/service/appRuntime'
import { BackgroundMediaUploadError } from './BackgroundMediaUploadError'
import type { BackgroundMedia } from './types'
import { uploadToChurchPc } from './uploadToChurchPc'
import { uploadToChurchStorage } from './uploadToChurchStorage'

/**
 * Uploads an image or video to the gallery: to the church PC when it
 * serves this app (it keeps a copy to present offline), else, in the web
 * app or a joined phone, straight to the church's storage. The phone's demo has neither: it
 * says an upload needs the church computer. `onProgress` gets the share
 * sent (0–1) where it can be counted.
 */
export function uploadBackgroundMedia(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<BackgroundMedia> {
  if (hasChurchPc()) return uploadToChurchPc(file, onProgress)
  if (isWebApp || getAppRuntime() === 'browser') {
    return uploadToChurchStorage(file, onProgress)
  }
  return Promise.reject(
    new BackgroundMediaUploadError(
      'needsChurchPc',
      'Uploads need the church computer',
    ),
  )
}
