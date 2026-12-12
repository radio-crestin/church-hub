import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { LoadFailed } from './LoadFailed'
import { WebhookForm } from './WebhookForm'
import { useWebhooks } from '../hooks/useWebhooks'
import { NEW_WEBHOOK_ID } from '../utils/newWebhookId'

/** One webhook's page; `new` adds one. */
export function WebhookSettingsPage({ webhookId }: { webhookId: string }) {
  const { t } = useTranslation(['webhooks', 'settings'])
  const { data: webhooks, isPending, isError, refetch } = useWebhooks()
  if (webhookId === NEW_WEBHOOK_ID) return <WebhookForm webhook={null} />

  const webhook = webhooks?.find((candidate) => candidate.id === webhookId)
  if (webhook) return <WebhookForm key={webhook.id} webhook={webhook} />
  return (
    <SettingsSubpage
      title={t('settings:nav.items.webhooks')}
      testId="webhook-settings-page"
    >
      {isError ? (
        <LoadFailed onRetry={() => refetch()} />
      ) : (
        !isPending && (
          <p className="text-sm text-fg-label">{t('form.notFound')}</p>
        )
      )}
    </SettingsSubpage>
  )
}
