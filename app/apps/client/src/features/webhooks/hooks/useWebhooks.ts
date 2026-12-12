import { useQuery } from '@tanstack/react-query'

import { WEBHOOKS_KEY } from './webhookQueryKeys'
import { getWebhooks } from '../service/webhooksApi'

export function useWebhooks() {
  return useQuery({ queryKey: WEBHOOKS_KEY, queryFn: getWebhooks })
}
