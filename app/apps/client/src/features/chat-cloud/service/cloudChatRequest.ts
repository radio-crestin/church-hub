import { relayFetch } from '~/features/remote-access/tunnel/relayFetch'
import type { CloudChatTarget } from '../types'

/** A long poll's own wait, plus this, before it is taken as lost. */
const SLACK_MS = 10_000

/** Calls the church's cloud chat log with this device's token. */
export async function cloudChatRequest<T>(
  target: CloudChatTarget,
  method: 'GET' | 'POST',
  query: string,
  {
    body,
    waitSeconds = 0,
    signal,
  }: { body?: unknown; waitSeconds?: number; signal?: AbortSignal } = {},
): Promise<{ status: number; body: T & { code?: string } }> {
  const base = target.serviceUrl.replace(/\/+$/, '')
  // Ends at its deadline, or when the caller cuts it short (a message to send).
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(),
    waitSeconds * 1000 + SLACK_MS,
  )
  signal?.addEventListener('abort', () => controller.abort())
  const response = await relayFetch(
    `${base}/chat/churches/${encodeURIComponent(target.churchId)}/messages${query}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${target.token}`,
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    },
  ).finally(() => clearTimeout(timer))
  const json = (await response.json().catch(() => ({}))) as T & {
    code?: string
  }
  return { status: response.status, body: json }
}
