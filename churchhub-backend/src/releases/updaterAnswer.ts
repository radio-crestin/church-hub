import { releaseFilePath } from './releaseFilePath'
import type { ReleaseState } from './types'

/**
 * Tauri's latest.json for the version offered to everyone: the release's own
 * signatures, each file at its address on the hub. Null while there is none.
 */
export function updaterAnswer(state: ReleaseState, filesUrl: string) {
  const release = state.releases.find(({ tag }) => tag === state.latest)
  if (!release?.updater) return null
  const { version, notes, pubDate, platforms } = release.updater
  return {
    version,
    notes,
    pub_date: pubDate,
    platforms: Object.fromEntries(
      Object.entries(platforms).map(([platform, { signature, file }]) => [
        platform,
        { signature, url: `${filesUrl}/${releaseFilePath(release.files[file])}` },
      ])
    ),
  }
}
