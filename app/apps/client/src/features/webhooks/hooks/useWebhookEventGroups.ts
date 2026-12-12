import { useQuery } from '@tanstack/react-query'

import { WEBHOOKS_KEY } from './webhookQueryKeys'
import { getWebhookEventGroups } from '../service/webhooksApi'

/** The events a webhook can receive: they change only with the app. */
export function useWebhookEventGroups() {
  return useQuery({
    queryKey: [...WEBHOOKS_KEY, 'events'],
    queryFn: getWebhookEventGroups,
    staleTime: Number.POSITIVE_INFINITY,
  })
}
