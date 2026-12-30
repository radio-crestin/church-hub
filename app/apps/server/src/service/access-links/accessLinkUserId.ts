import { accessLinkOf } from './accessLinkOf'

/** The user a network access link's token signs in as; null: not one. */
export const accessLinkUserId = (token: string): number | null =>
  accessLinkOf(token)?.userId ?? null
