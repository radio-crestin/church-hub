/** The church as its owner named it on Church Hub Cloud. */
export interface ChurchProfile {
  name: string
  city: string
  /** ISO 3166-1 alpha-2 ("RO"). */
  country: string
  /** Its public page's address: `<web app>/<slug>`. */
  slug: string
  /** That page's full URL. */
  pageUrl: string
}

/** What the owner sends: no slug keeps the current one (or derives one). */
export interface ChurchProfileInput {
  name: string
  city: string
  country: string
  slug?: string
}

/** The slug asked for belongs to another church; `suggestion` is free. */
export class SlugTakenError extends Error {
  constructor(readonly suggestion: string | null) {
    super('slug_taken')
    this.name = 'SlugTakenError'
  }
}
