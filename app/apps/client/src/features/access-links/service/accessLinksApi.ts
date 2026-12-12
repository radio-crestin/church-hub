import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { AccessLinkInfo } from '../types'

export interface CreateAccessLinkInput {
  userId: number
  /** Who or what it is for. */
  name: string
  /** The church network only, instead of through Church Hub Cloud. */
  networkOnly: boolean
}

/** A failed request, with the server's `code` ("not_connected") when it gave one. */
export class AccessLinkError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined,
  ) {
    super(message)
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const { status, body } = await fetchJsonWithStatus<{
    data?: T
    error?: string
    code?: string
  }>(url, { ...init, timeout: 60_000 })
  if (status >= 400 || body.data === undefined) {
    throw new AccessLinkError(
      body.error ?? `Access links request failed (${status})`,
      body.code,
    )
  }
  return body.data
}

export const listAccessLinks = () =>
  request<AccessLinkInfo[]>('/api/access-links')

export const createAccessLink = (input: CreateAccessLinkInput) =>
  request<AccessLinkInfo>('/api/access-links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

export const deleteAccessLink = (id: string) =>
  request<{ deleted: boolean }>(`/api/access-links/${id}`, {
    method: 'DELETE',
  })
