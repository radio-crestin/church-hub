import type { SyncStore } from '../sync/state/ChurchState'
import { isSlug } from './checkSlug'
import { slugOwner } from './claimSlug'

/**
 * The church an address leads to (`/<slug>/…`): any slug it has or had, a
 * PC-name one too; null for anything else. Only for callers holding one of
 * the church's tokens: a public page reads listed slugs alone.
 */
export async function churchOfAddress(
  store: SyncStore,
  slug: string
): Promise<string | null> {
  return isSlug(slug) ? slugOwner(store, slug) : null
}
