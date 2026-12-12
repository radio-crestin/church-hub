import { useMutation, useQueryClient } from '@tanstack/react-query'

import { deliveriesKey, WEBHOOKS_KEY } from './webhookQueryKeys'
import {
  deleteWebhook,
  saveWebhook,
  sendWebhookTest,
} from '../service/webhooksApi'

/** Save, delete and test a webhook; the list and deliveries follow. */
export function useWebhookMutations() {
  const queryClient = useQueryClient()
  const refreshList = () =>
    queryClient.invalidateQueries({ queryKey: WEBHOOKS_KEY })

  const save = useMutation({ mutationFn: saveWebhook, onSuccess: refreshList })
  const remove = useMutation({
    mutationFn: deleteWebhook,
    onSuccess: refreshList,
  })
  const test = useMutation({
    mutationFn: sendWebhookTest,
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: deliveriesKey(id) })
      refreshList()
    },
  })
  return { save, remove, test }
}
