import { createLogger } from '~/utils/logger'
import { signalPageUrl } from './signalPageUrl'
import type { PhoneState } from '../types'

const logger = createLogger('mixing:signal-page')

/** Tells the computer what the phone did (Play, Stop, at the mic, a prompt's tap); a lost report is logged, the next one catches up. */
export function reportPhone(
  id: string,
  report: Omit<PhoneState, 'atMs'>,
): void {
  fetch(signalPageUrl(id, '/phone'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
  }).catch((error) => logger.warn('A phone report was lost', error))
}
