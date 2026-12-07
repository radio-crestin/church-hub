/**
 * Where slugs and public church pages live, in the service's private
 * store (the state bucket), never under a public prefix:
 * `public-slugs/<slug>.json` names the church a slug leads to (created
 * with If-None-Match, so no two churches get one), and
 * `public-profiles/<churchId>.json` is what its public page shows.
 */
export const slugKeys = {
  slug: (slug: string) => `public-slugs/${slug}.json`,
  publicChurch: (churchId: string) => `public-profiles/${churchId}.json`,
}
