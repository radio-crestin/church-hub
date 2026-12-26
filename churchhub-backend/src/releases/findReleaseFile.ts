import type { ReleaseState, StoredFile } from './types'

/**
 * The file a fixed address stands for now: `latest/<name>`, `<tag>/<name>` or
 * `song-sources/<name>`. A version's file also answers without its version
 * (`church-hub-windows-x64.exe` for `church-hub-windows-x64-v-0.1.119.exe`),
 * so a link to the newest one never changes.
 */
export function findReleaseFile(
  state: ReleaseState,
  folder: string,
  name: string
): StoredFile | null {
  if (folder === 'song-sources') return own(state.songs, name)
  const tag = folder === 'latest' ? state.latest : folder
  const release = state.releases.find((candidate) => candidate.tag === tag)
  if (!release) return null
  const versioned = Object.keys(release.files).find(
    (file) => file.replace(`-v-${release.tag.slice(1)}`, '') === name
  )
  return own(release.files, name) ?? (versioned ? release.files[versioned] : null)
}

const own = (files: Record<string, StoredFile>, name: string) =>
  Object.hasOwn(files, name) ? files[name] : null
