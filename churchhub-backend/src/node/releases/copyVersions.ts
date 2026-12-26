import type { ReleaseState, StoredRelease } from '../../releases/types'
import type { FileCopier } from './FileCopier'
import { readManifest } from './github/readManifest'
import { readVersions } from './github/readVersions'
import { type KeptVersion, keptVersions } from './keptVersions'
import type { ReleaseSettings } from './releaseSettings'
import type { ReleaseStore } from './releaseStore'

/**
 * Brings the hub's versions up to GitHub's. Each version is recorded once
 * all its files are in the bucket, and becomes the one offered to everyone
 * only then: until it is whole, the hub goes on offering the last one. A
 * version that can't be copied stays as it was, and doesn't hold the others.
 */
export async function copyVersions(
  settings: ReleaseSettings,
  store: ReleaseStore,
  copier: FileCopier
): Promise<void> {
  const { latest, versions } = await readVersions(settings.api)
  const kept = keptVersions(latest, versions)
  const copied = new Map<string, StoredRelease>()
  let state = await store.update((state) => withVersions(state, kept, copied, latest))
  for (const version of kept) {
    const { tag } = version.release
    const before = state.releases.find((release) => release.tag === tag)
    try {
      copied.set(tag, await copyVersion(settings, copier, version, before))
    } catch (error) {
      console.error(`[releases] ${tag} not copied: ${(error as Error).message}`)
      continue
    }
    const offered = state.latest
    state = await store.update((state) => withVersions(state, kept, copied, latest))
    if (state.latest !== offered) console.log(`[releases] ${state.latest} is offered to everyone`)
  }
}

async function copyVersion(
  settings: ReleaseSettings,
  copier: FileCopier,
  { release, files, manifest }: KeptVersion,
  before: StoredRelease | undefined
): Promise<StoredRelease> {
  const { tag, prerelease, publishedAt, notes } = release
  const known = before?.updater?.sha256 === manifest?.sha256 ? before?.updater : null
  const updater = manifest && (known ?? (await readManifest(settings, tag, manifest)))
  for (const { file } of Object.values(updater?.platforms ?? {})) {
    if (!files.some(({ name }) => name === file)) {
      throw new Error(`its latest.json names ${file}, which the release doesn't have (yet)`)
    }
  }
  return {
    tag,
    prerelease,
    publishedAt,
    notes,
    files: await copier.copy(tag, files),
    updater,
  }
}

/** The record with every kept version: as copied in this round, else as it was, with its words of now. */
function withVersions(
  state: ReleaseState,
  kept: KeptVersion[],
  copied: Map<string, StoredRelease>,
  latest: string
): ReleaseState {
  const before = new Map(state.releases.map((release) => [release.tag, release]))
  const releases = kept
    .map(({ release: { tag, prerelease, publishedAt, notes } }) => {
      const { files, updater } = copied.get(tag) ?? before.get(tag) ?? { files: {}, updater: null }
      return { tag, prerelease, publishedAt, notes, files, updater }
    })
    .sort((a, b) => b.tag.localeCompare(a.tag, 'en', { numeric: true }))
  // Copied in this round: its files may have been replaced (signed) since the last.
  if (copied.get(latest)?.updater) return { ...state, latest, releases }
  // The one offered until now, unless it was withdrawn since: then none is,
  // and the updater asks GitHub.
  const isStillOut = kept.some(({ release }) => release.tag === state.latest && !release.prerelease)
  return { ...state, latest: isStillOut ? state.latest : null, releases }
}
