import { createLogger } from '~/utils/logger'
import { signalPageUrl } from './signalPageUrl'
import type { PhoneState } from '../types'

const logger = createLogger('mixing:signal-page')

/**
 * Tells the computer what the phone did (Play, Stop, at the mic). A 404 means
 * the link expired: `onExpired` shows it. A lost report is logged; the next
 * one catches up.
 */
export function reportPhone(
  id: string,
  report: Omit<PhoneState, 'atMs'>,
  onExpired: () => void,
): void {
  fetch(signalPageUrl(id, '/phone'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
  })
    .then((response) => {
      if (response.status === 404) {
        logger.info('The test signal link expired')
        onExpired()
      } else if (!response.ok)
        logger.warn('A phone report was refused', { status: response.status })
    })
    .catch((error) => logger.warn('A phone report was lost', error))
}
