import { createFileRoute } from '@tanstack/react-router'

import { WebhooksSettingsPage } from '~/features/webhooks'

export const Route = createFileRoute('/settings/webhooks/')({
  component: WebhooksSettingsPage,
})
