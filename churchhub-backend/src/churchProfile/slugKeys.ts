/**
 * Where slugs and public church pages live, in the private state bucket:
 * `church-slugs/<slug>.json` names the church a slug leads to (created
 * with If-None-Match, so no two churches get one), and
 * `public-churches/<churchId>.json` is what its public page shows.
 */
export const slugKeys = {
  slug: (slug: string) => `church-slugs/${slug}.json`,
  publicChurch: (churchId: string) => `public-churches/${churchId}.json`,
}
