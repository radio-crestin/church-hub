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

/** The answer's template, or its error thrown: what was typed is never lost unsaid. */
async function requestTemplate(init?: RequestInit): Promise<MessageTemplate> {
  const { data, error } = await fetcher<{
    data?: MessageTemplate
    error?: string
  }>('/api/livestream/message/template', init)
  if (!data) throw new Error(error ?? 'request_failed')
  return data
}

export const getMessageTemplate = () => requestTemplate()

/** An empty text goes back to the default one. */
export const saveMessageTemplate = (template: string) =>
  requestTemplate({
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ template }),
  })
