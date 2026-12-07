import { churchOfSource } from '../library/churchOfSource'
import { isSourceId } from '../library/isSourceId'
import { libraryKeys } from '../library/libraryKeys'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { isSlug } from './checkSlug'
import { slugOwner } from './claimSlug'

/**
 * One of a church's shared libraries, for its page under the church's
 * (`<web app>/<slug>/s/<sourceId>`): where to read it, when the library is
 * that church's and is published. 404 otherwise, so a page never shows
 * another church's library under this one's name.
 */
export async function readChurchLibrary(
  store: SyncStore,
  slug: string,
  sourceId: string
): Promise<{ sourceId: string; manifestUrl: string }> {
  const notFound = new SyncError(404, 'not_found', 'No such shared library')
  if (!isSlug(slug) || !isSourceId(sourceId)) throw notFound
  const churchId = await slugOwner(store, slug)
  if (!churchId || churchOfSource(sourceId) !== churchId) throw notFound
  const manifest = libraryKeys.manifest(sourceId)
  if (!(await store.bucket.etag(manifest))) throw notFound
  return { sourceId, manifestUrl: store.bucket.publicUrl(manifest) }
}
