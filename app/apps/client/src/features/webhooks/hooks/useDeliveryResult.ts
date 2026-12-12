import { useTranslation } from 'react-i18next'

import type { WebhookDelivery } from '../types'

/**
 * How a delivery ended, in words: "HTTP 200", "Failed: HTTP 500", or why
 * none answered ("Connection refused").
 */
export function useDeliveryResult() {
  const { t } = useTranslation('webhooks')
  return ({ ok, statusCode, error }: WebhookDelivery) => {
    if (statusCode === null) {
      return t(`deliveries.failure.${error}`, {
        defaultValue: t('deliveries.noAnswer'),
      })
    }
    return ok
      ? t('deliveries.status', { code: statusCode })
      : t('deliveries.failed', { code: statusCode })
  }
}
