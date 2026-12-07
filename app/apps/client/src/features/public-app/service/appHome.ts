import type { ChurchBinding } from './churchBinding'
import { isChurchSlug } from './churchPage'

const BASE = import.meta.env.BASE_URL

/**
 * Where the app's routes live for a church: under its address
 * (`/<slug>/…`) once named, else the build's base. Never the site's root
 * alone: on the hub, `/` is the landing page (docs/backend-endpoint.md).
 * A slug that is no church's counts as none.
 */
export const churchBase = (binding: Pick<ChurchBinding, 'slug'> | null) =>
  isChurchSlug(binding?.slug) ? `${BASE}${binding.slug}/` : BASE

/** Where the web app opens a church (or a guest): its control room. */
export const appHomeOf = (binding: Pick<ChurchBinding, 'slug'> | null) =>
  `${churchBase(binding)}present`
