import { History, Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection, SettingsStatusDot } from '~/features/settings'
import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { useDeliveryResult } from '../hooks/useDeliveryResult'
import { useWebhookDeliveries } from '../hooks/useWebhookDeliveries'
import { useWebhookMutations } from '../hooks/useWebhookMutations'
import { formatDeliveryTime } from '../utils/formatDeliveryTime'

interface WebhookDeliveriesProps {
  webhookId: string
  /** The form has unsaved changes: a test would try the saved webhook. */
  hasUnsavedChanges: boolean
}

/** A saved webhook's last deliveries, and Send test. */
export function WebhookDeliveries({
  webhookId,
  hasUnsavedChanges,
}: WebhookDeliveriesProps) {
  const { t, i18n } = useTranslation('webhooks')
  const { showToast } = useToast()
  const { data: deliveries = [], isPending } = useWebhookDeliveries(webhookId)
  const { test } = useWebhookMutations()
  const describe = useDeliveryResult()

  const sendTest = () =>
    test.mutate(webhookId, {
      onSuccess: (delivery) => {
        if (!delivery) return
        showToast(
          delivery.ok
            ? t('deliveries.testOk', {
                code: delivery.statusCode,
                ms: delivery.durationMs,
              })
            : t('deliveries.testFailed', { reason: describe(delivery) }),
          delivery.ok ? 'success' : 'error',
        )
      },
      onError: (error) =>
        showToast(
          t('deliveries.testFailed', { reason: error.message }),
          'error',
        ),
    })

  return (
    <SettingsSection
      title={t('deliveries.title')}
      description={t('deliveries.description')}
      icon={History}
      testId="webhook-deliveries"
      actions={
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={sendTest}
          disabled={test.isPending || hasUnsavedChanges}
        >
          <Send size={14} strokeWidth={1.75} aria-hidden />
          {test.isPending ? t('deliveries.testing') : t('deliveries.test')}
        </Button>
      }
    >
      {hasUnsavedChanges && (
        <p className="pb-2 text-xs text-fg-hint">{t('deliveries.saveFirst')}</p>
      )}
      {deliveries.length === 0 ? (
        !isPending && (
          <p className="py-2 text-sm text-fg-hint">{t('deliveries.empty')}</p>
        )
      ) : (
        <ul className="divide-y divide-line">
          {deliveries.map((delivery) => (
            <li
              key={delivery.id}
              data-testid="webhook-delivery"
              data-event={delivery.event}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto]"
            >
              <time
                dateTime={delivery.deliveredAt}
                className="text-xs tabular-nums text-fg-hint"
              >
                {formatDeliveryTime(delivery.deliveredAt, i18n.language)}
              </time>
              <span className="min-w-0">
                <span className="block truncate text-fg-body">
                  {t(`events.${delivery.event}`, {
                    defaultValue: delivery.event,
                  })}
                </span>
                <code className="block truncate font-mono text-xs text-fg-hint">
                  {delivery.event}
                </code>
              </span>
              <span className="col-start-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-fg-label sm:col-start-3 sm:row-start-1 sm:text-sm">
                <SettingsStatusDot tone={delivery.ok ? 'ok' : 'error'} />
                <span>{describe(delivery)}</span>
                {delivery.error && (
                  <code className="min-w-0 break-words font-mono text-xs text-fg-hint">
                    {delivery.error}
                  </code>
                )}
              </span>
              <span className="col-start-3 row-start-1 text-xs tabular-nums text-fg-hint sm:col-start-4">
                {t('deliveries.attempts', { count: delivery.attempts })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  )
}
