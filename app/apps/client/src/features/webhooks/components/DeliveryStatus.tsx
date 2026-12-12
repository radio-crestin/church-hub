import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import { useDeliveryResult } from '../hooks/useDeliveryResult'
import type { WebhookDelivery } from '../types'
import { formatDeliveryTime } from '../utils/formatDeliveryTime'

/** A webhook's last delivery: its result and when; or that none went yet. */
export function DeliveryStatus({
  delivery,
}: {
  delivery: WebhookDelivery | null
}) {
  const { t, i18n } = useTranslation('webhooks')
  const describe = useDeliveryResult()
  if (!delivery) return <span>{t('row.notSent')}</span>

  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <SettingsStatusDot tone={delivery.ok ? 'ok' : 'error'} />
      <span className="truncate" title={delivery.error ?? undefined}>
        {describe(delivery)}
      </span>
      <time
        dateTime={delivery.deliveredAt}
        className="shrink-0 tabular-nums text-fg-hint"
      >
        {formatDeliveryTime(delivery.deliveredAt, i18n.language)}
      </time>
    </span>
  )
}
