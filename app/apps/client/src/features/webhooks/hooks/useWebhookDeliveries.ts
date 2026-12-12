import { useQuery } from '@tanstack/react-query'

import { deliveriesKey } from './webhookQueryKeys'
import { getWebhookDeliveries } from '../service/webhooksApi'

/** The webhook's recent deliveries, kept fresh while live events go out. */
export function useWebhookDeliveries(id: string) {
  return useQuery({
    queryKey: deliveriesKey(id),
    queryFn: () => getWebhookDeliveries(id),
    refetchInterval: 5000,
  })
}
