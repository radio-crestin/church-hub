import { fetcher } from '~/utils/fetcher'

/** What the church's "Public" user may see: what anyone sees on its page. */
export interface PublicAccess {
  /** Every song (`categoryIds` null) or chosen categories; null: no songs. */
  songs: { categoryIds: number[] | null } | null
  programIds: number[]
}

export interface PublicPageStatus {
  access: PublicAccess
  /** The church's page; null until it is named on Church Hub Cloud. */
  pageUrl: string | null
  connected: boolean
  songCount: number | null
  lastPublishedAt: number | null
  lastError: string | null
}

interface Answer {
  data?: PublicPageStatus
  error?: string
}

async function unwrap(answer: Promise<Answer>): Promise<PublicPageStatus> {
  const res = await answer
  if (!res.data) throw new Error(res.error || 'request_failed')
  return res.data
}

export function getPublicPageStatus(): Promise<PublicPageStatus> {
  return unwrap(fetcher<Answer>('/api/public-page'))
}

export function savePublicAccess(
  access: PublicAccess,
): Promise<PublicPageStatus> {
  return unwrap(
    fetcher<Answer>('/api/public-page', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(access),
      timeout: 60_000,
    }),
  )
}
