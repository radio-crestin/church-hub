import { fetchAtAddress } from './address/fetchAtAddress'
import { type DeliveryFailure, toDeliveryFailure } from './deliveryFailure'
import { createLogger } from '../../utils/logger'

const logger = createLogger('webhooks')

export interface WebhookAttempt {
  /** The receiver's HTTP status; null when it didn't answer. */
  statusCode: number | null
  /** Why it didn't answer. */
  failure: DeliveryFailure | null
  durationMs: number
}

/** One POST to one checked address, within `timeoutMs`. Never throws. */
export async function postToAddress(
  url: URL,
  address: string,
  request: { headers: Record<string, string>; body: string },
  timeoutMs: number,
): Promise<WebhookAttempt> {
  const started = performance.now()
  const durationMs = () => Math.round(performance.now() - started)
  try {
    const response = await fetchAtAddress(url, address, {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      ...request,
    })
    await response.body?.cancel()
    return {
      statusCode: response.status,
      failure: null,
      durationMs: durationMs(),
    }
  } catch (error) {
    const failure = toDeliveryFailure(error)
    // The code only: an error's message can hold the URL and its token.
    const { name, code } = error as { name?: string; code?: unknown }
    logger.debug(`POST to ${url.host} failed: ${failure} (${name} ${code})`)
    return { statusCode: null, failure, durationMs: durationMs() }
  }
}
