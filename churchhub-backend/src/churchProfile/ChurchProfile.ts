/**
 * Who a church is, as its owner names it at the Church Hub Cloud sign-in:
 * shown on its public page at `<web app>/<slug>`.
 */
export interface ChurchProfile {
  name: string
  city: string
  /** ISO 3166-1 alpha-2, upper case ("RO"). */
  country: string
  /** The church's address on the web app: unique, lower case, hyphenated. */
  slug: string
  /** Slugs it had before: they still lead to it (and stay its own). */
  previousSlugs: string[]
  updatedAt: number
}

/** What the owner sends: the slug is derived from the name when absent. */
export interface ChurchProfileInput {
  name: string
  city: string
  country: string
  slug?: string
}
