import type { ChurchBinding } from '~/features/public-app/service/churchBinding'
import { relayFetch } from '~/features/remote-access'
import { createLogger } from '~/utils/logger'

const logger = createLogger('phone-join')

/**
 * Whether the church's library can be read from Church Hub Cloud, asked
 * before its first copy on this phone: `worksOnlyWithPc` when its computer
 * never sent it there, or stopped using the cloud.
 */
export async function churchInCloud({
  readUrl,
}: ChurchBinding): Promise<'found' | 'worksOnlyWithPc' | 'noInternet'> {
  try {
    const response = await relayFetch(`${readUrl}/head.json`)
    if (response.status === 404) return 'worksOnlyWithPc'
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const { seq } = (await response.json()) as { seq: number }
    return seq > 0 ? 'found' : 'worksOnlyWithPc'
  } catch (error) {
    logger.warn('The church could not be read from the cloud', error)
    return 'noInternet'
  }
}
