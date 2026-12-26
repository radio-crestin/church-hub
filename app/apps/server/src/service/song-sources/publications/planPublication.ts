import { getPublication } from './listPublications'
import { buildBundleFiles } from '../bundle/buildBundleFiles'
import type { SongBundleManifest } from '../bundle/types'

/** What brings a publication's folder in line with its category. */
export interface PublicationPlan {
  /** The new manifest, as JSON. */
  manifest: string
  /** The songs to upload: their path and file. */
  changed: Array<[path: string, xml: string]>
  /** The paths of the songs that left. */
  removed: string[]
}

/** The manifest without its timestamp, to tell whether anything changed. */
function contentKey(manifest: SongBundleManifest): string {
  return JSON.stringify({ ...manifest, updatedAt: '' })
}

/**
 * Builds a published category's files and compares them, by hash, with what
 * its folder holds. Null when nothing changed.
 */
export function planPublication(id: number): PublicationPlan | null {
  const publication = getPublication(id)
  if (!publication) throw new Error(`Publication ${id} not found`)
  const { manifest, songFiles } = buildBundleFiles(publication.categoryId, {
    name: publication.categoryName,
    categoryName: publication.categoryName,
  })
  const previous = publication.publishedManifest
  if (previous && contentKey(previous) === contentKey(manifest)) return null

  const previousHashes = new Map(
    (previous?.songs ?? []).map((song) => [song.path, song.hash]),
  )
  return {
    manifest: JSON.stringify(manifest),
    changed: manifest.songs
      .filter((song) => previousHashes.get(song.path) !== song.hash)
      .map((song) => [song.path, songFiles.get(song.path) ?? '']),
    removed: [...previousHashes.keys()].filter((path) => !songFiles.has(path)),
  }
}
