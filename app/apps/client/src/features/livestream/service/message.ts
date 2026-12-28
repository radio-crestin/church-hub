import { fetcher } from '../../../utils/fetcher'

export async function generateBroadcastMessage(
  broadcastUrl?: string,
): Promise<string> {
  const params = broadcastUrl
    ? `?broadcastUrl=${encodeURIComponent(broadcastUrl)}`
    : ''
  const response = await fetcher<{ data: { message: string } }>(
    `/api/livestream/message${params}`,
  )
  return response.data.message
}

export interface MessageTemplate {
  template: string
  defaultTemplate: string
}

const TEMPLATE = '/api/livestream/message/template'

export async function getMessageTemplate(): Promise<MessageTemplate> {
  return (await fetcher<{ data: MessageTemplate }>(TEMPLATE)).data
}

/** An empty text goes back to the default one. */
export async function saveMessageTemplate(
  template: string,
): Promise<MessageTemplate> {
  const response = await fetcher<{ data: MessageTemplate }>(TEMPLATE, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ template }),
  })
  return response.data
}
