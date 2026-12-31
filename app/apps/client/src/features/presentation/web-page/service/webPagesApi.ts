import { fetcher, fetchJsonWithStatus } from '~/utils/fetcher'
import type {
  OpenWebPage,
  WebPageError,
  WebPageSection,
  WebPages,
} from '../types'

const PATH = '/api/web-pages'

/** The server didn't open a page, and why. */
export class WebPageRefusedError extends Error {
  constructor(readonly reason: WebPageError) {
    super(`Web page refused: ${reason}`)
  }
}

export async function getWebPages(): Promise<WebPages> {
  return (await fetcher<{ data: WebPages }>(PATH)).data
}

async function post(path: string, body: object): Promise<OpenWebPage | null> {
  const { status, body: answer } = await fetchJsonWithStatus<{
    data?: OpenWebPage | null
    error?: string
  }>(`${PATH}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (status === 422 || status === 409) {
    throw new WebPageRefusedError(answer.error as WebPageError)
  }
  if (status !== 200) {
    throw new Error(answer.error ?? `Web page request failed (${status})`)
  }
  return answer.data ?? null
}

/** Opens a page for the operator alone; its presentation item's, once open, goes on. */
export async function openWebPage(page: {
  address: string
  title?: string
  itemId?: number | null
  scheduleId?: number | null
}): Promise<OpenWebPage> {
  const opened = await post('open', page)
  if (!opened) throw new Error('The server opened no web page')
  return opened
}

/** The page of the control room's own button: the one left open, or a new one at Google. */
export async function openQuickWebPage(): Promise<OpenWebPage> {
  const opened = await post('quick', {})
  if (!opened) throw new Error('The server opened no web page')
  return opened
}

/** What is done to an open page, by its route (routes/web-pages.ts). */
export type WebPageAction =
  | { action: 'show' | 'close' | 'back' | 'reload' }
  | { action: 'navigate'; address: string }
  | { action: 'zoom' | 'volume'; percent: number }
  | { action: 'mute'; muted: boolean }
  | { action: 'section'; section: WebPageSection | null }

export function actOnWebPage(
  pageId: string,
  { action, ...body }: WebPageAction,
): Promise<OpenWebPage | null> {
  return post(`${pageId}/${action}`, body)
}

export async function forgetUsedWebPage(url: string): Promise<void> {
  await fetcher(`${PATH}/used?url=${encodeURIComponent(url)}`, {
    method: 'DELETE',
  })
}
