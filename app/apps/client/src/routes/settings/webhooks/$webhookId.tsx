import { createFileRoute } from '@tanstack/react-router'

import { WebhookSettingsPage } from '~/features/webhooks'

export const Route = createFileRoute('/settings/webhooks/$webhookId')({
  component: WebhookSettingsRoute,
})

function WebhookSettingsRoute() {
  const { webhookId } = Route.useParams()
  return <WebhookSettingsPage webhookId={webhookId} />
}
