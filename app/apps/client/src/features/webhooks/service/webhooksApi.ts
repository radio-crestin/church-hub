import i18n from 'i18next'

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
  if (response.error) throw new Error(webhookErrorText(response.error))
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

/** Translate known server responses without changing the API or third-party errors. */
function webhookErrorText(message: string): string {
  if (message.startsWith('The URL points at a link-local address'))
    return i18n.t('webhooks:serverErrors.blocked')
  if (message.startsWith('Unknown events:'))
    return i18n.t('webhooks:serverErrors.unknown')
  switch (message) {
    case 'Webhook not found':
      return i18n.t('webhooks:serverErrors.missing')
    case 'The URL is required':
    case 'This webhook has no URL: enter it again, then send a test':
      return i18n.t('webhooks:serverErrors.url')
    case 'The URL must be an http(s) address':
      return i18n.t('webhooks:serverErrors.protocol')
    case 'Pick at least one event':
      return i18n.t('webhooks:serverErrors.events')
    case 'The name is required':
      return i18n.t('webhooks:serverErrors.name')
    default:
      return message
  }
}
