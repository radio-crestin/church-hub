import { startBrowserServer } from '~/features/browser-server/service/startBrowserServer'
import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import { churchStart } from '~/features/public-app/service/churchServer'
import { createLogger } from '~/utils/logger'
import { hasUnsent, keepOwnCopy } from './ownCopies'

const logger = createLogger('phone-join')

/** Behind the app, the copy's server fills nothing in: it only sends. */
const NEVER = () => new Promise<void>(() => {})

/**
 * Sends what was changed on the phone's own copy and not sent before the
 * app closed (no internet then), while the app runs on the church
 * computer: it gets it from the cloud, like any device's change.
 */
export async function sendLeftBehind(church: ChurchBinding): Promise<void> {
  const start = churchStart(church)
  if (!start || !hasUnsent(church)) return
  const server = await startBrowserServer(
    start,
    () => {},
    () => {},
    () => {},
    NEVER,
  )
  try {
    const sent = await server.sendUnsent()
    logger.info(`Changes left on this phone sent: ${sent}`)
    if (sent) keepOwnCopy(church, false)
  } finally {
    await server.stop()
  }
}
