import { publicationJobs } from './publicationJobs'
import type { Publication, PublicationView } from './types'
import { openBucket, type S3Storage } from '../../s3-storage'
import { MANIFEST_FILE } from '../bundle/types'

/** A publication with its share link, for the client. */
export function toPublicationView(
  publication: Publication,
  storage: S3Storage | null,
): PublicationView {
  return {
    id: publication.id,
    categoryId: publication.categoryId,
    categoryName: publication.categoryName,
    shareUrl: storage
      ? openBucket(storage, publication.folder).publicUrl(MANIFEST_FILE)
      : null,
    songCount: publication.publishedManifest?.songs.length ?? 0,
    lastSyncedAt: publication.lastSyncedAt,
    lastError: publication.lastError,
    syncing: publicationJobs.isRunning(publication.id),
  }
}
