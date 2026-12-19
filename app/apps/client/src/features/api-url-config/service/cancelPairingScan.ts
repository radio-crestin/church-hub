import { cancel } from '@tauri-apps/plugin-barcode-scanner'

import { createLogger } from '~/utils/logger'

const logger = createLogger('pairing')

/** Stops the camera of a scan still running; nothing when none is. */
export async function cancelPairingScan(): Promise<void> {
  try {
    await cancel()
  } catch (error) {
    logger.warn('The QR scan was not stopped', error)
  }
}
