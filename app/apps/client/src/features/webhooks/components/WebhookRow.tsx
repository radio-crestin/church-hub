import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DeliveryStatus } from './DeliveryStatus'
import { WebhookEnabledSwitch } from './WebhookEnabledSwitch'
import type { Webhook } from '../types'

/** A webhook in the list: name, URL, events, last delivery; on or off. */
export function WebhookRow({ webhook }: { webhook: Webhook }) {
  const { t } = useTranslation('webhooks')
  return (
    <li
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover"
      data-testid="webhook-row"
    >
      <Link
        to="/settings/webhooks/$webhookId"
        params={{ webhookId: webhook.id }}
        className="-mx-1.5 min-w-0 flex-1 rounded-lg px-1.5 py-0.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        <span className="block truncate text-sm font-medium text-fg">
          {webhook.name}
        </span>
        <span className="block truncate text-xs text-fg-hint">
          {webhook.maskedUrl ?? (
            <span className="font-medium text-fg">{t('row.setUpAgain')}</span>
          )}
        </span>
        <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-fg-label">
          {webhook.hasUrl && !webhook.isEnabled && (
            <>
              <span className="font-medium text-fg">{t('row.off')}</span>
              <span aria-hidden>·</span>
            </>
          )}
          <span className="tabular-nums">
            {t('row.events', { count: webhook.events.length })}
          </span>
          <span aria-hidden>·</span>
          <DeliveryStatus delivery={webhook.lastDelivery} />
        </span>
      </Link>
      <WebhookEnabledSwitch webhook={webhook} />
      <ChevronRight
        size={16}
        strokeWidth={1.5}
        className="shrink-0 text-fg-hint"
        aria-hidden
      />
    </li>
  )
}
