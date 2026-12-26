import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { Switch } from '~/ui/switch/Switch'
import { useToast } from '~/ui/toast'
import { useWebhookMutations } from '../hooks/useWebhookMutations'
import type { Webhook } from '../types'

/**
 * Turns the webhook on or off at once. `labelled`: "Sends events" beside it
 * (on a phone, in its page's top bar, only read out); otherwise screen
 * readers alone hear which webhook it is for.
 */
export function WebhookEnabledSwitch({
  webhook,
  labelled = false,
}: {
  webhook: Webhook
  labelled?: boolean
}) {
  const { t } = useTranslation('webhooks')
  const { showToast } = useToast()
  const { save } = useWebhookMutations()
  const labelId = useId()

  const setEnabled = (isEnabled: boolean) =>
    save.mutate(
      { id: webhook.id, input: { isEnabled } },
      {
        onError: (error) =>
          showToast(
            t('row.toggleFailed', { name: webhook.name, error: error.message }),
            'error',
          ),
      },
    )

  return (
    <span className="flex shrink-0 items-center gap-2">
      <span
        id={labelId}
        className={
          labelled ? `text-sm text-fg-label ${PHONE_BAR_LABEL}` : 'sr-only'
        }
      >
        {labelled ? t('form.enabled') : t('row.toggle', { name: webhook.name })}
      </span>
      <Switch
        checked={webhook.isEnabled}
        onCheckedChange={setEnabled}
        // Without a URL there is nowhere to send: set it up again first.
        disabled={save.isPending || !webhook.hasUrl}
        aria-labelledby={labelId}
        data-testid="webhook-enabled"
      />
    </span>
  )
}
