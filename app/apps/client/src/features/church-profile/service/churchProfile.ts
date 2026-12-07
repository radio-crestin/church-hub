import { fetcher } from '~/utils/fetcher'

/** The church as its owner named it on Church Hub Cloud. */
export interface ChurchProfile {
  name: string
  city: string
  /** ISO 3166-1 alpha-2 ("RO"). */
  country: string
  slug: string
  /** Its public page: `<web app>/<slug>`. */
  pageUrl: string
}

/** What the owner fills in; no slug keeps the current one (or derives one). */
export interface ChurchProfileInput {
  name: string
  city: string
  country: string
  slug?: string
}

/** Another church has the slug asked for; `suggestion` is a free one. */
export class SlugTakenError extends Error {
  constructor(readonly suggestion: string | null) {
    super('slug_taken')
  }
}

interface ProfileAnswer {
  data?: ChurchProfile
  error?: string
  suggestion?: string | null
}

/** Names the church (as its signed-in owner) and returns its profile. */
export async function saveChurchProfile(
  input: ChurchProfileInput,
): Promise<ChurchProfile> {
  const res = await fetcher<ProfileAnswer>('/api/sync/cloud/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (res.error === 'slug_taken') {
    throw new SlugTakenError(res.suggestion ?? null)
  }
  if (!res.data) throw new Error(res.error || 'request_failed')
  return res.data
}
