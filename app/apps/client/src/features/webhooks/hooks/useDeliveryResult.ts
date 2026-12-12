import { useTranslation } from 'react-i18next'

import type { WebhookDelivery } from '../types'

/**
 * How a delivery ended, in words: "HTTP 200", "Failed: HTTP 500" or
 * "No answer" (the server's technical reason goes beside it).
 */
export function useDeliveryResult() {
  const { t } = useTranslation('webhooks')
  return ({ ok, statusCode }: WebhookDelivery) => {
    if (statusCode === null) return t('deliveries.noAnswer')
    return ok
      ? t('deliveries.status', { code: statusCode })
      : t('deliveries.failed', { code: statusCode })
  }
}
