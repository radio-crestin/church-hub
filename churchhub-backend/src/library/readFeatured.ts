import type { Bucket } from '../sync/createBucket'
import { libraryKeys } from './libraryKeys'
import type { FeaturedSource, FeaturedSources } from './types'

/** The sources every app is offered, as published (none before the first). */
export async function readFeatured(bucket: Bucket): Promise<FeaturedSource[]> {
  const found = await bucket.get(libraryKeys.featured)
  if (!found) return []
  return (JSON.parse(new TextDecoder().decode(found.bytes)) as FeaturedSources).sources
}
