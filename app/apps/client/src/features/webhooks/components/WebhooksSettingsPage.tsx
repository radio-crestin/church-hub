import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { Button } from '~/ui/button'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { LoadFailed } from './LoadFailed'
import { SignatureHelp } from './SignatureHelp'
import { WebhookRow } from './WebhookRow'
import { useWebhooks } from '../hooks/useWebhooks'
import { NEW_WEBHOOK_ID } from '../utils/newWebhookId'

/** Settings › Webhooks: every webhook, each opening its own page. */
export function WebhooksSettingsPage() {
  const { t } = useTranslation(['webhooks', 'settings'])
  const navigate = useNavigate()
  const { data: webhooks, isPending, isError, refetch } = useWebhooks()

  return (
    <SettingsSubpage
      title={t('settings:nav.items.webhooks')}
      testId="webhooks-settings-page"
      actions={
        <Button
          size="sm"
          onClick={() =>
            navigate({
              to: '/settings/webhooks/$webhookId',
              params: { webhookId: NEW_WEBHOOK_ID },
            })
          }
        >
          <Plus size={14} strokeWidth={1.75} aria-hidden />
          <span className={PHONE_BAR_LABEL}>{t('page.add')}</span>
        </Button>
      }
    >
      {isError ? (
        <LoadFailed onRetry={() => refetch()} />
      ) : webhooks?.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
          {webhooks.map((webhook) => (
            <WebhookRow key={webhook.id} webhook={webhook} />
          ))}
        </ul>
      ) : (
        !isPending && (
          <p className="rounded-xl border border-line bg-panel px-4 py-6 text-sm text-fg-hint">
            {t('page.empty')}
          </p>
        )
      )}
      <SignatureHelp />
    </SettingsSubpage>
  )
}
