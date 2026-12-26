import { createHash } from 'node:crypto'

import type { FakeS3 } from './fake-s3'
import { SYNC_BUCKET } from './sync-service'
import type {
  ReleaseState,
  StoredFile,
} from '../../../../../churchhub-backend/src/releases/types'

type Files = Record<string, Buffer | string>

interface Release {
  tag: string
  prerelease?: boolean
  notes: string
  files: Files
  /** The updater's platforms: its file and its signature. */
  updater?: Record<string, { file: string; signature: string }>
}

/** Puts files where the hub keeps its copies (churchhub-backend/src/releases/types.ts). */
function store(s3: FakeS3, files: Files): Record<string, StoredFile> {
  const stored: Record<string, StoredFile> = {}
  for (const [name, content] of Object.entries(files)) {
    const body = Buffer.from(content)
    const sha256 = createHash('sha256').update(body).digest('hex')
    s3.objects.set(`/${SYNC_BUCKET}/releases/files/${sha256}/${name}`, body)
    stored[name] = { sha256, size: body.length, storedAs: name }
  }
  return stored
}

/** The hub's bucket holding these releases (newest first) and song files, `latest` offered to everyone. */
export function fillHubBucket(
  s3: FakeS3,
  latest: string,
  releases: Release[],
  songs: Files,
) {
  const publishedAt = '2026-12-26T10:00:00Z'
  const state: ReleaseState = {
    format: 1,
    latest,
    releases: releases.map(
      ({ tag, prerelease = false, notes, files, updater }) => ({
        tag,
        prerelease,
        publishedAt,
        notes,
        files: store(s3, files),
        updater: updater
          ? {
              sha256: '0'.repeat(64),
              version: tag.slice(1),
              notes,
              pubDate: publishedAt,
              platforms: updater,
            }
          : null,
      }),
    ),
    songs: store(s3, songs),
    songSiteBuiltAt: 0,
    unused: {},
  }
  s3.objects.set(
    `/${SYNC_BUCKET}/releases/state.json`,
    Buffer.from(JSON.stringify(state)),
  )
}
