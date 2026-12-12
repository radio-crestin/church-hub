import { fetcher } from '~/utils/fetcher'
import type {
  Webhook,
  WebhookDelivery,
  WebhookEventGroup,
  WebhookInput,
} from '../types'

interface ApiResponse<T> {
  data?: T
  error?: string
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetcher<ApiResponse<T>>(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  if (response.error) throw new Error(response.error)
  return response.data as T
}

export const getWebhooks = () => call<Webhook[]>('/api/webhooks')

export const getWebhookEventGroups = () =>
  call<WebhookEventGroup[]>('/api/webhooks/events')

export const getWebhookDeliveries = (id: string) =>
  call<WebhookDelivery[]>(`/api/webhooks/${id}/deliveries`)

/** Adds a webhook (no id) or changes one; fields left out are kept. */
export const saveWebhook = ({
  id,
  input,
}: {
  id?: string
  input: Partial<WebhookInput> & { isEnabled?: boolean }
}) =>
  call<Webhook>(id ? `/api/webhooks/${id}` : '/api/webhooks', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify(input),
  })

export const deleteWebhook = (id: string) =>
  call<{ success: boolean }>(`/api/webhooks/${id}`, { method: 'DELETE' })

export const sendWebhookTest = (id: string) =>
  call<WebhookDelivery | null>(`/api/webhooks/${id}/test`, { method: 'POST' })
